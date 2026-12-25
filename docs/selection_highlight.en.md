[Chinese](selection_highlight.md)

# R089 Selection highlights

On 2026-12-25 the requested behavior was clarified to follow the selection. Double-clicking, dragging in either direction and extending a selection with the keyboard all identify other matches in the same editor. Keep the original selection intact. Clear marks on collapse, document replacement and disposal. Leave focus, scrolling, the document, undo history and the Find widget alone.

## Implementation

- Follow VS Code 68070681 in `src/vs/editor/common/config/editorOptions.ts` and `src/vs/editor/contrib/multicursor/browser/multicursor.ts`. Use a nonblank single line up to 200 UTF-16 units. Match literal substrings case-insensitively by default. In source, read-only and diff editors, let Monaco's SelectionHighlighter handle selection events, Find options, exclusions, oversized models and edits.
- In Markdown readers, listen for selectionchange and CodeMirror cursorActivity. Match rendered text within a block or code line, without unfolding blocks or creating models. Paint CSS custom highlights on ranges independently of Find. Coalesce updates by frame, bound work on long documents and cancel stale tasks. Exclude controls, gutters and inputs. Keep native selection when the browser lacks support.
- Preserve syntax colors and leave search actions, global shortcuts and settings unchanged.

<a id="selection-depth"></a>
## R089.1 Match the selection background (2026-12-25)

Other occurrences were difficult to read with the lower opacity of editor.selectionHighlightBackground. At the user's request, use the active editor.selectionBackground for both roles, including alpha. Resolve it per palette for Monaco's initial and loaded themes and native code blocks. In the host, the default prose selection is different. When selection starts in prose use the reading theme's --select-text-bg-color, falling back to the editor value. Mark the selection source on the active reader only while matches exist. Let CSS handle theme changes without measuring each token. The defaults in VS Code 68070681 `src/vs/platform/theme/common/colors/editorColors.ts` are #ADD6FF and #264F78. The 2026 light and dark themes override them with #0069CC40 and #276782dd. Leave inactive editor behavior, the original selection and Find priority intact. Compare computed backgrounds across all four palettes and inspect actual source, prose and fenced code selections in the host.

The bundled Monaco module also registers editor-local multi-cursor commands. The workbench adds no global keybindings. Following the lifecycle in `src/vs/editor/browser/widget/codeEditor/codeEditorContributions.ts`, request the contribution at editor binding time so the first selection does not have to wait for the 300 ms refresh. In source views `src/vs/editor/common/model/textModel.ts` limits the default search to 999 matches including the selection. Readers reuse a text index during selection, invalidate it on edits, and paint up to 10,000 static ranges in roughly 4 ms slices. Find marks have higher priority.

CodeMirror measures columns in the source. A tab appears as multiple spaces, so counting rendered characters can double-paint the selection. Read the original value from `cm-text` while indexing, skip empty placeholders and map the result back to rendered offsets when painting. Wrapped rows belong to the same logical line.

For large documents, scope custom highlight styles to a temporary attribute on the active reader only when matches exist. Descendants inherit the color. Remove the attribute on collapse, switching readers and disposal. Check the actual painted text and syntax tokens. Verify the 250 ms release budget on a document with 1000 code blocks.

## Verification

Exercise double-clicks, dragging, Shift selection and backwards selection. Check the active selection, matching text across inline styles, code blocks, Find, themes, read-only and diff views, common short words in long texts, cleanup, scrolling and document integrity. Record input latency and distinguish native host evidence from automated component checks.
