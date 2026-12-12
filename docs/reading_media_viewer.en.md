[Chinese](reading_media_viewer.md)

<a id="section_4d5524492a47"></a>
# Zoom In for Images and Charts

## R031.3 Animated document images and linked previews (2026-10-15)

Native verification addition: a body-mounted media viewer retains the interaction ownership of its source preview. The media viewer registers the source and clears that association on close. Link selection treats only its own source viewer as internal interaction; other editor/preview interactions retain outside-dismissal behavior. Verify focus, buttons and zoom after enlargement without closing the source preview.

The request covers documents and linked previews. Existing document and full-screen owners preserve original img sources; local links instead enter text preview and fail binary detection. Preserve original GIF frames for browser decoding and add an image preview, without snapshots, frame redraws, document edits or animation editing controls.

The image adapter owns img/loading/object URLs; the link session owns target/history/cancellation/disposal. Local resources use the existing resolver and file service with recognized image types. Invalid images use existing error feedback without executing HTML or scripts. HTTP images retain the isolated web session; no main-process download bypass is added. Existing image owners retain zoom and cleanup; preview does not write global settings.

Follow fixed VS Code 6807068 extensions/media-preview/media/imagePreview.js and imagePreview.css: original img sources and object-fit:contain. Reuse the existing container/full-screen viewer; images have no text-find capability. Switching/closing cancels loads, revokes URLs and rejects late reads. Failure preserves the main document and usable history.

Compare actual screenshots across time for deterministic multi-frame GIFs in documents, full-screen and floating/split previews, local and HTTP. Cover PNG, Unicode/spaces, corrupt/missing files, reopening and stale results. Separate native-host and Chromium evidence; load/naturalWidth alone cannot prove animation. Record theme, narrow layout, zoom, installation/uninstallation and untested format/platform boundaries.

<a id="inline-local-gif"></a>
## R031.3.1 Play a linked local GIF in place

Authors can link a label such as “Demo” to a recording at `media/demo.gif`. Opening the document displays the animation at that link in its paragraph or list item. The label still supports link navigation. Images shrink proportionally to fit the reading column. Existing Markdown image embeds retain their original placement.

The native adapter owns the editable view. Saving, undo and source mode use the original Markdown link. Split panes and read-only Markdown resolve images through their own document source, including the selected version in Git comparisons. A changed link, document switch or view disposal releases obsolete resources. Only a resolvable local GIF qualifies for automatic display. If it cannot be read, its link text remains available.

Exercise a relative GIF link in a list, observe two different rendered frames at the original location and check adjacent links and embedded images. Edit, save and switch documents, verify the Markdown on disk, then check resource resolution and disposal in read-only previews.

<a id="section_9ed308d486be"></a>
<a id="inline-local-images"></a>
## R031.3.2 Display linked local images in place

PNG, APNG, GIF, JPEG (.jpg and .jpeg), WebP, BMP, AVIF, SVG and ICO share the existing reader format table. Opening a document shows a relative image link in its paragraph or list item. Images fit the text column, animations retain their frames and readers can still edit or open the link label.

The native editor draws the image alongside the source link. Split, search and link readers resolve the asset from the displayed document. Git history and comparisons read each revision independently. Existing image embeds retain their rendering. Missing, undecodable or out-of-scope targets keep the original link. Switching and closing documents release resources. Regression tests check decoded pixels, animated frames, revision ownership, ordinary document links and saved Markdown.

Authored HTML `img` width and height set the initial image content size in CSS pixels. A 64 × 64 brand mark stays 64 × 64 in a wide column. A single dimension preserves the intrinsic aspect ratio. Two dimensions define the authored box, which scales down proportionately when the column narrows. Images without dimensions use the existing natural size policy and user-selected zoom still applies. Measure the rendered image in the native editor, splits and read-only views, and verify the saved source.

<a id="linked-image-minimap"></a>
## R031.3.3 Keep image links together and include their previews in the minimap

When a link is being edited, its label, brackets and destination stay together with normal line wrapping. The image follows the whole link. Clicking, selecting and saving use the native editor. The minimap samples each displayed image at its position and scale in the document, including multiple links in one paragraph and a separate brand embed. The native reader owns decoded data and cancellation. The minimap uses that document’s images and geometry and updates on replacement, close or document switches. Verify the selected PNG in the original list, the neighboring GIF, the 64-pixel brand mark, scrolling and the saved source.

