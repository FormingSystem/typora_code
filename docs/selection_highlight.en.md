[Chinese](selection_highlight.md)

# R089 Selection highlights

On 2026-12-25 the requested behavior was clarified to follow the selection. Double-clicking, dragging in either direction and extending a selection with the keyboard all identify other matches in the same editor. Keep the original selection intact. Clear marks on collapse, document replacement and disposal. Leave focus, scrolling, the document, undo history and the Find widget alone.

## Implementation

- Follow VS Code 68070681 in `src/vs/editor/common/config/editorOptions.ts` and `src/vs/editor/contrib/multicursor/browser/multicursor.ts`. Use a nonblank single line up to 200 UTF-16 units. Match literal substrings case-insensitively by default. In source, read-only and diff editors, let Monaco's SelectionHighlighter handle selection events, Find options, exclusions, oversized models and edits.
- In Markdown readers, listen for selectionchange and CodeMirror cursorActivity. Match rendered text within a block or code line, without unfolding blocks or creating models. Paint CSS custom highlights on ranges independently of Find. Coalesce updates by frame, bound work on long documents and cancel stale tasks. Exclude controls, gutters and inputs. Keep native selection when the browser lacks support.
- Use editor.selectionHighlightBackground from light_vs, dark_vs, 2026-light and 2026-dark in the pinned `extensions/theme-defaults/themes` directory. The respective colors are #ADD6FF80, #ADD6FF26, #0069CC15 and #27678260. Preserve syntax colors. No additional search actions, global shortcuts or persistent settings are needed.

The bundled Monaco module also registers editor-local multi-cursor commands. The workbench adds no global keybindings. Following the lifecycle in `src/vs/editor/browser/widget/codeEditor/codeEditorContributions.ts`, request the contribution at editor binding time so the first selection does not have to wait for the 300 ms refresh. In source views `src/vs/editor/common/model/textModel.ts` limits the default search to 999 matches including the selection. Readers reuse a text index during selection, invalidate it on edits, and paint up to 10,000 static ranges in roughly 4 ms slices. Find marks have higher priority.

CodeMirror measures columns in the source. A tab appears as multiple spaces, so counting rendered characters can double-paint the selection. Read the original value from `cm-text` while indexing, skip empty placeholders and map the result back to rendered offsets when painting. Wrapped rows belong to the same logical line.

For large documents, scope custom highlight styles to a temporary attribute on the active reader only when matches exist. Descendants inherit the color. Remove the attribute on collapse, switching readers and disposal. Check the actual painted text and syntax tokens. Verify the 250 ms release budget on a document with 1000 code blocks.

## Verification

Exercise double-clicks, dragging, Shift selection and backwards selection. Check the active selection, matching text across inline styles, code blocks, Find, themes, read-only and diff views, common short words in long texts, cleanup, scrolling and document integrity. Record input latency and distinguish native host evidence from automated component checks.
