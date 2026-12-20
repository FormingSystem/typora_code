# Typora Code

English | [Simplified Chinese](README.zh-CN.md)

Typora Code adds a project workbench to Typora: document tabs, split views, source editing, workspace search, Git review, and integrated terminals in the same window as the native Markdown editor.

[Watch the demos](#workbench-demos) · [Install on Windows](#install-on-windows) · [User guide and shortcuts](docs/user_guide.en.md)

[![Dark workbench showing a Markdown tide chart and station table on the left and the TypeScript calculation on the right](assets/images/workbench/en/workbench.png)](assets/images/workbench/en/workbench.png)

This is an independently maintained community project. It is not an official Typora or Visual Studio Code product. Install and license Typora separately. The workbench takes design inspiration from Visual Studio Code; it does not provide a VS Code extension host.

## Features

| Area | Available behavior |
| --- | --- |
| Documents | Tabs, split views, reading positions, shared back/forward navigation, and per-workspace session restoration |
| Explorer | Files, open editors, and a timeline; single-click previews a file, Alt+click keeps it open, and editing promotes a preview to a persistent tab |
| Source editing | Monaco editing, encoding and line endings, language services, symbol outlines, and source navigation; external language servers are configured separately |
| Search | Filename/path search and workspace content search; click a match to preview it in the editor, double-click or press Enter to keep it open |
| Markdown | Native Typora editing, heading outlines, a minimap, code copying and folding, and image/Mermaid viewers |
| Visual code blocks | Local SVG/HTML, DOT, WaveDrom, Vega/Vega-Lite, ECharts, PlantUML, math, and flow/sequence; explicit HTML/JS and React JSX/TSX execution |
| Link previews | Independent reading history, pinning, resizing, zoom, and read-only split previews; local content follows the active theme |
| Git | Changes, staging, commits, branch history, a commit graph, file history, and source/rendered Markdown comparisons |
| Terminals | Windows shells, multiple sessions, split terminals, search, complete-session log saving and continuous recording, and terminal settings |
| SSH | One local workspace or one SSH connection per window, shared by files, search, Git, and the default terminal |
| Settings and extensions | Searchable settings, native preferences, and supported community plugins with their original settings owners |
| Updates | ZIP updates with installation checks and backups; install immediately, then restart manually |

Markdown splits share one active native Typora editor; the other splits provide previews. Source tabs can be edited and saved independently. Install first-party language support in Extensions to prepare private tools automatically, or configure an existing language server. Third-party plugins, external commands, and language servers retain their own capabilities and limitations.

## Install on Windows

1. Install [Typora](https://typora.io/) and check that it opens documents normally.
2. Download the complete repository using **Code → Download ZIP**, then extract it. Keep the included `enhancements/dist/` directory. Normal installation does not require a source build or a system Node.js installation.
3. Save your documents and run `install_windows.cmd` for graphical setup with optional user PATH and file/folder context menus. The first installation downloads and verifies a pinned private Node runtime. Keep the reported backup location.
4. Run the read-only check below. After `status: OK`, restart Typora normally to load the installed files.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\check_windows.ps1
```

The installer requests Windows elevation only when the actual target requires it. Cancelling elevation keeps the previous installation. Installation does not close your windows or hot-replace an already running workbench.

To uninstall on Windows, save your documents, exit Typora, and run `uninstall_windows.cmd`. The public uninstaller restores a compatible pre-installation backup, or removes the loading entry when no compatible backup exists. It preserves documents, settings, themes, and plugin caches. Use `uninstall_windows.ps1 -check_only` for a read-only preview. Use `restore_windows.ps1` for a version rollback.

See the [installation guide](docs/installation.en.md) for offline preparation, write locations, updates, recovery, and other platforms. Windows x64 is the primary validated environment. Windows ARM64, MSYS2 UCRT64, and Linux have outstanding native acceptance work; Linux currently has no bundled integrated terminal runtime. macOS and Windows 32-bit are outside the current installer scope.

## Using the workbench

Start with the [user guide and shortcuts](docs/user_guide.en.md). The Help menu provides the installed offline guide and onboarding tutorial. The workbench supports English and Chinese and follows Typora by default. Choose a display language in Settings and restart normally to apply it; offline help uses the same language.

Use **File → Open Folder** to select a project. Use the lower-left gear or `Ctrl+,` for settings. `Ctrl+P` finds files, `Ctrl+Shift+F` searches content, `Alt+B` toggles the sidebar, and `Alt+Left/Right` navigates editor history. Typora's Markdown shortcuts remain available, including `Ctrl+B` for bold.

The authoritative version and release notes are in [release.json](enhancements/release.json). An installed version takes effect after all Typora windows are restarted. Unpublished local candidates are not available from GitHub.

## Workbench demos

In the Tidewatch sample project, the high water threshold has changed from 3.8 to 3.5 metres. Follow the change through the code and documentation. A yellow halo follows the pointer and an orange ring marks each click. Select a GIF to view it at 1920×1080.

### Open source code beside a document

With `README.md` open, right-click `tides.ts` in Explorer and choose **Open on the right**. The chart and station table stay on the left while you edit the calculation on the right.

[![The pointer opens the context menu for tides.ts and chooses Open on the right to split the workbench](assets/images/workbench/en/split.gif)](assets/images/workbench/en/split.gif)

### Find the line that defines a constant

Click the magnifying glass on the left and type `HIGH_WATER`. Click the first match under `tides.ts`. The editor selects the constant on line 11. Double-click a match or press Enter to keep the tab open.

[![Search finds five matches across three files. Clicking a match in tides.ts selects the definition with the value 3.5](assets/images/workbench/en/search.gif)](assets/images/workbench/en/search.gif)

To check another match without leaving the current document, right-click the result and choose [Preview Match in Sidebar](enhancements/README.en.md#sidebar-preview).

### Review the table and source in Git

Open **Source Control** and click `rules.md` under **Changes**. The index is on the left and the working tree is on the right. Check the threshold in the table, then click **Markdown render comparison / source code comparison** in the upper right to confirm the code block also uses `3.5`.

[![The pointer opens the Git diff for rules.md, switches from the rendered table to Markdown source and returns to the table](assets/images/workbench/en/review.gif)](assets/images/workbench/en/review.gif)

[See the side-by-side screenshot and Git controls](enhancements/git_graph_features.en.md#markdown-review)

## Diagrams and interactive content

Use the corresponding fenced-code language for static diagrams. Renderers are bundled locally, with no online drawing service to configure. Click Run / Refresh for `html-live`, `javascript-live`, and `jsx`/`tsx`; ordinary JavaScript examples do not execute automatically. Native and shared reading previews support the new formats; native Mermaid/flow/sequence retain the host renderer.

For portable documents, prefer separate SVG assets with relative image references, native Mermaid fences and math syntax. Identify TyporaCode for tool-specific fences. Small media retains natural size; wide media shrinks proportionally and hover enlargement provides detail.

Open **Help → Operation Guide and Shortcuts → Visual code blocks** for offline examples, or read [Visual code blocks](docs/visual_code_blocks.en.md). Actions include source visibility, copying, refresh, and enlargement/per-diagram export for SVG output. Whole-document HTML/PDF export does not automatically convert every new fence. External data, fonts, icons, and arbitrary npm dependencies are not downloaded automatically. The guide records host-version and library-extension limits.

## Development

```powershell
cd enhancements
npm ci
npm run build
npm run check
npm run check:ui
```

Run `npm run check:all` for feature delivery. The [test workflow](tests/README.en.md) explains case selection, evidence and failure review.

Use this repository as the project root. Implementation lives in `enhancements/src/`; matching prebuilt assets live in `enhancements/dist/`. Build outputs include source and license provenance. Targeted UI tests use the existing runner, for example `npm run check:ui -- test_workspace_titlebar.cjs`.

Read the [contributor guide](docs/contributing.en.md) before changing behavior. Design records, developer handoffs, and historical verification records have separate English and Chinese pages with language links. A passing hidden-window test is not a substitute for native Typora acceptance or another platform's validation.

## License and attribution

Original project code, UI, documentation, themes, and installation scripts are released under **GPL-2.0-only**, except where otherwise noted; see [LICENSE](LICENSE). Third-party components retain their respective licenses and notices in `enhancements/vendor/` and `enhancements/dist/licenses/`.

Maintainer: **FormingSystem** · Contact: `lizhaojun97@qq.com` · [Project repository](https://github.com/FormingSystem/typora_code).

See the [copyright and contribution statement](COPYRIGHT.en.md). Your documents and other user files retain their own ownership and licenses.

---

English · [Simplified Chinese](README.zh-CN.md)
