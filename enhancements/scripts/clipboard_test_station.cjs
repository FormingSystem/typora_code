const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const path=require('node:path');

function clipboard_station_shell(station) {
 if(process.platform!=='win32'||!/^typora_code_clipboard_[a-f0-9]{32}$/iu.test(station||''))throw Error('Use the private Windows clipboard test launcher.');
 const execute=promisify(execFile);
 const program=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
 const guard=String.raw`
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)
Add-Type -TypeDefinition @'
using System;using System.Text;using System.Runtime.InteropServices;
public class station_probe {
 [DllImport("user32.dll")] public static extern IntPtr GetProcessWindowStation();
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern bool GetUserObjectInformation(IntPtr handle,int index,StringBuilder value,uint length,out uint needed);
 public static string name(){var value=new StringBuilder(1024);uint needed;if(!GetUserObjectInformation(GetProcessWindowStation(),2,value,2048,out needed))throw new Exception("Window station name unavailable");return value.ToString();}
}
'@
if([station_probe]::name() -ne '${station}'){throw 'STOP: child process did not inherit isolated clipboard station.'}
`;
 return async source=>JSON.parse((await execute(program,['-NoProfile','-NonInteractive','-STA','-EncodedCommand',Buffer.from(guard+source,'utf16le').toString('base64')],{windowsHide:true,shell:false,timeout:10000,encoding:'utf8'})).stdout);
}

module.exports={clipboard_station_shell};
