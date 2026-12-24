[English](workspace_zoom.en.md)

# 窗口缩放

2026-09-29：R014.2中的退出自动复位已由[R014.3外观恢复](#appearance-persistence)覆盖。

2026-09-27 R014.2最新约定：Ctrl+=/-恢复为窗口缩放；正文Ctrl+滚轮改为编辑内容字号。以下R079及R014.1的旧键位/正文整窗滚轮约定由文末R014.2取代。

2026-09-27 R079历史约定（缩放部分已被R014.2替代）：侧栏使用Alt+B；窗口放大/缩小使用Alt+=、Alt+-及对应Shift/小键盘变体。Ctrl+B、Ctrl+=、Ctrl+-归还Typora原生加粗和标题升降；后文旧日期键位仅记录来源，其他快捷键见[原生快捷键优先](workspace_shortcuts.md)。

## R014 窗口缩放快捷键

2026-09-12：用户反馈 Ctrl+= 放大、Ctrl+- 缩小没有完整适配；后续再次明确主键盘使用等号键。现有视图菜单直接调用原生缩放，但工作台快捷键没有对应命令，终端焦点还会提前退出通用键盘处理。目标是让所有工作台区域使用同一窗口比例，键盘和菜单行为一致。

### 交互与边界

- 主键位为 Ctrl+= 放大、Ctrl+- 缩小；同时覆盖 Ctrl+Shift+=（“+”）与 Ctrl+小键盘加号放大；Ctrl+-、Ctrl+Shift+- 以及 Ctrl+小键盘减号缩小。主键盘也接受键盘布局报告的加减字符。
- 每个 keydown 执行一步；长按随系统重复事件逐步缩放，keyup 不重复调用。已处理事件不进入正文编辑器、终端输入或其他宿主快捷键。
- Markdown、代码与 diff、侧栏搜索、快速打开、普通对话框和终端都缩放当前窗口；不单独修改编辑器或终端字号，不用 CSS transform/zoom 缩放整个页面。
- 图表查看器打开时，保留既有 Ctrl+加减的图表局部缩放。输入法组合、Alt/AltGraph 组合不触发窗口缩放。Ctrl+0 保留 Typora 的“正文”格式操作；恢复窗口比例继续使用“视图 → 实际大小”，本次不抢占它。
- 保留宿主缩放提示、设置保存及载入语义；不增加第二套比例配置、不重建文档、编辑组或终端进程，不扩展为窗口之间的同步协议。

### 职责与实现

`workspace_zoom` 统一定义放大、缩小、实际大小的命令身份、菜单文字与原生适配；命令注册归工作台生命周期，失败回滚，卸载解除注册。实际缩放值与持久化由 Typora 管理。菜单和 `workspace_shortcuts` 都只调用共享命令。

窗口缩放属于全局操作，快捷键判定先于普通对话框和终端输入的退出分支；图表局部交互具有优先权。消费 keydown 与对应 keyup，防止原生或核心后续监听器重复执行。未提供原生缩放方法时菜单禁用、快捷键不消费，不伪造缩放成功。

### 已核对依据

- 固定 [VS Code 1.136.2 的窗口操作](https://github.com/microsoft/vscode/blob/88e44fa0e00b08f7758b4f6d05632e4fd5e4df6f/src/vs/workbench/electron-browser/actions/windowActions.ts)：`ZoomInAction` 为 Ctrl/Cmd+Equal，另有 Shift+Equal、NumpadAdd；`ZoomOutAction` 为 Minus，Windows 另有 Shift+Minus、NumpadSubtract。每次改变一级。
- 同提交 `src/vs/platform/window/common/window.ts` 的 `zoomLevelToZoomFactor` 使用 `1.2 ** zoomLevel`。有效配置基线保持 [界面基线](vscode_design_baseline.md) 所记的窗口缩放 0；系统 DPI、窗口比例与 CSS 字号分别核对。
- 已核对 Typora 1.14.9 与当前 1.14.10 原始 `appsrc/window/frame.js` 的 `ClientCommand.zoomIn/zoomOut/resetZoom/setZoomLevel`：调用 Electron `webFrame`，更新原生 `zoomLevel/zoomFactor/customZoom` 和缩放提示。增强层复用该入口，不复制其内部实现。菜单使用本窗口的 ClientCommand，保持既有行为，不调用 `JSBridge.zoom` 的全窗口广播。

### 验收

目标回归覆盖主键盘与小键盘、长按、keyup 去重、输入法与 Alt 组合、模态优先级、菜单与命令一致、卸载和重装。隔离 Electron 使用真实键盘输入与真实窗口缩放，检查比例变化、正文与终端输入不被污染。

原生 Typora 隔离配置验证 Markdown、代码/diff 和终端焦点下缩放与恢复，检查缩放提示、底栏与弹层几何、编辑器模型/草稿和终端会话保持。构建、相关启动回归及安装检查通过后记录交付证据；不能把测试环境安装等同于用户现有窗口已经加载。

## R014 底栏缩放入口

2026-09-13，按用户截图增加底栏窗口缩放入口。入口使用固定官方Codicons放大镜，控件使用remove、add和settings-gear；图标只负责呈现，仍调用已有R014窗口缩放命令。比例与持久化只归Typora原生层所有，读实际Electron webFrame级别／比例；不使用包含系统DPI的devicePixelRatio推算，不为底栏另存一份比例。

底栏控件复用共享group、control和text角色；小面板在入口上方覆盖显示，不占正文和底栏新行。点击打开并支持键盘进入，悬停延迟与离开关闭使用统一机制；Esc取消并恢复打开前焦点／选区，外部点击关闭后继续操作目标，不抢焦点。缩放后重新读取实际值，持续同步来自快捷键或原生菜单的改变。宿主能力缺失时禁用相应动作，读取失败不显示伪造比例；卸载删除入口、浮层、监听及样式。

本轮对照VS Code 1.137.0固定提交645f29cc3176500b4b5762ba887cf2a7f0ffdf2c的WindowZoomStatusEntry，采用下列已核对规则及宿主适配。回归实际webFrame、同一命令所有权、明暗、底栏高度、缩放后的弹层定位、普通编辑与终端焦点、原生隔离实例和安装资产；不把UI测试当作其他待验收功能已完成。

### 固定来源与采用策略

| 固定VS Code源码 | 核对结果与本产品采用方式 |
| --- | --- |
| `src/vs/workbench/electron-browser/window.ts:1132–1256` | 偏离配置默认值时显示，正／负方向用zoom-in／zoom-out；弹层顺序为remove、实际level、plus、Reset、settings-gear。Typora重置为原生level0，2026-09-13实现曾在非零级显示、恢复100%后隐藏，现由下文R014.1覆盖为常驻；level与百分比都读取当前窗口，不从用户配置或DPI推断。 |
| `src/vs/workbench/browser/parts/statusbar/statusbarPart.ts:186–211` | HTML悬停500ms、compact模式，点击聚焦后可持续操作；本产品复用bind_workspace_hover，增加显式打开、交互焦点保留及上方优先定位，不复制定时器／边界算法。 |
| `src/vs/platform/hover/browser/hover.css:37–48`、`src/vs/workbench/electron-browser/media/window.css:6–35` | 紧凑正文12px、内距2px 8px、图形16px、右组间隔10px。保留公共浮层主题、边框和公共控件4px圆角；本产品按钮保持22px操作目标，底栏高度完全由现有共同布局决定。 |
| `src/vs/workbench/browser/parts/statusbar/statusbarItem.ts:153–164,230–231` | 鼠标／Enter／Space打开并聚焦。本产品浮层按钮按Tab或左右方向移动，Esc与外点取消复用统一退出栈；不用截图中的减号或加号字符代替图标。 |
| `src/vs/workbench/electron-browser/desktop.contribution.ts:203–215` | zoomLevel默认0，支持小数；zoomPerWindow默认true，没有专门的入口显隐设置。本产品不复制这两项配置，保持宿主本窗口命令及原生持久化。 |

上述路径均固定到提交`645f29cc3176500b4b5762ba887cf2a7f0ffdf2c`。图形来自本项目已固定的Codicons提交`1c47ab36a4bb845c437866405c2fa67b8ca0fe36`，新增zoom-in、zoom-out原始SVG；plus与已有add是上游同一图形映射，复用add，remove和settings-gear也复用既有资源，许可与摘要随vendor清单维护。

Typora1.14.10的`appsrc/window/frame.js`中zoomIn／zoomOut读取webFrame级别±1，再调用setZoomLevel；后者更新原生持久化、File.option.zoomFactor与`#zoom-hint-current`。因此入口通过该节点只读观察、窗口resize及focus合并读取实际状态，无轮询、函数替换或窗口广播。自有控制面板打开时仅用限定样式隐藏顶部原生`#zoom-hint`，保留节点、文本更新和3秒生命周期；关闭或卸载恢复。

齿轮调用已核对的无参`ClientCommand.showPreferencePanel()`，用户在原生“外观 → 缩放”设置比例及Ctrl+滚轮选项。原生makeHighlight不支持缩放深链，因此不传入猜测的定位参数；入口提示注明设置位置，未引入另一套比例表单或持久化字段。

入口使用同提交2026-light.json的statusBarItem.prominentBackground `#0069CCDD`、前景 `#FFFFFF` 和hover背景 `#0069CC`；Night引用2026-dark.json的 `#3994BC` 背景／hover与白色前景。配置变量可覆写，公共交互层应用hover，不将显著状态色扩散到浮层普通按钮。

### 底栏入口验收结果

67项目标回归、共享悬停3目标、启动／底栏2目标、完整check与隔离原生验收通过。补测Esc后的650ms稳定状态，覆盖键盘恢复到入口及焦点／鼠标等待显示，均保持关闭；共同hover在恢复焦点期间抑制再进入。真实主题、几何、安装资产边界与原生输入方法统一记录在[反馈](feedback_review.md#2026-09-13-底栏窗口缩放入口)。

## R014.1 指针区域滚轮缩放与常驻入口

2026-09-23用户要求覆盖旧的100%隐藏约定。右下窗口缩放入口在可读取宿主比例时常驻，重置后仍可继续操作；保持原图标、尺寸、共同底栏与浮层规则，读取失败不伪造状态。

终端内容区的Ctrl+滚轮每步改变1px字号，范围6—100px。采用固定VS Code `645f29cc3176500b4b5762ba887cf2a7f0ffdf2c` 的 `src/vs/workbench/contrib/terminalContrib/zoom/browser/terminal.zoom.contribution.ts`：捕获阶段、阻止默认/冒泡、修改共享fontSize配置及6—100范围；本产品按明确授权默认启用，不复制上游可选开关或触控板分类器。滚轮写入按帧合并，使用已有终端配置所有者持久化并通知所有表面；不改变窗口比例或发送Shell输入。修改字号前使用xterm公共marker固定逻辑行起点及字符格偏移，FitAddon重排并完成像素同步后恢复该行；处于底部则继续跟随底部。隐藏表面在重新挂载时恢复，退出释放marker/帧任务。缓冲被Shell清空或容量淘汰时不伪造历史；全屏备用缓冲由应用及PTY重绘所有者负责。

正文/标题/列表/表格里的Ctrl+滚轮调用原有R014宿主窗口缩放命令，每帧至多一步，沿用原有字符锚点保持。仅在命中`#write`或普通Markdown分栏内容时处理；代码块、行内代码、CodeMirror/Monaco、图片/视频/音频/图表/数学、链接、输入控件、独立预览及模态界面交还原所有者。Ctrl+Alt/Shift/Meta组合不接管；不使用键盘焦点替代鼠标命中，不修改宿主缩放偏好。正文使用窗口比例是对已有R014的适配，不新增另一份字号配置。排版重排保留所读字符，文末/缓冲边界无法精确对齐时遵守合法滚动范围。

验收覆盖真实Electron滚轮、原始Typora候选、终端普通历史/长行重排/底部/备用缓冲、面板与分栏、字体设置同步和会话不重建，正文长文与被排除区域，100%常驻/重置/键盘/明暗/窄窗，以及连续操作资源释放。测试替身和原生平台分别记录；不把Windows11证据当作Win10现场验收。

R069.8（2026-09-23）修正上述排除规则的实际事件边界：沿完整composedPath排除独立预览，不从影子树内#write误判主正文。正文原窗口缩放、菜单及快捷键的既有含义保持；预览滚轮只改变当前阅读器比例，不执行这些窗口命令。验收必须从真实影子节点派发并同时绑定主监听，详见[链接预览设计](link_preview.md#r0698-预览事件与链接手势隔离)。

## R014.2 内容字号与界面缩放分离（2026-09-27）

目标是在小屏幕缩小控件时保持正文和终端可读。Ctrl+=/-通过唯一宿主命令缩放窗口；编辑内容内Ctrl+滚轮调整本窗口编辑字号，终端内调整本窗口终端字号。编辑器与终端各有会话状态，新打开/分屏继承同一领域状态；不改变正文、撤销、PTY或保存的基础字体配置。退出窗口后清除会话调整，重开按持久化字体设置和宿主窗口比例重新建立基准。显式设置字体仍由原配置所有者管理。

窗口缩放仍归Electron/Typora；共享会话服务以启动时实际webFrame比例和当前比例计算字号补偿，不使用含系统DPI的devicePixelRatio。编辑视图只应用字体/行距及自己的定位端口，不缩放工具栏、图标或整个页面。主Markdown（含编辑区留白）/代码围栏、原生Markdown源码CodeMirror、Monaco源码/版本/diff属于编辑内容；浮动预览和媒体查看器继续使用其独立浏览比例，模态/输入控件不误触主编辑区。终端历史用已有marker/字符格偏移定位，底部继续跟随；备用缓冲交PTY应用重绘。正文使用字符锚点，原生源码CodeMirror与Monaco使用逻辑行/字符位置，用户后续输入取消迟到恢复。

固定VS Code 6807068的editor/contrib/fontZoom/browser/fontZoom.ts与common/config/editorZoom.ts以共享EditorZoom保存会话字体增量；terminalContrib/zoom/browser/terminal.zoom.contribution.ts由终端字体所有者处理滚轮；windowActions.ts仍独立改变Electron比例。本产品按本次明确要求增加窗口比例的字体补偿，并将终端滚轮改为会话状态，不能声称上游原样具有该行为。保留滚轮按帧合并及可见布局恢复，不重建正文/模型或终端进程。

验证比较实际webFrame与内容字号乘积、工具栏几何、当前/新开/分屏/隐藏视图、20轮操作与销毁重绑、明暗/小屏/代码围栏/长文位置；检查Ctrl组合事件只执行一次、原生格式不重复触发、非目标区域不误消费。原始Typora与Electron输入分别记录，安装与两类隔离卸载重装使用同候选；未覆盖平台/物理输入如实保留。

本次验收与交付见[78项原生检查及安装证据](../enhancements/tests/evidence/content_zoom_20260927.json)。原生源码使用宿主CodeMirror公共scroll/coords/refresh端口恢复逻辑字符；会话状态不写配置。窗口生命周期复位通过销毁重绑测试，用户正在运行的窗口未被重启；完整原生重启加载仍由用户正常退出后完成。


<a id="appearance-persistence"></a>
## R014.3 外观恢复与默认配置（2026-09-29）

用户要求覆盖R014.2退出自动复位：关闭并重新打开应用保留编辑器/终端字号、界面缩放，以及终端面板显示、最大化、高度和会话列表宽度。首次启动仍使用原默认值。设置新增“恢复外观默认配置”，立即恢复100%界面比例、基础内容字号和默认终端面板几何并隐藏面板；隐藏不终止当前Shell。原生主题/偏好、社区插件、SSH凭据、正文、撤销及文件恢复记录保持原所有者，其他配置沿用各字段恢复默认按钮。

共享内容字号服务保存字号增量、补偿基准和最后真实窗口比例，启动通过已核对的Typora ClientCommand.setZoomLevel恢复比例，再应用一次补偿；不得把上次CSS补偿结果作为新的基础字号。领域观察者仍先捕获阅读位置，再更新自己的字体。终端面板自身保存显示/最大化及高度，终端协调器在初始化后恢复可见面板并创建一个新的默认Shell，不重放命令、不声称旧进程继续存活；隐藏状态不启动Shell。退出清理不能覆盖用户最后选择的显示状态。多窗口在实际操作时保存自己的最后外观，新窗口读取最后一次已保存状态；销毁不回写旧窗口快照。

既有终端高度/列表宽度存储继续由其所有者维护，恢复默认通过领域方法更新，不能清空localStorage或重建文档/PTY。关闭旧进程不会恢复历史终端进程和分组；编辑器文件恢复仍遵守宿主启动偏好，本需求不新增完整进程快照。非法/缺失记录使用原默认值，存储不可用时保留本窗口可操作能力并记录保存错误。

源码依据为固定VS Code6807068的windowActions.ts BaseZoomAction（窗口缩放命令）、layout.ts LayoutStateKeys（panel.hidden与面板尺寸分别持久化），以及既有fontZoom/terminal.zoom领域字体所有者。沿用设置公共按钮及默认尺寸，不引入新视觉规则；本产品的内容补偿与跨重启字体恢复是本需求适配。

验收覆盖同一存储的新renderer读取、真实字体乘窗口比例、隐藏/显示/最大化及比例、恢复默认后重开、无效记录、取消/销毁不覆盖状态、连续20/100/1000输入合并、明暗/窄窗/键盘，关联滚轮、窗口、设置和终端回归；原生候选及安装卸载分别记录，不沿用旧证据。

本轮Windows实现与安装验收完成，边界与结果见[当次证据](../enhancements/tests/evidence/appearance_restore_20260929.json)。

<a id="zoom-responsiveness"></a>
## R014.4 界面缩放响应（2026-12-24）

Ctrl 加减与视图命令共用窗口缩放。首键立即交给宿主，保留每次按键的方向、重复、边界和实际倍率。输入法、图表查看器、Ctrl+0 和按区域调整字号的 Ctrl 滚轮保持原有归属。固定上游 6807068 的 windowActions.ts 中 BaseZoomAction、platform/window/electron-browser/window.ts 中 applyZoom 由窗口所有者改变实际级数。这里继续通过 Typora 命令执行，保留现有字号补偿和持久化。

在宿主改变比例前保留阅读位置。补偿字号时避免重复读取整篇文档和临时布局，合并同一帧重复的派生更新，最终以宿主实测比例为准。窗口失焦、销毁和新输入不得留下覆盖后续阅读位置的回调。对比短文、长文和代码块，分别统计可信按键到实际比例及下一帧、连续操作帧间隔、正文块测量与最终字符位置。检查缩放后正文及终端视觉字号、文档原文、焦点、状态栏、菜单和外观恢复。性能结果区分软件渲染的窗口事件与物理屏幕。

窗口命令在每次按下时立即读取并保存宿主倍率。字号和次要布局通知在下一帧合并。原生 Markdown 视图先用所属编辑组的矩形更新编辑区域，避免用新字号和旧宽度恢复阅读位置。正文保存仍可见的字符，遇到文本替换时重新定位。块索引复用宽度变化的等待机制，窗口和代码块尺寸稳定后再更新阅读记录及非编辑中的代码块。当前编辑的代码块保留即时刷新。指针、滚轮、编辑输入或失焦会先完成待处理的缩放，并结束临时位置保持。释放视图时移除监听和排队工作。

原生宿主在连续按键间可能短暂回传本轮先前的倍率。仅在连续操作期间，且回传值确为本轮用过的旧值时，才从上次命令后实测的倍率计算下一步，通过宿主 setZoomLevel 执行。普通加减、重置仍走原命令。新的输入、失焦或一个没有新命令的完整帧结束这段记录，此后的外部倍率变化继续生效。

自动回归包括 TC-workspace-027 的同帧正反向重复、用户滚动和释放，以及 TC-workspace-window-zoom-native 的 30 段、1000 段和 200 个代码块。每篇先在编辑区键入未保存文本，再分别放大、缩小并以 48 毫秒间隔发送 20 个正反向按键。每次核对宿主实际倍率、显示字号、焦点和撤销，记录事件到下一次动画帧回调的时间与末键后的滚动。以字符位置和测量次数约束回归，耗时保留实测分布。
