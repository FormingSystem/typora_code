[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$previous_language=$env:TYPORA_CODE_LANGUAGE
$env:TYPORA_CODE_LANGUAGE='zh-cn'
$source_root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$artifact_manager = Join-Path $PSScriptRoot 'manage_test_artifacts.py'
$artifact_root = (& python -X utf8 $artifact_manager create --pid $PID | Select-Object -Last 1)
if ($LASTEXITCODE -ne 0) { throw 'Test artifact allocation failed' }
$test_root = Join-Path $artifact_root 'work'
$package_root = Join-Path $test_root 'portable package [test]'
$previous_appdata = $env:APPDATA
$previous_cache = $env:TYPORA_TERMINAL_CACHE
$passed = $false
$script:checks = 0

function assert_equal($actual, $expected, [string]$message) {
    if ($actual -cne $expected) { throw "$message (actual: $actual; expected: $expected)" }
    $script:checks++
}
function assert_rejected([scriptblock]$operation, [string]$message_pattern) {
    $message = ''
    try { & $operation | Out-Null } catch { $message = $_.Exception.Message }
    if ($message -notmatch $message_pattern) { throw "Expected rejection '$message_pattern', got '$message'" }
    $script:checks++
}
function write_fixture([string]$path, [string]$text) {
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $path) | Out-Null
    [IO.File]::WriteAllText($path, $text, [Text.UTF8Encoding]::new($false))
}
function profile_text([bool]$frameless, [string]$note) {
    $json = @{framelessWindow=$frameless;note=$note} | ConvertTo-Json -Compress
    return [BitConverter]::ToString([Text.Encoding]::UTF8.GetBytes($json)).Replace('-', '').ToLowerInvariant()
}
function saved_record([string]$directory, [string]$relative_path, [string]$text) {
    $path = Join-Path $directory $relative_path
    write_fixture $path $text
    return [pscustomobject]@{relative_path=$relative_path;existed=$true;sha256=(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()}
}
function new_backup([string]$directory, [string]$installation, [bool]$update=$false) {
    write_fixture (Join-Path $installation 'Typora.exe') 'fixture, not an executable'
    write_fixture (Join-Path $installation 'resources/window.html') $installed
    $saved_window = if ($update) { $installed } else { $original }
    write_fixture (Join-Path $directory 'window.html') $saved_window
    $product = foreach ($name in $product_names) {
        if ($update) { saved_record (Join-Path $directory 'product') $name "previous:$name" }
        else { [pscustomobject]@{relative_path=$name;existed=$false;sha256=$null} }
    }
    $manifest = [ordered]@{
        schema_version=4;installed_at='2026-09-14T00:00:00+08:00';typora_root=$installation;user_data=$user_data
        window_sha256=(Get-FileHash -LiteralPath (Join-Path $directory 'window.html') -Algorithm SHA256).Hash.ToLowerInvariant()
        product=@($product);migration=@();terminal=@()
        theme=@(saved_record (Join-Path $directory 'theme') 'cpp_github-consolas.css' 'original theme')
        settings=@(saved_record (Join-Path $directory 'settings') 'plugins.json' '{}')
        native_profile=@(saved_record (Join-Path $directory 'native_profile') 'profile.data' (profile_text $false 'old note'))
    }
    write_fixture (Join-Path $directory 'manifest.json') ($manifest | ConvertTo-Json -Depth 20)
}
function snapshot {
    return (@(Get-ChildItem -LiteralPath $test_root -Recurse -Force | Where-Object { $_.FullName -notmatch '\\Typora\\logs(?:\\|$)' } | Sort-Object FullName | ForEach-Object {
        if ($_.PSIsContainer) { 'D:' + $_.FullName }
        else { 'F:' + $_.FullName + ':' + (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash }
    }) -join "`n")
}
function run_cmd([string]$arguments, [string]$input_text='') {
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName = $env:ComSpec
    $info.Arguments = '/d /c ""' + (Join-Path $package_root 'uninstall_windows.cmd') + '" ' + $arguments + '"'
    $info.WorkingDirectory = $test_root
    $info.UseShellExecute = $false
    # The CMD entry starts Windows PowerShell, even when this fixture runs in PowerShell 7.
    $info.EnvironmentVariables['PSModulePath'] = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\Modules'
    $info.CreateNoWindow = $true
    $info.RedirectStandardInput = $true
    $info.RedirectStandardOutput = $true
    $info.RedirectStandardError = $true
    $process = [Diagnostics.Process]::new()
    $process.StartInfo = $info
    try {
        $null = $process.Start()
        $output_task = $process.StandardOutput.ReadToEndAsync()
        $error_task = $process.StandardError.ReadToEndAsync()
        $process.StandardInput.WriteLine($input_text)
        $process.StandardInput.Close()
        if (-not $process.WaitForExit(45000)) { $process.Kill(); throw 'Isolated CMD fixture timed out.' }
        return [pscustomobject]@{code=$process.ExitCode;output=$output_task.Result;error=$error_task.Result}
    } finally { $process.Dispose() }
}

try {
    # Copy entries and transactions to independent packages containing spaces and square brackets; do not read or modify real APPDATA.
    foreach ($relative in @('uninstall_windows.cmd','uninstall_windows.ps1','restore_windows.ps1',
        'scripts/restore_workspace_windows.ps1','scripts/lib/typora_environment.ps1','scripts/lib/typora_workspace.ps1',
        'scripts/lib/typora_locale.ps1','scripts/lib/typora_shell_integration.ps1','scripts/lib/typora_modern_shell.ps1','scripts/lib/typora_messages.json','scripts/lib/typora_uninstall.ps1','scripts/lib/typora_install_log.ps1','scripts/lib/typora_install_permissions.ps1','scripts/lib/typora_terminal.ps1','scripts/lib/typora_native_profile.cjs','enhancements/node_runtime.json','enhancements/theme_catalog.json')) {
        $destination = Join-Path $package_root $relative
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $destination) | Out-Null
        Copy-Item -LiteralPath (Join-Path $source_root $relative) -Destination $destination
    }
    $env:APPDATA = Join-Path $test_root 'user data'
    $env:TYPORA_TERMINAL_CACHE = Join-Path $test_root 'node cache'
    $user_data = Join-Path $env:APPDATA 'Typora'
    $installation = Join-Path $test_root 'Typora installation'
    $other_installation = Join-Path $test_root 'other Typora'
    $backups = Join-Path $user_data 'backups/typora_code_configuration'
    $first = Join-Path $backups 'original backup'
    $update = Join-Path $backups 'newer update'
    $second = Join-Path $backups 'other installation'
    $original = '<html><head><title>fixture</title></head><body>document</body></html>'
    $installed = $original.Replace('</head>', '<!-- typora-code:begin --><script src="typora://app/userData/typora_code/workbench.js"></script><!-- typora-code:end --></head>')
    $product_names = @('workspace_core.js','workspace_core.css','workspace.css','workbench.js')
    . (Join-Path $package_root 'scripts/lib/typora_environment.ps1')
    . (Join-Path $package_root 'scripts/lib/typora_workspace.ps1')
    . (Join-Path $package_root 'scripts/lib/typora_uninstall.ps1')
    new_backup $first $installation
    new_backup $update $installation $true
    foreach ($name in $product_names) { write_fixture (Join-Path $user_data "typora_code/$name") "installed:$name" }
    $profile = Join-Path $user_data 'profile.data'
    write_fixture $profile (profile_text $true 'later preference')
    $settings = Join-Path $user_data 'typora_code/settings/workspace.json'
    $reading = Join-Path $user_data 'Local Storage/reading.log'
    $document = Join-Path $test_root 'notes.md'
    write_fixture $settings '{"custom":"keep"}'
    write_fixture $reading 'reading position 37'
    write_fixture $document '# 中文文档保持原字节'
    write_fixture (Join-Path $user_data 'themes/cpp_github-consolas.css') 'installed theme'

    $before = snapshot
    assert_equal (@(find_typora_uninstall_backups).Count) 1 'Update backup was treated as an uninstall candidate'
    assert_equal (select_typora_uninstall_context -non_interactive).backup_root $first 'Unique original backup not selected'
    assert_rejected { get_typora_uninstall_context $update } 'not a complete pre-install backup'
    assert_equal (snapshot) $before 'Read-only discovery or rejected update wrote files'

    new_backup $second $other_installation
    $before = snapshot
    assert_rejected { select_typora_uninstall_context -non_interactive } 'Several pre-install backups'
    assert_equal (select_typora_uninstall_context -typora_root $installation -non_interactive).backup_root $first 'Installation filter failed'
    assert_rejected { get_typora_uninstall_context -backup_root $first -typora_root $other_installation } 'another Typora installation'
    function Read-Host { return '' }
    try { assert_equal ($null -eq (select_typora_uninstall_context)) $true 'Blank input did not cancel' }
    finally { Remove-Item Function:\Read-Host }
    function Read-Host { return '2' }
    try { assert_equal (select_typora_uninstall_context).backup_root $second 'Candidate number was not accepted' }
    finally { Remove-Item Function:\Read-Host }
    function Get-Process { [pscustomobject]@{Path=(Join-Path $installation 'Typora.exe');Id=2468} }
    try { assert_rejected { & (Join-Path $package_root 'uninstall_windows.ps1') -backup_root $first } '请先保存文档并完全退出 Typora 后重试（检测到进程编号：2468）' }
    finally { Remove-Item Function:\Get-Process }
    assert_equal (snapshot) $before 'Cancelled, ambiguous, wrong-target or running-host request wrote files'

    $manifest_path = Join-Path $first 'manifest.json'
    $manifest_text = [IO.File]::ReadAllText($manifest_path, [Text.Encoding]::UTF8)
    $manifest = $manifest_text | ConvertFrom-Json
    $manifest.user_data = Join-Path $test_root 'another user'
    write_fixture $manifest_path ($manifest | ConvertTo-Json -Depth 20)
    assert_rejected { get_typora_uninstall_context $first } 'another user-data'
    assert_rejected { select_typora_uninstall_context -typora_root $installation -non_interactive } 'No valid pre-install backup'
    write_fixture $manifest_path $manifest_text
    $window = Join-Path $installation 'resources/window.html'
    write_fixture $window ($installed.Replace('fixture', 'upgraded host'))
    $before = snapshot
    assert_rejected { get_typora_uninstall_context $first } 'startup page changed'
    assert_equal (snapshot) $before 'Host mismatch changed files'
    write_fixture $window $installed
    write_fixture (Join-Path $first 'window.html') ($original + 'corruption')
    assert_rejected { get_typora_uninstall_context $first } 'integrity check failed'
    write_fixture (Join-Path $first 'window.html') $original
    write_fixture (Join-Path $first 'theme/cpp_github-consolas.css') 'corruption'
    assert_rejected { get_typora_uninstall_context $first } 'integrity check failed'
    write_fixture (Join-Path $first 'theme/cpp_github-consolas.css') 'original theme'
    $manifest = $manifest_text | ConvertFrom-Json
    $manifest.product += [pscustomobject]@{relative_path='../outside';existed=$false;sha256=$null}
    write_fixture $manifest_path ($manifest | ConvertTo-Json -Depth 20)
    assert_rejected { get_typora_uninstall_context $first } 'outside the managed product scope'
    write_fixture $manifest_path $manifest_text
    $custom = Join-Path $test_root 'custom backup [original]'
    new_backup $custom $installation
    assert_equal (select_typora_uninstall_context -backup_root $custom -non_interactive).backup_root $custom 'Custom backup was not accepted'

    $before = snapshot
    $failure = run_cmd ('-backup_root "' + $update + '" -non_interactive')
    assert_equal $failure.code 1 'CMD did not propagate failure exit code'
    assert_equal (snapshot) $before 'Failed CMD changed files'
    $cancelled = run_cmd ''
    assert_equal $cancelled.code 0 ("Cancelling the CMD picker returned failure. " + $cancelled.output + $cancelled.error)
    assert_equal ($cancelled.output.Contains('uninstall cancelled.')) $true 'CMD did not report cancellation'
    assert_equal (snapshot) $before 'Cancelled CMD changed files'

    # Reuse cached copies that have passed digest verification; restore transactions are only decompressed in this test's dedicated cache.
    . (Join-Path $package_root 'scripts/lib/typora_terminal.ps1')
    $release = get_typora_node_release $package_root
    $archive_name = "node-v$($release.version)-win-$($release.arch).zip"
    $existing_cache = if ($previous_cache) { $previous_cache } else { Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Typora/terminal_downloads' }
    $existing_archive = Join-Path $existing_cache $archive_name
    if (Test-Path -LiteralPath $existing_archive -PathType Leaf) {
        New-Item -ItemType Directory -Force -Path $env:TYPORA_TERMINAL_CACHE | Out-Null
        Copy-Item -LiteralPath $existing_archive -Destination (Join-Path $env:TYPORA_TERMINAL_CACHE $archive_name)
    }
    $null = prepare_typora_node $package_root
    $success = run_cmd ('-typora_root "' + $installation + '" -non_interactive')
    assert_equal $success.code 0 ("CMD uninstall failed: " + $success.error)
    assert_equal ($success.output.Contains('Typora Code uninstalled.')) $true 'CMD did not report completion'
    assert_equal ([IO.File]::ReadAllText($window)) $original 'Original startup page was not restored'
    foreach ($name in $product_names) { assert_equal (Test-Path -LiteralPath (Join-Path $user_data "typora_code/$name")) $false "Runtime still active: $name" }
    assert_equal ([IO.File]::ReadAllText($settings)) '{"custom":"keep"}' 'Workspace settings were changed'
    assert_equal ([IO.File]::ReadAllText($reading)) 'reading position 37' 'Reading data was changed'
    assert_equal ([IO.File]::ReadAllText($document, [Text.Encoding]::UTF8)) '# 中文文档保持原字节' 'Document was changed'
    assert_equal ([IO.File]::ReadAllText((Join-Path $user_data 'themes/cpp_github-consolas.css'))) 'original theme' 'Theme was not restored'
    assert_equal ([IO.File]::ReadAllText($profile)) (profile_text $false 'later preference') 'Native preference restore lost later preferences'
    assert_equal (Test-Path -LiteralPath $manifest_path) $true 'Original backup was deleted'
    assert_equal ([IO.File]::ReadAllText((Join-Path $other_installation 'resources/window.html'))) $installed 'Another installation was changed'

    # History schema 3 backup from old host; only undo current entry, not restore old host, theme or plugin.
    $upgraded = Join-Path $test_root 'upgraded Typora [current]'
    $old_backup = Join-Path $backups 'legacy schema 3'
    new_backup $old_backup $upgraded
    $legacy_path = Join-Path $old_backup 'manifest.json'
    $legacy = [IO.File]::ReadAllText($legacy_path) | ConvertFrom-Json
    $legacy.schema_version = 3
    $legacy.PSObject.Properties.Remove('native_profile')
    write_fixture $legacy_path ($legacy | ConvertTo-Json -Depth 20)
    $upgraded_window = Join-Path $upgraded 'resources/window.html'
    $block = '<!-- typora-code:begin -->' + (($product_names | ForEach-Object { '<script src="typora://app/userData/typora_code/' + $_ + '"></script>' }) -join '') + '<!-- typora-code:end -->'
    $native = [char]0xfeff + "<html>`r`n<head><title>new host 49b5981e</title><script src='other-plugin.js'></script></head>`r`n<body>keep</body></html>"
    $current = $native.Replace('</head>', $block + '</head>')
    write_fixture $upgraded_window $current
    $before = snapshot
    $preflight = run_cmd ('-typora_root "' + $upgraded + '" -non_interactive -check_only')
    assert_equal $preflight.code 0 'Legacy/updated host preflight failed'
    assert_equal ($preflight.output.Contains('Uninstall plan: detach')) $true 'Preflight did not choose current entry'
    assert_equal (snapshot) $before 'Read-only preflight wrote files'
    . (Join-Path $package_root 'scripts/lib/typora_install_permissions.ps1')
    $context = get_typora_current_uninstall_context $upgraded
    write_fixture $upgraded_window ($current + 'external change')
    assert_rejected { invoke_typora_current_uninstall $context $user_data } 'changed during uninstall preparation'
    assert_equal ([IO.File]::ReadAllText($upgraded_window)) ($current.TrimStart([char]0xfeff) + 'external change') 'Concurrent change was overwritten'
    write_fixture $upgraded_window $current
    $original_reader = $function:get_typora_current_uninstall_context
    $context = get_typora_current_uninstall_context $upgraded
    function get_typora_current_uninstall_context { throw 'Injected post-write verification failure' }
    try { assert_rejected { invoke_typora_current_uninstall $context $user_data } 'Injected post-write' }
    finally { $function:get_typora_current_uninstall_context = $original_reader }
    assert_equal ([Convert]::ToBase64String([IO.File]::ReadAllBytes($upgraded_window))) ([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($current))) 'Rollback did not restore original bytes and BOM'
    foreach ($bad in @($current.Replace('workspace_core.js','unknown.js'), $current.Replace($block,$block+$block), $current.Replace('</head>','</head>'+ '<script src="typora://app/userData/typora_code/workbench.js"></script>'), $current.Replace('<!-- typora-code:end -->',''), $current.Replace($block,'').Replace('</body>',$block+'</body>'))) {
        write_fixture $upgraded_window $bad
        assert_rejected { get_typora_current_uninstall_context $upgraded } 'Incomplete|duplicate|outside'
    }
    [IO.File]::WriteAllBytes($upgraded_window, [byte[]]@(0xff,0xfe,0xff))
    assert_rejected { get_typora_current_uninstall_context $upgraded } 'Unable to translate|转换|轉換'
    write_fixture $upgraded_window $current
    [IO.File]::SetAttributes($upgraded_window, [IO.FileAttributes]::ReadOnly)
    try { assert_rejected { invoke_typora_current_uninstall (get_typora_current_uninstall_context $upgraded) $user_data } '只读' }
    finally { [IO.File]::SetAttributes($upgraded_window, [IO.FileAttributes]::Normal) }
    $mutex = new_typora_install_mutex $user_data
    $null = $mutex.WaitOne(0)
    try {
        $blocked = run_cmd ('-typora_root "' + $upgraded + '" -non_interactive')
        assert_equal $blocked.code 1 'Concurrent installer did not block uninstall'
        assert_equal ($blocked.output.Contains('Another Typora Code installation')) $true 'Missing lock reason'
    } finally { $mutex.ReleaseMutex(); $mutex.Dispose() }
    $before_settings = [IO.File]::ReadAllText($settings)
    $before_profile = [IO.File]::ReadAllText($profile)
    $env:TYPORA_TERMINAL_CACHE = Join-Path $test_root 'unused offline cache'
    $success = run_cmd ('-typora_root "' + $upgraded + '" -non_interactive')
    assert_equal $success.code 0 ('Current host detach failed: ' + $success.error)
    assert_equal ([Convert]::ToBase64String([IO.File]::ReadAllBytes($upgraded_window))) ([Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($native))) 'Host bytes outside entry changed'
    assert_equal ([IO.File]::ReadAllText($settings)) $before_settings 'Detach changed workspace settings'
    assert_equal ([IO.File]::ReadAllText($profile)) $before_profile 'Detach guessed legacy native preferences'
    assert_equal (Test-Path -LiteralPath $env:TYPORA_TERMINAL_CACHE) $false 'Detach unnecessarily downloaded Node'
    assert_equal ([IO.File]::ReadAllText($document, [Text.Encoding]::UTF8)) '# 中文文档保持原字节' 'Detach changed document'
    $again = run_cmd ('-typora_root "' + $upgraded + '" -non_interactive')
    assert_equal $again.code 0 'Repeated detach failed'
    assert_equal ($again.output.Contains('already detached')) $true 'Repeated detach was not idempotent'
    $receipts = @(Get-ChildItem -LiteralPath (Join-Path $user_data 'backups/typora_code_uninstall') -Filter uninstall.json -Recurse | ForEach-Object { [IO.File]::ReadAllText($_.FullName) | ConvertFrom-Json })
    assert_equal (@($receipts | Where-Object status -eq complete).Count) 1 'Completed detach receipt missing'
    assert_equal (@($receipts | Where-Object status -eq failed).Count) 1 'Rollback receipt missing'
    assert_equal (@(Get-ChildItem -LiteralPath (Join-Path $user_data 'logs/installation') -Filter 'uninstall-*.log').Count -gt 0) $true 'Uninstall logs missing'
    $passed = $true
    Write-Host "Windows uninstall: $script:checks assertions passed (isolated CMD and PowerShell restore)."
} finally {
    $env:APPDATA = $previous_appdata
    $env:TYPORA_CODE_LANGUAGE = $previous_language
    $env:TYPORA_TERMINAL_CACHE = $previous_cache
    & python -X utf8 $artifact_manager finish $artifact_root --pid $PID --status $(if($passed){'passed'}else{'failed'})
    if ($LASTEXITCODE -ne 0) { Write-Warning 'Test payload cleanup failed; see artifact marker.' }
}
