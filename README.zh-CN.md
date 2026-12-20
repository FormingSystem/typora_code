# Typora Code

简体中文 | [英文](README.md)

## 简介

Typora Code 将工程文件、源码编辑和 Git 审阅整合到 Typora 中。在原生 Markdown 编辑器中撰写说明时，可以并排修改源码，再用工作区搜索和 Git 核对文档与实现。文件树、标题大纲和终端都在同一窗口中。

[![深色工作台全景，左侧是工程文件树，中间是潮位曲线和站点表格，右侧是 TypeScript 源码](assets/images/workbench/zh/workbench.png)](assets/images/workbench/zh/workbench.png)

**图 1**　工作台全景。对照左栏的观测记录和右栏的分级函数，可以同时查看数据和判定条件。

Typora Code 是独立维护的社区项目。使用前需单独安装并授权 Typora。工作台借鉴了 Visual Studio Code 的交互方式，不提供其扩展宿主。首次使用请参阅[在 Windows 安装](#在-windows-安装)。

<a id="操作演示"></a>
<a id="功能"></a>
<a id="使用工作台"></a>
## 详细功能说明

以下图例取自 Windows 上的 Typora 1.14.10 和 Typora Code 2026.12.13.4。示例工程 Tidewatch 将高水位阈值从 **3.8 米**调低到 **3.5 米**。图中的文件和数据仅用于演示。实际操作时，请选用自己工程中的对应文件。

单击任一截图或动图可查看 **1920 × 1080** 原图。动图中的黄色光圈跟随鼠标，橙色圆环标记点击位置。

| 工程与编辑 | 审阅与工具 |
| --- | --- |
| [01 资源管理器](#files) | [07 链接预览](#links) |
| [02 文档与分栏](#tabs) | [08 Git 审阅](#git) |
| [03 源码编辑](#source) | [09 集成终端](#terminal) |
| [04 文件与正文搜索](#search) | [10 SSH 远程工作区](#ssh) |
| [05 Markdown](#markdown) | [11 设置与扩展](#settings) |
| [06 图形与交互](#diagrams) | [12 帮助与更新](#updates) |

<a id="files"></a>
### 01　从资源管理器打开工程

选择 **文件 → 打开文件夹**，在系统窗口中选中工程根目录。左侧的 **资源管理器** 将列出工程文件。按 `Alt+B` 可收起或恢复侧栏。

- **打开的编辑器** 列出当前打开的标签。单击文件名即可切回该文件。
- **文件树** 用于浏览目录。右键单击文件夹可新建文件或子文件夹。右键单击已有文件或子文件夹可重命名或复制路径。
- **时间线** 列出当前文件可用的历史记录。选择工程中另一个文件，观察分区标题中的文件名是否随之改变。

[![资源管理器依次显示三个已打开的文件、展开的 tidewatch 目录和 README.md 的时间线](assets/images/workbench/zh/explorer.png)](assets/images/workbench/zh/explorer.png)

**图 2**　在文件树中选中 README.md 后，左下方的时间线只列出与该文件有关的记录。

<a id="tabs"></a>
### 02　保留文档、并排编辑与恢复会话

**临时浏览。** 默认情况下，单击文件会打开预览标签。继续单击其他文件，同一编辑组会复用尚未编辑的预览标签。要同时保留两份文件，按住 `Alt` 再单击文件。开始编辑也会自动保留标签。

<a id="把源码放在文档右侧"></a>
**并排对照。** 先打开 `README.md`，再右键单击文件树中的 `tides.ts`，选择 **在右侧打开**。左栏保留潮位图，右栏可以独立编辑并保存源码。也可以按 `Alt+\` 向右拆分当前编辑组。

[![鼠标右键单击 tides.ts 并选择在右侧打开，编辑区分成 Markdown 和 TypeScript 两栏](assets/images/workbench/zh/split.gif)](assets/images/workbench/zh/split.gif)

**图 3**　在右侧打开源码。两栏分别保留自己的标签，切换右栏文件时，左栏仍显示观测记录。

多个 Markdown 分栏共用一个活动的 Typora 原生编辑器，其他 Markdown 分栏显示预览。切换文件时工作台保留阅读位置。用顶栏的后退、前进按钮或 `Alt+←`、`Alt+→` 返回已访问的位置。

**下次启动。** 按 `Ctrl+,`，选择 **窗口 → 启动时 → 恢复上次关闭的文件和文件夹**。看到保存提示后，正常退出并重新打开 Typora。退出前先保存文档，会话恢复不包含未保存的正文。

[![窗口设置中已选恢复上次关闭的文件和文件夹，底部提示下次正常启动时生效](assets/images/workbench/zh/session.png)](assets/images/workbench/zh/session.png)

**图 4**　启动方式已保存。若只想回到工程目录，可选择“仅恢复上次关闭的文件夹”。

<a id="source"></a>
### 03　用源码大纲定位函数并核对保存格式

打开 `tides.ts`，单击左侧活动栏的 **大纲**。在符号树中选择 `classify` 查看分级条件，再选择 `summarize` 查看调用分级函数的位置。编辑器会滚动到对应声明并选中符号名。

[![鼠标打开 TypeScript 大纲，依次选择 classify 和 summarize，最后定位到第 19 行](assets/images/workbench/zh/symbols.gif)](assets/images/workbench/zh/symbols.gif)

**图 5**　源码大纲按符号组织。左侧选中 summarize 时，右侧第 19 行高亮同名函数。

源码文件由 Monaco 编辑器打开。底栏分别显示保存编码、行尾序列和语言模式。单击 **UTF-8** 可查看或更改保存编码。选择 **应用** 后，按 `Ctrl+S` 才会按所选编码写入文件。只想查看时选 **关闭**。

[![源码编辑器中的选择保存编码窗口，当前编码为 UTF-8，底栏显示 CRLF 和 typescript](assets/images/workbench/zh/encoding.png)](assets/images/workbench/zh/encoding.png)

**图 6**　保存编码和行尾序列可以分别设置。切换语言模式会影响语法高亮和语言服务。

不同语言的符号和跳转能力取决于解析器及工程配置。C/C++ 大纲需要 clangd。可从[设置与扩展](#settings)安装语言支持，或指定已有的服务。详见[代码大纲与解析环境](docs/source_outline.md)。

<a id="search"></a>
### 04　按路径找文件，按内容找引用

**知道文件名或目录名。** 按 `Ctrl+P`，输入 `docs`。默认按文件名和路径模糊匹配。用方向键选择结果，按 `Enter` 打开，按 `Esc` 退出。要限定文件类型，可开启通配符模式并输入 `*.md`。正则模式与通配符模式只能启用一个。

[![顶栏输入 docs，下拉列表列出 docs 目录中的 format.md 和 levels.md](assets/images/workbench/zh/quick_open.png)](assets/images/workbench/zh/quick_open.png)

**图 7**　按路径查找。两项结果都来自 docs 目录，文件名本身无需包含查询词。

<a id="从搜索结果跳到定义行"></a>
**知道正文中的词。** 将焦点移到编辑区，按 `Ctrl+Shift+F` 或单击左侧放大镜，输入 `HIGH_WATER`。单击 `tides.ts` 下的第一条匹配，编辑器会预览该文件并定位到定义行。双击匹配项或按 `Enter` 可让标签保持打开。

[![搜索 HIGH_WATER 在三个文件中返回五处匹配，鼠标选择 tides.ts 中的定义](assets/images/workbench/zh/search.gif)](assets/images/workbench/zh/search.gif)

**图 8**　工作区搜索按文件分组。第 11 行的阈值为 3.5，下面的匹配项则引用了这个常量。

**留在当前文档。** 右键单击 `rules.md` 下的结果，选择 [在侧栏预览匹配项](enhancements/README.md#sidebar-preview)。搜索会优先使用已打开文件的当前内容。结果过多时可设置包含和排除范围。

[![侧栏展示 rules.md 的命中位置，主编辑区仍然显示 README.md 的曲线](assets/images/workbench/zh/sidebar.png)](assets/images/workbench/zh/sidebar.png)

**图 9**　把匹配行和当前文档放在同一画面中，便于逐项核对。

[返回功能目录](#详细功能说明)

<a id="markdown"></a>
### 05　在 Markdown 中按标题阅读长文

打开 `README.md`，从 **大纲** 依次选择 **东堤**、**数据处理** 和 **站点摘要**。左侧显示当前标题，右侧缩略图中的色块标明可见范围。这里的大纲取自 Markdown 标题，切换到源码文件后会改为[符号树](#source)。

[![鼠标依次选择东堤、数据处理和站点摘要，正文从逐时观测表切到代码块，再回到摘要表](assets/images/workbench/zh/navigate.gif)](assets/images/workbench/zh/navigate.gif)

**图 10**　跟随标题跳转。观察左侧选中行、正文首部和右侧缩略图的位置变化。

**编辑正文。** 使用 Typora 的段落和格式菜单。`Ctrl+B` 保留加粗功能。将鼠标移到编辑区，按住 `Ctrl` 滚动滚轮可调整内容字号。`Ctrl+=` 和 `Ctrl+-` 调整工作台界面的大小。

**阅读长代码。** 将鼠标移入代码块，或用键盘把焦点移到右下角的 **展开全部代码**。展开后可继续阅读函数后半段，选择 **收起代码** 即可恢复限高显示。折叠不改变源文。复制示例可用代码块的复制按钮。

[![数据处理一节的长代码块带有内部滚动条，右下角显示展开全部代码按钮](assets/images/workbench/zh/code_fold.png)](assets/images/workbench/zh/code_fold.png)

**图 11**　代码块处于折叠状态。右下角的按钮只控制这一段代码的显示高度。

<a id="diagrams"></a>
<a id="图形与交互表达"></a>
### 06　读图、试算与查看原图

**从流程图读规则。** 打开 `docs/levels.md`。沿上方的 Mermaid 流程图从左向右读，先取每天的最高潮位。达到 3.5 米判为高水位，达到 3.0 米但低于 3.5 米判为关注，低于 3.0 米判为正常。

[![上半部分的 Mermaid 流程图有两个判断节点，下方试算区域显示运行或刷新入口](assets/images/workbench/zh/diagrams.png)](assets/images/workbench/zh/diagrams.png)

**图 12**　流程图已经显示。下方的交互示例仍在等待手动运行。

**试算单个读数。** 确认代码来源可信后，单击 **运行 / 刷新**。在滑轨上依次单击不同位置，比较右侧的数值和状态。这个 `html-live` 示例只对当前读数分级，不会改写观测表。

[![鼠标移动滑块，读数由 2.4 米变为 3.2 米、3.6 米，最后回到 2.4 米](assets/images/workbench/zh/diagrams.gif)](assets/images/workbench/zh/diagrams.gif)

**图 13**　交互试算。3.2 米显示“关注”，3.6 米显示“高水位”，回到 2.4 米后恢复“正常”。

**放大图形。** 将鼠标移到 Mermaid 图上，使用放大按钮打开查看器。选择 **适应宽度** 阅读分支文字，选择 **适应屏幕** 查看全图，按 `Esc` 返回正文。

[![全屏查看器显示高水位判断流程，顶部有缩放、适应宽度、适应屏幕和退出全屏按钮](assets/images/workbench/zh/viewer.png)](assets/images/workbench/zh/viewer.png)

**图 14**　在全屏查看器里追踪判断路径，退出后可继续阅读原文。

**单独打开图片。** 在文件树中打开 `docs/stations.svg`。将指针移到峰值处，按住 `Ctrl` 滚动滚轮即可放大。按住鼠标左键拖动可平移图片。选择 **100%** 可恢复原始比例。

[![独立的 stations.svg 图片标签显示两条潮位曲线，工具栏显示 149%](assets/images/workbench/zh/image_tab.png)](assets/images/workbench/zh/image_tab.png)

**图 15**　适应宽度后的独立图片标签。蓝线和绿线的第一个峰值分别出现在 09:00 和 10:00。

**选择图形格式。** 在 Markdown 代码围栏首行写入相应语言名。静态 SVG、HTML、DOT、WaveDrom、Vega、Vega-Lite、ECharts 和 PlantUML 使用随包提供的本地渲染器。Mermaid、flow、sequence 和公式沿用宿主支持。`html-live`、`javascript-live`、`jsx`、`tsx` 和 `react` 需要手动运行。普通 JavaScript 代码块只显示示例。

将鼠标移到 SVG、DOT 等增强图形代码块上，从 **更多** 查看源码或复制代码。支持 SVG 输出的图形可以逐图导出。跨平台分享时，建议用相对路径引用导出的 SVG。整篇导出为 HTML 或 PDF 时，部分围栏仍需单独处理。外部数据、字体和额外的 npm 依赖需自行准备。参阅[图形代码块指南与示例](docs/visual_code_blocks.md)。

<a id="links"></a>
### 07　预览链接并保留阅读位置

在 `README.md` 中选中 **观测规则** 这几个字。启用 **选中链接自动预览** 时，左下方会显示 `rules.md` 的只读内容。单击图钉固定预览，拖动边缘调节大小。正文里的普通单击仍可编辑链接文字。

[![正文中选中了观测规则链接，左下角的固定预览显示规则表、代码块和样例数据](assets/images/workbench/zh/links.png)](assets/images/workbench/zh/links.png)

**图 16**　在原文旁核对规则。预览工具栏中的前进和后退只作用于这个预览窗口。

要查找预览中的文字，先单击预览再按 `Ctrl+F`。要编辑目标文件，选择 **打开源文件**。需要长期对照时，可右键单击链接，选择 **左右分屏预览链接** 或 **上下分屏预览链接**。单击预览右上角的关闭按钮即可返回正文。部分网站限制内嵌显示，可改用系统浏览器打开。

[返回功能目录](#详细功能说明)

<a id="git"></a>
### 08　用 Git 核对表格和源码

在已安装 Git 的环境中打开仓库，单击左侧的 **源代码管理**。先核对底栏的分支名，再区分 **暂存的更改** 和 **更改** 两组文件。

[![源代码管理中 tides.test.ts 已暂存，rules.md 和 tides.ts 尚未暂存，下方显示提交图](assets/images/workbench/zh/changes.png)](assets/images/workbench/zh/changes.png)

**图 17**　一次修改涉及三个文件。当前只有测试文件进入暂存区，规则和实现仍在工作区等待核对。

<a id="用-git-核对表格和源码"></a>
**比较规则。** 单击 **更改** 下的 `rules.md`。左栏显示暂存区，右栏显示工作区。在表格中找到高水位阈值，再单击右上角的 **Markdown渲染对比 / 源码对比**，检查代码块中的 `HIGH_WATER` 是否也从 `3.8` 改为 `3.5`。再次单击即可返回排版视图。

[![鼠标打开 rules.md 的差异，从标有红绿底色的表格切到 Markdown 源码，再切回表格](assets/images/workbench/zh/review.gif)](assets/images/workbench/zh/review.gif)

**图 18**　核对阈值变更。表格和代码都应使用 3.5 米。站点摘要中的 3.80 米是北湾实测峰值，应当保留。

**选择提交范围。** 若只提交这三份文件，将核对过的 `rules.md` 和 `tides.ts` 分别暂存，确认暂存区只包含预期文件，再填写说明并提交。要撤回某个文件的暂存，使用取消暂存。丢弃更改可能删除尚未保存到版本库的内容。

**追溯来源。** 单击底栏的 **Git Graph**，选择一条历史提交，查看作者、说明和文件列表。在图示的提交中，单击 `README.md` 可查看差异。要只读查看该次提交的文件，右键单击它，选择 **查看右侧历史版本**。查看单个文件的历史也可从[时间线](#files)开始。

[![Git Graph 中选中 main 上的一条提交，展开区左边是提交信息，右边列出 README.md](assets/images/workbench/zh/history.png)](assets/images/workbench/zh/history.png)

**图 19**　上方的未提交改动与下方的历史提交分开显示。所选提交只修改了 README.md。

[查看静态对比图](assets/images/workbench/zh/review.png) · [Git 操作与版本比较](enhancements/git_graph_features.md#markdown-review)

<a id="terminal"></a>
### 09　拆分终端、查找输出与保存日志

在 Windows 上选择 **终端 → 新建终端**。确认当前目录是目标仓库后，运行 `git --no-pager log --oneline --graph -7`。再单击 **拆分终端**，在右侧运行 `git --no-pager grep -n HIGH_WATER -- tides.ts rules.md`。

将焦点留在右侧终端，按 `Ctrl+Shift+F` 并输入 `HIGH_WATER`。这时只查找该终端缓冲区中保留的文字。要重新搜索工作区文件，请单击左侧活动栏的放大镜。

[![左侧终端显示最近七条提交的分支图，右侧终端列出两个文件中的 HIGH_WATER 并打开查找框](assets/images/workbench/zh/terminal.png)](assets/images/workbench/zh/terminal.png)

**图 20**　两个终端会话独立运行。右上角的查找框只检查右侧终端的输出。

**保留记录。** 右键单击目标终端。若右键已设为粘贴，按住 `Shift` 再右键单击。选择 **保存当前日志…** 可将本次会话已收到的完整输出导出为纯文本。选择 **持续落盘…** 会先保存已有输出，再追加后续内容。取消文件选择不会写入目标。分享前请检查日志中是否含有敏感信息。

[![右侧终端的快捷菜单显示保存当前日志、持续落盘和停止持续落盘](assets/images/workbench/zh/terminal_menu.png)](assets/images/workbench/zh/terminal_menu.png)

**图 21**　日志操作只作用于当前会话。选择“停止持续落盘”结束追加，已有文件仍会保留。

隐藏面板不会终止命令。退出应用前请检查仍在运行的任务。重启后重新打开的终端使用新的 Shell 会话，之前的命令不会自动重放。默认 Shell、工作目录和字体可在 **设置 → 终端** 中调整。

<a id="ssh"></a>
### 10　配置 SSH 远程工作区

本机需要 OpenSSH 客户端，远程主机需能运行 `python3`。准备好账号和认证方式，选择左侧的 **远程资源管理器 (SSH)**，单击标题旁的加号 **新建SSH连接**。

1. 填写主机地址或 OpenSSH 别名和用户名。电脑别名和账号别名只用于显示。
2. 按需指定端口和初始目录。端口留空时沿用 SSH 配置。初始目录留空时优先恢复该连接已打开的目录，没有记录时进入用户主目录。
3. 使用密钥或代理时可以留空登录密码。核对目标后选择 **保存**，再从连接列表进入目标工程。只查看配置时选择 **取消**。

[![新建 SSH 连接窗口填写了示例主机 lab.example.invalid、账号 observer、端口 22 和初始目录，密码为空](assets/images/workbench/zh/remote.png)](assets/images/workbench/zh/remote.png)

**图 22**　连接记录示例。示例域名仅供说明，图中停留在保存前的表单。

一个窗口对应一个本地工作区或一个 SSH 连接。连接后，文件、搜索、Git 和默认终端使用同一远程身份。执行命令前先确认主机和目录。连接失败时查看错误提示，检查主机、端口及认证。详见[远程工作区说明](docs/remote_ssh.md)。

[返回功能目录](#详细功能说明)

<a id="settings"></a>
### 11　查找设置、调整配色与管理扩展

**搜索设置。** 按 `Ctrl+,`，在 **全部设置** 中搜索“预览”。**启用预览编辑器** 控制能否复用文件标签，**选中链接自动预览** 控制左下方的只读面板。两项可以分别调整。

[![设置搜索框中输入预览，编辑器分组显示预览编辑器和选中链接自动预览两个复选框](assets/images/workbench/zh/settings.png)](assets/images/workbench/zh/settings.png)

**图 23**　先确认设置所属的分组，再更改对应选项。每一项右侧都可单独恢复默认值。

**外观与语言。** 从 **主题 → 自定义颜色…** 进入配色页，选择颜色项并观察预览中的标题、正文和表格。更改会即时保存。图片边框、留白、圆角和阴影可在 **设置 → 图片** 中调整。工作台语言默认跟随 Typora，也可从 **显示语言** 单独选择。保存文档并重启全部窗口后，工作台和离线帮助会使用选定的语言。

[![自定义颜色设置显示当前主题、预览文档、颜色值和恢复默认操作](assets/images/workbench/zh/color.png)](assets/images/workbench/zh/color.png)

**图 24**　预览文档展示颜色的实际用途。可复制颜色值，也可导入或导出 JSON 配色方案。

**安装语言支持。** 按 `Ctrl+Shift+X` 打开 **扩展**，搜索所需语言。核对条目所列工具后再选择 **安装**。工作台可为受支持的语言准备工具链，也可在 **语言服务** 中配置本机已有的服务。

[![扩展侧栏列出 C/C++、CMake、Makefile 等语言支持及其安装按钮，下方有社区插件入口](assets/images/workbench/zh/extensions.png)](assets/images/workbench/zh/extensions.png)

**图 25**　C/C++ 条目显示所用的 clangd。安装前可在这里核对语言与工具的对应关系。

通过侧栏底部的 **社区插件…** 查找兼容插件。Typora 偏好和社区插件设置分别从设置左栏的对应入口打开，具体字段和保存方式由 Typora 或插件提供。

<a id="updates"></a>
### 12　查看离线帮助并检查更新

打开 **帮助**。选择 **操作指导…** 可重看逐步教学，选择 **操作说明与快捷键…** 可离线查阅操作方法。仓库中也可直接阅读[操作说明与快捷键](docs/user_guide.md)。

[![帮助菜单下方依次列出操作指导、操作说明与快捷键、检查 Typora Code 更新和项目仓库](assets/images/workbench/zh/help.png)](assets/images/workbench/zh/help.png)

**图 26**　工作台更新入口位于菜单底部。请认准名称中带有 Typora Code 的一项。

选择 **检查 Typora Code 更新…**，核对版本和公告。暂不更新时选择 **稍后**。决定更新时，先保存文档，再选择 **立即更新**。安装器会校验压缩包并创建备份。进入安装阶段后无法中途取消，关闭进度窗口也不会停止安装。安装成功后，手动退出全部 Typora 窗口并重新启动，加载新版本。

[发行清单与版本公告](enhancements/release.json) · [备份与恢复](docs/installation.md) · [返回功能目录](#详细功能说明)

## 在 Windows 安装

1. 安装 [Typora](https://typora.io/)，确认能够正常打开文档。
2. 在仓库网页通过“代码 → 下载压缩包”下载并完整解压，保留随包的 `enhancements/dist/`。普通安装不需要源码构建或系统 Node.js。
3. 保存文档，运行 `install_windows.cmd` 打开图形安装器，可选用户 PATH 和文件/文件夹右键菜单。首次安装下载并校验固定的私有 Node 运行时，请保留输出的备份位置。
4. 执行下方只读检查。出现 `status: OK` 后正常重启 Typora，加载已安装文件。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\check_windows.ps1
```

安装器仅在实际写入目标需要时申请系统授权，取消则保留旧安装。安装程序会保留当前窗口。重新启动 Typora 后才会加载新版本。

Windows 卸载时，保存文档并退出 Typora，运行 `uninstall_windows.cmd`。卸载程序会恢复兼容的安装前备份。若无兼容备份，则移除工作台加载入口。两种方式都会保留文档、设置、主题和插件缓存。`uninstall_windows.ps1 -check_only` 用于只读预检。版本回退使用 `restore_windows.ps1`。

离线准备、写入范围、更新、恢复和其他平台见[安装指南](docs/installation.md)。Windows x64 是主要验证环境。Windows ARM64、MSYS2 UCRT64 与 Linux 尚有原生验收缺口。Linux 暂无随包集成终端运行文件。当前安装器不支持 macOS 和 Windows 32 位。

## 开发

```powershell
cd enhancements
npm ci
npm run build
npm run check
npm run check:ui
```

功能交付的完整回归入口为 `npm run check:all`，用例选择、分层证据和失败复测见[测试流程](tests/README.md)。

以本仓库为工程根目录。实现位于 `enhancements/src/`，配套预构建文件位于 `enhancements/dist/`。构建保留来源和许可信息。目标界面测试复用现有运行器，例如 `npm run check:ui -- test_workspace_titlebar.cjs`。

修改行为前阅读[贡献指南](docs/contributing.zh-CN.md)。设计记录、开发交接和历史验收均提供独立中英文页及互切入口。隐藏窗口测试通过不能替代 Typora 原生验收或其他平台验证。

## 许可与署名

除特别说明外，原创代码、界面、文档、主题及安装脚本采用 **GPL-2.0-only**，见 [LICENSE](LICENSE)。第三方组件保留各自许可及声明，随 `enhancements/vendor/` 和 `enhancements/dist/licenses/` 提供。

维护者 **FormingSystem** · 联系邮箱 `lizhaojun97@qq.com` · [项目仓库](https://github.com/FormingSystem/typora_code)。

参阅[版权与贡献声明](COPYRIGHT.md)。用户文档和其他个人文件保留原有权利与许可。

---

简体中文 · [English](README.md)
