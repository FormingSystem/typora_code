"Prepare independent host, configuration, and documentation; do not modify the original installation, do not rely on historical cache."
from pathlib import Path
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from manage_test_artifacts import create, finish
from native_host_prerequisites import EARLY_FIXTURES, verify_host, check_samples, original_night_root
import zipfile

repository_root = Path(__file__).resolve().parents[2]
fixture_directory = repository_root / 'enhancements/fixtures'
fixture_path = (fixture_directory / (sys.argv[2] if len(sys.argv) > 2 else 'stability_native.js')).resolve(strict=True)
assert fixture_path.parent == fixture_directory and fixture_path.suffix == '.js', 'Use a checked-in native fixture'
# Before native injection, validate the syntax to avoid silent non-execution followed by waiting for the full timeout.
subprocess.run(['node', '--check', str(fixture_path)], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
host_root = Path(sys.argv[1]).resolve(strict=True)
release = repository_root / 'enhancements/dist'
case = create('native', os.getppid())
try:
    host = case / 'host'
    digest = lambda file: hashlib.sha256(file.read_bytes()).hexdigest()
    asar = host_root / 'resources/app.asar'
    host_version, expected_asar = verify_host(host_root, fixture_path.name)
    check_samples(fixture_path.name, host_root)
    shutil.copytree(host_root, host, ignore=shutil.ignore_patterns('cache', 'Cache'))
    if fixture_path.name in ('network_settings_native.js', 'web_preview_browser_native.js'):
        shutil.copytree(fixture_directory / 'network_tls', case / 'network_tls')
    if fixture_path.name == 'visual_code_native.js':
        shutil.copyfile(fixture_directory / 'visual_code_samples.json', case / 'visual_code_samples.json')
    workspace = case / 'workspace'
    workspace.mkdir()
    if fixture_path.name == 'image_layout_native.js' and os.environ.get('TYPORA_IMAGE_SAMPLE'):
        sample = Path(os.environ['TYPORA_IMAGE_SAMPLE']).resolve(strict=True)
        shutil.copyfile(sample, workspace / 'reported_sample.png')
    if fixture_path.name == 'math_stability_native.js' and os.environ.get('TYPORA_MATH_SAMPLES'):
        samples = Path(os.environ['TYPORA_MATH_SAMPLES']).resolve(strict=True)
        for sample in sorted(samples.glob('*.md')):
            if sample.is_file() and not sample.is_symlink():
                shutil.copyfile(sample, workspace / ('sample-' + sample.name))
    if fixture_path.name == 'animated_images_native.js':
        shutil.copyfile(fixture_directory / 'animated_image.json', case / 'animated_image.json')
    if fixture_path.name == 'community_plugins_native.js':
        plugin_archive = repository_root / '.cache/community_copy_plugin/plugin.zip'
        shutil.copyfile(plugin_archive, case / 'community_plugin.zip')
        mapper_archive = repository_root / '.cache/community_mapper_plugin/plugin.zip'
        shutil.copyfile(mapper_archive, case / 'community_mapper_plugin.zip')
        with zipfile.ZipFile(case / 'community_api_plugin.zip', 'w') as archive:
            archive.writestr('manifest.json', json.dumps({'id':'fixture.public-api','name':'公共API测试','description':'设置与生命周期验收','author':'TyporaCode','repo':'fixture/public-api','version':'1.0.0','minCoreVersion':'2.0.0','minAppVersion':'1.0.0','platforms':['win32']}, ensure_ascii=False))
            archive.write(fixture_directory / 'community_api_plugin.js', 'main.js')
    (workspace / 'front.md').write_text('# 原生稳定性验收\n\n原文必须保持。\n', encoding='utf-8')
    if fixture_path.name == 'shell_open_native.js':
        (workspace / 'context code.cpp').write_text('int sample() { return 1; }\n', encoding='utf-8')
    if fixture_path.name == 'session_restart_native.js':
        corpus = case / 'corpus'
        corpus.mkdir()
        sources = [repository_root / 'README.md', repository_root / 'enhancements/README.md']
        sources += sorted((repository_root / 'docs').glob('*.md'), key=lambda file: file.stat().st_size, reverse=True)[:28]
        for index, source in enumerate(sources):
            shutil.copyfile(source, corpus / f'{index}.md')
        (case / 'corpus.json').write_text(json.dumps([{'source': source.relative_to(repository_root).as_posix(), 'sha256': digest(source), 'bytes': source.stat().st_size} for source in sources], ensure_ascii=False, indent=2), encoding='utf-8')
    # Avoid the host discovering the development repository; all Git states only come from this exclusive repository.
    git = ['git', '-C', str(workspace), '-c', 'user.name=Native QA', '-c', 'user.email=native@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=.git/unused_hooks', '-c', 'core.autocrlf=false']
    for arguments in [['init', '-b', 'main'], ['add', '--', 'front.md'], ['commit', '-m', 'test: isolated native fixture'], ['branch', 'topic/native'], ['tag', '-a', 'release/native', '-m', 'Native annotated tag']]:
        subprocess.run(git + arguments, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if fixture_path.name in ('git_responsiveness_native.js', 'git_scale_native.js'):
        large = workspace / 'large'
        large.mkdir()
        for index in range(100000 if fixture_path.name == 'git_scale_native.js' else 10000):
            (large / f'file-{index:05d}.md').write_text('test\n', encoding='utf-8')
    user_data = case / 'user_data'
    user_data.mkdir()
    (user_data / 'themes').mkdir()
    if fixture_path.name == 'menu_slots_native.js':
        # A settled stock profile already has the bundled themes that populate the theme menu.
        shutil.copytree(host_root / 'resources/style/themes', user_data / 'themes', dirs_exist_ok=True)
    if fixture_path.name in ('mermaid_theme_native.js', 'code_editor_colors_native.js'):
        original_night = original_night_root(host_root)
        shutil.copyfile(original_night / 'night.css', user_data / 'themes/night.css')
        shutil.copytree(original_night / 'night', user_data / 'themes/night')

    for theme_name in json.loads((repository_root / 'enhancements/theme_catalog.json').read_text(encoding='utf-8'))['files']:
        (user_data / 'themes' / theme_name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(repository_root / theme_name, user_data / 'themes' / theme_name)
    for line in (release / 'SHA256SUMS').read_text(encoding='utf-8-sig').splitlines():
        if not line.strip():
            continue
        expected, name = line.split(None, 1)
        relative = Path(name.strip())
        assert not relative.is_absolute() and '..' not in relative.parts
        source = release / relative
        assert digest(source) == expected, f'Invalid candidate asset: {relative}'
        target = user_data / 'typora_code' / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    if fixture_path.name == 'onboarding_native.js':
        import uuid
        info = json.loads((release / 'assets/update/release.json').read_text(encoding='utf-8'))
        (user_data / 'typora_code/installation.json').write_text(json.dumps({'schema': 1, 'install_id': uuid.uuid4().hex, 'sequence': info['releases'][0]['sequence']}), encoding='utf-8')
    # Only copy during runtime; the installer is responsible for private Node which do not borrow system PATH.
    runtime = Path(os.environ['APPDATA']) / 'Typora/linux_note_enhancements/terminal_runtime'
    if runtime.is_dir():
        shutil.copytree(runtime, user_data / 'linux_note_enhancements/terminal_runtime')
    # The backend of Shell must come from this candidate, cannot allow new scripts to pair with this machine's old ConPTY.
    terminal_release = release / 'terminal_runtime'
    for line in (terminal_release / 'SHA256SUMS').read_text(encoding='utf-8-sig').splitlines():
        if not line.strip():
            continue
        expected, name = line.split(None, 1)
        relative = Path(name.strip())
        assert not relative.is_absolute() and '..' not in relative.parts
        source = terminal_release / relative
        assert digest(source) == expected, f'Invalid terminal candidate asset: {relative}'
        target = user_data / 'linux_note_enhancements/terminal_runtime' / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)
    # The factory updater can take focus from the private desktop during trusted input.
    profile = {'framelessWindow': True, 'enableAutoSave': False, 'enableAutoUpdate': False}
    if fixture_path.name in ('image_layout_native.js', 'go_line_native.js', 'code_edit_stability_native.js',
                             'document_browse_native.js', 'menu_slots_native.js', 'code_shrink_native.js',
                             'quick_open_glob_native.js', 'terminal_scrollback_native.js',
                             'session_restart_native.js', 'appearance_restore_native.js', 'window_zoom_native.js',
                             'native_shortcuts_priority.js', 'navigation_history_native.js', 'navigation_links_native.js',
                           'rename_dismiss_native.js', 'language_plugins_native.js', 'git_interactions_native.js',
                           'window_restore_native.js', 'dismissal_native.js', 'code_editor_colors_native.js',
                           'code_analysis_native.js', 'math_stability_native.js', 'selection_highlight_native.js', 'fence_response_native.js', 'sidebar_resize_native.js'):
        # These interactions also need a document window without the first-launch dialog.
        profile.update(version=host_version, didShowWelcomePanel2=True)
    if fixture_path.name in ('math_stability_native.js', 'fence_response_native.js'):
        profile.update(noHintForUnibody=True, enable_inline_math=True, theme='vscode_2026_default_light.css')
    (user_data / 'profile.data').write_text(json.dumps(profile).encode('utf-8').hex(), encoding='ascii')
    fixture = fixture_path.read_text(encoding='utf-8').replace('__CASE_ROOT__', json.dumps(case.as_posix()))
    runner = '(()=>{const poll=setInterval(async()=>{const core=window[Symbol.for("typora-code:workspace")];if(!core?.app?.[Symbol.for("linux-note.workspace-files@v1")]?.host||!core.app.workspace.activeLeaf)return;clearInterval(poll);await (0,eval)(' + json.dumps(fixture) + ')},100)})();'
    html = (host / 'resources/window.html').read_text(encoding='utf-8')
    html = re.sub(r'<!-- typora-code:begin -->.*?<!-- typora-code:end -->', '', html, flags=re.S)
    head = (repository_root / 'enhancements/runtime_head.html').read_text(encoding='utf-8')
    early_digest = None
    required_early = EARLY_FIXTURES.get(fixture_path.name)
    early_name = sys.argv[3] if len(sys.argv) > 3 else required_early
    if early_name:
        if required_early and early_name != required_early:
            raise ValueError(f'{fixture_path.name} requires {required_early}')
        early_path = (fixture_directory / early_name).resolve(strict=True)
        assert early_path.parent == fixture_directory and early_path.suffix == '.js'
        subprocess.run(['node', '--check', str(early_path)], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        early_digest = digest(early_path)
        early_source = early_path.read_text(encoding='utf-8').replace('__CASE_ROOT__', json.dumps(case.as_posix()))
        head = '<script>' + early_source + '</script>' + head
    html = html.replace('</head>', head + '<script>window.addEventListener("DOMContentLoaded",()=>{' + runner + '});</script></head>')
    (host / 'resources/window.html').write_text(html, encoding='utf-8')
    assert digest(asar) == expected_asar == digest(host / 'resources/app.asar')
    (case / 'setup.json').write_text(json.dumps({'host_version': host_version, 'asar_sha256': expected_asar, 'asset_manifest_sha256': digest(release / 'SHA256SUMS'), 'terminal_manifest_sha256': digest(terminal_release / 'SHA256SUMS'), 'fixture_sha256': digest(fixture_path), 'early_fixture_sha256': early_digest, 'front_sha256': digest(workspace / 'front.md')}, indent=2), encoding='utf-8')
    print(case)
except BaseException:
    finish(case, 'prepare_failed', os.getppid())
    raise
