---

Directory links list the direct children of the current directory in the preview, files are clickable to read-only preview, subdirectories are clickable to continue browsing; the "Return to Directory" restores the list position and focus, "Open Source File" points to the current preview file. The directory and file share the same Alt history for this preview session, see [R069.7 Design](../docs/link_preview.en.md#section_1e177b067142).

id: tools.typora.enhancements
title: "Typora workspace, reading navigation and code enhancement"
kind: reference
status: evolving
domains:
  - tools
---

[Chinese](README.md)

<a id="section_e7ab1e74baa4"></a>
# Chapter 1\_Typora\_workspace, reading navigation and code enhancement

<a id="sidebar-preview"></a>

**Preview Match in Sidebar**

Press `Ctrl+Shift+F` and search for `HIGH_WATER`. Right-click a match under `rules.md` and choose **Preview Match in Sidebar**. The lower left pane shows the table and code around the match while the tide chart stays in the main editor. Drag the upper right corner of the preview to adjust its width and height together.

[![The light workbench shows HIGH_WATER highlighted in a preview below the search results, with the original tide chart still visible on the right](../assets/images/workbench/en/sidebar.png)](../assets/images/workbench/en/sidebar.png)

[Watch the split view, search and Git demos](../README.md#workbench-demos)

2026.11.03.2 update: static diagrams and images retain natural size by default, shrink proportionally when wider than the text column, and show their full height. Use the existing enlarged viewer for detail. Prefer separate SVG assets with relative image references for portable sharing. Fence editing reuses native models and shared geometry invalidation instead of refreshing on every click. See [usage and limits](../docs/visual_code_blocks.en.md).

2026.11.02.1: Visual fences reuse bundled local engines across native and shared readers for SVG, HTML, DOT, WaveDrom, Vega/Vega-Lite, ECharts, PlantUML, math, and traditional diagrams. Explicit HTML/JS and React JSX/TSX run on click. See the [usage guide](../docs/visual_code_blocks.en.md) for examples, source/enlargement/per-diagram SVG export and whole-document export limits, and [R087 design](../docs/reading_code_blocks.en.md#visual-code-blocks) for ownership/lifecycle. `build_visual_assets.mjs` creates separate assets; `dist/assets/visual/libraries.json` records versions/licenses and `dist/licenses/visual/` preserves notices. No runtime CDN fetch is needed; native Mermaid/flow/sequence retain their host owner.

2026.09.27.20: Support Ctrl+left click/F12 to go to definition, and look for declaration if no definition is found; right-click can go to declaration, implementation, and find references, multiple targets are located through the selector. Current memory diagnostics and symbol/semantic sharing LSP, C/C++ engineering background indexing can be turned on/off in the original language service configuration. Continue to support system environment detection, manual path, Python venv and Rust; the entry is settings → language service → select language service and environment, see [Operations and Test Scope](../docs/code_analysis_colors.en.md).

2026.09.23.17: The remote selector and resource manager share the expandable file tree; the path input and breadcrumbs are combined into a single line address bar, long paths are horizontally browsed, Ctrl+L edits the full path. Remote selection status, SSH identity, and parent/refresh icons are persistent; the preview adds an independent forward and backward jump icon. See [R070.8 Design](../docs/remote_ssh.en.md#section_2c24b467a014) and [R069.9 Design](../docs/link_preview.en.md#section_415fbbb4f85a).

2026.09.23.15: Update each stage to display the current running version, clearly prompt to restart after installation version difference or same version update; network failure does not affect viewing the running version. See [R047.5 Design](../docs/workspace_update.en.md#section_2987a754c138).

2026.09.23.14: Long Markdown scrolling reuses block geometry and title tree, preview scrolling and document content calculation are isolated; theme extraction caches according to style changes, reducing repeated refreshes of multiple background previews, preserving zoom and navigation position. See [R071.3 Design and Measurement](../docs/workspace_responsiveness.en.md#section_493e8bf472b2).

2026.09.23.13: Fix Shadow DOM preview scroll wheel being captured by the main window zoom, link compatibility with single click/Ctrl+left click/right click jump and retain text drag selection; web page loading and exit are managed by the associated preview, browser startup failure is reported within the preview. See [R069.8 Design](../docs/link_preview.en.md#section_030adb8bec54).

2026.09.23.12: Fix the issue of Markdown rendering comparison missing the right red/green overview; clicking markers, dragging viewport, and keyboard positioning jointly control the current preview, scrolling/zooming/refreshing synchronize positions, source code still uses the original overview. See [R034.2 Design](../docs/git_markdown_diff.en.md#section_73fac1c9acb9).

2026.09.23.11: Markdown's Git dual version comparison defaults to side-by-side rendering, change blocks are left red and right green and aligned for scrolling; top bar icons switch source code, difference settings are uniformly saved as preferences. History view is read-only, selected staging/undo remains in source code operation. Images, block-level coloring, and capacity boundaries see [R034.1 Design](../docs/git_markdown_diff.en.md).

2026.09.23.10：Native Git through streaming commands, single file state snapshot, and visible line presentation processes multiple files; 5-minute read / 30-minute write budget, local waiting and cancellation, failure reasons, and existing Git discoveries share the execution layer. Ten thousand real files and batch path validation, capacity and platform boundaries see [R071.2 design](../docs/workspace_responsiveness.en.md#section_0cbebf4dc5d6).

Link preview supports Markdown link navigation within the current preview; Alt + left/right restores the target and reading position of the current selection. New selection, different preview and document content have historical isolation; the ratio control is located in the same toolbar. Read failure retains existing content and retry entry. See [R069.6 design](../docs/link_preview.en.md#section_2d77aa7eddff).

The color of the workbench function area is uniformly managed by the shared theme service; the sidebar/tool layer, content layer, floating layer, and operation status map to fixed VS Code Modern semantic colors; the document and third-party settings remain independent. The terminal follows the theme API; switching does not rebuild the session or panel, see [color design](../docs/workspace_colors.en.md).

Ctrl + scroll wheel adjusts the current window font size of the editor or terminal in the pointer area; the editing area includes the document, white space, code fence, and source code; Ctrl + /- zooms the interface and compensates for the content font size, maintaining the reading character, source code line, and terminal history position. New views inherit their respective session font size; exiting and reopening retains fonts, window zoom and terminal panel visibility and geometry; Settings → Appearance provides Restore appearance defaults; media, Mermaid, and floating preview retain independent gestures; the status bar 100% entry is persistent. See [R014.3 design](../docs/workspace_zoom.en.md#appearance-persistence).

The unified setting 'Typora Preferences' and 'Community Plugin Settings' are directly displayed on the right side of the original page, retaining their respective fields and save mechanisms; the window's maximize and close are uniformly managed. See [R072.3 design](../docs/workspace_settings.en.md#section_1f6d46779299).

Link preview can be closed from the top right; drag the top, right, and top right to adjust the height and width; after collapsing the function sidebar, only the independent preview is retained, and it will not force the sidebar to expand. Searching selected text opens the Search sidebar. The optional sidebar preview can be resized from its edge or corner. See [R069.2 design](../docs/link_preview.en.md#section_a93a0d7663e0).

2026.09.22.13：Markdown fence provides a one-click copy in the top right, covering pure text, short code, folded long block, and unsaved modifications; read-only Markdown preview shares the same entry. Success/failure feedback does not occupy the document height; see [code block design](../docs/reading_code_blocks.en.md#section_400917167991).

User entry see [Typora Installation and Reading Workspace](../README.md#install-on-windows); native preference settings see [Configuration Screenshot](../typora_configuration_preview.en.md#section_b0043d896b36). This page focuses on the extension capabilities, build, and dependency maintenance.

Workbench layout, interaction methods, and some functional design references and imitate VS Code, sources and adoption scope see [Interface baseline](../docs/vscode_design_baseline.en.md). Original code of this project adopts [GPL-2.0-only](../LICENSE), original attribution, secondary development, contribution and third-party boundaries see [Copyright, Open Source and Contribution Declaration](../COPYRIGHT.en.md). Third-party dependencies continue to apply their own licenses.

Unified settings use registry description fields and scopes, no second business status; from the gear 'Settings...' or Ctrl+, enter the maximized unique settings floating layer and nine types of own configurations, native preferences and plugin settings retain actual owners. SSH directory is rotated according to settings, Git and file protocols are independently scheduled. See [Settings Design](../docs/workspace_settings.en.md).

The SSH entry of 2026.09.22.14 uses system OpenSSH and remote Python3; after opening the remote folder, the main resource tree, file menu, search, SCM/Graph and default terminal share remote identity. Source code reuses Monaco, Markdown is rendered in native editor in real time, images are read on demand, links and navigation continue to use common file services. Save first writes to remote, conflicts or disconnections retain drafts; Windows can choose DPAPI encryption password memory, terminal still authenticates independently. Split/Restart retains session identity, this historical version's independent local shell was replaced by R070.7 unified directory switching; real-time external document refresh, complete session recovery and other restrictions see [Remote Design](../docs/remote_ssh.en.md#section_206527ffe960).

Community extensions are managed from the left 'Extensions' (Ctrl+Shift+X) sidebar, configuration is entered from the unified settings page's 'Community Plugin Settings' or plugin row 'Settings', supports typora-community-plugin v2 plugin's real community market/local ZIP installation, start/stop, settings, update and uninstall; empty installation automatically loads market, supports author filtering, source and system compatibility prompts, settings still registered and persisted by the plugin itself; new installation defaults to disable, confirm trust before enabling. Reuse current core and UI, compatibility scope see [Community Plugin Access](../docs/community_plugins.en.md).

This extension supplements the following capabilities that cannot be borne by the theme CSS:

- Use a persistent workspace core composed of fixed MIT upstream code: within the same desktop window, use multiple document tabs, [Tab right-click menu](../docs/editor_tab_menu.en.md) supports batch closing, preview, fixing, path and location, four-direction split view, adjacent group movement and moving/copying to new window;
- Tabs below [Breadcrumbs navigation](../docs/editor_header.en.md#section_c426996c1d1c) display directories, files and current title/function; clicking opens a filterable hierarchical list, select and locate, then continue editing. `Ctrl+Shift+.` focuses and opens, `Ctrl+Shift+;` focuses, `Esc` cancels and restores original focus; view menu or navigation right-click can switch and configure user/workspace coverage;
- Native Markdown right-click menu supports [Font color](../docs/markdown_text_color.en.md): common colors, custom colors, restore default, light/dark theme adaptation as well as native undo and save;
- File tree displays all files and hidden projects, directories are expanded as needed; Markdown maintains native rendering, ordinary source code is edited in Monaco to fill the editing group, supports save and encoding, line format settings;
- C/C++ files and header files use native clangd to identify code outline, click symbols to locate; JavaScript, TypeScript, Python, CMake, YAML use offline syntax with the package, Markdown displays title directory;
- Search results show each file’s path and highlight matching text. Hover over a match for its line and column. Searches can be limited to Git changes, and replacements show a diff for confirmation.
- Typing a query and Ctrl/Cmd-clicking selected text use the same Search sidebar. Click a match to preview its range in the active editor group. Double-click or press Enter to keep the file open. Right-click and choose **Preview Match in Sidebar** to read it below the results.
- Keep the seven types of menus of Typora native in the top bar, and add a terminal entry before help; renderer calls verified host functions and shared terminal commands, view checks actual status; central provides back, forward, and file search;
- Use Ctrl+=/Ctrl+- to zoom the current window; when the scale is not default, the bottom bar displays [zoom icon](../docs/workspace_zoom.en.md#section_a3a7e58c7811), click or hover to zoom in, zoom out, reset, and enter native 'Appearance → Zoom' settings;
- Use `Alt + ←` / `Alt + →` or top bar back/forward after the arrow, through the same [navigation history](../docs/navigation_history.en.md) record internal/file links start and end points, source code location, and editing group, restore cursor, selection, and scroll position; ordinary source code adjacent movement merge, clear jump retains position;
- Links with titles locate the cursor, document, and directory in the target bar, source bar retains reading position; after closing tags or windows, re-open files to continue last reading;
- Hover links for 1 second to display readable targets and original links and support copy; bottom bar restores single-side 0%~24% document margin control, adjust while keeping reading paragraph;
- Copy relative path and absolute path in the right-click menu of tags and file tree in the sidebar, and provide VS Code-style copy path shortcut;
- In the original main sidebar use Chinese source code management, in the original editing tag view Git Graph, file history, and Monaco difference switching with editing group width;
- Configure Git right-click menu by object, drag panel divider; open integrated terminal from repository root directory, first display panel, then detect and start Shell, use shared progress and stage text during waiting process, support multiple sessions, split view, and administrator entry;
- Use VS Code TextMate grammars and Oniguruma for shared C/C++, C#, Java, JS/TS, HTML, CSS, Bash, Makefile and CMake colors across editors, fences and previews. The four owned themes are `VSCODE_Default_Light/Dark` (Modern) and `VSCODE_2026_Default_Light/Dark`, using their respective pinned VS Code 1.140.0 palettes while preserving colored Markdown headings;
- For ordinary code blocks exceeding responsive reading height, default limit height, provide `Expand All Code` / `Collapse Code` switch; document or code block focus can directly click, button focus supports Enter / space, print automatically fully expand and do not modify Markdown;
- Images and Mermaid share the same floating full-screen button in the upper right outside; buttons display covering in the document outside, do not insert tool lines or push the document, follow the original image scrolling and de-duplicate by source;
- Add an independent full-screen viewer for Typora rendered Mermaid SVG, default keep `100%`, support button zoom, `Ctrl + mouse wheel` pointer center zoom, left-click drag, adapt width, adapt screen, restore `100%` and `Esc` exit.

Extensions do not write private rules based on `int`, `struct`, or Linux API names. VS Code grammar is responsible for generating `entity.name.function.c`, `entity.name.type.c`, `variable.*`, etc., syntax scopes, and styling only maps scope colors. TextMate is syntax-level parsing, not a compiler or language server; it does not read project header files, macro expansion results, or compilation databases, so it does not claim to provide complete semantic analysis for the VS Code C/C++ extension.

The `#define` in multi-line `meta.preprocessor` represents the context of the entire macro body, and it cannot be used to color all the content blue. Preprocessor directives and macro definition names use preprocessor colors, while `do` / `while`, `unsigned long`, function calls, comments, strings, and operators are still colored according to their respective syntax roles.

The current resource manager includes open editors, directory trees, and timelines; closing the last file enters the real empty editing area. Workspace switching and file recovery are managed by [Common Session Service](../docs/workspace_switch.en.md). Submit floating layers use [Secure Markdown Rendering](../docs/workspace_interaction.en.md#section_8602a2df63fa).

The first display is controlled by the readiness state of the static head. If it fails or times out, it reverts to native operations; syntax initialization does not block interface mounting. Function area switching only transfers sidebar content, and repeated display does not require re-mounting. Development verification simultaneously checks intermediate frames, lifecycles, and long tasks. The entry is seen in [Startup Stability](../docs/startup_stability.en.md), and it cannot be judged solely based on the final screenshot.

<a id="section_4024157827a1"></a>
## 1.1_Standard User One-Click Configuration

Run `install_windows.cmd` (Windows) or `bash ./install.sh` (Linux / MSYS2 UCRT64). When the enhanced version is uninstalled, save the document and exit Typora, double-click `uninstall_windows.cmd`, automatically find compatible installation backup before the installation; if there is no compatible backup, backup and revert the current loading entry, retain the host and personal data, support `-check_only` pre-check and uninstall log. Version rollback uses `restore_windows.ps1`. Complete download installation, environment, offline cache, upgrade, uninstallation and recovery are all seen in [Installation and Recovery Guide](../docs/installation.en.md). Standard users use the pre-built files with the package; developers' build steps are seen in the next section.

<a id="section_3a010e92a2c3"></a>
## 1.2\_Developer Build

Enter the root directory of the Typora Code repository `enhancements` and then execute:

```powershell
cd enhancements
npm ci
npm run build
npm run check
npm run check:ui
```

`vendor/vscode_cpp/` Save C/C++ grammar，`vendor/gemoji/` Save emoji data and license，`vendor/workspace_core/` Save fixed `2.10.15` upstream source code trimming the persistent core，see [SOURCE.json](vendor/workspace_core/SOURCE.json) and [LICENSE.md](vendor/workspace_core/LICENSE.md). `scripts/build_workspace_core.mjs` Output core script、CSS and three language packs；total build output includes the rest static styles and workbench scripts。`npm run check` Verify release summary、deployment entry、core build closure、feature tags、syntax and status logic。

Requirements, use case classification, pressure levels, and current evidence are unified in [Stability Test Architecture](../docs/stability_testing.en.md). Use `npm run test:quality -- --list` to view all suites associated with requirements; the handling rules for native isolation acceptance and environments without ownership are also in this document.

`npm run check:ui` uses precisely locked Electron `43.2.0`, running hidden window regression tests in sequence without starting real Typora. Each test runs in an independent Electron process, and fixtures using files or user data use isolated temporary directories, reporting individual execution times and failures at the end. `npm run check:all` executes platform neutrality checks and hidden UI checks in sequence. Use `npm run check:ui -- --list` to view fixed suites, or list one or more test files after `--` for focused validation. The runner checks whether all `test_*.cjs` are explicitly included or excluded, and new tests are not silently overlooked. `test_terminal_interaction.cjs` reads the terminal run files in `TYPORA_TEST_USER_DATA` and starts a real Shell, so it does not belong to this group of isolated tests and is still executed separately under the terminal chapter.

The flat layout and feature scope use `59412a2` as a reference while retaining verified stability fixes; this is not a repository-wide rollback. VS Code `1.136.2` and theme evidence support specifically requested fixes and do not authorize further workbench expansion or restoration of the Modern layout. Under the latest request of 2026-09-10, Explorer files and actual file tabs use the bundled original Seti `10.0.0` glyphs and colors; folders retain only expansion arrows. The independent outline retains its native `fa-list` icon and original node, while SCM and Graph icons follow their own semantics. This adjustment covers icons only and does not restore Open Editors, the bottom Panel, or preview-tab behavior. Normal installation does not read a local VS Code installation. See [Design baseline](../docs/vscode_design_baseline.en.md) and [Icon mapping](../docs/icon_mapping.en.md).

Jump to document content preview directly depends on a fixed version of Marked `14.0.0` (MIT) and DOMPurify `3.4.14` (Apache-2.0 or MPL-2.0); the versions of the list, lock files, and build are consistent, and the named dependency of Monaco also uses the locked version. The build retains the complete license at the beginning of the bundle, and ordinary installation does not download these two packages again.

Link selection and right-click are handled by `workspace_link_selection.ts` to access an independent lower-left preview and existing editing group; search is not required. Both directions reuse `workspace_link_preview.ts`, the target is parsed by `workspace_link_target.ts`, and the web uses isolated iframe. The preview uses the current theme, and opening the source file/refresh uses a shortcut icon. The tab only displays the target name. Editor settings can disable automatic link preview, but search result preview is unaffected; local targets can enter the regular editor via "Open Source File". Detailed interactions and boundaries are seen in [Link Preview](../docs/link_preview.en.md).

`workspace_selection_search.ts` sends selected text to `workspace_search.ts`. The results list verifies the match and delegates editor previews, persistent tabs and unsaved drafts to the shared file service. `workspace_markdown_location.ts` maps ranges into the native Markdown editor. The optional sidebar preview uses `workspace_lookup_preview.ts` and has its own scrolling, zoom and divider. See [Search result navigation](../docs/search_performance.en.md#search-match-editor-preview).

`workspace_markdown_preview_render.ts` responsible for highlighting and isolating the fence for Mermaid preview; charts are loaded from the `lib.asar/diagram/mermaid.min.js` installed in the current Typora to an independent iframe, without calling the central document shared Mermaid instance, and without requiring an internet download of the chart library. The accompanying library for Windows Typora `1.14.9` has been verified as Mermaid `11.13.0`. `workspace_editor_status.ts` will attach the state controls of active source code or diff editor to the only global status bar, updating the ownership after switching tabs, grouping, or differing left and right sides.

Git Graph development requires PATH with Git and `ssh-keygen`, for temporary repositories and temporary key signature verification. Testing does not use user keys and remote accounts; regular extensions installation does not require these development testing dependencies.

Interactive regression is called by `npm run check:ui` to invoke its own Electron executable and removes `ELECTRON_RUN_AS_NODE` from the child process environment. Among them, `scripts/test_interaction.cjs` loads simulated host fixtures and production bundle in a hidden Chromium window, sends real mouse and keyboard input, checks first expand/collapse, button rebuild, Enter / Space, idle DOM, macro body color, and Alt direction key navigation. Cross-folder fixtures include delayed anchor steps in a persistent workspace, and going back once must return to the source document. Hidden window fixtures do not replace Typora real window acceptance.

After Windows installation of the current bundle, it can be run from this directory using `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\test_reading_native.ps1`. The script discovers Typora through the shared environment helper, generates temporary Markdown, verifies the Chinese title link, target cursor, table of contents, source paragraph, and offset within the panel, Alt forward and backward navigation, closing tab re-open and new window continuation reading; compares the source file summary, confirms that the document content has not been rewritten. The test entry only applies to two temporary documents, and after completion, it closes its own test window and removes the entry, without exiting other windows. The result JSON is retained in the script's output temporary directory.

The same command adds `-suite paths` verification of the copy path: right-click menu of tags, file tree menu events, keyboard shortcuts, non-active tags and active preview panel targets, as well as cursor and reading position preservation. The set uses a clipboard bridge to verify copied text, without overwriting the system clipboard. `npm run check` also covers Windows, UNC, and Linux paths, root directory boundaries, Chinese and space, unsaved documents.

Add `-suite git` verification for Git Graph: script generates a temporary Git repository, checks commit graph, split view, branch filtering, merge parent commits, Chinese diffs, search, non-zero reading position, menu preview and execution, acceptance records, Ctrl comparison and embedded details in real Typora. Read-only stage compares document content with index bytes; write stage only operates on the repository created by the script. `npm run check` Also covers the history reading, stash, remote synchronization, commit and conflict processes of real Git. `scripts/test_git_graph_interaction.cjs` Uses the Electron development environment to execute real mouse and keyboard tests, the second command line parameter can specify the screenshot directory; it independently creates a temporary Git repository and user data.

Add `-suite workspace` verification for new workspace integration: checks selected text search, preview and double-click open, source code editing save and formatting, sidebar collapse and expand, source code draft switching, moving the same tab across groups and closing background tabs; tests the call of side-by-side comparison with the index bytes of the working tree, and tests write only on the temporary directory. The order of closing functions, real `window.close()`, cancellation and one-time release are also verified by `test_workspace_source_lifecycle.cjs` in hidden Electron: the fixture first registers the close handler of the simulated host, then loads the production close protection, and checks the execution order.

Add `-suite markdown_location` verification for native positioning of double-clicking Markdown: title, bold paragraphs, different paragraphs with the same word, paragraphs with tabs in the same line, and Alt back/forward, quick continuous jumping, reuse of existing tabs, and source code draft protection. Confirm the positioning without rewriting the document content by comparing the bytes of temporary files with the native modification count.

Add `-suite rename` verification for file and directory renaming: native Markdown tabs, source code drafts, undo stack, formatting and subsequent save paths are updated accordingly; also checks that sibling directories with the same prefix are not affected. File system conflicts and name boundaries are checked by `test_workspace_rename.mjs`; F2, double-clicking selected files and right-click menu are checked by `test_workspace_explorer.cjs` using Chromium pointer and keyboard events.

`powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test_install_windows.ps1` tests installation, reinstallation, checksum, recovery, failed rollback and pre-check rejection in temporary copies, paths with spaces and isolated `APPDATA`. `bash scripts/test_workspace_install.sh` tests public release assets and migration transactions; only when it passes in compatible shell, it cannot be claimed that native Linux or UCRT64 platform acceptance is completed.

Run `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test_uninstall_windows.ps1` in `enhancements/`, verify Windows uninstall backup discovery, exclusion of updates, target verification, cancellation and process rejection, as well as actual isolation recovery of CMD. The fixture uses dedicated temporary installation, APPDATA and Node cache, preserving the user's real installation.

`fixtures/visual_test.md` is used for acceptance testing of Typora real window; a debuggable isolated Typora instance can also run `node scripts/smoke_typora.mjs <端口> <截图路径>`, the script will first click the document content, then use mouse press/release to verify expansion and collapse.

Regression suite checks the following capabilities based on the runtime layer; the exact number of items and results are subject to the report generated each time, and it is not allowed to write the hidden Electron fixture as all Typora functions have passed real machine testing:

| Validate entry point | Coverage |
| --- | --- |
| `npm run check:ui` | Precise Electron `43.2.0`: sequentially execute all self-contained hidden window fixtures, isolate temporary directories and aggregate time and failure |
| `test_workspace_startup.cjs` | Real workbench module: start cancel / failure cleanup, draft protection, folder switching without reconstruction and Explorer / Search / SCM / Graph / Outline / Terminal interlocking |
| `test_workspace_core_smoke.cjs` | Real core: one-time startup, switch directory within the same instance, save global settings and do not write open directory; hidden placeholder, retained draft tag |
| `test_workspace_first_frame.cjs` | Static style, first frame appearance and startup timing |
| `test_reading_lifecycle.cjs` | Reading events, host packaging, position recovery cancellation, uninstall and reload cleanup |
| `test_git_graph_pull_request.cjs` | PR service configuration, cross-fork, non-remote target, custom address and tag icon theme |
| `test_workspace_file_operations.mjs` | Real file creation, binary copy, move, recycle bin and conflict / failure rollback |
| `test_workspace_search.mjs` | Temporary directory / Git backend: match, range, ignore rules, encoding and replacement protection |
| `test_workspace_search_worker.mjs` | Real Worker: capture group, cancel, single-file timeout and incomplete result prohibition replacement |
| `test_workspace_files_search.cjs` | Hidden Electron: source code viewing, language mapping, structured path, search grouping, precise selection and search layout |
| `test_workspace_editor_actions.cjs` | Real core and Monaco: right-click target in the background, fixed and batch close, shared draft / save / save as, adjacent split screen movement, keyboard, light/dark narrow window and menu boundary |
| `test_workspace_file_editing.cjs` | Hidden Electron: ordinary source code editing, save, format, undo, load transaction and draft protection |
| `test_workspace_text_document.mjs` | Real file: encoding, BOM, line endings, save conflicts, permissions, capacity and temporary file transactions |
| `test_workspace_rename.mjs` | Real file: file / directory renaming, illegal names, name conflicts, path boundaries, case sensitivity, draft and historical path migration |
| `test_workspace_source_lifecycle.cjs` | Real hidden Electron close event: intercept, cancel, save failure, asynchronous save and native cancellation after again protection |
| `test_workspace_selection_search.cjs` | Selection search in an isolated Electron window, file group disclosure, match navigation in the editor, explicit sidebar previews and repeated reveals, keyboard input, themes and zoom |
| `test_workspace_lookup_preview.cjs` | Hidden Electron: Markdown document content, source code highlighting, accurate hit positioning, preview zoom, theme, asynchronous selection and content purification |
| `test_workspace_explorer.cjs` | Hidden Electron: directory line instant switch, fast continuous click and slow reading feedback, node reuse, file single-click open, selected file double-click / F2 / menu rename, multi-select, new, cut, recycle bin, virtual list and light/dark narrow column / zoom |
| `test_workspace_activity.cjs` | Hidden Electron: selection status, drag persistence, keyboard adjustment and reduced animation |
| `test_workspace_sidebar_sash.cjs` | Hidden Electron: minimum width, drag collapse and recovery, width memory, window boundary and keyboard operations |
| `test_workspace_outline.cjs` | Hidden Electron: Outline margin, native filtering cleanup, visible title synchronization, delayed callback, level expansion and explicit positioning |
| `test_workspace_view_layout.cjs` | Hide Electron: Native toolbars are limited to the reading area, terminal/status bar space is released, zooming and recovery of uninstallation |
| `test_workspace_document_margin.cjs` | Hide Electron: Margin ratio and persistence, document anchor points, narrow status bar, source code isolation, save failure and uninstallation |
| `test_workspace_source_outline.cjs` | Hide Electron: Offline symbol tree, version switching, positioning and layout; real clangd runs as a dedicated target |
| `test_workspace_editor_status.cjs` | Hide Electron: Unique global status bar source code ownership, group switching, formatting controls and narrow window layout |
| `test_workspace_diff_status.cjs` | Hide Electron: Real Git Diff host's tag actions, 900px auto inline, manual mode, multi-group isolation, accessibility viewer, read-only state and destruction |
| `test_workspace_shortcuts.cjs` | Hide Electron: VS Code workspace direct key / combination key, terminal and dialog keyboard isolation, repeated installation and destruction |
| `test_workspace_footer.cjs` | Hide Electron: Native control migration and event retention, central right single-line layout, narrow editing area anti-overlap and destruction recovery |
| `test_scm_sidebar_layout.cjs` | Hide Electron: Small window, zooming, long message and visibility of collapsed commit graph |
| `test_scm_history_layout.cjs` | Hide Electron: Topology width calculated based on active tracks, 22px indentation, expand files and narrow wide anti-overflow |
| `test_scm_vscode_geometry.cjs` | Hide Electron: 35px title, 30px message box, 26px commit button, 22px partition title and file line, no additional filter box, file action independent column and narrow sidebar ratio |
| `test_git_graph_actions_settings_i18n.mjs` | Platform neutrality: 697 English-Chinese dictionary, language selection, operation / setting metadata and validation message |
| `test_git_graph_interaction.cjs` | Hide Electron: Commit history lines and references, file operations, fixed columns, compact topology and difference layout |
| `test_git_graph_i18n.cjs` | Hide Electron: Chinese / English panel, source code management, hints, menu, dialog and original Git value boundaries |
| `test_diff_overview.cjs` | Hide Electron: Close dual-pane full-text thumbnail, 30px red/green overview click positioning, double 8px scroll bar and single-file thumbnail |
| `test_reading_minimap.cjs` | Hide Electron: Stable canvas, offscreen frame, atomic commit, zero redrawing scroll, sidebar switching and status bar readability boundary |
| `test_interaction.cjs` | Hide Electron: Reading enhancement collapse, button reconstruction, keyboard operations, C macro body highlighting and cross-file forward and backward navigation |
| `test_terminal_theme.cjs` | Hide Electron: Terminal follows actual theme background, foreground and theme switching |
| `test_reading_native.ps1 -suite reading` | Typora Full Window: First window and re-opening window, title positioning, source location, forward and backward navigation and persistence recovery |
| `test_reading_native.ps1 -suite browser` | Typora Full Window: Hide files, source code fills the editing group, native Markdown opening, regular Worker, search group / precise selection and sidebar switching |
| `test_reading_native.ps1 -suite workspace` | Typora Full Window: Jump preview, source code editing format and save, draft cross-group movement / background close and sidebar collapse |
| `test_reading_native.ps1 -suite markdown_location` | Typora Full Window: Markdown native row and selection, precise word positioning, reading history, existing tags and draft protection |
| `test_reading_native.ps1 -suite rename` | Typora Full Window: Native tags after file / directory renaming, reading position, source code draft, undo and new path save |
| `test_reading_native.ps1 -suite git` | Typora Full Window: Source code management, commit graph, difference, menu and temporary repository Git operations |
| `test_reading_native.ps1 -suite terminal` | Typora Full Window: Terminal session, input, switching, split view and recycling |

These results demonstrate the actual behavior and check scope; they do not equal the real window evidence that is pixel-perfect with all areas of VS Code. The complete differences and incomplete items are seen in [Workbench Matrix](../docs/workbench_parity.en.md) and [Git Graph Matrix](git_graph_features.en.md).

Windows has passed baseline tests for terminal, path copy, and installation rollback; native Linux/UCRT64 still requires real machine verification on their respective devices, and the results of Windows or compatible shell cannot be considered as acceptance for the corresponding platform.

The current verification results are consistent with historical baselines as seen in [Feedback Review Record](../docs/feedback_review.en.md). The table above is a regression entry list, which does not mean that all native scenarios need to be rerun for every release; shared Seti, outline, installation, and layout are recorded according to their actual executed scenarios.

<a id="section_13bbf790a6db"></a>
## 1.3_PowerShell Install Extension and Backup

The installation script will back up `resources/window.html`, managed running assets, pending migrated old settings, terminal files, and optional themes to:

```text
%APPDATA%\Typora\backups\typora_code_configuration\<时间戳与唯一标识>\
```

The current release list manages 29 assets (including update service and community plugin service), including `workspace_core.css`, `workspace.css`, `workspace_core.js`, `workbench.js`, language, and license resources, installed to the user data directory `typora_code/`. The `window.html` head will first load two static CSS files, then defer the start of core and workbench. The core waits for the host and styles to be ready before initializing once, and the workbench waits for its `ready`. Switching files or folders will not rebuild. The current installation and recovery use schema 4 JSON list; pre-check, backup, and copy verification are done first, and failure leads to rollback. The installation uses schema 4's `native_profile` to record complete backup and SHA: `profile.data` is a lowercase hexadecimal text of UTF-8 JSON, only setting `framelessWindow` as `true`; when the original profile does not exist, it creates a minimal HEX JSON containing only that field and records the default value of the original file. Recovery only restores the original value or default of that field, preserving other settings installed after. Unknown encoding, non-object, non-boolean window settings and write-before-digest conflicts are rejected, and failure is rolled back as a transaction. Installation does not modify `app.asar`, and does not deploy the main process menu bridge. Old business settings are only migrated to `typora_code/settings/workspace.json` when the new configuration does not exist, and subsequent installations preserve user settings, not writing configurations to open folders. Old lists still reject writing when other plugins are enabled; require disabling them first, and other plugin files are not overwritten; do not retain parallelly running old plugin entries. Linux executes JSON and file transactions via Python 3. Execution:

```powershell
# Run from the repository root.
powershell -ExecutionPolicy Bypass -File .\install_windows.ps1
```

This script reuses `scripts/lib/typora_environment.ps1`, does not maintain its own fixed installation directory candidates. Typora updates will replace the installation directory, and after the update, if the entry disappears, the installation script should be run again. Do not force quit Typora when the document has unsaved modifications; after installation, save the document and restart normally, the extension will then enter the new window.

All the following commands are run in the root directory of the repository. When rolling back, pass in the backup directory from the installation output:

```powershell
powershell -ExecutionPolicy Bypass -File .\restore_windows.ps1 `
  -backup_root "$env:APPDATA\Typora\backups\typora_code_configuration\<时间戳与唯一标识>"
```

The recovery script first pre-checks the complete backup, saves the current state as a secure snapshot in the original backup directory, then restores the original entry and managed assets according to schema 4, clears the newly added managed running files in this session, and preserves the user product settings. If the recovery fails, it rolls back the recovery operation. The old entry is only restored with the backup when the installation is revoked.

<a id="section_ee8a20499140"></a>
## 1.4_Tabs, Split View, and Reading History

Tabs can be sorted within the same group, moved to another editing group, dragged out of the window to create a new tab, and dragged into an existing window to merge. Adjust the separator only changes the adjacent two columns; Retain the correct proportion after deleting or revoking nested split views. Activity tab sorting does not reopen the editor, same window movement retains the source code model and undo history; Cross-process target establishes a new editing history. Automatic grouping of document edges is not yet implemented, four-way split view uses the tab menu. See [Drag and Drop Design and Pressure Verification](../docs/drag_and_windows.en.md#section_5eefb7c166f0).

Default layout uses the **single-window, multi-tab** format of VS Code: keep the file tab open when opening Markdown or source code in the current window; split when needing side-by-side reading. Tabs support closing, dragging and sorting, and moving between groups. Right-click menu provides split view operations. Tabs use native drag-and-drop, with same-window sorting, cross-window merging, and window-external window creation when releasing the mouse. The rules for shrinking, maximizing, and full-screen are determined by the actual window boundary. The target recovery and confirmation are verified before checking and removing the source; native Markdown drafts also require host confirmation of the document ownership status. The specific scope is seen in [Left-click dragging and independent window](../docs/drag_and_windows.en.md).

Top bar retains the native seven-menu of Typora: File, Edit, Paragraph, Format, View, Theme, Help. Native operations use host commands; subsequent authorization has added a top-level menu in the terminal and calls the terminal coordinator, with selection and navigation menu not introduced. Ctrl+P and the central search entry in the top bar share the file selector. As of 2026-09-20, [R058](../docs/quick_open.en.md) uniformly uses fixed VS Code path matching, sorting, and highlighting; reading history continues to use existing capabilities. There is no verified conflict between physical keyboard shortcuts and native accelerator; records at each level are seen in [Feedback review records](../docs/feedback_review.en.md). The selector includes a border width of `min(600px, calc(100vw - 12px))` and a maximum height of `min(70vh, 560px)`, with result rows at 22px and input boxes at 23px. The tab bar is 35px high, using 13px Segoe UI with Light 2026 / Dark 2026 status colors; the right side reuses the host window button, and the left and middle areas are organized by a single-line top bar.

The workbench shares host organization files, searches, terminal, and Git Graph; popups, right-click menus, and basic DOM construction are provided by `workspace_widgets.ts`; Git and update task progress reuse `workspace_progress_view.ts`, with each business holding its own stage, cancel, and complete status. Closing transactions retain unsaved confirmations and draft protection; static styles and persistent scripts do not reload when switching folders.

The status bar restores the original Markdown margin percentage slider: single side 0%～24%, default 0%, continuing the ratio saved previously. After adjustment, the current reading paragraph is retained; only the width of the active Markdown content box is changed, while the theme's internal margin, font and rendering, source code and diff pages, search, and other split views remain unchanged. This entry is directly saved to existing local settings without adding an appearance settings page. The percentage, word count, language, file/Git operations, and source code status reuse [Status Bar Layout Agreement](../docs/statusbar_layout.en.md#section_6cb040c104ad); the status bar outline entry has been canceled, using the active tab or view menu.

| Action | Results |
| --- | --- |
| `Ctrl + P` | Quickly open current workspace files by filename or directory path, multi-word matching and highlighting matches |
| `Ctrl + B` | Collapse/Expand current workspace sidebar |
| `Ctrl + Shift + E` | Open Explorer and focus on the file tree |
| `Ctrl + Shift + F` | Open cross-file search and focus on the search box |
| `Ctrl + Shift + G` | Open source code management and focus on the commit message box |
| `Ctrl + K`，press `Ctrl + O` again | Open folder |
| `Ctrl + K`，release and press `S` | Save all open files |
| `Ctrl + K`，release after pressing `W` | Close all editors and leave empty editor group |
| `Ctrl + \` | Open current document to the right split view |
| `Ctrl + K`，press `Ctrl + \` again | Open current document to the bottom split view |
| Drag the separator between groups | Adjust the width and height of each group |
| Click the document content in a non-active split view | Switch to the Typora editor in this split view |
| `Alt + ←` / `Alt + →`，or the arrow in the top bar | Go to the previous/next reading position |
| Right-click the tab → Close all tabs | Process unsaved confirmations sequentially and leave empty editor group |
| Drag the margin slider in the status bar | Adjust and save the Markdown document's single-side margin from 0% to 24% in real time |

The active split view for Markdown uses the Typora native editor, other split views display preview; clicking the preview document content swaps the editor's split view. Ordinary source code uses an independent Monaco editor tab, save and close protection see [All Files and Language Identification](#section_d88276d4d4d4). Switching back to Markdown still goes through Typora's save confirmation; it will not automatically save, discard, or copy the document content for navigation. New but unnamed documents do not enter cross-file history. History only retains the last 100 positions in the current window, cleared on restart; source code mode and input dialog boxes retain the original direction key behavior.

The workspace core is a fixed MIT upstream source code persistent clipping version, see [Source](vendor/workspace_core/SOURCE.json) and [License](vendor/workspace_core/LICENSE.md). The product does not provide a plugin manager, market, or start/stop panel. Settings are saved globally in the product scope. Layout is based on [Fixed Design Baseline](../docs/vscode_design_baseline.en.md); operation background can refer to [VS Code Custom Layout](https://code.visualstudio.com/docs/configure/custom-layout) and [Default Key Mapping](https://code.visualstudio.com/docs/reference/default-keybindings).

<a id="section_6d0ba836f995"></a>
### 1.4.1\_Reading Position and Title Localization

Markdown links with `#heading` wait for the target file and target tab to be ready, then move the native editor to the target tab, and position the cursor and document content to the title; the directory updates with the target file and selects this title. Other tabs retain their respective paragraphs and internal offsets from when they were left; they are no longer affected by the global delayed anchor point. New windows restore will simultaneously verify the document's height, viewport size, and actual scroll position; host delayed recovery of the selected area's scroll reset does not override the last position, and real scrolling or editing input immediately ends the automatic recovery. The preview tab's relative links are resolved based on the directory of the document in this tab.

When opening and closing tabs normally, and reopening after closing the window, the document's last reading position is restored. Explicitly specified title links and Alt history positions take precedence over 'last position'. Position records use short text fingerprints of visible blocks, internal offsets, and scroll coordinates to avoid applying old files' temporary cursor numbers or expired character offsets to new files; when text changes cause the localization block to disappear, it reverts to the scroll coordinate.

When searching by double-clicking Markdown, use the target source code's line and column mapping to the native document or code fence, and verify the current content with the actual selection. Window history retains these hits with verified line and column numbers and text; when moving forward, it re-maps the current node of the target document, avoiding using invalid temporary numbers after reopening; continuous opening waits for the completion of the previous reading transaction. Already opened Markdown documents directly activate the original tag, including cases where the central current display is source code or tool tags.

Last position is independent of window scrolling history, retains the last 500 used files, stored in Typora's current user configuration's Local Storage; does not create state files in Markdown or repository. Each file is written independently, and rolling writes are merged to 300ms, and pending writes are submitted when the window is closed. Installation, reinstallation, and recovery of the extension do not clear reading records; clearing Typora user data will clear these positions. Positions recorded before the first installation cannot be recovered.

Markdown directory automatically selects the complete and readable viewport title, and if there is no visible title, it will revert to the current section of the document content. The edge has a 12px buffer, and the native delay callback is converged to the same synchronization, avoiding adjacent title flickering. Explicitly clicking the directory still uses native positioning, and the directory is automatically highlighted only when it is scrolled itself. The readable viewport deducts the covered area of the status bar, providing space for the outline and thumbnail to share.

When hovering over a document link for 1 second, the target information is displayed. Internal positions are represented by `/directory/file`, and Chinese file names and titles with percent-encoded characters are displayed as readable text. After moving into the hint, you can choose to select text or copy the original link. A 250ms movement tolerance avoids the floating layer from disappearing too early; displaying and copying do not change the document link, nor do they read the target file.

On the right side of each visible document, there is a **Document Thumbnail**: drawn according to the actual text and position of the document content, with the viewport box representing the current visible range. Clicking the thumbnail jumps to the corresponding position, and dragging the viewport box continuously locates; when focused, you can use the arrow keys, PageUp/PageDown, Home/End. Native reading, other split views' previews, and `Ctrl + /` source code mode all support this. Operations only scroll the corresponding document, without changing the cursor, document content, or scroll history. In source code mode, the complete CodeMirror text is read, and the rendered text in reading mode is displayed. Images and Mermaid graphics themselves are not drawn into the thumbnail. Each document maintains a stable foreground canvas; for long documents, the drawing is first completed in an off-screen canvas frame by frame, and then submitted as a complete image at once. Daily scrolling only moves the viewport box; switching sidebars and other operations that do not change the document content, size, or theme do not redraw, so there is no blank, half-frame, or flicker exposure.

<a id="section_7ad66f204c8f"></a>
### 1.4.2\_Copy file path

Right-click on **File Tab** or **File/Folder in Sidebar File Tree**, select 'Copy Absolute Path' or 'Copy Relative Path'. Right-click operations are based on the selected item, without switching tabs, opening files, changing the cursor or reading position. The command panel also provides these two commands, acting on the current active tab's document.

| Windows keyboard shortcuts | Results |
| --- | --- |
| `Ctrl + K`，release after pressing `P` | Copy the absolute path of the active document |
| `Shift + Alt + C` | Copy the absolute path of the active document |
| `Ctrl + K`，then press `Ctrl + Shift + C` | Copy the path of the active document relative to the root directory of the currently opened folder |

These keys correspond to [VS Code default file commands](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/contrib/files/browser/fileCommands.ts). The file identity is always passed as a structured path field within the workspace, not inferred from display text, URL fragments, or file name suffixes; it is shown and copied in the current system format. Windows uses backslashes, Linux uses forward slashes, retains Chinese, spaces, `#`, `%`, square brackets, and composite suffixes, does not add additional quotes or Markdown escaping. Ordinary `Ctrl + C` continues to copy the selected text in the document content; the split view keyboard shortcut remains with the corresponding implementation. The native menu accelerator conflict has not been verified: the renderer target and the synthetic key combination of the isolated native fixture are not equal to the physical keyboard verification, and these key positions are not declared as fully verified on actual hardware.

The base path for relative paths is **the current folder of Typora** that is open, not the subdirectory where the Markdown file is being edited. For example, the root directory is `notes`, the file is `rcu/example.md`, and the result of copying on Windows is `rcu\example.md`. When no folder is open or the file is outside the root directory, the full path is returned; the relative path of the root directory itself is empty, consistent with [VS Code's path tag rules](https://github.com/microsoft/vscode/blob/main/src/vs/base/common/labels.ts). The new root directory is used immediately after switching folders. Copying is not performed for unsaved documents or documents without a file path.

<a id="section_d88276d4d4d4"></a>
### 1.4.3\_All files and language recognition

The entire row of folders in the Explorer can be clicked to expand or collapse; the name and trailing whitespace are also valid; the expanded state is immediately displayed during reading, and it can be folded again. Clicking a file immediately opens it; if a file or folder is already selected, a double-click on that row allows renaming, which can also be done using **F2** or the right-click menu. A double-click on an unselected item only opens or expands once; a double-click during a search still opens the file. See [File Row Interaction](../docs/file_operations.en.md#section_72e88d841899). The root directory title provides **New File, New Folder, Refresh, All Collapse**, and the right-click menu also allows new creation; name input is confirmed by pressing Enter and canceled by pressing Esc; after creating a new file, it is opened and rendered by default. When the tree gains focus, Ctrl/Cmd+C, X, V copy, cut, and paste files, respectively, and Delete opens a confirmation dialog to move the file to the Recycle Bin; cancellation does not modify the disk. If the Recycle Bin fails, an error is displayed, not downgraded to permanent deletion. Ctrl/Cmd-click can add or remove selections, and Shift-click selects a continuous range.

The Explorer displays folders in a standard directory hierarchy, without enabling compact directory chains, and does not provide additional Open Editors area. The **Outline** button on the left is displayed based on the active file, showing Markdown headers or code symbols. The Explorer does not copy the outline section at the bottom. C/C++ is only analyzed through clangd, while the other five languages support offline syntax; executable files, project compilation databases, and backup parameters are configured from [Parsing Environment Settings](../docs/source_outline.en.md#section_1df7a9625a19), saved to the workbench user data, and not written to the project.

File operations only affect the current workspace, rejecting root directory, symbolic link paths, invalid names, and name conflicts. The clipboard for the current file is only shared within the current workbench; copying within the same directory does not automatically generate a new filename, and new names are not accepted for multi-level paths. If a copy fails, it reverts the current entry; if other processes replace the entry or add files to a new directory, it retains the content that cannot be safely reverted and reports the path. The Node path interface does not have cross-process directory handle locks; the Recycle Bin batch does not support atomic undo, and partial success is explicitly listed. Moving across devices fails by retaining errors, not secretly converting to copy and delete.

In the Explorer, after selecting a file or folder, pressing **F2** or right-clicking to select **Rename** allows direct editing of the name; **Enter** confirms the change, and **Esc** cancels it. Only the name of the current parent directory can be modified, and the input name is not treated as a move path; same-name targets, invalid names, workbench root directories, and symbolic link paths are explicitly rejected. Directory renaming synchronizes the path of already opened tags, preserving the draft, undo records, and reading position; the search list is refreshed. When disk content changes simultaneously, the draft is retained and a check is prompted, and unsaved content cannot be secretly replaced with the disk version.

Explorer displays all items in a folder, including hidden files and directories starting with a dot, files without extensions, source code, archives, and binary files; language rules only determine the display after opening, and are not used as a filter for the file tree. When a folder is expanded, the next level is read; the list is drawn according to the visible area. Opening a file or folder uniformly uses the system selection window. Toolbars, right-click menus, and keyboard shortcuts share the file service, providing new, cut/copy/paste, delete to the Recycle Bin, directory search, terminal for selected directories, file comparison, and system navigation; specific behaviors and indentation are detailed in [File Operations](../docs/file_operations.en.md).

Normal opening of `.md`, `.markdown`, `.mdown`, `.mkdn`, and `.mkd` enters Typora's Markdown rendering and editing; double-clicking search results also uses this view, and it positions and selects the hit content according to rows and columns. Other text is displayed in an independent **single-column Monaco** tab, filling the entire editing group, adjusting with the width and height of the split view, providing editing, line numbers, syntax highlighting, search, and thumbnails. Clearly, when opening Markdown source code, the source code tab is used; after saving, it can return to the native view through **Open Markdown Rendering**. File types only determine parsing and rendering methods; file identity still uses structured absolute paths; spaces, `#`, `%`, brackets, and composite suffixes do not participate in path splitting. Git history, two-column differences, and search-side previews are read-only.

| Source code editing operations | behavior |
| --- | --- |
| `Ctrl + S`／macOS `Cmd + S` | Save the current source code tab; right-click can also choose **Save File** |
| `Ctrl + F` | Display a search box within the current file; after closing, return to the main content, and the workspace search still uses `Ctrl + Shift + F` |
| Global bottom row and column positioning and unsaved mark | Display the currently active source code tab, which updates with the cursor, input, and save, and the dot on the tab indicates unsaved changes |
| Global bottom language mode | Select the highlighted language for the current source code, without changing the file name or suffix |
| Global bottom encoding / line ending sequence | Select the UTF-8, UTF-8 with BOM, UTF-16LE/BE, and LF, CRLF, or CR for the current source code; these settings are written to disk only after saving |
| Right-click **Reload from disk** | If there is a draft, confirm the discard first; if there is no draft, re-read the disk |
| Close unsaved tabs or windows | Choose to close after saving, close without saving, or cancel; if saving fails, retain the edited content |

Each source code tab saves its own language mode, encoding, and line ending settings. When switching files, the format is not inherited from another document. When switching to other tabs, the draft is preserved. When dragging to other editing groups or moving via right-clicking the tab to split the view, the original editing model, draft, undo stack, and selection follow the tab. Closing non-active source code tabs is handled the same way as unsaved changes. When the tab is actually closed, it releases the tab, preventing discarded drafts from blocking other file operations.

Row, encoding, line endings, and language controls are only displayed in the unique global bottom status bar of the window. When clicking on another editing group, the controls switch with the active source code tab; each split view no longer has its own status bar. Git Diff displays the row, language, line ending, and read-only status of the last focused side. It does not provide formatting for historical versions. When switching to native Markdown, commit graph, or terminal, the previous source code controls are removed to avoid misinterpreting the background file status as the current document. If the Markdown source code tab still has unsaved changes, handle that draft first before opening the native rendering, and cannot treat the disk's old content as a new draft.

When closing a window, first handle the source code draft, then pass it to Typora for native Markdown save confirmation. If either step is canceled, the window is retained, and the next time it is closed, it will be rechecked. During saving, the

Verify disk bytes, file identity, and actual path when reading; reject overwriting after external modification, replacement, or movement, preserving the current draft for comparison. Save using a temporary file in the same directory to replace the target, checking for potential conflicts with external processes between the replacement and the save, without guaranteeing atomic comparison and exchange across processes. Input text continued during the save process remains in the editor and the unsaved marker is maintained. Mixed line breaks are preserved according to the original sequence by default, while new line breaks use the format with the highest proportion of original text; alternatively, a specific line ending format can be explicitly selected for uniform saving. Search and replace will reject rewriting existing unsaved source code drafts.

Reload using a new candidate snapshot; during reading, temporarily prohibit input and format modification; upon success, replace text and save the baseline together; if reading fails, retain existing content. The bottom encoding menu also provides **Reopen with Encoding**, supporting UTF-8, UTF-16LE/BE, GB18030, Big5, and Windows-1252; if there are unsaved modifications, process the draft first. Non-Unicode encoding can be read, but before writing back, explicitly select the supported Unicode encoding.

The identification order is **special filename/prefix → longest composite suffix → common suffix → first line interpreter → pure text**. For example, `types.d.ts` first matches `.d.ts`, `archive.tar.gz` first matches `.tar.gz`, `.env.local` uses environment variable rules, `.C` / `.H` retains the case distinction of C++. Common mappings are as follows; complete rules are concentrated in [`src/file_language.ts`](./src/file_language.ts), and do not depend on the native VS Code file association.

| File name or suffix examples | Display language/type |
| --- | --- |
| `.md`、`.markdown`、`.mdown`、`.mkdn`、`.mkd`；`.mdx` | Markdown native; MDX source code |
| `.d.ts`、`.d.mts`、`.d.cts`、`.ts`、`.tsx`、`.mts`、`.cts` | TypeScript |
| `.js`、`.jsx`、`.mjs`、`.cjs` | JavaScript |
| `.c`、`.h`、`.i`；`.C`、`.H`、`.cpp`、`.cc`、`.cxx`、`.hpp`、`.tpp`、`.ino` | C；C++ |
| `.m`、`.mm`；`.cs`、`.csx`；`.rs`；`.go` | Objective-C；C#；Rust；Go |
| `.java`；`.kt`、`.kts`；`.scala`、`.sc`；`.swift`；`.dart` | Java；Kotlin；Scala；Swift；Dart |
| `.py`、`.pyi`、`.pyw`、`.pyx`、`SConstruct`、`SConscript` | Python |
| `.sh`、`.bash`、`.zsh`、`.fish`、`.bashrc`、`.profile` | Shell |
| `.ps1`、`.psm1`、`.psd1`；`.bat`、`.cmd` | PowerShell; Windows batch |
| `Makefile`、`Makefile.*`、`GNUmakefile`、`Kbuild`、`.mk` | Makefile |
| `CMakeLists.txt`、`.cmake`；`Kconfig`、`Kconfig.*` | CMake；Kconfig |
| `.dts`、`.dtsi`、`.dtso`；`.s`、`.S`、`.asm`、`.inc` | Device tree; assembly |
| `Dockerfile`、`Dockerfile.*`、`Containerfile`、`.dockerfile` | Dockerfile |
| `.env`、`.env.*`、`.gitconfig`、`.gitmodules`、`.editorconfig`、`.ini`、`.conf`、`.service` | INI/environment variables |
| `.gitignore`、`.gitattributes`、`.dockerignore`、`.ignore` | Ignore Rules |
| `.json`、`.jsonc`、`.jsonl`、`.ipynb`、`.code-workspace`、`.babelrc` | JSON |
| `.toml`、`Cargo.lock`、`poetry.lock`、`uv.lock`；`.yaml`、`.yml` | TOML；YAML |
| `.xml`、`.xsd`、`.svg`、`.plist`、`.csproj`；`.html`、`.vue`、`.svelte` | XML；HTML |
| `.module.css`、`.css`；`.module.scss`、`.scss`；`.less` | CSS；SCSS；Less |
| `.sql`；`.graphql`、`.gql`；`.proto`；`.hcl`、`.tf`、`.tfvars` | SQL；GraphQL；Protocol Buffers；HCL |
| `.rb`、`Gemfile`、`Rakefile`；`.pl`、`.pm`；`.php`；`.lua` | Ruby；Perl；PHP；Lua |
| `.r`；`.jl`；`.tcl`；`.clj`；`.scm`、`.rkt`；`.ex`；`.fs` | R；Julia；Tcl；Clojure；Scheme；Elixir；F# |
| `.v`、`.vh`、`.sv`、`.svh`；`.rst` | Verilog／SystemVerilog；reStructuredText |
| `LICENSE`、`COPYING`、`README`、`.txt`、`.log`、`.csv`、`.patch`、`.diff` | Plain Text |
| `.tar.gz`、`.tar.bz2`、`.tar.xz`、`.tar.zst`、`.zip`、`.7z`、`.deb`、`.rpm` | Archive type, file tree preserves project |
| PNG, JPEG, GIF, WebP, BMP, AVIF, ICO, APNG, SVG | Open in an image tab. Scroll vertically with the wheel, zoom around the pointer with Ctrl+wheel, drag to pan, and double-click for fullscreen. Each side of a Git image comparison has its own zoom. Local images also offer Open with System Application. |
| PDFs, executables, fonts, audio/video, and `.dtb` etc. | Binary type, file tree preserves project |
| Scripts without known mappings but with first line as `#!`; other unknown files | Identified by interpreter; fallback to pure text |

Binary judgment also checks actual bytes; archives or binary are not treated as text hard decoding. The upper limit for reading and saving ordinary source code is 16 MiB; if exceeding the limit, unable to decode, or actually binary, the reason is displayed, and **Use system programs to open** is provided. Text is decoded strictly as UTF-8 by default; UTF-8/UTF-16 with BOM are processed according to BOM; writing back supports the aforementioned Unicode encodings. Language coloring does not equal compilation, completion, or language server.

<a id="section_e7266e1e8041"></a>
### 1.4.4\_Workspace Search and Replace

Click the **Search** in the activity bar, or press `Ctrl + Shift + F`, to search text in the current folder. Search reads the current editor buffer for open files and the disk copy for other files. The search panel uses an independent input area, and the top does not overlay the native 'Find' box; the compact toolbar provides refresh, clear, open in editor, and fully collapse, with the query box switching match options, including/excluding boxes on the right switching search scope and ignore rules, and icons have Chinese prompts.

Results are grouped by file, displaying file icons, names, relative directories, match counts, Git status, and highlighted snippets; the row and column positions are placed in hover tooltips and accessible tags, no longer occupying a separate column. Each result retains structured absolute path, relative path, and precise line and column ranges; the displayed name is only for interface presentation and no longer participates in file parsing. File grouping and directory full-row clicks can expand/collapse, the remove button is independent, and the view can be switched between list and tree views, sorted by path or result count. Also, the **Open in Editor** button next to the result statistics shows the full result. Click a content match to preview its exact range in the editor. Double-click or press Enter to keep it open. Click a file group or choose the match’s sidebar preview action to read below the list. Markdown uses native rendering. Right-clicking allows opening, copying the matching line or path. When hovering over a file group, it can **remove from results**, which only updates the current round of results and does not delete disk files.

| Controls | behavior |
| --- | --- |
| Case-sensitive / Whole word match / Regular expression | Controls the matching method; whole word match identifies Unicode letters, numbers, and underscores boundaries, regular expression uses JavaScript syntax |
| Included files / Excluded files | Use `/` to separate paths, comma to separate patterns; supports `*`, `**`, `?`, character classes and `{c,h}`, for example `src/**, *.md`; `./` specifies the root directory starting point |
| Use .gitignore and default exclusion settings | Default enabled, using Git's standard ignore rules and default exclusion settings; disabled, it still retains explicit inclusion/exclusion conditions, and the actual skipped situations are shown in the range description |
| Search only changes in source code management | Acquire files from the current folder's repository, including staged, workspace changes, and untracked files; it still applies inclusion/exclusion and ignore rules, deleted files have no content to search; non-repository projects give explanations |
| Search only open editors | Limit to files currently open in the current workspace and match the current editor text; it is mutually exclusive with 'search only changes in source code management' |
| Enter／Shift + Enter／Esc | Immediate search / New line in query / Stop current search; input will also delay the search |
| Replace / Keep case | Supports single line, single file, and all results replacement previews; regular expression replacement can reference capture groups, keep case by adjusting the replacement text according to the matched text |

Replacement first displays involved files, match counts, and **Before replacement / After replacement** dual-column preview. Click **Confirm replacement** before writing to disk. Before applying, recheck the original bytes, file identity, and unsaved documents; after search, if disk content changes, path overflow, symbolic links / hard links, or related Markdown / source code tags are not saved, it will refuse to write, requiring processing and re-searching. Only supports UTF-8, UTF-16LE / BE replacement that can maintain original encoding, and retain BOM; other encodings cannot guarantee lossless replacement, so only allow search. After cancellation, narrow the scope and run the search again before replacing a whole file or all results. Multi-file replacement is not an atomic transaction across files, errors will report completed scope, and do not promise transaction isolation when external programs write concurrently.

Search shows matches in batches and pre-reads up to four files at a time. Result counts, individual file sizes and the combined size of match snapshots have no preset limits. The scope summary accounts for skipped binary files, links and unreadable or excluded paths. You can use results as they appear. Starting a new query or switching workspaces cancels the previous search. See [Search performance in large directories](../docs/search_performance.en.md).

Literal and regular-expression searches match text in a separate worker. To stop a long query, click **Stop** or press **Esc**, then adjust the expression or scope. If reading or matching fails, Search identifies the file and disables replacement for that search.

<a id="section_cfd112ecd0d5"></a>
### 1.4.5\_Activity Bar and Sidebar Layout

This round restores the 35px single-line top bar according to user new requirements: the left side retains the seven categories of menus of Typora, and adds a terminal menu before the help. The middle is for back, forward, and file search. The right side reuses the host window buttons. The menu is organized by the local renderer, only calls the verified Typora API, and does not use the entire `Menu.popup` or modify ASAR. The capabilities and dynamic states are defined by the actual wiring, and do not claim to be equivalent to the complete native menu. The menu rolls down below the top bar according to the available height, supporting Shift + scroll wheel. After saving the document and restarting normally, the window mode is loaded. The installation does not force the closure of existing windows.

The activity bar is a **48×48px continuous project**, not using the Modern's 36px capsule and 8px spacing between items; the official icons for files, search, and SCM use a 24px canvas. The outline retains the native `fa-list` font icon. The selected state follows the currently expanded file, search, outline, or source code management. Clicking on the current entry collapses it, and clicking again opens it.

Main sidebar document content minimum width is **170 CSS px**, with 48px additional space for the active bar. Continue dragging to the left; when the mouse requests a width below 85px, it automatically collapses; dragging back to 85px or more expands it. After releasing, a click on the function icon restores the effective width before dragging. The maximum width will reserve 220px for the central editing area, subtracting the current active bar and right-side panel; window scaling does not override the user's remembered width. Files, search, outline, and source code management use the same divider. Search preview is located inside the search panel.

After focusing on the sidebar divider, left and right keys adjust by 10px each time. Holding Shift adjusts by 50px. Home moves to the minimum width, End moves to the current maximum width, Enter toggles collapse/expand, and the right arrow key restores the width after collapsing.

Drag the function icons above vertically to sort, the order is saved in the local storage of the current Typora user; the settings and bottom terminal remain fixed in a fixed area. Right-click **Up/Down** or focus on the icon, then press `Alt + ↑ / ↓` to adjust with the keyboard, use the arrow keys to move the focus, and press Enter to activate. Dragging to sort and color changes have a transition effect, and these animations are disabled when the system enables 'Reduce motion effects'.

Move the native file tree's bottom toolbar to the global bottom status bar, retain the original menu events, and clean up entries that overlap with the active bar; the sidebar no longer occupies it, and search results and preview can use full height. The Git status remains on the left bottom, and the line numbers, encoding, line wrapping, and language settings for the current active source code are displayed on the same global bottom status bar. After the commit icon is collapsed, the full title row is retained, and small windows, interface scaling, long commit messages, and multiple file lists use internal scrolling within each partition, without pushing the title outside the sidebar bottom.

Outline removes the 18px left margin at the outermost level, retains the hierarchical indentation, folding, and click navigation of the title itself; hovering does not push the line out of the sidebar. After opening the outline or host, the title list is immediately selected according to the current visible position of the document content, expands its ancestors, and scrolls the item into the outline viewport; synchronization of the outline does not change the scroll position of the document. The native filter box and its close button are no longer provided above the outline; when entering the workspace, the old filter state is cleared, and the titles that were filtered are restored; search is concentrated in the search panel, and switching the sidebar does not bring the native 'find' box there. The layout of the document directory popup remains unchanged.

<a id="section_17ddcbc9e185"></a>
### 1.4.6\_Preview when selecting text

Select text in a Markdown document or in Markdown source mode, then **Ctrl-click** inside the selection (**Cmd-click** on macOS). Search runs a literal query in the current scope. The active document stays in place while the results appear. Click a match to reveal its range in the editor. In programming language editors with symbol navigation, Ctrl-click goes to a definition. To search those files, enter a query in **Search** on the activity bar.

| Action | Results |
| --- | --- |
| Click a match | Select its range in a replaceable preview tab in the active editor group. An already open file keeps its tab and draft |
| Right-click a match and choose Preview Match in Sidebar | Read it below the list while keeping the active document in view. Repeat the command to return to the match after scrolling |
| Double-click a match or press Enter | Reveal the range and keep the file open |
| Click a file group name or its disclosure arrow | The name toggles the group and previews its last selected match below the list, or its first match on first use. The arrow only expands or collapses the group |
| Double-click a file group name | Open its last selected match in the editor, or its first match on first use, and keep the file open |
| Click the collapse button of the preview title | Collapse/expand the preview below, using the released height for the results list |
| Drag the divider between the results and the preview | Adjust the height of the upper and lower areas, with the results and preview scrolling separately |
| Drag the percentage slider on the right side of the preview panel | Adjust the size of the preview content between 50% and 150%, defaulting to 80%, and persist it locally for the current user without opening the settings |
| Use Ctrl/Cmd + scroll wheel in the preview | Adjust in 5% increments, sharing the same range and persisted ratio as the slider inside the panel, without scaling the central document |

The search title appears only at the top of the sidebar. The preview below uses an independent title bar on a single line: the text 'Preview' on the left is itself the collapse/expand button, and the preview functionality icon is no longer placed redundantly; on the right, directly display the minimize, percentage slider, percentage, and zoom controls. The slider, buttons, and Ctrl/Cmd + scroll wheel are synchronized to update the same ratio.

In the preview, Markdown renders titles, paragraphs, lists, and tables according to the current theme, and code blocks are colored according to the language. Other text is displayed as read-only Monaco source code according to the language mapping. Special file names, compound suffixes, and interpreter rules are described in [All Files and Language Identification](#section_d88276d4d4d4). The preview reads the structured file path carried by the search results, and does not interpret spaces, `#`, `%`, brackets, or multi-line suffixes as separators. The hit mapping uniformly processes CRLF and the parser's expanded leading tab characters, avoiding offset shifts caused by preceding code blocks; changing the sidebar state does not reset the preview scrolling. Search, independent links, and split-screen local text previews share the 50%–150% zoom slider, percentage, and increment/decrement buttons. The narrow panel retains the slider and ratio, and the web page iframe does not display the invalid local text zoom control. The independent link preview only covers its own rectangle in the lower left, without displacing the main editing area; the dividing line of the upper function bar stops at the top of the preview. Zooming is based on the actual font size of the central document, and adjusts the Markdown and source code content, without changing the width and height of the panel or the font size of the central document. The preview itself can scroll up and down, left and right, and scrolling and zooming do not move the central document.

The sidebar previews text files. If a result now points to a binary file, the preview explains why it cannot display the text. Markdown links appear as text here. Read-only Markdown resolves relative image paths from the document’s directory. The target must be inside the workspace, or inside the document’s directory when viewing a standalone file. Open a loaded image to enlarge it. Missing and external images show an unavailable indicator. Mermaid uses Typora’s bundled library and current theme in an isolated instance. Invalid diagrams retain their source, and a match in the diagram source shows the selected text. The right-hand document minimap takes its image and diagram pixels from the reading view it tracks. See [Images and diagrams in read-only Markdown](../docs/link_preview.en.md#r088-images-and-diagrams-in-read-only-markdown).

When you open or preview a match in the editor, Search checks that the file still exists and contains text, then verifies the match against the current content. Open files use their existing native Markdown or Monaco buffer. If the match is stale, the Search panel prompts you to refresh and preserves your draft. Markdown headings, paragraphs and fences keep their native rendering. If a selection spans editing regions that cannot represent it accurately, Search reports the reason.

The panel reuses the include/exclude glob, case sensitivity, whole word matching, regular expression, and ignore rules from the workspace search. File range and resource limits are described in [Workspace Search and Replace](#section_e7266e1e8041). After changing the search range, the results are re-displayed, and the file type continues to use the same mapping. Files containing the same text appear as separate groups.

Search finds **occurrences of text in the workspace**. Functions with the same name, comments and prose can all match. Use language navigation in a source editor to find symbol definitions, declarations or references.

<a id="section_008d61f87c20"></a>
## 1.5\_Git\_Graph commit relationship diagram

Click the **Source Code Management** icon on the left activity bar, or press `Ctrl + Shift + G`, to open Source Code Management in the original main sidebar; the central document remains open. The icon is by default located after Files, Search, and Outline, and can be dragged to adjust the order. The **Commit Graph** in the main sidebar, the **Git Graph** in the status bar, and the Commit Graph command in the command panel open the Git Graph in the original tab bar at the top. The main sidebar, document content, Commit Graph, and Diff Editor reuse the same workspace layout.

| Read or operate the target | Entry |
| --- | --- |
| View commits, references, stash, and uncommitted changes | Commit Graph; branch box supports single selection, multiple selection, and glob |
| Compare any two versions | Click the first one, then Ctrl / Cmd click the second one; you can also select the workspace |
| View differences, history files, and paths | Click a file to open the central Monaco Diff, display the inline or left-right versions according to the editing group width; right-click to view the file history and operations |
| Create branches, merge, rebase, tags, stash, etc. | Right-click on the corresponding node or reference, preview the parameters, and then execute |
| Fetch, Pull, Push, and remote URL management | Main sidebar ellipsis → Get, Pull, Push, Remote |
| Stage, unstage, commit, and conflict resolution | Main sidebar file grouping, commit message, and ellipsis menu |
| Continuous review of a single commit or interval | Details of the start of review; from the command panel to resume or end |
| Graph, keyboard shortcuts, default operations, shared configuration | Settings |

The complete collection of results, operation options, keyboard shortcuts, and VS Code host differences are all maintained in [Function Comparison and Operation Instructions](git_graph_features.en.md#section_403c9cb60b4c). History reading and actual writing share the system Git; refresh is read-only, and network synchronization and modification operations are initiated by the user from within the graph.

The standard installation includes the pre-built implementation, no additional Node.js is required. Git defaults to looking for it in the PATH of the Typora process, and can also be specified in the local settings within the graph. The installer does not write fixed paths or modify the system PATH. Configuration check report `git_graph_features` and `git_graph_runtime`, and requires that the complete functionality of the main sidebar, Monaco Diff, etc., the release summary, and the persistent core assets are all consistent. If Git is missing, the graph provides a prompt, but other reading enhancements can still be used.

The default initial read is 300 entries, and continue to load 100 entries; the central Commit Graph supports automatic pagination, and the sidebar uses 'Load More'; the boundary settings are seen in [Graph Configuration Verification](../docs/git_graph_configuration.en.md). The read timeout is 30 seconds, write operations are 5 minutes, and the maximum output per session is 16 MiB. The detailed boundaries of display, conflict protection, signature, and platform verification are seen in [Host Differences and Verification Boundaries](git_graph_features.en.md#section_391a75579953).

The central Commit Graph arranges the density and information order of the classic Git Graph: the single-line toolbar has a border height of 41px, the five-column header has a height of 31px, the commit line and graph track have a height of 24px; the top uses a single-line branch filter, remote branch switch, and right-side icon operations, and the main content is fixed as **Graph, Description, Date, Author, Commit** five columns, and the reference tag is placed before the description. After clicking a commit, the details are immediately below the selected line, with the left half showing the commit information and the right half showing the changed files, and the rightmost using a 32px icon bar to switch between the file tree/list and perform related operations. The details default to follow the commit line, but can be changed to bottom docking in the settings; the column width of the header is still draggable and saved according to the repository. The toolbar has 20px actions, 18px regular icons, and 24px buttons and 20px icons according to the role; the central Graph uses an extended exclusive geometry, and the SCM sidebar is still 22px line height.


<a id="section_dbc1680cdbda"></a>
### 1.5.1\_Main sidebar and Chinese menu

Source code management and the file tree, outline share the left original area. Click the icon for the current expand function to collapse the sidebar, then click to open it again; click other functions directly to switch content. The bottom no longer displays the repeated 'Show / Hide Sidebar' button, drag the original sidebar divider line to adjust the width.

The title area of source code management is high **35px**, the commit message box is high **30px**, and the commit button is high **26px**; buttons are arranged directly below the commit, without retaining additional file filter boxes. The view title and file line are high **22px**; two resource groups use 13px regular font weight and their own 16px official folding arrows, empty groups can also be switched. Overall changes and commit title arrows are in the same column, the commit button icon inherits white. Files use official common icons, the status column is 16px; inline operations are displayed when hovering, selected, or focused; they are independent columns and use opaque row backgrounds, the name is abbreviated and does not penetrate the icon.

The Git Graph interface text is provided in pairs of simplified Chinese and English through keys constrained by types; according to the explicit workbench language or Typora's appLocale, the interface language is switched, the panel, source code management, hints, menus, settings, confirmation boxes, and error messages are all switched. Branch names, commit numbers, paths, Git parameters, and user input keep their original values and are not translated.

Files are only divided into **staged changes** and **changes** two groups, new files and conflict files are placed in the 'changes' group, and are distinguished by inline status. When the same file has both staged and unstaged modifications, it appears in two corresponding groups: clicking the staged file compares HEAD with the staging area, and clicking the regular changes compares the staging area with the disk workspace. The first commit and new files use an empty file as the left reference.

The `+` / `−` on the file line and the right-click 'stage / unstage' directly execute; the group button only processes files in this group, and the rename operation simultaneously processes the original path and new path. In the commit message box, `Enter` is line break, `Ctrl + Enter` is the same as clicking **commit**, only commits staged content; an empty staging area does not automatically stage files. After success, the message is cleared, and after failure, the message is retained and the error is displayed. The message box grows with the content, and on the right, a dropdown provides commit options and modify the last commit.

The 'changes' group's revert button opens **discard all changes**, first lists the exact files in this group, confirms and restores tracked files to the staging area version; untracked files default to moving to the system recycle bin, which can also be canceled by unchecking, and only discard tracked files. The right-click **discard changes** uses the same process, but only processes the selected files. The staged content remains unchanged, and if the file changes after preview, it requires re-preview; recycle bin failure does not convert to permanent deletion.

New files are displayed as `U` in the 'changes' group, clicking `+` or right-clicking **stage changes** enters the staging area. Right-clicking **add to .gitignore** appends the exact path rule of the file to the root file of the repository, retains the original rules and disk files, and does not automatically stage `.gitignore`. Tracked files do not provide this ignore entry to avoid turning 'ignore' into a covert removal of the index.

Source code management's lower area defaults to expand **commit graph**, directly displays real commit lines, references, and history; clicking a commit expands the files of that modification, clicking a file opens the difference in the center, and both commits and files support right-click operations. Drag the divider line between the upper and lower partitions to adjust the height. The open button in the commit graph title bar can enter the central complete commit graph tab, providing filters, comparisons, and detail layouts; the central graph no longer copies the active bar and source code management bar.

The sidebar history uses 11px track spacing, 22px line height; each line calculates the graphic width based on the current existing tracks, and earlier multi-branch does not leave large blank areas for subsequent single-line commits. The expand arrow column is no longer occupied before the commit, and after expansion, it directly lists the files, without increasing the total number of lines. The file line has a file icon and aligned status; the commit description is prioritized to display, references use colored rounded tags with icons, the current reference is highlighted, and long names are abbreviated.

Top ellipsis checkbox **Repository / Changes / Commit graph** display; the ellipsis next to the 'Changes' title provides Git operations. The Commit graph title bar provides branch range, locate current commit, get, pull, push, refresh, and more, with a narrow bar collapsing network actions into a more menu. The Commit graph file can be switched between **list view / tree view**, directories can be collapsed; the changes list supports sorting by name, path, or status. The operation slot and status column are fixed, and hovering does not change the column position. SCM files provide open, discard, and stage operations; the diff view can return to the file via the open file button.

The bottom left status bar displays the current branch, uncommitted marker `*`, upstream ahead/lag count, and commit graph entry. Clicking the branch selects the target to checkout, right-clicking manages the current branch; clicking sync parses the current branch and upstream via common commands, with the unique target pulling and pushing directly, stopping if pull fails or conflicts occur, and skipping push if there are no pending commits to push. When there is no upstream, the release icon is displayed, and the release target is parsed according to the configured remote; when multiple candidates exist, choose one. The sync entry right-click provides get, pull, push, and remote configuration. Status refresh only accesses local Git. The Git Graph tab uses branch icons, and the entry reuses the already opened repository tab.

Ellipsis and sidebar right-click menus use Chinese, grouped by **View and Sort, Commit, Changes, Pull and Push, Branch, Remote, Stash, Tag**. The clone, checkout, Git output, commit graph, repository terminal, and admin terminal entries are provided. The branch, remote, stash, and tag submenus use real objects of the repository. Mouse hover or `→` expands the submenu, `←` returns, `↑` / `↓` moves, `Esc` closes. Right-clicking a file provides open changes, open file, timeline, path copy, file explorer location, stage, and discard changes; ordinary files in the file tree can also directly open the history and changes of their respective repositories.

<a id="section_5d4cecdbee32"></a>
### 1.5.2\_Central Diff Editor and File Timeline

Clicking a change file opens **Monaco 0.56.0 Diff Editor** directly in the original edit tab bar. Before and after changes, open version / file, find, and more use 16px icons, 24px buttons, placed to the right of the associated edit group's tab row; switching tabs synchronizes the group's actions. Only 26px high and 13px font version path line is retained below the tab. When side by side, they display old and new versions; when inline, the old and new versions are displayed in the same line with the mode entry, and the main content uses a single-column diff.

Default enable **Inline view when space is insufficient**: when the actual diff editor width does not exceed 900 CSS px, it is inline; when it exceeds 900 CSS px, it recovers to side-by-side. Dragging the divider line within the edit group triggers the change, without considering the entire window width or percentage. **Inline view** is an independent manual option; after selection, it remains inline even if the group becomes wider. The auto-narrow option can be independently switched on or off. The default ratio of 0.5 for side-by-side only determines how much space each version occupies, and the middle divider line can still be dragged. Mode switching retains the selection and scroll position. Source see [VS Code Design Baseline](../docs/vscode_design_baseline.en.md).

Both modes display complete source code, line numbers, and syntax highlighting. Deleted, added, and in-line changes are marked with different colors. When side by side, empty lines automatically align, and each column retains an 8px narrow vertical scroll bar and synchronizes the longitudinal scroll. The horizontal scroll is independent. The native Monaco diff overview occupies 30px, with two 15px areas marking deleted and added, and clicking them locates the changes. Git diff closes the full-text thumbnail; ordinary single-file source code and single-version viewing continue to provide clickable and draggable thumbnails.

Tab row **more** menu items include inline mode when space is limited, hide modified areas, show moved code blocks, ignore leading and trailing whitespace and accessibility differences viewer; reading forward and backward between files, refresh differences, and switch the sidebar also remain in this place. `F7`／`Shift + F7` enter and read backward／forward in accessibility differences, regular forward／backward changes use tab row arrows. Right-click differences also provide copy, select all, find, auto-wrap and Git operations for the selected file. `Ctrl + F` is handled by the diff editor, Monaco find suggestions use Chinese. Same files and version combinations reuse tabs, refresh content retains the viewing position; split view, close and drag use the original tab menu in the workspace. All layer validation results are unified in [Feedback Review Record](../docs/feedback_review.en.md).

**File History (Timeline)** is a separate edit tab. It shows commits by file, continuing to track along the path before renaming; clicking the history compares the file before and after the commit. The first addition and deletion are displayed as empty left and right respectively. History source files remain read-only, current workspace differences are also used for review; modify the document content please use **Open File** to return to Typora. Current no support for selected line staging, three-way merge editor or direct file saving in the right side of the difference.

Monaco's code, simplified Chinese interface, icons and browser Worker are all embedded in the pre-built bundle, no CDN is required at runtime, and no additional Node installation is needed. It is part of two independent editing surfaces with TextMate C/C++ code highlighting in Typora's document content.

<a id="section_a2a465c0b8fd"></a>
## 1.6\_ Integrated terminal, administrator entry and divider

Click the bottom terminal icon or press **Ctrl+`** shows or hides the bottom panel while retaining the shell and output;**Ctrl+Shift+`** to create a new terminal. Regular new creation uses the current workspace directory, right-click entry in Explorer uses the selected directory, and the entry explicitly labeled "Repository Root Directory" queries the Git root directory.

The panel has a compact icon toolbar, session list, split／merge, rename, color／icon, find, clear, restart and terminate. Drag the top boundary to adjust height, supports maximize／restore; it can move the same session to the editor and back, keeping the original PTY and xterm. Theme changes only update the display, not clear the output or restart the process.

**Ctrl+Shift+C / V / F** respectively copy, paste and find; regular Ctrl+C sends an interrupt when no selection is made. Before pasting multiple lines, content confirmation is displayed, and the keyboard shortcuts for the document content in the terminal focus are given to Shell. Settings support custom Shell parameters, project relative working directory, environment variables, as well as font, cursor, scroll, list position and input behavior. Complete entry, configuration example and unimplemented differences are seen in [Terminal Operations and Configuration](../docs/terminal_operations.en.md).

Terminal uses [xterm.js](https://github.com/xtermjs/xterm.js) and [node-pty](https://github.com/microsoft/node-pty/tree/1.1.0). When terminating a session or truly closing the host window, the process is recycled. When closing Typora, the old process and buffer are not restored. **Administrator Terminal (UAC)** starts an independent PowerShell with system elevation, regular integrated terminal and Typora itself do not elevate; automatic verification does not execute administrator authorization.

Read-only history dual-column, changes／commit graph in source code management sidebar, and workspace editing group continue to use their own draggable dividers. The central Git Graph defaults to placing details below the selected commit line, retaining the existing optional bottom dock; the edge of the five-column header can be directly adjusted for each column's width, and right-clicking the header provides **Reset Five-Column Width** and complete settings entry.

The Git Graph's commit, branch, remote, tag, stash, unstaged lines, changed files, and blank area menu all provide **Configure this right-click menu**. Check the items you want to display, and changes are saved immediately in the current repository configuration; `hidden_actions` in `commit:branch_create` means the item is hidden only in the commit menu, and `branch_create` alone means it is globally hidden. The configuration entry is always retained to prevent the possibility of being unable to recover if all operations are hidden.

<a id="section_d61410d97cc0"></a>
## 1.7\_Terminal Run, Installation, and Verification

The Windows Integrated Terminal requires Windows 10 1903 or later versions, x64 or ARM64. It has been tested on x64 Typora `1.14.9` and completed PowerShell continuous prompt and history scrolling regression on Windows 10 22H2 / Typora `1.14.10`. The ARM64 runtime file comes from the upstream pre-built version and has not yet completed ARM64 real machine verification.

The installer discovers Typora and the user directory through the system environment. The frontend dependencies are locked to xterm.js `6.0.0`, FitAddon `0.11.0`, SearchAddon `0.16.0`; the original JavaScript of node-pty `1.1.0`, MIT license, Windows Node-API module, and accompanying ConPTY DLL/OpenConsole are saved in `dist/terminal_runtime/`, generated by `scripts/build_terminal_assets.mjs` from the locked npm package and accompanied by a SHA-256 list. The installer does not compile native modules, does not download or copy private files from already installed VS Code. ConPTY 1.23.251008001 comes from the same locked node-pty package, Microsoft copyright/MIT declaration is retained with the runtime file, and the upstream is [Windows Terminal](https://github.com/microsoft/terminal). The terminal passes real Windows backend information and responds to DA1. Specific version differences and Win10 acceptance boundaries are seen in [R006.10](../docs/terminal_operations.en.md#section_efb5f165b529).

When running independently in the background, it is fixed to Node `24.20.0`, official source and x64 / ARM64 ZIP, and executable file digest are seen in [Runtime List](./node_runtime.json); the source is [Node Official Distribution](https://nodejs.org/dist/v24.20.0/). The first configuration download is about 38 MB of architecture corresponding ZIP, and after verification, only `node.exe` and `LICENSE` are extracted. The runtime file is installed into Typora's user data directory `linux_note_enhancements/terminal_runtime/`, does not depend on the system Node, and does not modify PATH. In offline environments, the same official ZIP can be placed into the directory pointed to by `TYPORA_TERMINAL_CACHE`; the default cache is discovered through the system local application data directory. Cache and extracted files still need to be verified through digest.

The Typora editing page does not support the background emptying thread of node-pty, so each session uses a separate Node background process, passing input, output, and size through IPC; output uses a confirmation and pause mechanism to limit accumulation. Tab switching does not destroy processes; processes are cleaned up when IPC is disconnected or a close command is received. The run file, bundle, and workspace core are checked, backed up, installed, and rolled back together. Installation retains reading positions, Git reviews, and existing product settings; old plugin conflicts are pre-checked before writing, and parallel running is not guaranteed.

`test_terminal.mjs` Verify real background processes, special character working directories, input and output, size, exit, environment isolation, and UAC command encoding. `test_terminal_interaction.cjs` Use hidden Electron to send real mouse and keyboard, verify input, arrow key history, Ctrl+C, copy, find, menu, and window scaling. `test_reading_native.ps1 -suite terminal` Then, in the real Typora window of the temporary repository, check sessions, switching, split view, and recycling; `-suite git`, `-suite reading`, and `-suite paths` continue checking original functions. Manual interaction with admin UAC and ARM64, native Linux environment are not within the scope of already passed acceptance.


Deployment verification entry: `scripts/test_install_windows.ps1` Check installation, reinstallation, rejection of damaged summaries, migration, recovery, and failure rollback in the fake installation tree and isolated APPDATA; `bash scripts/test_workspace_install.sh` Check Bash/Python transactions and simulated Linux branches. Schema 4 covers rejection of native_profile encoding, field recovery, concurrent summary conflicts, retirement asset backup recovery, and failure rollback. Python tests executed on Windows cannot replace the permissions and discovery verification of native Linux.

Current results, installation verification, and previous baselines are seen in [Feedback Review Record](../docs/feedback_review.en.md). The conflict between the physical keyboard and native menu accelerator still needs independent verification; hiding Electron or private native instances' synthesized keys does not prove this layer has passed. Complete platform and delivery information is seen in [Development Handover](../docs/development_handoff.en.md).

The workbench menu, activity entry, file tabs, Git, file management, search, and terminal share default hover and keyboard focus feedback. Special controls retain their own size, shape, and business state. The Git sidebar's commit information uses a card with movable and copyable commit numbers. Development integration and independent overwriting are seen in [Interaction Design](../docs/workspace_interaction.en.md).

The operation of the commit graph appears immediately when hovering or focusing on the row; the 'Always Show Commit Graph Row Operations' in Graph settings can be changed to always visible. The details card is placed outside the full list and scrollbar, using compact layout and indicator corner. Differences with VS Code's built-in Graph default configuration and others are seen in [Configuration Comparison](../docs/git_graph_configuration.en.md).


<a id="section_5d00e3a7dbcb"></a>
## Zoom In for Images and Charts

Markdown document content and images displayed in the history of reading, the 'Full Screen View' icon is displayed in the upper right outside of the image when the mouse hovers, and the small image displays the same full screen icon. The button does not occupy the line height of the document content, and the mounting and hovering maintain the original spacing between the image and the preceding and following paragraphs; it hides when the mouse moves out, and it is also displayed when the keyboard is focused. The floating layer is positioned with the original image and scrolls with it, and the image and Mermaid use the same entry layout and style. It is also possible to double-click the image to open the large image, and a single click is still used for selecting the image. After opening, it can be zoomed in, zoomed out, dragged, adapted to width/screen, or restored to 100%; Ctrl + scroll wheel zooms in, and Esc exits and restores the cursor/selection before opening; it can be directly continued to edit; if opened from the keyboard entry, it returns to the entry. The image defaults to fully adapting to the screen, and the small image maintains its natural size. Mermaid and the image share the viewer.

`reading_image_viewer.ts` is responsible for the image source, `reading_media_entry.ts` and `.css` uniformly manage the entry of images and Mermaid; the button is saved outside the document content, and it does not insert inline placeholder or image packaging. `reading_media_viewer.ts` uniformly manages the copy, zoom, focus, theme, and close. Read-only Markdown in search and link previews uses `reading_markdown_images.ts` to resolve relative image paths and shares the same image viewer. The design and regression see [Image and Chart Zoom View](../docs/reading_media_viewer.en.md).

Recent Projects: The 'Open Recent' menu item displays the full path grouped by directory/file, and Ctrl+R filters and removes individual items; clear before confirmation, only clear history. Determined invalid projects are removed when selected, offline or permission failure are retained, see [Recent Open Design](../docs/recent_open.en.md).

<a id="section_48e99d4b5db5"></a>
## According to commit updates and installation permissions

Current public version 2026.09.23.15 (native is already installed, normal restart takes effect); code blocks update the native height measurement according to their own width and visibility, avoiding leaving large blocks of white space after expanding long code; path search no longer waits for explicit path stat before displaying the enumerated results, scan incremental and stale requests according to query isolation; the trailing whitespace of the terminal's last line is included in the line count calculation, panels/split view/editor uniformly avoid cropping after scaling; the × in the upper right corner of the shared popup window, the bottom operation is uniformly right-aligned; help menu check, download, verify, and install updates use shared progress bar; when the total download amount is known, display the percentage, and when the total is unknown, it is continuously active and displays the actual download amount. Check can be canceled and retried, and after closing the installation progress, it can be viewed again; background check reuses the same request, and after completion, it displays the results or the reason for failure. Windows updates use GitHub commit API and fixed SHA ZIP, no requirement for local Git, `.git`, or repository history. Download/extract to the `temp` in Typora user data, record the commit identity only after success, and new commits with the same number can still be updated; install immediately and manually restart. Installation checks actual target permissions, and if the target is writable, no elevation is required, protected entry explains the reason and requests one-time system authorization, and cancel retains the original installation. Configuration and backup are still managed by standard installation transactions, see [Update Design](../docs/workspace_update.en.md) and [Installation Permissions](../docs/installation_design.en.md#section_5201c9d6ce13).

Commit details popup and menu share GitHub/Gitee/GitLab/Bitbucket web recognition, multiple candidates one-time selection; no remote, local, or unknown hosting platform does not generate guessed commit URL, see [Commit Webpage](../docs/git_commit_web.en.md).

Cross-window handover acceptance using `scripts/test_drag_windows_native.ps1`: independent native host explicitly enables recovery of last file, saved/unsaved source code and Markdown each 20 times dragged out/merged, with 10 rounds merged to existing same-file target and 10 rounds reverted to empty target; check only specified files in the attached window, no modal/failure notifications, source disk remains unchanged and the empty attached window actually exits. Normal re-open recovery separately uses `scripts/test_workspace_sessions_native.ps1` to verify the second process reading the disk record. Native input is renderer event, physical cross-screen input still needs on-site verification. See [Drag Design](../docs/drag_and_windows.en.md#section_f1021bd6e5ac).

When the terminal scrolls upward, the old output usually disappears, typically involving scroll history capacity: code defaults to 1000 lines, which can be adjusted to 100000 lines in the terminal settings; increasing the size cannot recover the eliminated content. It is managed by xterm buffer, not panel height limitation, resource impact and already verified boundary see [Terminal Scroll History Explanation](../docs/terminal_operations.en.md#section_f73b182aa8ea).

<a id="section_7af7fba9f4c5"></a>
## Module refresh isolation and Git lifecycle

Git command execution only occupies the associated repository, confirms the local feedback progress and results; SCM, Graph details and historical files share the same visual list, preserving complete data and bottom-line navigation. Uninitialized directories, first commit, ordinary subdirectories, nested repositories, worktree and errors are separately identified. Testing covers data results and other modules that can interact during refresh period, see [Architecture and Acceptance](../docs/workspace_responsiveness.en.md).


2026-09-22 R071.1: SCM welcome page independently presents scan, empty repository, error and ready status, initialization progress is not dependent on the visibility of the commit area; main button shares the same theme color. Operations and geometric upstream sources, classification verification and restrictions see [Responsive Design](../docs/workspace_responsiveness.en.md) and [Current Evidence](tests/evidence/git_welcome_20260922.json).

<a id="section_56d149bfebb5"></a>
### Win10 PowerShell continuous enter history (2026-09-22)

2026.09.22.9 in fixed xterm 6.0.0 adds ConPTY full-screen normal buffer SU history patch, fixes the problem of continuous empty enter prompts being directly deleted. `vendor/xterm/SOURCE.json` records the source, original package summary and reproducible command; build verification original package and generated bytes, MIT declaration is installed with the release list. Alternative screen, local scroll area, non-ConPTY maintains original semantics, default capacity remains 1000 lines; see [R006.10 Design](../docs/terminal_operations.en.md#section_4b8b0223d559).

2026.09.23.4 (R070.5/R070.6): SSH connection directory is grouped by computer/account, supports custom alias and search, terminal explicitly selects other saved connections. File connection and PTYS share the same authentication coordinator, Windows credentials and plaintext viewing vault password are independent; reset viewing domain retains automatic login. Host key is verified by OpenSSH, does not save verification code or host trust response, is not input password in PTYS.

2026.09.23.16（R070.7）：Git controller captures the current local/SSH file provider, repository history is isolated by connection, displays remote paths; actively searches using a directory selector and scans at least one level of subdirectories. Remote selector supports path input, ancestor jumping, selection and confirmation, and background focus restoration without closing it. Switching between local or other SSH identities walks the common workspace transaction, and terminal, Git, search, and file tree are simultaneously transferred. See [SSH service object design](../docs/remote_ssh.en.md#section_f325ee25ef40).

2026.09.23.18（R034.3/R067.1）：Read-only Markdown uniformly uses the current document theme; Git comparison and history pages support forward and backward navigation and closing/reopening after opening the original file. Editor, independent preview session, and function panel are connected according to [unified classification](../docs/navigation_history.en.md#section_0abe526f1e80), and theme and history are no longer implemented separately by each view.

<a id="section_434054e3028f"></a>
## Operation instructions

Normal restart after installation will enter the skipable step-by-step tutorial; "Help → Operation Guide" can be revisited, and "Help → Operation Instructions and Keyboard Shortcuts" opens the offline instructions in the installation package. Preview/persistent tab, content zoom, Git, terminal, and default key positions are seen in [Operation Instructions and Keyboard Shortcuts](../docs/user_guide.en.md).

---

English · [Simplified Chinese](README.md)
