# Exclusive host copy + private desktop; no need to close or restart user window.
[CmdletBinding()]
param([string]$typora_root=$env:TYPORA_NATIVE_TEST_ROOT,
 [ValidateSet('stability_native.js','drag_windows_native.js','navigation_windows_native.js','preview_find_native.js','animated_images_native.js','git_images_native.js','diagram_controls_native.js','git_interactions_native.js','reading_preview_media_native.js','button_boundary_native.js','native_preferences_theme.js','reading_scroll_native.js','sidebar_resize_native.js','preview_resize_native.js','mermaid_theme_native.js','go_line_native.js','timeline_preview_native.js','search_preview_native.js','image_layout_native.js','rename_dismiss_native.js','code_preview_theme_native.js','explorer_stable_native.js','explorer_drag_native.js','window_startup_native.js','code_fold_state_native.js','split_markdown_native.js','code_edit_stability_native.js','language_plugins_native.js','visual_code_native.js','github_reading_native.js')][string]$fixture='stability_native.js', [switch]$enable_gpu)
$ErrorActionPreference='Stop'
if (!$typora_root) { throw 'Set TYPORA_NATIVE_TEST_ROOT to the verified original Typora 1.14.10 installation.' }
$case_root = & python -X utf8 (Join-Path $PSScriptRoot 'prepare_stability_native.py') $typora_root $fixture
if ($LASTEXITCODE -ne 0) { throw 'Native fixture preparation failed' }
$case_root = ($case_root | Select-Object -Last 1).Trim()
Write-Output ('Native evidence: ' + $case_root)
& (Join-Path $PSScriptRoot 'run_private_desktop.ps1') -case_root $case_root -enable_gpu:$enable_gpu -wait_ms $(if ($fixture -in @('drag_windows_native.js','navigation_windows_native.js','preview_find_native.js','animated_images_native.js','git_images_native.js','diagram_controls_native.js','git_interactions_native.js','reading_preview_media_native.js','reading_scroll_native.js','sidebar_resize_native.js','preview_resize_native.js','mermaid_theme_native.js','go_line_native.js','timeline_preview_native.js','search_preview_native.js','image_layout_native.js','rename_dismiss_native.js','code_preview_theme_native.js','explorer_stable_native.js','explorer_drag_native.js','window_startup_native.js','code_fold_state_native.js','split_markdown_native.js','code_edit_stability_native.js','language_plugins_native.js','visual_code_native.js','github_reading_native.js')) { 180000 } else { 60000 })
$checks_file=Join-Path $case_root 'checks.json'
if (!(Test-Path -LiteralPath $checks_file)) { throw ('Native fixture timed out: '+$case_root) }
$checks=[IO.File]::ReadAllText($checks_file,[Text.Encoding]::UTF8)|ConvertFrom-Json
if ($checks.status -ne 'PASS') { throw ($checks | ConvertTo-Json -Depth 12) }
$checks | ConvertTo-Json -Depth 12
