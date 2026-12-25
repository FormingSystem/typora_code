"""Host and sample prerequisites shared by native preparation and quality dispatch."""
import hashlib
import json
import os
import platform
import shutil
import sys
from pathlib import Path

REPOSITORY = Path(__file__).resolve().parents[2]
CACHED_HOST = REPOSITORY / '.cache/native_hosts/typora_1_14_10/{app}'
CACHED_SOURCE = {
    'Typora.exe': '3a1807daf4f0f9e8d1257fac5f61429e9535debf230ffece8b7d931749108a57',
    'resources/window.html': '8f2407fef3ce72ddf4f6f28a84a036c03bd3456154ed85b97f5e60a106c77c84',
}
HOSTS = {
    '1.14.18': ('8da24c608eaf1075e0a96cfa3393901d7206796ca4c5d9b67ae25551ec426ab4', {
        'git_interactions_native.js', 'reading_preview_media_native.js', 'explorer_drag_native.js',
        'search_preview_native.js', 'git_images_native.js', 'animated_images_native.js', 'media_window_focus_native.js',
        'window_restore_native.js', 'math_stability_native.js', 'selection_highlight_native.js', 'fence_response_native.js', 'sidebar_resize_native.js'}),
    '1.14.15': ('3fa8667e560dd55a6d98cf2991e3cb5a5137dfa78e99cd5366afe32d30848822', {
        'diagram_controls_native.js', 'git_images_native.js', 'explorer_stable_native.js',
        'image_layout_native.js', 'visual_code_native.js', 'github_reading_native.js', 'preview_find_native.js'}),
    '1.14.10': ('4dbee896f9d5a7f393c69611f57bd877a6b9da895f3884028215c2da7894fb53', None),
}
PLUGIN_ARCHIVES = {
    'community_copy_plugin': '41b52347fa526d23a5554813762309d368f440486c163c93885137229b44e704',
    'community_mapper_plugin': 'eb38a5f5a9e5388edcd06d86fecf1d7e22971b4403f16a0355500c27364ea756',
}
NIGHT_SHA256 = '8a88f1e138d30240234cdfd50fe7e7efc393dda4de4ff4284e6fa2aedb6b5f25'
EARLY_FIXTURES = {'window_zoom_native.js': 'window_zoom_setup.js',
                  'terminal_scrollbar_native.js': 'terminal_scrollbar_setup.js',
                  'terminal_scrollback_native.js': 'terminal_scrollback_setup.js',
                  'media_window_focus_native.js': 'media_window_native_probe.js',
                  'animated_images_native.js': 'media_window_native_probe.js',
                  'git_images_native.js': 'media_window_native_probe.js'}


def digest(file):
    checksum = hashlib.sha256()
    with file.open('rb') as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b''):
            checksum.update(chunk)
    return checksum.hexdigest()


def verify_host(root, fixture):
    accepted = [version for version, (_, fixtures) in HOSTS.items() if fixtures is None or fixture in fixtures]
    version = json.loads((root / 'resources/package.json').read_text(encoding='utf-8'))['version']
    if version not in accepted:
        raise ValueError(f'{fixture}: host {version}; admitted {", ".join(accepted)}')
    expected = HOSTS[version][0]
    if not (root / 'Typora.exe').is_file() or digest(root / 'resources/app.asar') != expected:
        raise ValueError(f'{fixture}: executable or app.asar mismatch for {version}')
    if root == CACHED_HOST:
        if version != '1.14.10' or any(digest(root / name) != sha for name, sha in CACHED_SOURCE.items()):
            raise ValueError(f'{fixture}: cached host differs from verified factory 1.14.10')
    html = (root / 'resources/window.html').read_text(encoding='utf-8')
    if any(marker in html for marker in ('__CASE_ROOT__', 'window_bounds_ready.json', '/checks.json', 'case_root_qa')):
        raise ValueError(f'{fixture}: {version} contains a previous native fixture')
    return version, expected


