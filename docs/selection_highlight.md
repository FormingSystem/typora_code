[English](selection_highlight.en.md)

# R089 选区高亮

2026-12-25，用户希望阅读时看清选中文字还有哪些地方出现。触发点是选区变化，双击、拖选、键盘扩选和反向选择效果一致。保留当前选区，淡色标出同一编辑器内的其他匹配。收起选区、换文档或关闭视图时撤去标记。不弹出查找框，不移动光标、滚动、改写正文或创建撤销记录。

## 对照与分工

- 固定 VS Code 68070681 的 `src/vs/editor/common/config/editorOptions.ts` 和 `src/vs/editor/contrib/multicursor/browser/multicursor.ts`。采用启用的 selectionHighlight，单行最多 200 个 UTF-16 单元，忽略空白。默认按不区分大小写的字面片段查找。Monaco 普通、只读和比较编辑器复用原生 SelectionHighlighter，由选区事件立即更新，跟随查找的大小写、全词选项，避开当前选区、同一查找和过大模型。编辑后的调度由 Monaco 管理。
- 原生 Markdown 正文、只读阅读和代码块使用当前阅读容器的选区。监听 DOM 的 selectionchange 和 CodeMirror 的 cursorActivity，按渲染行匹配，避免强制展开折叠块或创建代码模型。选区与匹配不跨段或跨行。通过 CSS 自定义高亮绘制 Range，按帧合并连续选择，更新及销毁时丢弃旧工作，限制长文主线程开销。浏览器缺少能力时保留原生选择。查找与高亮独立清理，工具栏、行号及输入框不参与匹配。
- 颜色取自上游 `extensions/theme-defaults/themes` 下 light_vs、dark_vs、2026-light、2026-dark 的 editor.selectionHighlightBackground，依次为 #ADD6FF80、#ADD6FF26、#0069CC15、#27678260。使用透明背景保留语法色。此需求不增加新的搜索操作、全局快捷键或持久设置。

Monaco 随附的多光标模块注册编辑器内的局部命令。工作台未新增全局键位。上游 `src/vs/editor/browser/widget/codeEditor/codeEditorContributions.ts` 会延迟加载首帧后的组件，若先选中文字会等到 300 毫秒后才补绘。绑定编辑器时通过 getContribution 提前取得高亮组件。源码按 `src/vs/editor/common/model/textModel.ts` 默认最多检索 999 个匹配，含原选区。阅读视图复用本次选区期间的文本索引，文字变化后失效。每次分配约 4 毫秒处理匹配，用静态范围标记至多 10000 处，避免高频单字消耗过多资源。查找标记优先显示。

代码块从 CodeMirror 取原始列号。Tab 显示为多个空格，直接数屏幕上的字符会把当前选区也涂上匹配色。构建文本索引时读取 `cm-text` 所表示的原文，绘制时再映射到渲染节点的偏移，跳过空占位。折行按同一逻辑行处理。

长文性能补充。避免将高亮伪元素逐一匹配到正文的每个元素。仅当存在其他匹配时在对应阅读容器设置临时属性，后代继承颜色。收起选区、切换容器或销毁后撤去属性，空闲时不启用高亮样式。用同一千围栏文档验证松手后刷新不超过 250 毫秒，并检查原生文字和语法标记的实际着色。

## 验收

双击源码标识符、拖选中文或标点、Shift 扩选及反向选择，检查其他位置和原选区、切换查找与主题、关闭和收起。覆盖正文中跨行内样式的文本、代码块、只读与比较、重复短词和长文。核对真实输入到绘制时机、正文和滚动位置、旧标记释放，分别记录隔离宿主和自动化结果。
