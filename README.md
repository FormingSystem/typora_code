# Typora Code

English | [Simplified Chinese](README.zh-CN.md)

## Introduction

Typora Code adds a project workbench to Typora. Write in the native Markdown editor, edit the source beside it and use workspace search and Git to check that the two agree. The file tree, outline and terminal stay in the same window.

[![Dark workbench with a file tree, a Markdown tide chart and station table, and the TypeScript source on the right](assets/images/workbench/en/workbench.png)](assets/images/workbench/en/workbench.png)

**Figure 1.** The workbench. Compare the observations on the left with the classification function on the right.

Typora Code is an independent community project. It requires a separate installation and license for Typora. The workbench draws on Visual Studio Code conventions and does not include its extension host. For first-time setup, see [Install on Windows](#install-on-windows).

<a id="workbench-demos"></a>
<a id="features"></a>
<a id="using-the-workbench"></a>
## Feature guide

The illustrations show Typora 1.14.10 with Typora Code 2026.12.13.4 on Windows. In Tidewatch, a project created for this guide, the high water threshold drops from **3.8 metres to 3.5 metres**. Follow along with equivalent files in your own project.

Click any screenshot or animation to view the **1920 × 1080** original. A yellow halo follows the pointer. Orange rings mark clicks.

| Project and editor | Review and tools |
| --- | --- |
| [01 Explorer](#files) | [07 Link previews](#links) |
| [02 Tabs and splits](#tabs) | [08 Git review](#git) |
| [03 Source editing](#source) | [09 Terminal](#terminal) |
| [04 Search](#search) | [10 SSH workspaces](#ssh) |
| [05 Markdown](#markdown) | [11 Settings and extensions](#settings) |
| [06 Diagrams](#diagrams) | [12 Help and updates](#updates) |

<a id="files"></a>
### 01 Open a project in Explorer

Choose **File → Open Folder** and select the project root in the system dialog. **Explorer** lists the files on the left. Press `Alt+B` to hide or show the sidebar.

- **Open Editors** lists open tabs. Click a name to return to that file.
- **File tree** lets you browse folders. Right-click a folder to create a file or subfolder. Right-click an existing file or subfolder to rename it or copy its path.
- **Timeline** shows the available history for the current file. Select another file and watch the name in the Timeline header change.

[![Explorer with three open files, the expanded tidewatch folder and the history of README.md](assets/images/workbench/en/explorer.png)](assets/images/workbench/en/explorer.png)

**Figure 2.** With README.md selected in the tree, Timeline lists changes to that file.

<a id="tabs"></a>
### 02 Keep tabs open, split the editor and restore a session

**Browse files.** By default, a single click opens a preview tab. The next file you click replaces the unedited preview in that group. Hold `Alt` while clicking to keep a file open. Editing a preview also keeps the tab open.

<a id="open-source-code-beside-a-document"></a>
**Compare two files.** Open `README.md`, right-click `tides.ts` in Explorer and choose **Open on the right**. The chart stays on the left while you edit and save the source on the right. Press `Alt+\` to split the current editor group to the right.

[![The pointer opens the context menu for tides.ts and chooses Open on the right, placing TypeScript beside Markdown](assets/images/workbench/en/split.gif)](assets/images/workbench/en/split.gif)

**Figure 3.** Each group has its own tabs. Changing files on the right leaves the observations visible on the left.

Markdown panes share one active native Typora editor. Other Markdown panes display previews. The workbench remembers reading positions as you switch files. Use the top bar arrows or `Alt+←` and `Alt+→` to revisit previous locations.

**Resume work.** Press `Ctrl+,` and choose **Window → On startup → Restore last closed files and folders**. Once the saved preference appears, quit Typora normally and reopen it. Save your documents first. Session restore excludes unsaved text.

[![Window settings with Restore last closed files and folders selected and a confirmation at the bottom](assets/images/workbench/en/session.png)](assets/images/workbench/en/session.png)

**Figure 4.** The preference takes effect at the next normal launch. Choose “Restore last closed folders only” to reopen just the project folders.

<a id="source"></a>
### 03 Navigate source symbols and check the save format

Open `tides.ts` and click **Outline** on the activity bar. Select `classify` to find the thresholds, then `summarize` to see how the project uses the classification. The editor scrolls to each declaration and selects the symbol.

[![The pointer opens the TypeScript outline and selects classify, then summarize on line 19](assets/images/workbench/en/symbols.gif)](assets/images/workbench/en/symbols.gif)

**Figure 5.** The symbol tree and source selection agree. The highlighted name on line 19 starts the summarize function.

Source files open in Monaco. The status bar shows the save encoding, line ending and language mode. Click **UTF-8** to inspect the save encoding. After choosing **Apply**, press `Ctrl+S` to write the file in the selected encoding. Choose **Close** to leave it unchanged.

[![The Select save encoding dialog shows UTF-8 while the status bar shows CRLF and typescript](assets/images/workbench/en/encoding.png)](assets/images/workbench/en/encoding.png)

**Figure 6.** Save encoding and line endings have separate controls. Language mode affects highlighting and language services.

Symbol lookup and navigation depend on the language parser and project configuration. The C/C++ outline requires clangd. [Settings and extensions](#settings) let you install language support or point to an existing service. See [Source outlines and parsing](docs/source_outline.en.md).

<a id="search"></a>
### 04 Find a file by path or a reference by text

**Search by name or directory.** Press `Ctrl+P` and type `docs`. The default search matches file names and paths using fuzzy matching. Use the arrow keys to select a result, `Enter` to open it or `Esc` to cancel. To filter by file type, enable wildcards and enter `*.md`. Wildcards and regular expressions are mutually exclusive.

[![Typing docs in the top bar lists format.md and levels.md in the docs directory](assets/images/workbench/en/quick_open.png)](assets/images/workbench/en/quick_open.png)

**Figure 7.** Path matching finds both files because their parent folder matches the query.

<a id="find-the-line-that-defines-a-constant"></a>
**Search inside files.** With the editor focused, press `Ctrl+Shift+F` or click the magnifying glass on the left. Enter `HIGH_WATER`. Click the first match under `tides.ts` to preview the file at the definition. Double-click a match or press `Enter` to keep the file open.

[![Workspace search finds five matches across three files and the pointer selects the definition in tides.ts](assets/images/workbench/en/search.gif)](assets/images/workbench/en/search.gif)

**Figure 8.** Results are grouped by file. Line 11 defines the threshold as 3.5. The next match uses that constant.

**Keep your place.** Right-click a result under `rules.md` and choose [Preview Match in Sidebar](enhancements/README.en.md#sidebar-preview). Search uses the current contents of open files. Use the include and exclude fields to narrow the scope.

[![The sidebar displays the matching lines in rules.md while the editor still shows the chart in README.md](assets/images/workbench/en/sidebar.png)](assets/images/workbench/en/sidebar.png)

**Figure 9.** The matching line and current document remain visible together.

[Back to the feature guide](#feature-guide)

<a id="markdown"></a>
### 05 Navigate a long Markdown document by heading

With `README.md` open, select **East Pier**, **Data processing** and **Station summary** in **Outline**. The selected heading appears on the left. The shaded area in the minimap on the right marks the visible part of the document. When you switch to a source file, the same panel shows a [symbol tree](#source).

[![The pointer selects East Pier, Data processing and Station summary, moving from hourly readings to code and back to the summary table](assets/images/workbench/en/navigate.gif)](assets/images/workbench/en/navigate.gif)

**Figure 10.** Follow the selected heading, the text at the top of the editor and the moving indicator in the minimap.

**Edit text.** Use Typora’s Paragraph and Format menus. `Ctrl+B` still applies bold. With the pointer in the editor, hold `Ctrl` and turn the wheel to change the content font size. Use `Ctrl+=` and `Ctrl+-` to resize the workbench interface.

**Read a long code block.** Hover over the block or move keyboard focus to **Expand All Code** at its lower right. Expand it to read the rest of the function. Choose **Collapse Code** to restore the height limit. Folding preserves the source. Use the copy button to copy the example.

[![A long block in Data processing has its own scrollbar and an Expand All Code button in the lower right](assets/images/workbench/en/code_fold.png)](assets/images/workbench/en/code_fold.png)

**Figure 11.** The block is collapsed. The button changes the visible height of this block alone.

<a id="diagrams"></a>
<a id="diagrams-and-interactive-content"></a>
### 06 Read a diagram, test a value and inspect an image

**Read the rule.** Open `docs/levels.md`. Follow the Mermaid diagram from left to right. Take the daily peak for each station. A peak of at least 3.5 metres is High. A peak of at least 3.0 but below 3.5 is Watch. Anything lower is Normal.

[![A Mermaid flowchart has two decisions above a single-reading example with a Run / Refresh control](assets/images/workbench/en/diagrams.png)](assets/images/workbench/en/diagrams.png)

**Figure 12.** The flowchart is visible. The interactive example below it is waiting for you to start it.

**Test a reading.** Check that you trust the code, then click **Run / Refresh**. Click different points on the slider and compare the reading with the label on the right. This `html-live` example classifies one reading without changing the station table.

[![The pointer moves the slider from 2.4 metres to 3.2, then 3.6 and back to 2.4](assets/images/workbench/en/diagrams.gif)](assets/images/workbench/en/diagrams.gif)

**Figure 13.** The result changes to Watch at 3.2 metres and High at 3.6. Moving back to 2.4 restores Normal.

**Enlarge the diagram.** Hover over the Mermaid diagram and use the magnify button to open the viewer. Choose **Fit width** to read the branch labels or **Fit screen** to see the whole chart. Press `Esc` to return to the text.

[![A full-screen flowchart with zoom, Fit width, Fit screen and Exit full screen controls](assets/images/workbench/en/viewer.png)](assets/images/workbench/en/viewer.png)

**Figure 14.** Trace a decision path in the viewer, then return to the document.

**Open an image on its own.** Select `docs/stations.svg` in Explorer. Position the pointer over a peak, hold `Ctrl` and turn the wheel to zoom in. Drag with the left mouse button to pan. Select **100%** to restore the original scale.

[![The stations.svg tab shows two tide curves and a zoom level of 149%](assets/images/workbench/en/image_tab.png)](assets/images/workbench/en/image_tab.png)

**Figure 15.** The chart fits the width of its tab. The blue curve peaks first at 09:00, followed by the green curve at 10:00.

**Choose a format.** Put the language name on the opening fence of a Markdown code block. Bundled local renderers handle static SVG, HTML, DOT, WaveDrom, Vega, Vega-Lite, ECharts and PlantUML. Typora handles Mermaid, flow, sequence and math. Start `html-live`, `javascript-live`, `jsx`, `tsx` and `react` blocks manually. Ordinary JavaScript fences display example code.

Hover over an enhanced code block such as SVG or DOT and use **More** to view or copy the source. Renderers that produce SVG support individual SVG export. For portability, link to exported SVGs with relative paths. Some fences require separate handling when exporting a whole document to HTML or PDF. Supply any external data, fonts and extra npm dependencies yourself. See the [visual code block guide and examples](docs/visual_code_blocks.en.md).

<a id="links"></a>
### 07 Preview a link without losing your place

Select the words **station rules** in `README.md`. With **Auto-preview selected links** enabled, a read-only view of `rules.md` appears at the lower left. Click the pin to keep it visible and drag an edge to resize it. A normal click in the document still lets you edit the link text.

[![The station rules link is selected and a pinned preview shows the table, calculation and sample readings](assets/images/workbench/en/links.png)](assets/images/workbench/en/links.png)

**Figure 16.** Check the rule beside the document. The preview’s back and forward arrows navigate its own history.

Click inside the preview and press `Ctrl+F` to find text. To edit the target, choose **Open source file**. For a longer comparison, right-click the link and choose **Side-by-side Preview Link** or **Stacked Preview Link** for a read-only split. Close the floating preview with its upper-right button. Sites that restrict embedding may need to open in your browser.

[Back to the feature guide](#feature-guide)

<a id="git"></a>
### 08 Review the table and source in Git

With Git installed, open a repository and click **Source Control** on the left. Check the branch in the status bar, then compare **Staged Changes** with **Changes**.

[![Source Control shows tides.test.ts staged and rules.md and tides.ts unstaged above the commit graph](assets/images/workbench/en/changes.png)](assets/images/workbench/en/changes.png)

**Figure 17.** Three files have changed. Only the test is staged. The rules and implementation still need review.

<a id="review-the-table-and-source-in-git"></a>
**Compare the rules.** Under **Changes**, click `rules.md`. The index is on the left and the working tree on the right. Find the high water threshold in the table. Click **Markdown render comparison / source code comparison** in the upper right and check that `HIGH_WATER` in the code block also changed from `3.8` to `3.5`. Click again to return to the rendered view.

[![The pointer opens the diff for rules.md, switches from the red and green table cells to Markdown source and returns to the table](assets/images/workbench/en/review.gif)](assets/images/workbench/en/review.gif)

**Figure 18.** The rule and the code should both say 3.5 metres. Keep 3.80 metres in the station summary. It is the measured peak at North Bay.

**Choose what to commit.** To commit the three files together, stage the reviewed changes to `rules.md` and `tides.ts`. Check that the staged list contains only the intended files, enter a message and commit. Unstage a file to take it out of the proposed commit. Discarding changes can erase work that has yet to be committed.

**Trace the origin.** Click **Git Graph** in the status bar. Select a commit to see its author, message and changed files. In the commit shown, click `README.md` to see the diff. To read the file as it stood at that commit, right-click it and choose **Open Right Revision**. For one file’s history, you can also start in [Timeline](#files).

[![A commit on main is expanded in Git Graph, with commit details on the left and README.md on the right](assets/images/workbench/en/history.png)](assets/images/workbench/en/history.png)

**Figure 19.** Uncommitted changes appear above the history. The selected commit changed only README.md.

[View the static comparison](assets/images/workbench/en/review.png) · [Git controls and version comparisons](enhancements/git_graph_features.en.md#markdown-review)

<a id="terminal"></a>
### 09 Split the terminal, find output and save a log

On Windows, choose **Terminal → New Terminal**. Check the working directory, then run `git --no-pager log --oneline --graph -7` in the repository. Click **Split terminal** and run `git --no-pager grep -n HIGH_WATER -- tides.ts rules.md` on the right.

With focus in the right terminal, press `Ctrl+Shift+F` and type `HIGH_WATER`. This searches the text still in that terminal’s buffer. Use the magnifying glass on the activity bar to search workspace files again.

[![The left terminal shows seven commits. The right lists occurrences of HIGH_WATER in two files and displays a find box](assets/images/workbench/en/terminal.png)](assets/images/workbench/en/terminal.png)

**Figure 20.** The two sessions run independently. The find box at the upper right searches only the right terminal’s output.

**Keep a record.** Right-click the terminal. If right-click is set to paste, hold `Shift` while right-clicking. Choose **Save Current Log…** to export all output received in the session as plain text. **Start Continuous Logging…** saves existing output first, then appends new output. Cancelling the file picker leaves the destination untouched. Check the log for sensitive information before sharing it.

[![The right terminal’s menu lists Save Current Log, Start Continuous Logging and Stop Continuous Logging](assets/images/workbench/en/terminal_menu.png)](assets/images/workbench/en/terminal_menu.png)

**Figure 21.** Logging applies to the selected session. Stop Continuous Logging ends the writes and keeps the file.

Hiding the panel leaves commands running. Check for unfinished tasks before quitting. After a restart, a reopened terminal starts a new shell without replaying previous commands. Change the default shell, working directory and font under **Settings → Terminal**.

<a id="ssh"></a>
### 10 Configure a remote workspace over SSH

The local computer needs an OpenSSH client. The remote host must be able to run `python3`. Have your account and authentication method ready. Choose **Remote Resource Explorer (SSH)** on the left and click the plus button, **New SSH connection**, beside the heading.

1. Enter the host address or OpenSSH alias and your username. Computer and account aliases are display names.
2. Enter a port and an initial directory if needed. A blank port uses your SSH configuration. A blank initial directory reuses the open folder for that connection, falling back to your home directory.
3. You can leave the password blank when using a key or agent. Confirm the destination, choose **Save** and open the project from the connection list. Choose **Cancel** to leave without saving.

[![New SSH connection with lab.example.invalid, user observer, port 22, an initial directory and an empty password field](assets/images/workbench/en/remote.png)](assets/images/workbench/en/remote.png)

**Figure 22.** An example connection record before saving. The host name is reserved for illustration.

Each window serves one local workspace or one SSH connection. Once connected, files, search, Git and the default terminal share the remote identity. Check the host and directory before running a command. If the connection fails, read the error and verify the host, port and authentication method. See [Remote workspaces](docs/remote_ssh.en.md).

[Back to the feature guide](#feature-guide)

<a id="settings"></a>
### 11 Find settings, adjust colors and manage extensions

**Find a setting.** Press `Ctrl+,` and search for “preview” in **All settings**. **Enable preview editor** controls tab reuse. **Auto-preview selected links** controls the read-only panel at the lower left. You can change them independently.

[![The preview search shows Enable preview editor and Auto-preview selected links in the Editor group](assets/images/workbench/en/settings.png)](assets/images/workbench/en/settings.png)

**Figure 23.** Check the group before changing an option. The button on the right resets that option individually.

**Appearance and language.** Choose **Theme → custom color…**. Select a color entry and inspect the headings, text and table in the preview. Changes are saved immediately. Adjust borders, padding, corners and shadows under **Settings → Images**. By default, the workbench follows Typora’s language. To override it, use **Display Language**. Save your work and restart all Typora windows to apply the language to the workbench and offline help.

[![Custom Color settings with a theme selector, sample document, color values and reset controls](assets/images/workbench/en/color.png)](assets/images/workbench/en/color.png)

**Figure 24.** The preview shows where each color is used. Copy a value or import and export a color scheme as JSON.

**Install language support.** Press `Ctrl+Shift+X` to open the **Extension** sidebar and search for a language. Check the tool listed before choosing **Install**. The workbench can prepare tools for supported languages. You can also point **Language Service** to an existing local installation.

[![Extensions lists C/C++, CMake and Makefile support with Install buttons and a Community plugins link below](assets/images/workbench/en/extensions.png)](assets/images/workbench/en/extensions.png)

**Figure 25.** The C/C++ entry identifies clangd as its analysis tool. Check the pairing before installing the extension.

Choose **Community plugins…** at the bottom of the sidebar to find compatible plugins. The settings sidebar also provides separate entries for Typora preferences and community plugin settings. Each opens the controls supplied by Typora or the plugin.

<a id="updates"></a>
### 12 Read offline help and check for updates

Open **Help**. Choose **Operation guide…** to replay the walkthrough or **Operation instructions and keyboard shortcuts…** to read the offline manual. The [instructions and shortcuts](docs/user_guide.en.md) are also available in this repository.

[![The Help menu lists the walkthrough, offline manual, Typora Code update check and project repository near the bottom](assets/images/workbench/en/help.png)](assets/images/workbench/en/help.png)

**Figure 26.** Look for the update command that includes Typora Code in its name near the bottom of Help.

Choose **Check Typora Code update…** and review the version and release notes. Choose **Later** to defer the update. To proceed, save your work and choose **Update immediately**. The installer verifies the ZIP and creates a backup. Once installation begins, it cannot be cancelled. Closing the progress window leaves the installation running. After installation, quit all Typora windows and restart manually to load the new version.

[Releases and notes](enhancements/release.json) · [Backups and recovery](docs/installation.en.md) · [Back to the feature guide](#feature-guide)

## Install on Windows

1. Install [Typora](https://typora.io/) and check that it opens documents normally.
2. Download the complete repository using **Code → Download ZIP**, then extract it. Keep the included `enhancements/dist/` directory. Normal installation does not require a source build or a system Node.js installation.
3. Save your documents and run `install_windows.cmd` for graphical setup with optional user PATH and file/folder context menus. The first installation downloads and verifies a pinned private Node runtime. Keep the reported backup location.
4. Run the read-only check below. After `status: OK`, restart Typora normally to load the installed files.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\check_windows.ps1
```

The installer requests Windows elevation only when the actual target requires it. Cancelling elevation keeps the previous installation. The installer leaves your windows open. Restart Typora to load the new version.

To uninstall on Windows, save your documents, exit Typora, and run `uninstall_windows.cmd`. The public uninstaller restores a compatible pre-installation backup, or removes the loading entry when no compatible backup exists. It preserves documents, settings, themes, and plugin caches. Use `uninstall_windows.ps1 -check_only` for a read-only preview. Use `restore_windows.ps1` for a version rollback.

See the [installation guide](docs/installation.en.md) for offline preparation, write locations, updates, recovery, and other platforms. Windows x64 is the primary validated environment. Windows ARM64, MSYS2 UCRT64, and Linux have outstanding native acceptance work. Linux currently has no bundled integrated terminal runtime. macOS and Windows 32-bit are outside the current installer scope.

## Development

```powershell
cd enhancements
npm ci
npm run build
npm run check
npm run check:ui
```

Run `npm run check:all` for feature delivery. The [test workflow](tests/README.en.md) explains case selection, evidence and failure review.

Use this repository as the project root. Implementation lives in `enhancements/src/`. Matching prebuilt assets live in `enhancements/dist/`. Build outputs include source and license provenance. Targeted UI tests use the existing runner, for example `npm run check:ui -- test_workspace_titlebar.cjs`.

Read the [contributor guide](docs/contributing.en.md) before changing behavior. Design records, developer handoffs, and historical verification records have separate English and Chinese pages with language links. A passing hidden-window test is not a substitute for native Typora acceptance or another platform's validation.

## License and attribution

Original project code, UI, documentation, themes, and installation scripts are released under **GPL-2.0-only**, except where otherwise noted. See [LICENSE](LICENSE). Third-party components retain their respective licenses and notices in `enhancements/vendor/` and `enhancements/dist/licenses/`.

Maintainer **FormingSystem** · Contact `lizhaojun97@qq.com` · [Project repository](https://github.com/FormingSystem/typora_code).

See the [copyright and contribution statement](COPYRIGHT.en.md). Your documents and other user files retain their own ownership and licenses.

---

English · [Simplified Chinese](README.zh-CN.md)