def original_night_root(host_root):
    configured = os.environ.get('TYPORA_ORIGINAL_NIGHT_ROOT')
    return Path(configured) if configured else host_root / 'resources/style/themes'


def check_samples(fixture, host_root):
    if fixture == 'terminal_scrollback_native.js':
        if platform.system() != 'Windows' or sys.getwindowsversion().build < 18309:
            raise ValueError('Windows ConPTY support is required')
        windows = Path(os.environ['SystemRoot'])
        if not (windows/'System32/WindowsPowerShell/v1.0/powershell.exe').is_file():
            raise ValueError('Windows PowerShell is required')
        git = shutil.which('git.exe')
        if not git or not any((root/'cmd/git.exe').is_file() and
                              any((root/relative).is_file() for relative in ('bin/bash.exe', 'usr/bin/bash.exe'))
                              for root in Path(git).parents):
            raise ValueError('Git for Windows and its Git Bash are required')
        release = json.loads((REPOSITORY/'enhancements/node_runtime.json').read_text(encoding='utf-8'))
        node = Path(os.environ['APPDATA'])/'Typora/linux_note_enhancements/terminal_runtime/node'/release['version']/'node.exe'
        if not node.is_file() or digest(node) not in {item['executable_sha256'] for item in release['archives'].values()}:
            raise ValueError('Verified private terminal Node runtime required')
    if fixture == 'terminal_scrollbar_native.js':
        if platform.system() != 'Windows' or sys.getwindowsversion().build != 19045:
            raise ValueError(f'Windows 10 22H2 (build 19045) required; observed {platform.platform()}')
    if fixture in ('mermaid_theme_native.js', 'code_editor_colors_native.js'):
        root = original_night_root(host_root)
        if not (root / 'night').is_dir() or digest(root / 'night.css') != NIGHT_SHA256:
            raise ValueError('TYPORA_ORIGINAL_NIGHT_ROOT: verified original Night theme required')
    if fixture == 'community_plugins_native.js':
        for name, expected in PLUGIN_ARCHIVES.items():
            if digest(REPOSITORY / '.cache' / name / 'plugin.zip') != expected:
                raise ValueError(f'Expected verified {name} plugin sample')
    if fixture == 'image_layout_native.js' and os.environ.get('TYPORA_IMAGE_SAMPLE'):
        with Path(os.environ['TYPORA_IMAGE_SAMPLE']).open('rb') as image:
            if image.read(8) != b'\x89PNG\r\n\x1a\n':
                raise ValueError('TYPORA_IMAGE_SAMPLE: expected PNG')


def select_host(fixture):
    roots = [os.environ.get('TYPORA_NATIVE_TEST_ROOT'), *os.environ.get('TYPORA_NATIVE_TEST_ROOTS', '').split(os.pathsep)]
    if CACHED_HOST.is_dir():
        roots.append(str(CACHED_HOST))
    reasons = []
    for value in dict.fromkeys(filter(None, roots)):
        try:
            root = Path(value).resolve(strict=True)
            if Path(value).absolute() == CACHED_HOST and root != CACHED_HOST:
                raise ValueError('Cached native host must be inside the repository cache')
            version, sha = verify_host(root, fixture)
            check_samples(fixture, root)
            host = {'root': str(root), 'version': version, 'asar_sha256': sha}
            if fixture in EARLY_FIXTURES:
                host['early_fixture'] = 'enhancements/fixtures/' + EARLY_FIXTURES[fixture]
            return host
        except (OSError, ValueError, KeyError) as error:
            reasons.append(str(error))
    return {'reason': ' | '.join(reasons) or 'Set TYPORA_NATIVE_TEST_ROOT or TYPORA_NATIVE_TEST_ROOTS'}


if __name__ == '__main__':
    print(json.dumps(select_host(sys.argv[1]), ensure_ascii=True))