The user confirmed that a selected 600% image scale accounted for the enlarged icon. This change retains R031.3.2 sizing and the selected scale.

The same PNG can appear both as an embedded brand mark and as a download link. Hovering over either image reveals the shared More and Full Screen buttons. A linked image follows the current scale, fit, global alignment, frame and padding settings. Changes from its menu take effect in place. Each occurrence positions its own controls while the link label remains editable and navigable. Per-image alignment can be written to native embeds. Exercise both occurrences, change a setting, open and close full screen, and compare the saved Markdown.

The full-screen toolbar accepts pointer input throughout the area where it covers the native title bar. Click the center of its exit button in a native window and verify that the document returns to the same reading position.

<a id="fullscreen-app-switch"></a>

## R031.3.4 Keep the full-screen image open across application switches

Switching to another application and back to the same document keeps the current image, zoom and pan in the same viewer. The viewer owns this transient state throughout the switch. Escape, the exit button, opening another image and closing the source document retain their respective cleanup behavior.

When Typora activates a window it can append a numeric `?lastModify=` timestamp to a local image URL and ask the browser to decode it again. The reading view compares the selected resource URLs, ignoring this trailing host timestamp on local files. It keeps the open image while the source decodes. A different resource, a removed source or a failed decode ends the session.

Start with a zoomed and panned local PNG, transfer input focus and compare the viewer, image and position before and after returning. Exercise explicit exit, a different file with the same name and source removal separately.

<a id="detached-image-windows"></a>

## R031.3.5 Compare images in separate windows

In Typora, opening an enlarged image creates a separate top-level window for each request. Open different images, or the same image twice, and move each window independently. Each owns its zoom, pan and close action. The original document stays available for reading, scrolling, editing and navigation. Embedded images, expanded local links, file tabs and Git versions keep their own resource resolution. Mermaid diagrams retain their existing diagram viewer.

Open a native window with a random document fragment and hand off the image through a same-origin in-memory channel. Give the image window a draggable title bar, window controls and the existing zoom controls. Transfer temporary blobs in their original encoding, including animation frames, and let the receiving window own their lifetime. Report opening failures or timeouts and release the channel. Once received, the image remains available after its source closes. A reader without native window support keeps the in-place viewer.

Exercise two different images, repeated opens of the same image, independent zoom and pan, switching applications, editing and scrolling the source, and closing the source or one image window. Check local GIFs, still images and versioned images. Record actual Windows window geometry and physical monitor coverage separately.

## R031 Entry for Zooming In Images

On 2026-09-13, users requested that images be viewed in a magnified manner similar to the existing Mermaid. The native Markdown document content and Git history reading have already displayed images with a 'Full Screen View' button, shared with the chart viewer. The search preview currently filters images, and this change does not alter its resource loading rules; images that are not loaded or damaged do not provide invalid entries.

Users subsequently clarified that the click is related to the image itself, so only the left-click double-click of the image is added for magnification, and the single-click retains the host selection. Double-clicking on the document text or link with modifiers does not take over. The button and image double-click share the same opening path.

On 2026-09-13, feedback was added explicitly: the entry is placed on the right upper side of the image, and it is displayed when hovering; a separate line is reserved to increase the distance between the document content and the image. This change cancels the previous tool row placeholder. The fixed reading layer outside the document is positioned according to the original image rectangle. The button is hidden by default, and it is displayed when hovering or keyboard focus is given. It does not insert a document node, does not add an image wrapper, and does not change the margin/padding, line height, or image size. The mounting, hovering, and unmounting maintain the original spacing between the preceding and following paragraphs and images.

`reading_media_entry` uniquely manages the button layer, visible range clipping, and events. It continues to use a 32px button, 16px icon, 8px left and right white space, and 8px gap on the outside. These values are only for the floating layer and do not count towards the document height. The image and Mermaid are positioned according to the already displayed original image / preview rectangle, following the original image scrolling. The entry is hidden after exiting the visible range, and it does not adhere to the middle of the currently being read image. When the mouse enters the button area from the original image after 8px gap, it remains displayed; when it exits the entire area, it is hidden. The bridge hit only takes effect when it is displayed, with the width limited to the button and the left and right white space, and it does not intercept the text in the same line. When the width is less than 160px, only the icon is displayed; when it is less than 48px, the entry is not shown. The image double-click is still effective. The entry is released when the source is loaded failed, replaced, or destroyed. The native Mermaid's horizontal scrolling shell has overflow-y:hidden, and the floating layer allows it to exceed the upper boundary that is not scrolled; the upper boundary of the source is cut off or scrolled and hidden. The real reading scrolling area still constrains the entire entry, and it cannot exceed the top bar or bottom bar.

