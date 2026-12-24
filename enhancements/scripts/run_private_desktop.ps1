# Run a dedicated host copy on an independent desktop that has not switched; only terminate the process of that copy.
param([Parameter(Mandatory=$true)][string]$case_root, [int]$wait_ms=60000, [switch]$wait_for_normal_exit, [switch]$restore_session, [switch]$keep_test_work, [switch]$enable_gpu, [switch]$focus_keyboard, [ValidateRange(800,7680)][int]$window_width=2100, [ValidateRange(600,4320)][int]$window_height=1300, [string]$open_target='workspace/front.md', [switch]$shell_directory_argument, [string]$readonly_folder='')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
$case_root = [IO.Path]::GetFullPath($case_root)
$evidence_root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../.cache/issue_tracking/native'))
if (!$case_root.StartsWith($evidence_root + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase) -or !(Test-Path -LiteralPath (Join-Path $case_root 'setup.json'))) { throw 'Expected prepared private native fixture under repository evidence root' }
$artifact_manager = Join-Path $PSScriptRoot 'manage_test_artifacts.py'
& python -X utf8 $artifact_manager claim $case_root --pid $PID
if ($LASTEXITCODE -ne 0) { throw 'Test artifact claim failed' }
$probe_root = $case_root
$case_name = Split-Path -Leaf $case_root
$document_path = [IO.Path]::GetFullPath((Join-Path $case_root $open_target))
if (!$document_path.StartsWith($case_root+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase) -or !(Test-Path -LiteralPath $document_path)) {throw 'Startup target must exist inside this isolated case.'}
if($readonly_folder){
    $setup=[IO.File]::ReadAllText((Join-Path $case_root 'setup.json'),[Text.Encoding]::UTF8)|ConvertFrom-Json
    $fixture_hash=(Get-FileHash -LiteralPath (Join-Path $PSScriptRoot '../fixtures/shell_open_native.js') -Algorithm SHA256).Hash
    if($setup.fixture_sha256 -ine $fixture_hash -or $restore_session -or !(Test-Path -LiteralPath $readonly_folder -PathType Container)){throw 'External read-only directories require the current shell-open fixture without session restoration.'}
    $document_path=[IO.Path]::GetFullPath($readonly_folder)
}
[IO.File]::WriteAllText((Join-Path $case_root 'startup_target.json'),(@{path=$document_path}|ConvertTo-Json),[Text.UTF8Encoding]::new($false))
$exit_on_checks = !$wait_for_normal_exit
New-Item -ItemType Directory -Force -Path $case_root,(Join-Path $case_root 'appdata'),(Join-Path $case_root 'localappdata'),(Join-Path $case_root 'user_data') | Out-Null
$env:APPDATA = Join-Path $case_root 'appdata'
$env:LOCALAPPDATA = Join-Path $case_root 'localappdata'
$env:PSModuleAnalysisCachePath = 'NUL'
$env:GIT_CEILING_DIRECTORIES = (@($env:GIT_CEILING_DIRECTORIES,$case_root) | Where-Object { $_ }) -join [IO.Path]::PathSeparator
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Threading;
using System.Runtime.InteropServices;
public class isolated_desktop {
 [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr parent,enum_windows callback,IntPtr data);
 [StructLayout(LayoutKind.Sequential)] public struct point { public int x,y; }
 [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr hwnd,ref point p);

