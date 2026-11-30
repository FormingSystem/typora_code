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
    # New host versions are admitted only for fixtures whose ports are checked.
    expected_asar = '4dbee896f9d5a7f393c69611f57bd877a6b9da895f3884028215c2da7894fb53'
    host_version = '1.14.10'
    source_asar = digest(asar)
    if fixture_path.name in ('git_interactions_native.js', 'reading_preview_media_native.js', 'explorer_drag_native.js', 'search_preview_native.js', 'git_images_native.js') and source_asar == '8da24c608eaf1075e0a96cfa3393901d7206796ca4c5d9b67ae25551ec426ab4':
        expected_asar = source_asar
        host_version = '1.14.18'
    elif fixture_path.name in ('diagram_controls_native.js', 'git_images_native.js', 'explorer_stable_native.js', 'image_layout_native.js', 'visual_code_native.js', 'github_reading_native.js', 'preview_find_native.js') and source_asar == '3fa8667e560dd55a6d98cf2991e3cb5a5137dfa78e99cd5366afe32d30848822':
        expected_asar = source_asar
        host_version = '1.14.15'
    assert json.loads((host_root / 'resources/package.json').read_text(encoding='utf-8'))['version'] == host_version
    assert source_asar == expected_asar, 'Native fixture requires a verified host version for its specific ports'
    assert (host_root / 'Typora.exe').is_file()
    shutil.copytree(host_root, host, ignore=shutil.ignore_patterns('cache', 'Cache'))
    if fixture_path.name in ('network_settings_native.js', 'web_preview_browser_native.js'):
        shutil.copytree(fixture_directory / 'network_tls', case / 'network_tls')
    if fixture_path.name == 'visual_code_native.js':
        shutil.copyfile(fixture_directory / 'visual_code_samples.json', case / 'visual_code_samples.json')
    workspace = case / 'workspace'
    workspace.mkdir()
    if fixture_path.name == 'image_layout_native.js' and os.environ.get('TYPORA_IMAGE_SAMPLE'):
        sample = Path(os.environ['TYPORA_IMAGE_SAMPLE']).resolve(strict=True)
        assert sample.read_bytes()[:8] == b'\x89PNG\r\n\x1a\n', 'Image sample must be a PNG'
        shutil.copyfile(sample, workspace / 'reported_sample.png')
    if fixture_path.name == 'animated_images_native.js':
        shutil.copyfile(fixture_directory / 'animated_image.json', case / 'animated_image.json')
    if fixture_path.name == 'community_plugins_native.js':
        plugin_archive = repository_root / '.cache/community_copy_plugin/plugin.zip'
        assert digest(plugin_archive) == '41b52347fa526d23a5554813762309d368f440486c163c93885137229b44e704', 'Prepare verified Codeblock Copy Button 1.2.0 archive'
        shutil.copyfile(plugin_archive, case / 'community_plugin.zip')
        mapper_archive = repository_root / '.cache/community_mapper_plugin/plugin.zip'
        assert digest(mapper_archive) == 'eb38a5f5a9e5388edcd06d86fecf1d7e22971b4403f16a0355500c27364ea756', 'Prepare verified Codeblock Highlight Mapper 1.2.1 archive'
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
    if fixture_path.name == 'mermaid_theme_native.js':
        original_night = Path(os.environ['TYPORA_ORIGINAL_NIGHT_ROOT'])
        assert digest(original_night / 'night.css') == '8a88f1e138d30240234cdfd50fe7e7efc393dda4de4ff4284e6fa2aedb6b5f25', 'Use verified pre-customization Night snapshot'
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
    (user_data / 'profile.data').write_text(json.dumps({'framelessWindow': True, 'enableAutoSave': False}).encode('utf-8').hex(), encoding='ascii')
    fixture = fixture_path.read_text(encoding='utf-8').replace('__CASE_ROOT__', json.dumps(case.as_posix()))
    runner = '(()=>{const poll=setInterval(async()=>{const core=window[Symbol.for("typora-code:workspace")];if(!core?.app?.[Symbol.for("linux-note.workspace-files@v1")]?.host||!core.app.workspace.activeLeaf)return;clearInterval(poll);await (0,eval)(' + json.dumps(fixture) + ')},100)})();'
    html = (host / 'resources/window.html').read_text(encoding='utf-8')
    html = re.sub(r'<!-- typora-code:begin -->.*?<!-- typora-code:end -->', '', html, flags=re.S)
    head = (repository_root / 'enhancements/runtime_head.html').read_text(encoding='utf-8')
    early_digest = None
    if len(sys.argv) > 3:
        early_path = (fixture_directory / sys.argv[3]).resolve(strict=True)
        assert early_path.parent == fixture_directory and early_path.suffix == '.js'
        subprocess.run(['node', '--check', str(early_path)], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        early_digest = digest(early_path)
        head = '<script>' + early_path.read_text(encoding='utf-8') + '</script>' + head
    html = html.replace('</head>', head + '<script>window.addEventListener("DOMContentLoaded",()=>{' + runner + '});</script></head>')
    (host / 'resources/window.html').write_text(html, encoding='utf-8')
    assert digest(asar) == expected_asar == digest(host / 'resources/app.asar')
    (case / 'setup.json').write_text(json.dumps({'host_version': host_version, 'asar_sha256': expected_asar, 'asset_manifest_sha256': digest(release / 'SHA256SUMS'), 'terminal_manifest_sha256': digest(terminal_release / 'SHA256SUMS'), 'fixture_sha256': digest(fixture_path), 'early_fixture_sha256': early_digest, 'front_sha256': digest(workspace / 'front.md')}, indent=2), encoding='utf-8')
    print(case)
except BaseException:
    finish(case, 'prepare_failed', os.getppid())
    raise