<a id="section_c20eb2b51740"></a>
## Interaction and Status Ownership

`reading_media_viewer` uniquely manages the viewer, zooming, displacement, keyboard focus, and resource release within the window. Mermaid continues to copy the already rendered SVG and rewrite the internal ID. The image only takes the actual resource address and natural size of the already loaded image, displaying it as an independent img, without modifying the original image's color, size, or file. The native chart and `reading_image_viewer` only provide the source and the content to open, with the unified entry responsible for the floating layer and button geometry; neither of them sets the top/right or hover style individually.

It continues to use the six controls of the existing Mermaid: zoom in, zoom out, adapt width, adapt screen, 100%, exit full screen; Ctrl + scroll wheel zooms around the pointer, left-click drag, double-click canvas to adapt screen, and Esc to exit. When the image is opened, it is fully adapted to the screen without changing the size of the large or small image, and 100% restores the natural size. The chart maintains its original 100% initial state. Manual zooming continues to use the 1.25 step, with a maximum of 600%, and allows less than 20% when adapting to extremely large images to ensure complete viewing. The viewer uses the current reading background, and the image itself does not perform theme inversion.

The narrow window toolbar wraps to a new line, and the canvas follows the remaining space; Tab is limited to the viewer, and exit according to [R032](workspace_interaction.en.md#section_6de9c37eb80b) to restore the editing focus or selection before the opening; keyboard starts from the entry and returns the entry, maintaining the reading scroll. Ctrl shortcuts do not penetrate into window zooming or document editing. Close the viewer when switching sources, source resource changes, reader destruction, or enhancement unloading; asynchronous image loading failures provide a closable error message, and do not retain invalid zoom buttons.

<a id="section_1b172b39a1a9"></a>
## Design Basis and Boundaries

Baseline is the actual Mermaid control and zoom algorithm in the a21af8d of this repository's `typora_enhancements.ts` / `.css`: button 32px, icon 16px, control spacing 6px, canvas horizontal 20px, 0.88 whitespace for screen adaptation, 0.92 for width adaptation. This extraction shares the viewer, maintaining existing control semantics; buttons reuse the common interaction default 4px corner radius and fixed Codicons `screen-full/add/remove/close`, without copying another set of hover colors. Read-only viewing does not download files, export, or edit images; single-click on images, links, and native editing operations are still managed by the host.

<a id="section_8b031184c110"></a>
## Acceptance

In isolated Electron, validate button first click, image single-click selection / double-click zoom, zoom center, drag, adapt, 100%, Tab/Esc, scroll preservation, light/dark themes, narrow window and zoom; validate large images, small images, multiple images in the same segment, loading in progress / failure, dynamic replacement, source change, hiding, unloading reload and Shadow DOM history images. Regression of Mermaid original entry and existing window zoom, reading lifecycle. Native Typora private instance checks image actual DOM, Markdown, and dirty state unchanged, entry and canvas layout; native DOM/API activation evidence does not impersonate physical mouse operations. Build, complete check, and installation results are considered as per this round's feedback.

This entry regression covers images and Mermaid: compare the image before and after mounting, hovering, and unmounting, the original image, the before and after paragraph rectangles, and the main document DOM, ensuring no new lines or layout shifts are added; The bottom of the entry is kept 8px away from the top of the image, and scrolling to the middle of the image does not adhere to it. Cover 100% / 125% scaling, narrow window, light and dark, linked images, multiple images, small images, loading failures, Shadow DOM, and destruction and recovery. Isolate native check edit and undo, Markdown and dirty state, and the same original image node and attributes remain unchanged.

<a id="section_84090302bb7a"></a>
## R031 Hovering Entry's Opaque Background

2026-09-13, the user pointed out that the full-screen view button has been hidden after being removed, and should use an opaque background when displayed. The original entry itself references the host `--bg-color`, but the public action hover rules use a toolbar color with alpha to cover the background, causing the image or text underneath to show through the button.

In the unique entry style `reading_media_entry.css`, declare the local hover background and foreground for public interactions, respectively referencing the original host's reading background and text color; both images and Mermaid are effective, without adding another set of theme recognition or events. Continue using the native Light/Night opaque reading background and existing button size, border, icon, and corner radius, retaining the solid background for normal display, button hover, and keyboard focus. The public layer continues to manage the drawing of hover/focus, and the visibility still belongs to the existing entry state, without changing the outer right-top positioning, hit bridge, default hiding, or zero placeholder for the main content.

Regression is considered a complete cycle when the mouse moves into the media, moves to the button, and then moves out. It covers images and Mermaid, as well as light and dark themes. When displayed, the button's opacity and background alpha are both 1, ensuring readable text and icons; when moved out and without keyboard focus, it is hidden, without adding new lines of main content or changing the geometry of images and paragraphs. Continue executing button opening, image single-click selection/double-click zoom, Esc focus recovery, narrow window and unload regression. Damaged resources and sources disappear still by the original lifecycle to hide the entry, without adding new failure states.

<a id="section_b145d98c9eda"></a>
## R031.1 Mermaid follows the native theme

2026-09-25: Dark missed the original Night's Mermaid entry, R068.2 again colored all pre according to code background, including charts. The user subsequently explicitly required that Mermaid directly follow Typora's own handling, and this agreement replaces the theme variable mapping scheme that has not yet been delivered in this round.

The original version is based on the isolated save of Night on 2026-09-10, with the night.css SHA256 being 8a88f1e138d30240234cdfd50fe7e7efc393dda4de4ff4284e6fa2aedb6b5f25. It imports night/mermaid.dark.css and declares --mermaid-theme: night. This is not the current modified Night. In the native environment, the diagrams.loadMermaidTheme in Typora 1.14.10 converts night into the built-in dark theme and native themeVariables, responsible for initialization and redrawing.

Dark fills in this variable, with code background rules excluding diagrams, and the diagram container is transparent to inherit the background of the main content. It does not introduce the VS Code diagram color palette, does not override SVG fill/stroke, and does not change the syntax/author style. An independent preview reads the snapshot of the native getCurrentMermaidOptions, still renders it in its own isolated built-in Mermaid instance, without modifying the central instance. When not yet loaded, it only selects the built-in theme according to the already verified night conversion agreement. Shared adaptation only forwards the notification completed by the native loadMermaidTheme, and subscribers refresh and discard stale or closed results according to the configuration fingerprint. The destroy and restore methods are retained. Full-screen continues to copy the current native SVG and actual colors, preserving the existing modal zooming/closing behavior; the theme entry is located outside the modal. After switching the theme upon exiting full-screen, reopening uses the new native SVG.

Acceptance comparison of the actual native configurations, processes/sequences/pie charts, author styles, and SVG calculated colors of the original Night, Dark, and Light. Coverage of 20 switches, preview isolation, full-screen changes, unchanged main content/dirty status, and cleanup. Relevant code/reader regression and candidate installation/uninstallation are verified in pairs. The untested platform is retained separately.

2026-10-05 clarification: Mermaid in Zephyr documents retains native light/dark styling. The four VS Code themes select native default/dark without replacing diagram colors. Compare each theme with native light and original Night colors, preserving author styles and source content independently of workbench and code palettes.

## R031.2 Natural image size and global alignment (2026-10-02)

Images default to 100% natural size, capped at the available editor width. Settings offer global scaling from 20% to 600% and an explicit fit-width mode. Hover controls provide the slider, 100%, fit width, alignment and fullscreen. The slider previews in memory and saves once per completed gesture; Escape, blur, cancellation or failed saving restores the saved presentation. Fullscreen zoom remains independent.

The latest clarification supersedes global-only alignment: provide both a global default and an individual override. Settings manage the global left/center/right preference. Context and hover menus separate This image alignment and Global image alignment; Follow global removes the individual override. Use verified Typora 1.14.10 imgEdit.addStyle(wrapper,"margin",value) for native undo and save. The first override converts Markdown image syntax to HTML while retaining relative URLs, alt text and other styles. Individual editing is disabled in read-only historical readers; stale nodes/documents are rejected. Global settings do not edit document source.

Original Typora 1.14.10 base.css only sets max-width:100% and centers standalone images. Pinned VS Code6807068 extensions/markdown-language-features/media/markdown.css:306 also constrains maximum dimensions. The native baseline keeps a plain64x40 image small but stretches an HTML image with explicit width:100%; the full-width wrapper alone is not a sizing defect. On 2026-12-05, R031.3.2 updated the global presentation policy so authored HTML width and height attributes determine the default image size; existing native per-image zoom retains priority.

reading_image_settings owns persistence and temporary scaling; reading_image_layout applies reader-owned external styles; reading_image_native adapts individual editing. Menus, settings and hover controls use these owners. The shared outside overlay retains32px buttons,16px icons and the common4px interaction radius; the slider uses the existing92px search-preview width and media-viewer scale bounds. Narrow toolbars wrap. While the image remains visible, its controls can stay at the reading viewport edge, superseding the earlier no-pinning rule for images; Mermaid and code copy retain their layout. Disposal releases styles, controls, gestures and menus.

Native content and historical readers that allow images share this presentation. Search/link readers keep their existing image resource policy. Validate settings/menu/slider behavior, cancellation/failure, native undo/redo/save/reopen, themes/zoom/narrow widths, shadow readers,20/100/1000 image lifecycle workloads and shared media/code-copy regression. Current results, failures and untested limits belong in the delivery record; installation and uninstallation must use the final candidate.

### R031.2 Numeric scale and width baseline revision (2026-10-02)

Replace the slider with a minus button, numeric percentage field, and plus button. Buttons and arrow keys adjust by 5 percentage points within the existing 20%–600% range. The 100% baseline is the smaller of natural image width and available editor width. Multiply that baseline by the percentage and cap the result at available width. A 2000px image in an 800px area renders at 400px for 50%, and 800px for both 100% and 150%. A 64px image renders at 96px for 150%. CSS percentages adapt to container changes without new global observers. Explicit native per-image zoom retains precedence.

Valid drafts preview in memory; Enter or blur commits, and Escape restores the saved value. Empty, nonnumeric, or out-of-range drafts do not write settings or document content and revert on blur. Buttons step from the valid draft or current setting, clamp to existing limits, and save once. Preview notifications must not overwrite the active draft. Shared settings own temporary/persistent state; controls own draft text and focus. Scaling remains global and individual alignment is unchanged. Failed saves restore the previous presentation.

Use existing official add/remove Codicons with the shared 32px media buttons and 16px icons. The numeric field follows pinned VS Code6807068 src/vs/base/browser/ui/inputbox/inputBox.css: inherited font, 4px 6px padding, and border-box sizing. Its width fits percentage content, with no duplicate button hover rules. Verify image size classes, capping, container changes, keyboard/buttons, themes/narrow panes, document preservation, native image zoom, cleanup, local installation, and isolated uninstall. This supersedes the slider and old natural-size-then-clamp algorithm above; it is not an R071.7 black-screen fix.

### R031.2 Inline alignment shortcuts (2026-10-02)

Replace the hover toolbar's collapsed alignment menu with direct buttons: All images — left/center/right; This image — follow global/left/center/right. Each click executes immediately and each scope displays its own selection. Narrow panes wrap through the existing toolbar layout rather than collapsing. Preserve the native context menu, settings entry, numeric scale, and fullscreen semantics.

Reuse the shared button factory, existing 32px media buttons, 4px spacing, selected border, and localized alignment names with explicit scope captions. Geometry follows the media controls and pinned VS Code6807068 interaction references already recorded here; add no custom icons or duplicate hover rules. Global actions call the existing settings owner. Individual actions revalidate the current native document and image at click time, then use the existing native alignment adapter with undo/save support. Disable individual actions for read-only, loading, or stale images; use existing failure notifications without writing another document.

Add no DOM observers or polling. The image service's existing update stage refreshes individual selection/availability; settings subscriptions refresh global selection. Disposal stays with image controls. Verify direct clicks in both scopes, settings synchronization, follow/override selection, native undo/redo/save/reopen, dynamic images, dark/light and narrow/wide toolbars, keyboard activation, and retained numeric input. Pair final installation with isolated uninstall and verify local assets. R071.7 black screens remain separately unresolved.

### R031.2 Opaque toolbar and effective scale limit (2026-10-02)

The visible image toolbar uses a complete opaque editorWidget surface, shared foreground and border roles, with opaque controls. Hiding controls also hides the surface. The source is pinned VS Code 6807068 editorColors.ts editorWidgetBackground/Foreground/Border, mapped through the current 2026 palette; existing 32px controls and 4px gaps remain.

100% uses the lesser of natural and containing content width. Each toolbar caps its effective percentage at the containing width and the existing 600% global limit, accounting for border-box edges. Large images stop at 100%; small images can grow to the container. Viewing a clamped value does not rewrite shared settings. Over-limit numeric drafts and commits clamp; plus disables at the limit and minus steps down by five from the displayed value, including fit-width mode. Existing overlay geometry scheduling refreshes the limit without another global observer. Native authored zoom remains owned by Typora.

Verify opaque surfaces in both themes, hidden state, wrapping, bounds and input clamping for large/small images, resizing without implicit configuration writes, native alignment/undo/save/reopen and standard installation lifecycle. The black-screen investigation remains unresolved.

### R031.2 Stable toolbar during image adjustments (2026-10-02)

The toolbar moved with the resized image edge, causing repeated clicks to miss. Capture its viewport position on toolbar pointer entry or control focus, preserving that anchor while changing scale/alignment. Release when both pointer and focus leave, or on explicit wheel input. Keep the anchor within the available viewport after window/pane resizing. Removal, hiding, document replacement and disposal discard it. Diagram and code-copy entries retain their existing positioning.

The media-entry owner holds position; image settings still own scale. Capture a fresh anchor when pointer/keyboard adjustment resumes after scrolling. Reuse existing pointer/focus, scroll and geometry scheduling without another observer or document-layout changes. Pinned 6807068 base/browser/ui/contextview/contextview.ts separates anchor capture from viewport layout; freezing an image toolbar during interaction is this product's adaptation, not a claim of VS Code image-widget equivalence.

Use actual repeated clicks at the same minus-button coordinates, checking percentage changes and stable button bounds. Cover numeric/keyboard interaction, themes, narrow windows, other images, leave/re-enter, scrolling and disposal. Validate native trusted input in isolated documents and the final standard install/uninstall lifecycle.

Native verification confirmed that shrinking images can clamp the document scroll offset. Preserve the anchor during an active interaction through this automatic layout scroll. Wheel input explicitly releases it, and scrolling after blur/leave follows the image again. The passive wheel listener belongs to the same disposal controller and does not intercept scrolling or change host options.
### R031.2 Bitmap size and display pixels (2026-10-25)

The reported PNG is 894 by 1341 pixels without density metadata. Its Markdown has no explicit size and the saved setting is natural/100. The old rule treats naturalWidth as CSS width, so OS scaling and page zoom enlarge it again. For ordinary bitmaps, 100% now means one image pixel per display pixel: natural CSS width is naturalWidth/devicePixelRatio, capped by the containing content box. DPR includes OS and page scaling. Screen width cannot replace content width, and the original capture DPI is not inferred.

This supersedes the earlier CSS-pixel baseline only for documents and Markdown readers sharing image layout. Explicit Fit Width, manual scaling and authored native zoom remain intentional overrides. SVG keeps vector layout dimensions, and explicit srcset keeps browser density semantics. Fullscreen viewers retain their independent zoom contract. Image bytes, paths, alt text, Markdown, alignment and undo are unchanged.

reading_image_dimensions owns the shared size calculation. reading_image_layout uses external styles and resolution changes; reading_image_controls derives limits from the same natural width. Settings remain the sole scale owner, with no writes while viewing or moving between displays. Resize and resolution listeners update only when DPR changes and are removed on disposal; container percentages handle available-width changes without per-frame document scans or wrappers.

The fixed VS Code 6807068 markdown.css width cap and imagePreview.js explicit scaling remain references. Pixel-for-pixel bitmap sizing is this request's product adaptation, not claimed upstream behavior. Validate 894px, large and small bitmaps plus SVG at 1/1.25/1.75/2 display scale and 100/120/150% page zoom: CSS width times actual DPR, content cap, manual scale, control limits, dynamic sources, Shadow readers, unchanged source and cleanup. Record native 1.14.15 and final install/uninstall separately; physical cross-monitor moves and other platforms remain limits unless tested.

<a id="r0314-image-disclosure"></a>
## R031.4 Compact image hover controls (2026-10-27)

The inline scaling and alignment bar obscures reading content. Hover now exposes only compact More and Full Screen buttons; More expands all existing controls. Images do not require selection. Native table selection behavior, image sizing, document content, Mermaid and code controls remain unchanged. This supersedes the flat toolbar in R031.2.

reading_media_entry owns disclosure, anchoring, viewport bounds and dismissal. reading_image_controls retains scale drafts and alignment commands; settings/native retain persistence and native undo ownership. The panel stays adjacent to its trigger and within the reading viewport, wrapping and scrolling when needed. Outside clicks, focus departure, Escape, hidden sources and disposal close it. Escape first cancels an active numeric draft; a subsequent Escape closes the panel and returns focus to More. No polling or document placeholders are added.

The native resources/style/base-control.css .ty-table-edit button rule supplies 12px type, 1.5 line height, 1px 5px padding and transparent idle borders/background. Use compact 24px targets and 16px official Codicons more (vertical rotation) and screen-full; fixed VS Code 6807068 actionbar.css uses 16px icons and 3px padding. Shared interaction retains the 4px radius, hover and focus. The opaque panel arranges scale, global alignment and individual alignment in rows without duplicating business state.

Extend existing image UI/native fixtures for unselected hover, collapsed width, disclosure, real pointer operations, Escape/outside dismissal, light/dark, zoom, narrow bounds, read-only state and disposal. Regress media viewing and code copy. Record current install/uninstall evidence separately; isolated results do not replace user-desktop acceptance.

2026-11-03 R087.5 reconfirms natural default inline image size, proportional shrink-to-column and full-height document flow. Small images are not automatically stretched; the shared enlarged viewer handles detail. Revalidate the existing R031.3 pixel/DPI and explicit manual-scale contract without rewriting user settings. New diagram sandboxes follow the [same reading boundary](reading_code_blocks.en.md#r087-natural-media).

<a id="r0315-image-border"></a>
## R031.5 Image borders and click selection (2026-11-15)

Images can blend into the document background. A 1px border is enabled by default and can be disabled through Images > Show image borders or the image layout menu. The existing reading_images settings own persistence; documents and image files remain untouched. Native content and shared image readers, including linked SVG, participate. Diagram fences, resource loading policies and the fullscreen viewer retain their existing behavior. Clicking an image shows a 2px theme focus outline even when ordinary borders are disabled. Outside clicks, Escape or document keyboard input clear selection; image controls retain it. Events continue to the host, preserving editing, links, undo and double-click viewing.

reading_image_settings owns configuration. reading_image_layout draws an inward outline outside serialized content, preserving content size, DPI and wrapping. Disabling removes this override and restores author/theme styling. reading_image_selection owns only temporary reader selection and an external stylesheet using a structural selector for the exact node, without attributes or wrappers inside content. Rebuilds, source changes, removal and disposal clean up state; geometry follows the element without polling. Failed saves retain the previous setting.

Sources: fixed VS Code 6807068 extensions/media-preview/media/imagePreview.css uses a 1px border; baseColors.ts defines focusBorder. Adopt the current reading border and workbench focus colors. The 2px selected outline is a product adaptation requested for clarity, not claimed upstream parity. Validate persistence, failures/reset, duplicate sources, native and Shadow readers, themes/narrow panes/zoom, trusted clicks/cancellation, double-click, unchanged source and disposal. Report native and fixture evidence separately.


<a id="r0316-image-decoration"></a>
## R031.6 Configurable image borders and shadows (2026-11-15)

The user requested stronger, configurable borders and shadows with theme-safe defaults. This supersedes R031.5's fixed 1px border: default 2px, configurable from 0.5 to 8px, retaining the existing switch. Light and dark custom colors are saved separately; blank values follow the reading theme's theme-muted. Accept #RRGGBB/#RRGGBBAA or blank, with a color picker and reset. Shadows have off/soft/medium/strong presets, off by default, using black with stronger opacity in dark mode. Selection keeps the focus color and is at least 3px, one pixel wider than the configured border. Documents and image files are unchanged.

reading_image_settings remains the sole user preference, validation and persistence owner. Missing legacy fields use defaults while a disabled border remains disabled. Unified settings reuse common fields, color controls and reset; the image menu retains its switch and opens the full image settings. reading_image_layout uses external outline/box-shadow with no layout allocation, wrappers or serialized attributes. Theme callbacks write styles only when changed, avoiding observation loops. Selection consumes the shared width variable without another preference store. Native and Shadow readers share presentation; visual fences and the fullscreen viewer are unchanged. Disabled decoration releases its override to restore author/theme styles; disposal releases styles and subscriptions.

Sources: the four existing theme-muted values follow pinned VS Code palettes (Modern descriptionForeground #3B3B3B light/#9D9D9D dark). Settings reuse native color pickers and common field layout. The 2px default uses the existing selection width as a base, adjusted per the user's request. Shadow geometry reuses 0 2px 8px and 0 4px 12px workstation levels; 0 8px 24px is the requested stronger image adaptation, not a new upstream standard. Validate default light/dark and same-mode theme switches, independent custom colors and alpha, width/shadow choices, invalid values and save failure/reset, selection priority, Shadow, dynamic images/multiple readers, narrow/scaled views, real native settings actions, saved bytes and install/uninstall. Physical color-picker dialogs and untested platforms remain explicit limits.


<a id="r0317-image-appearance-controls"></a>
## R031.7 Floating image appearance controls (2026-11-16)

The image More panel gains a clearly global appearance group: border toggle/width, corner radius/shadow, and active-theme color/automatic reset. Color edits affect only the current light/dark setting. The shared image settings owner adds radius with a 4px default and 0–32px range; zero means square corners. Outline and shadow follow the radius without changing image dimensions or Markdown.

The panel reuses R031.6 validation and persistence; unified settings expose the same radius field. reading_image_appearance_controls only builds controls and calls the owner. Existing image controls schedule refresh, cancellation and disposal without another configuration store or theme observer. Number/color text drafts commit on Enter/change and cancel on Escape or panel close. Invalid values and failed saves report errors and restore persisted values. Native picker changes preserve explicit alpha; a mode switch cancels a stale color draft so it cannot write into the other theme.

Keep the existing 340px panel limit, 24px controls and 4px spacing, wrapping and scrolling in narrow viewports. The 4px default uses the existing gentle-corner baseline as the requested image adaptation, not an upstream VS Code image standard. Collapsed controls add no blank panel; visual fences and fullscreen remain outside scope. Validate direct edits and settings synchronization, independent theme colors, radius 0/4/32 and invalid values, failure/cancel, keyboard, narrow viewport, Shadow/duplicate images, selection, native saving and install/uninstall. Physical system color dialogs and untested platforms remain explicit limitations.

2026-11-16 clarification: “crop” means frame-to-content spacing, not clipping the displayed image. Add column-width (default)/fit-image framing, default 8px horizontal and vertical padding, 0–48px padding controls and 0–100 border opacity with numeric and drag input. Dragging previews in memory and change saves once; Escape, close, disposal and failed writes restore persisted values. Image opacity stays intact. Column framing uses the original img with object-fit:contain and a content height calculated from its native ratio; it must not stretch or crop the image. A shared local ResizeObserver watches deduplicated content parents and updates external styles without document wrappers or attributes. Padding intentionally adds outer height, unlike R031.6 decoration-only changes. Disposal clears observers and frames.

## R031.8 Standalone images

Explorer, file open, and untracked images open a read-only image in a document tab. Explicit SVG source editing keeps the text editor. Git comparisons resolve the old and new names against their own commit, index or worktree. Added and deleted files show the existing side. The preview uses the shared image format table, fit-to-viewport layout and fullscreen viewer. Each view cancels pending reads and releases object URLs on replacement or disposal. Verify same-name images with different dimensions, additions, deletions, corrupt images and source reopening in an isolated host.

In an image tab or either Git comparison pane, scroll to read vertically, use Ctrl+wheel to zoom around the pointer and drag with the left mouse button to pan. Each pane offers zoom controls, actual size and fit. Initial fit keeps small images at natural size. Pan and zoom use the fullscreen viewer geometry with independent state per pane, released on close. Double-click opens fullscreen and closing it returns to the previous pane view. Check rendered bounds, pointer anchoring, independent scales, panning and fit restoration.

The scale and drag controls follow the existing fullscreen viewer. The pinned VS Code implementation in `extensions/media-preview/media/imagePreview.js` provides the reference for fit, manual scale and wheel gestures. On 2026-11-22 the user clarified that clicking an image must preserve wheel scrolling. Scroll at the current scale up to the edge of an oversized image. An image that already fits needs no pan. The image tab, each Git pane and fullscreen own their viewport. Images embedded in text scroll with the document. Verify coordinates, boundaries, unchanged scale and sibling state after clicking, and independently check Ctrl+wheel pointer anchoring.