 [DllImport("user32.dll")] public static extern bool SetThreadDesktop(IntPtr desktop);
 [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
 [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint from,uint to,bool attach);
 [DllImport("user32.dll")] public static extern bool GetKeyboardState(byte[] state);
 [DllImport("user32.dll")] public static extern bool SetKeyboardState(byte[] state);
 [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr hwnd,uint message,IntPtr w,IntPtr l,uint flags,uint timeout,out IntPtr result);
 [DllImport("user32.dll")] static extern IntPtr SetFocus(IntPtr hwnd);
 [DllImport("user32.dll")] static extern IntPtr SetActiveWindow(IntPtr hwnd);
 [DllImport("user32.dll")] static extern IntPtr GetFocus();
 [DllImport("user32.dll")] static extern IntPtr GetActiveWindow();
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr CreateWindowEx(uint extended,string kind,string title,uint style,int x,int y,int w,int h,IntPtr parent,IntPtr menu,IntPtr module,IntPtr arg);
 [DllImport("user32.dll")] static extern bool DestroyWindow(IntPtr hwnd);
 [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hwnd,int command);
 [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr hwnd);
 [DllImport("user32.dll")] static extern bool IsChild(IntPtr parent,IntPtr hwnd);
 public static bool focus_document(IntPtr desktop,IntPtr hwnd) {
  bool focused=false;
  var worker=new Thread(()=>{
   if(!SetThreadDesktop(desktop))return;
   uint owner;uint target=GetWindowThreadProcessId(hwnd,out owner),current=GetCurrentThreadId();
   if(!AttachThreadInput(current,target,true))return;
   try{
    if(!IsWindowEnabled(hwnd))return;
    var before=GetFocus();SetActiveWindow(hwnd);
    if(before!=hwnd&&!IsChild(hwnd,before))SetFocus(hwnd);
    var after=GetFocus();focused=after==hwnd||IsChild(hwnd,after);
   }finally{AttachThreadInput(current,target,false);}
  });worker.Start();worker.Join();return focused;
 }
 // Give a second process a real top-level window on the private desktop, with a bounded return to the host.
 public static bool switch_application(IntPtr desktop,IntPtr hwnd) {
  bool switched=false;
  var worker=new Thread(()=>{
   if(!SetThreadDesktop(desktop))return;
   var other=CreateWindowEx(0,"STATIC","Private QA application",0x80C00000,16,16,160,100,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero);
   if(other==IntPtr.Zero)return;
   uint owner;uint target=GetWindowThreadProcessId(hwnd,out owner),current=GetCurrentThreadId();
   try {
    if(!AttachThreadInput(current,target,true))return;
    try {
     var previous=GetFocus();
     ShowWindow(other,4);
     SetActiveWindow(other);SetFocus(other);
     if(GetActiveWindow()!=other||GetFocus()!=other)return;
     Thread.Sleep(650);
     SetActiveWindow(hwnd);SetFocus(previous==hwnd||IsChild(hwnd,previous)?previous:hwnd);
     switched=GetActiveWindow()==hwnd&&(GetFocus()==hwnd||IsChild(hwnd,GetFocus()));
    }finally{AttachThreadInput(current,target,false);}
   }finally{DestroyWindow(other);}
  });worker.Start();worker.Join();return switched;
 }
 public static bool send_control_key(IntPtr desktop,IntPtr hwnd,int key,int scan) {
  bool delivered=false;
  var worker=new Thread(()=>{
   if(!SetThreadDesktop(desktop))return;
   uint owner;uint target=GetWindowThreadProcessId(hwnd,out owner),current=GetCurrentThreadId();
   if(!AttachThreadInput(current,target,true))return;
   var previous=new byte[256];bool captured=GetKeyboardState(previous);
   try {
    if(!captured)return;
    var keys=(byte[])previous.Clone();keys[0x11]=keys[0xA2]=0x80;
    if(!SetKeyboardState(keys))return;
    IntPtr result;
    delivered=SendMessageTimeout(hwnd,0x0100,new IntPtr(key),new IntPtr((scan<<16)|1),2,2000,out result)!=IntPtr.Zero;
    SendMessageTimeout(hwnd,0x0101,new IntPtr(key),new IntPtr(unchecked((int)0xC0000001)|(scan<<16)),2,2000,out result);
   }finally{if(captured)SetKeyboardState(previous);AttachThreadInput(current,target,false);}
  });
  worker.Start();worker.Join();return delivered;
 }
 [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hwnd,uint msg,IntPtr w,IntPtr l);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr hwnd,StringBuilder text,int count);

 [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
 [StructLayout(LayoutKind.Sequential)] public struct rect { public int left,top,right,bottom; }
 [StructLayout(LayoutKind.Sequential)] public struct placement { public int length,flags,show; public point min,max; public rect normal; }
 [DllImport("user32.dll")] static extern bool GetWindowPlacement(IntPtr hwnd,ref placement value);
 [DllImport("user32.dll")] static extern bool SetWindowPlacement(IntPtr hwnd,ref placement value);
 public static bool shift_restore_bounds(IntPtr hwnd) {
   var p=new placement();p.length=Marshal.SizeOf(p);
   if(!GetWindowPlacement(hwnd,ref p)||p.show!=3)return false;
   p.normal.left+=71;p.normal.top+=43;p.normal.right+=176;p.normal.bottom+=119;
   return SetWindowPlacement(hwnd,ref p);
 }
 [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hwnd,int x,int y,int width,int height,bool repaint);
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hwnd,out rect bounds);
 [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr hwnd,out rect bounds);
 [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hwnd,IntPtr dc,uint flags);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hwnd,StringBuilder text,int count);
 public delegate bool enum_windows(IntPtr hwnd,IntPtr state);
 [DllImport("user32.dll")] public static extern bool EnumDesktopWindows(IntPtr desktop,enum_windows callback,IntPtr state);
 [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint pid);
 [DllImport("user32.dll")] public static extern IntPtr GetMenu(IntPtr hwnd);
 [DllImport("user32.dll")] public static extern int GetMenuItemCount(IntPtr menu);
 [DllImport("user32.dll")] public static extern IntPtr GetSubMenu(IntPtr menu,int index);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern int GetMenuString(IntPtr menu,uint index,StringBuilder text,int count,uint flags);
 [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hwnd,int index);

 [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] public struct startup_info { public int cb; public string reserved; public string desktop; public string title; public int x,y,xsize,ysize,xcount,ycount,fill,flags; public short show,reserved2; public IntPtr reserved_ptr,input,output,error; }
 [StructLayout(LayoutKind.Sequential)] public struct process_information { public IntPtr process,thread; public uint pid,tid; }
 [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)] public static extern IntPtr CreateDesktop(string name,IntPtr device,IntPtr mode,uint flags,uint access,IntPtr security);
 [DllImport("user32.dll")] public static extern bool CloseDesktop(IntPtr desktop);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] public static extern bool CreateProcess(string app,StringBuilder command,IntPtr pa,IntPtr ta,bool inherit,uint flags,IntPtr environment,string cwd,ref startup_info startup,out process_information info);
 [StructLayout(LayoutKind.Sequential)] struct job_basic_limits {
  public long process_time,job_time;public uint flags;public UIntPtr minimum_working_set,maximum_working_set;
  public uint active_processes;public UIntPtr affinity;public uint priority_class,scheduling_class;
 }
 [StructLayout(LayoutKind.Sequential)] struct job_io_counters {
  public ulong read_operations,write_operations,other_operations,read_bytes,write_bytes,other_bytes;
 }
 [StructLayout(LayoutKind.Sequential)] struct job_extended_limits {
  public job_basic_limits basic;public job_io_counters io;
  public UIntPtr process_memory,job_memory,peak_process_memory,peak_job_memory;
 }
 [DllImport("kernel32.dll",SetLastError=true)] static extern IntPtr CreateJobObject(IntPtr security,string name);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool SetInformationJobObject(IntPtr job,int kind,ref job_extended_limits limits,int length);
 [DllImport("kernel32.dll",SetLastError=true)] public static extern bool AssignProcessToJobObject(IntPtr job,IntPtr process);
 [DllImport("kernel32.dll",SetLastError=true)] public static extern uint ResumeThread(IntPtr thread);
 public static IntPtr create_private_job(){
  var job=CreateJobObject(IntPtr.Zero,null);
  if(job==IntPtr.Zero)throw new System.ComponentModel.Win32Exception();
  var limits=new job_extended_limits();limits.basic.flags=0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
  if(!SetInformationJobObject(job,9,ref limits,Marshal.SizeOf(limits))){
   var error=new System.ComponentModel.Win32Exception();CloseHandle(job);throw error;
  }
  return job;
 }
 [DllImport("kernel32.dll")] public static extern uint WaitForSingleObject(IntPtr handle,uint milliseconds);
 [DllImport("kernel32.dll")] public static extern bool GetExitCodeProcess(IntPtr handle,out uint code);
 [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr handle);
}
'@
[void][isolated_desktop]::SetThreadDpiAwarenessContext([IntPtr]::new(-4))
$desktop_name = 'typora_code_integrity_' + [Guid]::NewGuid().ToString('N')
$desktop = [isolated_desktop]::CreateDesktop($desktop_name,[IntPtr]::Zero,[IntPtr]::Zero,0,0x01ff,[IntPtr]::Zero)
if ($desktop -eq [IntPtr]::Zero) { throw 'Private desktop creation failed' }
$exe = Join-Path $probe_root 'host\Typora.exe'
$startup = New-Object isolated_desktop+startup_info
$startup.cb = [Runtime.InteropServices.Marshal]::SizeOf($startup)
$startup.desktop = $desktop_name
$info = New-Object isolated_desktop+process_information
if (!$document_path) { $document_path=Join-Path $probe_root 'sample.md' }
$command = New-Object Text.StringBuilder
[void]$command.Append('"' + $exe + '" --no-sandbox ' + $(if ($enable_gpu) { '' } else { '--disable-gpu ' }) + '--user-data-dir="' + (Join-Path $case_root 'user_data') + '"')
if (!$restore_session) {
    if($shell_directory_argument -and !(Test-Path -LiteralPath $document_path -PathType Container)){throw 'Directory shell arguments require a directory fixture.'}
    [void]$command.Append($(if($shell_directory_argument){' --new'}else{''}) + ' "' + $document_path + $(if($shell_directory_argument){'\.'}else{''}) + '"')
}
$watch = [Diagnostics.Stopwatch]::StartNew()
$private_job=[IntPtr]::Zero
try {
 $private_job=[isolated_desktop]::create_private_job()
 if (-not [isolated_desktop]::CreateProcess($exe,$command,[IntPtr]::Zero,[IntPtr]::Zero,$false,4,[IntPtr]::Zero,(Join-Path $probe_root 'host'),[ref]$startup,[ref]$info)) { throw ('CreateProcess failed: '+[Runtime.InteropServices.Marshal]::GetLastWin32Error()) }
 # Claim the suspended private host before Electron can create helpers.
 if(![isolated_desktop]::AssignProcessToJobObject($private_job,$info.process)){throw ('Private job assignment failed: '+[Runtime.InteropServices.Marshal]::GetLastWin32Error())}
 & python -X utf8 $artifact_manager claim $case_root --pid $info.pid --child
 if ($LASTEXITCODE -ne 0) { throw 'Test child registration failed' }
 if([isolated_desktop]::ResumeThread($info.thread) -eq [uint32]::MaxValue){throw 'Private host did not resume'}
 [void][isolated_desktop]::WaitForSingleObject($info.process,5000)
 $ready_hwnd=[IntPtr]::Zero
 $resize=[isolated_desktop+enum_windows]{param($hwnd,$state)
   $owner=[uint32]0;[void][isolated_desktop]::GetWindowThreadProcessId($hwnd,[ref]$owner)
   if($owner -eq $info.pid){$title=[Text.StringBuilder]::new(1024);[void][isolated_desktop]::GetWindowText($hwnd,$title,1024);if($title.ToString().EndsWith(' - Typora')){$script:ready_hwnd=$hwnd;[void][isolated_desktop]::MoveWindow($hwnd,0,0,$window_width,$window_height,$true)}}
   return $true
 };[void][isolated_desktop]::EnumDesktopWindows($desktop,$resize,[IntPtr]::Zero)
 if($focus_keyboard){
  $focus_deadline=$watch.ElapsedMilliseconds+10000
  while($ready_hwnd -eq [IntPtr]::Zero -or ![isolated_desktop]::focus_document($desktop,$ready_hwnd)){
   if($watch.ElapsedMilliseconds -ge $focus_deadline){throw 'Private document window did not accept keyboard focus'}
   Start-Sleep -Milliseconds 100
   [void][isolated_desktop]::EnumDesktopWindows($desktop,$resize,[IntPtr]::Zero)
  }
 }
 # Geometric fixtures wait for the external layout phase to end before they can not misinterpret the runner's window size change as a product regression.
 @{completed=$true}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $case_root 'window_bounds_ready.json') -Encoding utf8
 $review_deadline=$watch.ElapsedMilliseconds+$wait_ms
 $all_windows_seen=[Collections.Generic.Dictionary[string,object]]::new()
 $inspect_all=[isolated_desktop+enum_windows]{param($hwnd,$state)
  $owner=[uint32]0;[void][isolated_desktop]::GetWindowThreadProcessId($hwnd,[ref]$owner)
  $label=[Text.StringBuilder]::new(1024);[void][isolated_desktop]::GetWindowText($hwnd,$label,1024)
  $all_windows_seen[$hwnd.ToInt64().ToString()]=@{hwnd=$hwnd.ToInt64();pid=$owner;title=$label.ToString()}
  return $true
 }
 $observed_processes=@{}; $process_samples=[Collections.Generic.List[object]]::new(); $next_process_sample=0
 $captured_stages=[Collections.Generic.HashSet[string]]::new()
 do {
  if ($watch.ElapsedMilliseconds -ge $next_process_sample) {
   $next_process_sample=$watch.ElapsedMilliseconds+1000
   foreach($candidate in (Get-Process Typora -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq $exe})) {
    if(!$observed_processes.ContainsKey($candidate.Id)){[void]$candidate.Handle;$observed_processes[$candidate.Id]=$candidate}
   }
   foreach($tracked in $observed_processes.Values) {
    $tracked.Refresh()
    if($tracked.HasExited){$process_samples.Add(@{time_ms=$watch.ElapsedMilliseconds;pid=$tracked.Id;exit_code=$tracked.ExitCode})}
    else{$process_samples.Add(@{time_ms=$watch.ElapsedMilliseconds;pid=$tracked.Id;private_bytes=$tracked.PrivateMemorySize64;working_set=$tracked.WorkingSet64})}
   }
   $process_samples | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $case_root 'process_samples.json') -Encoding utf8
  }
  # Input is only delivered to the current independent host window; does not move the real desktop mouse or activate the user window.
  $input_path=Join-Path $case_root 'native_input_request.json'
  if(Test-Path -LiteralPath $input_path) {
   try {$input_request=Get-Content -LiteralPath $input_path -Raw -Encoding utf8 | ConvertFrom-Json} catch {$input_request=$null}
   if($input_request -and $input_request.id -ne $last_input_id -and $input_request.kind -in @('wheel','move','click','ctrl_click','drag','text','key','save_key','go_line_key','zoom_keys','switch_application','inspect_window','move_window','focus_window','shift_restore_bounds') -and $input_request.width -gt 0 -and $input_request.height -gt 0) {
    $delivered=$false
    $window_details=$null
    $input_window=[isolated_desktop+enum_windows]{param($hwnd,$state)
     $owner=[uint32]0;[void][isolated_desktop]::GetWindowThreadProcessId($hwnd,[ref]$owner)
     $title=[Text.StringBuilder]::new(1024);[void][isolated_desktop]::GetWindowText($hwnd,$title,1024)
     $matches=if($input_request.hwnd){$hwnd.ToInt64() -eq $input_request.hwnd}elseif($input_request.window_title){$title.ToString() -ceq $input_request.window_title}else{$title.ToString().EndsWith(' - Typora')}
     if($owner -eq $info.pid -and $matches) {
      # Renderer coordinates cover the client area, excluding the native window frame.
      $bounds=New-Object isolated_desktop+rect;[void][isolated_desktop]::GetClientRect($hwnd,[ref]$bounds)
      $client_origin=New-Object isolated_desktop+point;[void][isolated_desktop]::ClientToScreen($hwnd,[ref]$client_origin)
      $bounds.right+=$client_origin.x;$bounds.bottom+=$client_origin.y;$bounds.left=$client_origin.x;$bounds.top=$client_origin.y
      $x=[int]($bounds.left+$input_request.x*($bounds.right-$bounds.left)/$input_request.width)
      $y=[int]($bounds.top+$input_request.y*($bounds.bottom-$bounds.top)/$input_request.height)
      if(($focus_keyboard -or $input_request.hwnd) -and $input_request.kind -in @('text','key','save_key','go_line_key','zoom_keys') -and ![isolated_desktop]::focus_document($desktop,$hwnd)){return $true}
      if($input_request.kind -in @('inspect_window','move_window')) {
       $outer=New-Object isolated_desktop+rect
       [void][isolated_desktop]::GetWindowRect($hwnd,[ref]$outer)
       $displays=[Windows.Forms.Screen]::AllScreens
       $screen=[Windows.Forms.Screen]::FromHandle($hwnd)
       if($input_request.kind -eq 'move_window' -and $input_request.hwnd) {
        $other=$displays | Where-Object {$_.DeviceName -ne $screen.DeviceName} | Select-Object -First 1
        $left=if($other){$other.WorkingArea.Left+16}else{$outer.left+120}
        $top=if($other){$other.WorkingArea.Top+16}else{$outer.top+80}
        [void][isolated_desktop]::MoveWindow($hwnd,$left,$top,$outer.right-$outer.left,$outer.bottom-$outer.top,$true)
        [void][isolated_desktop]::GetWindowRect($hwnd,[ref]$outer)
       }
       $hit=[IntPtr]::Zero
       [void][isolated_desktop]::SendMessageTimeout($hwnd,0x84,[IntPtr]::Zero,[IntPtr]::new(($y -shl 16) -bor ($x -band 0xffff)),2,1500,[ref]$hit)
       $script:window_details=@{hwnd=$hwnd.ToInt64();x=$outer.left;y=$outer.top;width=($outer.right-$outer.left);height=($outer.bottom-$outer.top);hit=$hit.ToInt32();screens=$displays.Count;screen=[Windows.Forms.Screen]::FromHandle($hwnd).DeviceName}
       $script:delivered=$true
      } elseif($input_request.kind -eq 'shift_restore_bounds') {
       $script:delivered=[isolated_desktop]::shift_restore_bounds($hwnd)
      } elseif($input_request.kind -eq 'focus_window') {
       $script:delivered=[isolated_desktop]::focus_document($desktop,$hwnd)
      } elseif($input_request.kind -eq 'switch_application') {
       $script:delivered=[isolated_desktop]::switch_application($desktop,$hwnd)
      } elseif($input_request.kind -in @('save_key','go_line_key')) {
       $script:delivered=[isolated_desktop]::send_control_key($desktop,$hwnd,$(if($input_request.kind -eq 'save_key'){0x53}else{0x47}),$(if($input_request.kind -eq 'save_key'){0x1F}else{0x22}))
      } elseif($input_request.kind -eq 'zoom_keys') {
       # Deliver only the two window zoom shortcuts to this verified test window.
       $sequence=[string]$input_request.steps
       if($sequence -cmatch '\A[+-]{1,20}\z'){
        $spacing=[Math]::Min(120,[Math]::Max(16,[int]$input_request.spacing_ms))
        $script:delivered=$true
        for($step=0;$step -lt $sequence.Length;$step++){
         if($step){[Threading.Thread]::Sleep($spacing)}
         $plus=$sequence[$step] -eq '+'
         $key=if($plus){0xBB}else{0xBD}
         $scan=if($plus){0x0D}else{0x0C}
         if(![isolated_desktop]::send_control_key($desktop,$hwnd,$key,$scan)){$script:delivered=$false;break}
        }
       }
      } elseif($input_request.kind -eq 'text') {
       # Bound text is delivered only to this test process's verified window.
       $script:delivered=$true
       # Pace a burst inside this verified input request, independent of the receipt polling interval.
       $spacing=[Math]::Min(50,[Math]::Max(0,[int]$input_request.spacing_ms))
       foreach($character in ([string]$input_request.text).Substring(0,[Math]::Min(256,([string]$input_request.text).Length)).ToCharArray()) {
        $script:delivered=[isolated_desktop]::PostMessage($hwnd,0x0102,[IntPtr]::new([int]$character),[IntPtr]::new(1)) -and $script:delivered
        if($spacing){[Threading.Thread]::Sleep($spacing)}
       }
      } elseif($input_request.kind -eq 'key') {
       $key=[int]$input_request.key
       if($key -in @(8,13,27,37,38,39,40,46)) {
        $down=[isolated_desktop]::PostMessage($hwnd,0x0100,[IntPtr]::new($key),[IntPtr]::new(1))
        $up=[isolated_desktop]::PostMessage($hwnd,0x0101,[IntPtr]::new($key),[IntPtr]::new(0xC0000001L))
        $script:delivered=$down -and $up
       }
      } elseif($input_request.kind -eq 'wheel') {
       $delta=[int]$input_request.delta
       $pulses=[Math]::Min(100,[Math]::Max(1,[int]$input_request.pulses))
       $spacing=[Math]::Min(50,[Math]::Max(0,[int]$input_request.spacing_ms))
       $script:delivered=$true
       for($pulse=0;$pulse -lt $pulses;$pulse++){
        $script:delivered=[isolated_desktop]::PostMessage($hwnd,0x020A,[IntPtr]::new(($delta -band 0xffff) -shl 16),[IntPtr]::new(($y -shl 16) -bor ($x -band 0xffff))) -and $script:delivered
        if($spacing){[Threading.Thread]::Sleep($spacing)}
       }
      } else {
       $origin=New-Object isolated_desktop+point;[void][isolated_desktop]::ClientToScreen($hwnd,[ref]$origin)
       $position=[IntPtr]::new((($y-$origin.y) -shl 16) -bor (($x-$origin.x) -band 0xffff))
       $mouse_modifiers=if($input_request.kind -eq 'ctrl_click'){8}else{0}
       $moved=[isolated_desktop]::PostMessage($hwnd,0x0200,[IntPtr]::new($mouse_modifiers),$position)
       if($input_request.kind -eq 'move') {$script:delivered=$moved;return $true}
       $down=[isolated_desktop]::PostMessage($hwnd,0x0201,[IntPtr]::new(1 -bor $mouse_modifiers),$position)
       if($input_request.kind -eq 'drag') {
        # A bounded path belongs only to this isolated HWND; never move the user's desktop pointer.
        $steps=[Math]::Min(240,[Math]::Max(1,[int]$input_request.steps))
        $interval=[Math]::Min(50,[Math]::Max(4,[int]$input_request.interval))
        for($step=1;$step -le $steps;$step++) {
         Start-Sleep -Milliseconds $interval
         $drag_x=[int]($bounds.left+($input_request.x+$input_request.dx*$step/$steps)*($bounds.right-$bounds.left)/$input_request.width)
         $drag_y=[int]($bounds.top+($input_request.y+$input_request.dy*$step/$steps)*($bounds.bottom-$bounds.top)/$input_request.height)
         $position=[IntPtr]::new((($drag_y-$origin.y) -shl 16) -bor (($drag_x-$origin.x) -band 0xffff))
         [void][isolated_desktop]::PostMessage($hwnd,0x0200,[IntPtr]::new(1),$position)
        }
       }
       $up=[isolated_desktop]::PostMessage($hwnd,0x0202,[IntPtr]::new($mouse_modifiers),$position)
       $script:delivered=$down -and $up
      }
     }
     return $true
    };[void][isolated_desktop]::EnumDesktopWindows($desktop,$input_window,[IntPtr]::Zero)
    $last_input_id=$input_request.id
    # A polling reader can briefly hold the file. Retry the receipt only, never the input.
    $receipt=@{id=$last_input_id;delivered=$delivered;window=$window_details}|ConvertTo-Json
    for($attempt=0;;$attempt++){
     try {
      $receipt|Set-Content -LiteralPath (Join-Path $case_root 'native_input_result.json') -Encoding utf8 -ErrorAction Stop
      break
     } catch [System.IO.IOException] {
      if($attempt -ge 4){throw}
      [Threading.Thread]::Sleep(10)
     }
    }
   }
  }
  $request_path=Join-Path $case_root 'capture_request.json'
  if(Test-Path -LiteralPath $request_path) {
   try {$request=Get-Content -LiteralPath $request_path -Raw -Encoding utf8 | ConvertFrom-Json} catch {$request=$null}
   if($request -and $request.stage -match '^[a-z0-9_]+$' -and !$captured_stages.Contains($request.stage)) {
    $stage=$request.stage
    $capture_stage=[isolated_desktop+enum_windows]{param($hwnd,$state)
     $owner=[uint32]0;[void][isolated_desktop]::GetWindowThreadProcessId($hwnd,[ref]$owner)
     if($owner -eq $info.pid) {
      $title=[Text.StringBuilder]::new(1024);[void][isolated_desktop]::GetWindowText($hwnd,$title,1024)
      $matches=if($request.hwnd){$hwnd.ToInt64() -eq $request.hwnd}else{$title.ToString().EndsWith(' - Typora')}
      if($matches) {
       $bounds=New-Object isolated_desktop+rect;[void][isolated_desktop]::GetWindowRect($hwnd,[ref]$bounds)
       $bitmap=[Drawing.Bitmap]::new($bounds.right-$bounds.left,$bounds.bottom-$bounds.top)
       $graphics=[Drawing.Graphics]::FromImage($bitmap);$dc=$graphics.GetHdc()
       try {[void][isolated_desktop]::PrintWindow($hwnd,$dc,2)} finally {$graphics.ReleaseHdc($dc)}
       $bitmap.Save((Join-Path $case_root ('stage_'+$stage+'_'+$hwnd.ToInt64()+'.png')),[Drawing.Imaging.ImageFormat]::Png)
       $graphics.Dispose();$bitmap.Dispose()
      }
     }
     return $true
    };[void][isolated_desktop]::EnumDesktopWindows($desktop,$capture_stage,[IntPtr]::Zero)
    # renderer is being read back when Windows may reject writing; only mark the stage as complete after confirming the write is successful.
    try {
     @{stage=$stage}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $case_root 'capture_done.json') -Encoding utf8 -ErrorAction Stop
     [void]$captured_stages.Add($stage)
    } catch [System.IO.IOException] { Write-Output ('Retry capture acknowledgement: '+$stage) }
   }
  }
  [void][isolated_desktop]::EnumDesktopWindows($desktop,$inspect_all,[IntPtr]::Zero)
  $wait=[isolated_desktop]::WaitForSingleObject($info.process,150)
  if($exit_on_checks -and (Test-Path -LiteralPath (Join-Path $case_root 'checks.json'))) {
   try {$completed=Get-Content -LiteralPath (Join-Path $case_root 'checks.json') -Raw -Encoding utf8 | ConvertFrom-Json} catch {$completed=$null}
   if($completed -and $completed.status -in @('PASS','REPRODUCED','ERROR')) {break}
  }
 } while($wait -eq 258 -and $watch.ElapsedMilliseconds -lt $review_deadline)
 $all_windows_seen.Values | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $case_root 'all_desktop_windows.json') -Encoding utf8
 $exit_code = [uint32]0
 [void][isolated_desktop]::GetExitCodeProcess($info.process,[ref]$exit_code)
 $native_windows = [Collections.Generic.List[object]]::new()
 $callback = [isolated_desktop+enum_windows]{param($hwnd,$state)
  $window_pid=[uint32]0
  [void][isolated_desktop]::GetWindowThreadProcessId($hwnd,[ref]$window_pid)
  if ($window_pid -eq $info.pid) {
   $title=[Text.StringBuilder]::new(1024)
   [void][isolated_desktop]::GetWindowText($hwnd,$title,1024)
   $bounds=New-Object isolated_desktop+rect
   [void][isolated_desktop]::GetWindowRect($hwnd,[ref]$bounds)
   if (($bounds.right-$bounds.left) -gt 150 -and ($bounds.bottom-$bounds.top) -gt 150) {
    try {
     $automation=[System.Windows.Automation.AutomationElement]::FromHandle($hwnd)
     $elements=$automation.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
     $accessible=@($elements | ForEach-Object { @{name=$_.Current.Name;type=$_.Current.ControlType.ProgrammaticName;accelerator=$_.Current.AcceleratorKey;access_key=$_.Current.AccessKey} })
     $accessible | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $case_root ('accessibility_'+$hwnd.ToInt64()+'.json')) -Encoding utf8
    } catch { $_ | Out-String | Set-Content -LiteralPath (Join-Path $case_root 'accessibility_error.txt') -Encoding utf8 }
    $bitmap=[Drawing.Bitmap]::new($bounds.right-$bounds.left,$bounds.bottom-$bounds.top)
    $graphics=[Drawing.Graphics]::FromImage($bitmap)
    $dc=$graphics.GetHdc()
    try { $captured=[isolated_desktop]::PrintWindow($hwnd,$dc,2) } finally { $graphics.ReleaseHdc($dc) }
    $bitmap.Save((Join-Path $case_root ('window_'+$hwnd.ToInt64()+'.png')),[Drawing.Imaging.ImageFormat]::Png)
    $graphics.Dispose();$bitmap.Dispose()
   }
   $menu=[isolated_desktop]::GetMenu($hwnd)
   $menu_items=[Collections.Generic.List[object]]::new()
   for($i=0;$i -lt [isolated_desktop]::GetMenuItemCount($menu);$i++) {
    $label=[Text.StringBuilder]::new(512)
    [void][isolated_desktop]::GetMenuString($menu,$i,$label,512,0x400)
    $submenu=[isolated_desktop]::GetSubMenu($menu,$i)
    $menu_items.Add(@{label=$label.ToString();submenu_count=[isolated_desktop]::GetMenuItemCount($submenu)})
   }
   $native_windows.Add(@{title=$title.ToString();hwnd=$hwnd.ToInt64();style=[isolated_desktop]::GetWindowLong($hwnd,-16);native_menu=$menu.ToInt64();items=$menu_items.ToArray()})
  }
  return $true
 }
 [void][isolated_desktop]::EnumDesktopWindows($desktop,$callback,[IntPtr]::Zero)
 $result = @{native_windows=$native_windows.ToArray();case=$case_name;pid=$info.pid;elapsed_ms=$watch.ElapsedMilliseconds;wait_result=$wait;exit_code=$exit_code;private_desktop=$desktop_name;switched_desktop=$false;appdata=$env:APPDATA}
 $result | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath (Join-Path $case_root 'result.json') -Encoding utf8
 $result | ConvertTo-Json -Depth 10
} finally {
 if($private_job -ne [IntPtr]::Zero){[void][isolated_desktop]::CloseHandle($private_job)}
 foreach($tracked in $observed_processes.Values){$tracked.Dispose()}
 # Wait on actual processes from this copy before releasing their DLLs and profile.
 $stop_deadline=[DateTime]::UtcNow.AddSeconds(15)
 $cleanup_error=$null
 try {
  while($true) {
   $owned=@(Get-Process Typora -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe -and !$_.HasExited })
   if(!$owned.Count){break}
   if([DateTime]::UtcNow -ge $stop_deadline){throw ('Private Typora processes still active: '+($owned.Id -join ', '))}
   foreach($process in $owned){
    try {
     if($process.HasExited){continue}
     [void]$process.Handle
     if($process.Path -ne $exe){throw 'Private process image changed before shutdown'}
     $process.Kill()
     if(!$process.WaitForExit(5000)){throw ('Private Typora process still running: '+$process.Id)}
    } catch [InvalidOperationException] {
     if(!$process.HasExited){throw}
    } finally {$process.Dispose()}
   }
  }
 } catch {$cleanup_error=$_}
 if ($info.thread -ne [IntPtr]::Zero) { [void][isolated_desktop]::CloseHandle($info.thread) }
 if ($info.process -ne [IntPtr]::Zero) { [void][isolated_desktop]::CloseHandle($info.process) }
 [void][isolated_desktop]::CloseDesktop($desktop)
 if($cleanup_error){throw $cleanup_error}
 if (!$keep_test_work) {
  & python -X utf8 $artifact_manager finish $case_root --pid $PID
  if ($LASTEXITCODE -ne 0) { Write-Warning 'Test payload cleanup failed; evidence retained.' }
 }
}
