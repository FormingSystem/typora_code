import {visual_code_format} from './visual_code_formats';
import {bind_reading_visual_code} from './reading_visual_code';
import {workspace_text} from "./workspace_i18n";
import {bind_native_mermaid_theme} from './reading_mermaid_theme';
import {bind_reading_code_geometry,fence_structure_changed} from "./reading_code_geometry";
import {bind_reading_native_fences} from "./reading_native_fences";
import {bind_reading_code_wheel} from "./reading_code_wheel";
import {bind_reading_code_copy} from "./reading_code_copy";
import {bind_reading_media_entries,type reading_media_entry} from "./reading_media_entry";
import {open_reading_media,close_reading_media} from "./reading_media_viewer";
import * as linked_images from "./reading_native_image_links";
import {bind_reading_images} from "./reading_image_viewer";
import {bind_reading_image_menu} from "./reading_image_menu";
import {bind_markdown_color_menu} from "./markdown_color_menu";
import {acquire_workspace_style,type workspace_style_handle} from "./workspace_styles";
import {git_icon} from "./git_icons";
import { create_workspace_lifetime } from "./workspace_lifetime";
import { get_workspace_files } from "./workspace_files";
import { bind_workspace_editor_status } from "./workspace_editor_status";
import { dispose_workspace_widgets } from "./workspace_widgets";
import type { graph_core } from "./git_graph_host";
import {load_code_themes,bind_code_theme,initial_code_stack,normalize_code_language,type code_stack,type themed_grammar} from './reading_code_theme';
import extension_css from "./typora_enhancements.css";
import scrollbar_css from "./workspace_scrollbars.css";
import {bind_workspace_scrollbars} from "./workspace_scrollbars";

import { bind_reading_navigation } from "./reading_navigation";
import {bind_reading_selection_highlight} from './reading_selection_highlight';
import { initialize_workspace, get_workspace_app } from "./workspace_bootstrap";
import { bind_file_path_actions } from "./file_path_actions";
import { bind_git_graph } from "./git_graph_view";
import { bind_workspace_browser } from "./workspace_browser";
import {bind_workspace_update} from "./workspace_update";
import {bind_language_support} from './language_support_service';
import {bind_workspace_extensions} from './workspace_extensions';
import {bind_community_plugins} from "./community_plugins";
import { bind_reading_minimap } from "./reading_minimap";
import { bind_reading_link_hover } from "./reading_link_hover";
import {create_reading_code_fold_state} from "./reading_code_fold_state";
import {file_key} from "./workspace_file_uri";
import {workspace_context_switching} from "./workspace_context";

type code_mirror_stream = {
  string: string;
  pos: number;
  sol(): boolean;
  eol(): boolean;
  skipToEnd(): void;
};

type code_mirror_instance = {
  getValue():string;
  state: Record<string, unknown>;
  getOption(name: string): unknown;
  setOption(name: string, value: unknown): void;
  refresh(): void;
  scrollTo(left: number | null, top: number): void;
};

type code_mirror_constructor = {
  defaults?: {viewportMargin?:number};
  defineMode(name: string, factory: () => unknown): void;
  modes?: Record<string, () => unknown>;
};

type textmate_state = {
  rule_stack: code_stack;
  pending_rule_stack: code_stack;
  line: string;
  tokens: Array<{ startIndex: number; endIndex: number; style: string }>;
  token_index: number;
};

declare global {
  interface Window {
    CodeMirror?: code_mirror_constructor;
  }
}

const EXTENSION_STYLE_ID = "linux-note-typora-enhancements-style";
const MINIMUM_COLLAPSED_CODE_HEIGHT = 320;
const MAXIMUM_COLLAPSED_CODE_HEIGHT = 560;
const CODE_COLLAPSE_TOLERANCE = 48;

let textmate_grammars:Record<string,themed_grammar>={};
let scan_timer = 0;
const mermaid_buttons = new Map<Element, reading_media_entry>();
let mermaid_theme:ReturnType<typeof bind_native_mermaid_theme>|undefined;
let mermaid_entries:ReturnType<typeof bind_reading_media_entries>|undefined;
let runtime_active = false;
let runtime_controller: AbortController | undefined;
let runtime_lifetime = create_workspace_lifetime();
let graph_binding: ReturnType<typeof bind_git_graph>;
let reading_binding: ReturnType<typeof bind_reading_navigation>;
let grammar_loading: Promise<void> | undefined;
let original_code_modes = new WeakMap<code_mirror_instance, unknown>();
let code_geometry:ReturnType<typeof bind_reading_code_geometry>|undefined;
let native_fences:ReturnType<typeof bind_reading_native_fences>|undefined;
const code_fold_state=create_reading_code_fold_state();
let code_copy:ReturnType<typeof bind_reading_code_copy>|undefined;
let runtime_observer: MutationObserver | null = null;
let visual_code:ReturnType<typeof bind_reading_visual_code>|undefined;
let dispose_reading_action_events: (() => void) | null = null;

let extension_style:workspace_style_handle|undefined;
function ensure_style(): void { extension_style ??= acquire_workspace_style(EXTENSION_STYLE_ID,extension_css); }

async function load_textmate_grammars(): Promise<void> {
 textmate_grammars=(await load_code_themes()).grammars;
}

function create_textmate_mode(grammar: themed_grammar) {
  return {
    startState(): textmate_state {
      return {
        rule_stack: initial_code_stack(),
        pending_rule_stack: initial_code_stack(),
        line: "",
        tokens: [],
        token_index: 0,
      };
    },
    copyState(state: textmate_state): textmate_state {
      return {
        rule_stack: state.rule_stack,
        pending_rule_stack: state.pending_rule_stack,
        line: state.line,
        tokens: state.tokens,
        token_index: state.token_index,
      };
    },
    blankLine(state: textmate_state): void {
      state.rule_stack = grammar.tokenizeLine("", state.rule_stack).ruleStack;
      state.pending_rule_stack = state.rule_stack;
      state.line = "";
      state.tokens = [];
      state.token_index = 0;
    },
    token(stream: code_mirror_stream, state: textmate_state): string {
      if (stream.sol() || state.line !== stream.string) {
        const result = grammar.tokenizeLine(stream.string, state.rule_stack);
        state.line = stream.string;
        state.tokens = result.tokens;
        state.token_index = 0;
        state.pending_rule_stack = result.ruleStack;
      }
      while (state.token_index < state.tokens.length
          && (state.tokens[state.token_index]?.endIndex ?? 0) <= stream.pos) {
        state.token_index += 1;
      }
      const token = state.tokens[state.token_index];
      if (!token) {
        stream.skipToEnd();
        state.rule_stack = state.pending_rule_stack;
        return "tm-plain";
      }
      stream.pos = Math.min(stream.string.length, Math.max(stream.pos + 1, token.endIndex));
      if (stream.eol()) state.rule_stack = state.pending_rule_stack;
      return token.style;
    },
  };
}


function code_mirror_for_fence(fence: Element): code_mirror_instance | null {
  const wrapper = fence.querySelector<HTMLElement>(".CodeMirror");
  const value = wrapper && (wrapper as HTMLElement & { CodeMirror?: code_mirror_instance }).CodeMirror;
  return value ?? null;
}

function apply_textmate_mode(fence: Element): void {
  const language = normalize_code_language(fence.getAttribute("lang") ?? "");
  if (!language) return;
  const code_mirror = code_mirror_for_fence(fence);
  if (!code_mirror) return;
  const mode = "linux-note-vscode-textmate-"+language;
  if (code_mirror.getOption("mode") === mode) return;
  if(!original_code_modes.has(code_mirror))original_code_modes.set(code_mirror,code_mirror.getOption("mode"));
  code_mirror.setOption("mode", mode);
  code_mirror.state.linux_note_textmate_language = language;
  // Keep the mode change pending if a visual preview currently hides the editor.
  if(fence instanceof HTMLElement&&fence.classList.contains('visual-code-native')&&code_geometry)code_geometry.refresh(fence);
  else code_mirror.refresh();
}

function collapsed_code_height(): number {
  return Math.round(clamp(window.innerHeight * 0.52, MINIMUM_COLLAPSED_CODE_HEIGHT, MAXIMUM_COLLAPSED_CODE_HEIGHT));
}

function code_fence_is_diagram(fence: Element): boolean {
  const language = (fence.getAttribute("lang") ?? "").trim().toLowerCase();
  if (language === "math") return fence.classList.contains("md-fences-math");
  return Boolean(visual_code_format(language))
    || Boolean(fence.querySelector(".md-diagram-panel-preview"));
}

function remove_code_collapse(fence: HTMLElement): void {
  const was_collapsible = fence.classList.contains("linux-note-code-collapsible");
  for (const class_name of ["linux-note-code-collapsible", "is-code-collapsed", "is-code-expanded"]) {
    if (fence.classList.contains(class_name)) fence.classList.remove(class_name);
  }
  if (fence.style.getPropertyValue("--linux-note-code-collapsed-height")) fence.style.removeProperty("--linux-note-code-collapsed-height");
  fence.querySelector(":scope > .linux-note-code-toolbar")?.remove();
  // Re-measure after automatic fold exit just as after an explicit expand action.
  if (was_collapsible) {
    code_geometry?.sync_fold(fence);
    code_geometry?.refresh(fence);
  }
}

function render_code_toggle(button: HTMLButtonElement, expanded: boolean): void {
  // Retain the original node when there is no state change, avoid the observer repeatedly scanning and the click target being replaced between press and release.
  if (button.getAttribute("aria-expanded") === String(expanded)) return;
  button.setAttribute("aria-expanded", String(expanded));
  button.innerHTML = expanded
    ? workspace_text("typora_enhancements_span_aria_hidden_true_span_span_collapse_code_span")
    : workspace_text("typora_enhancements_span_aria_hidden_true_span_span_expand_all_code_span");
  button.title = expanded ? workspace_text("typora_enhancements_restore_tall_code_block_display") : workspace_text("typora_enhancements_display_the_entire_code_block");
}

function set_code_expanded(fence: HTMLElement, button: HTMLButtonElement, expanded: boolean): void {
  // First synchronize the native model with DOM offset, then revoke the height limit; otherwise, the browser only tightens the old offset, and the first line may still be cut off.
  const editor = code_mirror_for_fence(fence);
  if (editor) editor.scrollTo(null, 0);
  else {
    const scroller = fence.querySelector<HTMLElement>(".CodeMirror-scroll");
    if (scroller) scroller.scrollTop = 0;
  }
  fence.classList.toggle("is-code-expanded", expanded);
  fence.classList.toggle("is-code-collapsed", !expanded);
  code_geometry?.sync_fold(fence);
  render_code_toggle(button, expanded);
  code_geometry?.refresh(fence);
}

function bind_reading_action_events(): () => void {
  // Take over the button event before processing the selection in the document content. Delegate to document, and after the code block is rebuilt, there is no need to rebind.
  const handle_event = (event: Event) => {
    const target = event.target;
    const button = target instanceof Element ? target.closest<HTMLButtonElement>(".linux-note-code-toggle") : null;
    const fence = button?.closest<HTMLElement>(".md-fences");

    if (!button || !fence || !button.parentElement?.classList.contains("linux-note-code-toolbar")) return;
    if (event instanceof KeyboardEvent) {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.stopPropagation();
      event.preventDefault();
      if ((event.key === "Enter" && event.type === "keydown" && !event.repeat)
          || (event.key === " " && event.type === "keyup")) button.click();
      return;
    }
    event.stopPropagation();
    // Keep the document content cursor position; the mouse is still switched by click, and if the button is pressed and then moved out, it will not switch.
    if (event.type === "mousedown" || event.type === "click") event.preventDefault();
    if (event.type === "click") {
      const expanded=!fence.classList.contains("is-code-expanded");
      code_fold_state.remember(fence,expanded);
      set_code_expanded(fence, button, expanded);
    }
  };
  for (const event_name of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "keydown", "keypress", "keyup"]) {
    document.addEventListener(event_name, handle_event, true);
  }
  return () => {
    for (const event_name of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "keydown", "keypress", "keyup"]) {
      document.removeEventListener(event_name, handle_event, true);
    }
  };
}

function update_code_heights(fences: HTMLElement[]): void {
  if (!runtime_active || workspace_context_switching()) return;
  const maximum_height = collapsed_code_height();
  // Read the whole batch before changing fold classes or inserting toolbars.
  const heights = fences.map(fence => {
    if (!fence.isConnected || code_fence_is_diagram(fence)) return 0;
    const scroller = fence.querySelector<HTMLElement>(".CodeMirror-scroll");
    if (!scroller) return 0;
    const sizer = fence.querySelector<HTMLElement>(".CodeMirror-sizer");
    return Math.max(scroller.scrollHeight, sizer?.scrollHeight ?? 0, sizer?.offsetHeight ?? 0);
  });
  fences.forEach((fence,index) => ensure_code_collapse(fence, heights[index], maximum_height));
}

function ensure_code_collapse(fence: HTMLElement, content_height: number, maximum_height: number): void {
  if (content_height <= maximum_height + CODE_COLLAPSE_TOLERANCE) {
    remove_code_collapse(fence);
    return;
  }

  if (!fence.classList.contains("linux-note-code-collapsible")) {
    fence.classList.add("linux-note-code-collapsible");
  }
  if (fence.style.getPropertyValue("--linux-note-code-collapsed-height") !== maximum_height+"px") {
    fence.style.setProperty("--linux-note-code-collapsed-height", `${maximum_height}px`);
  }
  let toolbar = fence.querySelector<HTMLElement>(":scope > .linux-note-code-toolbar");
  let button = toolbar?.querySelector<HTMLButtonElement>(".linux-note-code-toggle");
  if (!toolbar || !button) {
    toolbar?.remove();
    toolbar = document.createElement("div");
    toolbar.className = "linux-note-code-toolbar";
    toolbar.contentEditable = "false";
    button = document.createElement("button");
    button.type = "button";
    button.className = "linux-note-code-toggle";
    toolbar.append(button);
    fence.append(toolbar);
  }
  const restored=code_fold_state.take_restore(fence);
  if (restored!==undefined || !fence.classList.contains("is-code-collapsed") && !fence.classList.contains("is-code-expanded")) {
    set_code_expanded(fence, button, restored ?? code_fold_state.expanded(fence) ?? false);
  } else {
    render_code_toggle(button, fence.classList.contains("is-code-expanded"));
  }
}

function schedule_scan(): void {
  if (!runtime_active) return;
  // Split view layout must also proceed with scanning when continuously updating; it cannot be postponed by new mutation.
  if (scan_timer) return;
  scan_timer = window.setTimeout(() => {
    scan_timer = 0;
    scan_document();
  }, 80);
}

function scan_document(): void {
  if (!runtime_active) return;
  mermaid_theme?.reconcile();
  if (!reading_binding && document.documentElement.getAttribute("data-linux-note-workspace") !== "loading") reading_binding=runtime_lifetime.own(bind_reading_navigation());
  const fences=[...document.querySelectorAll<HTMLElement>(".md-fences")];
  visual_code?.reconcile(fences);
  const ordinary=fences.filter(fence=>!code_fence_is_diagram(fence));
  native_fences?.reconcile(ordinary);
  code_geometry?.reconcile([...ordinary,...fences.filter(fence=>fence.classList.contains('visual-code-native'))]);
  code_copy?.reconcile(ordinary.filter(fence=>Boolean(code_mirror_for_fence(fence))).map(element=>({element,read_text:()=>{
    const editor=code_mirror_for_fence(element);if(!editor)throw new Error(workspace_text("typora_enhancements_the_code_block_is_reloading"));return editor.getValue();
  }})));
  const file=(window as unknown as {File?:{bundle?:{filePath?:string};isFileLoading?():boolean;_onFileSwitching?:boolean;_onInitParse?:boolean}}).File;
  if(!workspace_context_switching()&&!file?.isFileLoading?.()&&!file?._onFileSwitching&&!file?._onInitParse){
    const app=get_workspace_app(),path=file?.bundle?.filePath ?? "";
    let native_owner:string|object|undefined;
    app?.workspace.eachLeaves(leaf=>{if(leaf.view.isEditor?.()&&file_key(leaf.state.path)===file_key(path))native_owner=path?file_key(path):leaf.view;});
    const entries=fences.flatMap(element=>{
      const editor=code_mirror_for_fence(element);
      if(!editor||!native_owner||!element.closest('#write')||code_fence_is_diagram(element))return [];
      return [{element,owner:native_owner,read_text:()=>editor.getValue()}];
    });
    code_fold_state.reconcile(entries);
    update_code_heights(fences);
  }
  // Establish the bounded viewport before TextMate emits highlighted spans.
  fences.forEach(apply_textmate_mode);
  const diagram_containers = new Set<Element>();
  document.querySelectorAll(".md-diagram-panel-preview").forEach((preview) => {
    diagram_containers.add(mermaid_container_for_preview(preview));
  });
  diagram_containers.forEach(ensure_mermaid_button);
  for (const [container, entry] of mermaid_buttons) {
    if (!container.isConnected) {
      entry.dispose();mermaid_buttons.delete(container);
    } else if (!entry.source.isConnected) {
      entry.dispose();mermaid_buttons.delete(container);
      ensure_mermaid_button(container);
    }
  }
}

function namespace_svg_ids(svg: SVGSVGElement): void {
  const prefix = `linux-note-mermaid-${Date.now().toString(36)}`;
  const replacements = new Map<string, string>();
  svg.querySelectorAll<SVGElement>("[id]").forEach((element) => {
    const old_id = element.id;
    const new_id = `${prefix}-${old_id}`;
    replacements.set(old_id, new_id);
    element.id = new_id;
  });
  svg.querySelectorAll<SVGElement>("*").forEach((element) => {
    for (const attribute of Array.from(element.attributes)) {
      let value = attribute.value;
      for (const [old_id, new_id] of replacements) {
        value = value.replaceAll(`url(#${old_id})`, `url(#${new_id})`).replaceAll(`#${old_id}`, `#${new_id}`);
      }
      if (value !== attribute.value) element.setAttribute(attribute.name, value);
    }
  });
  svg.querySelectorAll("style").forEach((style) => {
    let value = style.textContent ?? "";
    for (const [old_id, new_id] of replacements) value = value.replaceAll(`#${old_id}`, `#${new_id}`);
    style.textContent = value;
  });
}

function clone_mermaid_svg(preview: Element): SVGSVGElement | null {
  const source = preview.querySelector("svg");
  if (!(source instanceof SVGSVGElement)) return null;
  const svg = source.cloneNode(true) as SVGSVGElement;
  namespace_svg_ids(svg);
  try {
    const bounds = source.getBBox();
    if (!bounds.width || !bounds.height) throw new Error("empty SVG bounds");
    const padding = Math.max(12, Math.min(32, Math.max(bounds.width, bounds.height) * 0.025));
    const width = Math.ceil(bounds.width + padding * 2);
    const height = Math.ceil(bounds.height + padding * 2);
    svg.setAttribute("viewBox", [bounds.x - padding, bounds.y - padding, width, height].join(" "));
    svg.setAttribute("width", String(width));
    svg.setAttribute("height", String(height));
  } catch {
    const view_box = svg.getAttribute("viewBox")?.trim().split(/\s+/u).map(Number);
    if (view_box?.length === 4 && view_box.every(Number.isFinite)) {
      svg.setAttribute("width", String(Math.max(1, Math.ceil(view_box[2] ?? 1))));
      svg.setAttribute("height", String(Math.max(1, Math.ceil(view_box[3] ?? 1))));
    } else {
      const bounds = source.getBoundingClientRect();
      svg.setAttribute("width", String(Math.max(1, Math.ceil(bounds.width))));
      svg.setAttribute("height", String(Math.max(1, Math.ceil(bounds.height))));
    }
  }
  svg.removeAttribute("style");
  svg.style.backgroundColor = "transparent";
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  return svg;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function open_mermaid_viewer(preview: Element): void {
  const svg=clone_mermaid_svg(preview);if(!svg)return;
  open_reading_media({content:svg,source:preview,width:Number(svg.getAttribute("width")),height:Number(svg.getAttribute("height")),label:workspace_text("typora_enhancements_mermaid_view_chart_in_full_screen")});
}

function mermaid_container_for_preview(preview: Element): Element {
  return preview.closest(".md-fences") ?? preview.closest(".md-diagram-panel") ?? preview.parentElement ?? preview;
}

function select_mermaid_preview(container: Element): Element | null {
  const previews = Array.from(container.matches(".md-diagram-panel-preview")
    ? [container]
    : container.querySelectorAll(".md-diagram-panel-preview"));
  const with_svg = previews.filter((preview) => preview.querySelector("svg"));
  const candidates = with_svg.length ? with_svg : previews;
  let selected: Element | null = null;
  let selected_area = -1;
  for (const preview of candidates) {
    const style = getComputedStyle(preview);
    const bounds = preview.getBoundingClientRect();
    const visible = style.display !== "none" && style.visibility !== "hidden" && bounds.width > 0 && bounds.height > 0;
    const area = visible ? bounds.width * bounds.height : 0;
    if (area >= selected_area) {
      selected = preview;
      selected_area = area;
    }
  }
  return selected;
}

function ensure_mermaid_button(container: Element): void {
  const preview = select_mermaid_preview(container);
  if (!preview) return;
  const existing=mermaid_buttons.get(container);
  if(existing?.source===preview&&existing.button.isConnected)return;
  existing?.dispose();
  mermaid_entries??=bind_reading_media_entries();
  const entry=mermaid_entries.add({source:preview as HTMLElement,host:preview,label:workspace_text("typora_enhancements_view_mermaid_chart_in_full_screen"),button_class:"linux-note-mermaid-open",open:()=>open_mermaid_viewer(preview)});
  mermaid_buttons.set(container,entry);
}

async function initialize(controller: AbortController, lifetime: ReturnType<typeof create_workspace_lifetime>): Promise<void> {
  ensure_style();
  for(const phase of ["git-bind","browser-bind","grammar"]){performance.clearMarks("typora-code:"+phase+":start");performance.clearMeasures("typora-code:"+phase);}
  const current=()=>runtime_controller===controller&&!controller.signal.aborted;
  lifetime.add(dispose_workspace_widgets);
  const workspace_ready=initialize_workspace(controller.signal).then(binding=>{lifetime.own(binding);return binding;});
  await workspace_ready;
  if(!current())return;
  const core=(window as unknown as Record<symbol,graph_core>)[Symbol.for("typora-code:workspace")];
  if(core?.app)lifetime.add(()=>bind_workspace_editor_status(core).dispose());
  reading_binding=lifetime.own(bind_reading_navigation());
  const selection=lifetime.own(bind_reading_selection_highlight());
  lifetime.add(core?.app?.workspace.on('file:will-open',selection.reset));
  lifetime.own(bind_file_path_actions());
  if(core?.app)lifetime.own(bind_markdown_color_menu(core));
  performance.mark("typora-code:git-bind:start");
  graph_binding=lifetime.own(bind_git_graph());
  performance.measure("typora-code:git-bind","typora-code:git-bind:start");
  // Two independent registration phases are not connected as a long task; after returning the event loop, the lifecycle must be checked again.
  await new Promise<void>(resolve=>setTimeout(resolve,0));
  if(!current())return;
  performance.mark("typora-code:browser-bind:start");
  lifetime.own(bind_workspace_browser());
  performance.measure("typora-code:browser-bind","typora-code:browser-bind:start");
  lifetime.own(bind_workspace_update());
  if(core?.app)lifetime.own(bind_language_support(core));
  try { lifetime.own(bind_community_plugins()); } catch(error) { console.error(workspace_text("typora_enhancements_community_plugin_connection_failed_the_base_workbench_contin"),error); }
  if(core?.app)lifetime.own(bind_workspace_extensions(core));
  lifetime.own(bind_reading_minimap());
  lifetime.own(bind_reading_link_hover());
  lifetime.add(()=>{close_reading_media();});
  const images=bind_reading_images(document.body,"content > #write img",linked_images);
  lifetime.add(()=>images.dispose());
  if(core?.app)lifetime.own(bind_reading_image_menu(core));
  // Highlight is not a prerequisite for the workbench layout; complete chrome mounting first before initializing syntax.
  performance.mark("typora-code:grammar:start");
  grammar_loading ||= load_textmate_grammars().catch(error=>{grammar_loading=undefined;throw error;});
  await grammar_loading;
  if(!current())return;
  lifetime.add(await bind_code_theme());
  visual_code=bind_reading_visual_code(fence=>code_geometry?.reveal(fence));lifetime.add(()=>{visual_code?.dispose();visual_code=undefined;});
  mermaid_theme=bind_native_mermaid_theme();lifetime.add(()=>{mermaid_theme?.dispose();mermaid_theme=undefined;});
  if(!current())return;
  performance.measure("typora-code:grammar","typora-code:grammar:start");
  if (!window.CodeMirror) throw new Error("Typora CodeMirror is unavailable");
  const code_mirror=window.CodeMirror;
  const mode_names=Object.keys(textmate_grammars).map(language=>"linux-note-vscode-textmate-"+language),previous_modes=mode_names.map(name=>code_mirror.modes?.[name]);
  for(const [language,grammar]of Object.entries(textmate_grammars))code_mirror.defineMode("linux-note-vscode-textmate-"+language,()=>create_textmate_mode(grammar));
  lifetime.add(()=>{if(code_mirror.modes)for(const [index,name]of mode_names.entries()){const previous=previous_modes[index];if(previous)code_mirror.modes[name]=previous;else delete code_mirror.modes[name];}});
  code_geometry=bind_reading_code_geometry(update_code_heights,code_mirror.defaults?.viewportMargin);
  native_fences=bind_reading_native_fences(code_fence_is_diagram);
  runtime_lifetime.add(bind_reading_code_wheel());
  code_copy=bind_reading_code_copy(document.body,text=>{const files=get_workspace_files();if(!files)throw new Error(workspace_text("typora_enhancements_clipboard_is_not_ready"));files.copy(text);});
  dispose_reading_action_events = bind_reading_action_events();
  const release_fold_checkpoint=get_workspace_app()?.workspace.on('file:will-open',()=>{native_fences?.cancel();code_fold_state.checkpoint();});
  if(typeof release_fold_checkpoint==='function')lifetime.add(release_fold_checkpoint as ()=>void);
  const release_open=get_workspace_app()?.workspace.on('file:open',schedule_scan);
  if(typeof release_open==='function')lifetime.add(release_open as ()=>void);
  const clear_fold_state=()=>{code_fold_state.clear();schedule_scan();};
  window.addEventListener('linux-note-workspace-context-changed',clear_fold_state);
  lifetime.add(()=>window.removeEventListener('linux-note-workspace-context-changed',clear_fold_state));
  scan_document();
  runtime_observer = new MutationObserver(records => {
    if (!scan_timer && records.some(fence_structure_changed)) schedule_scan();
  });
  runtime_observer.observe(document.body, {subtree:true,childList:true,attributes:true,attributeOldValue:true,attributeFilter:["class","hidden","lang"]});
  runtime_observer.observe(document.documentElement, {attributes:true,attributeFilter:["data-linux-note-workspace"]});
  window.addEventListener("resize", schedule_scan, { passive: true });
  document.documentElement.setAttribute("data-linux-note-typora-enhancements", "ready");
}

export function assert_can_deactivate_typora_enhancements(): void {
  get_workspace_files()?.assert_can_dispose();
  graph_binding?.assert_can_dispose();
}

export async function activate_typora_enhancements(): Promise<void> {
  if(runtime_active)return;
  runtime_active=true;
  const controller=runtime_controller=new AbortController();
  const lifetime=runtime_lifetime=create_workspace_lifetime();
  document.documentElement.setAttribute("data-linux-note-typora-enhancements","loading");
  try {
    lifetime.add(acquire_workspace_style("typora-code-style:workspace_scrollbars",scrollbar_css).remove);
    lifetime.own(bind_workspace_scrollbars());
    await initialize(controller,lifetime);
  }
  catch(error:unknown){
    if(runtime_controller!==controller||controller.signal.aborted)return;
    deactivate_typora_enhancements();
    document.documentElement.setAttribute("data-linux-note-typora-enhancements","failed");
    throw error;
  }
}

export function deactivate_typora_enhancements(): void {
  assert_can_deactivate_typora_enhancements();
  runtime_active = false;
  runtime_controller?.abort();runtime_controller=undefined;
  if (scan_timer) {
    window.clearTimeout(scan_timer);
    scan_timer = 0;
  }
  runtime_observer?.disconnect();
  runtime_observer = null;
  code_fold_state.clear();
  native_fences?.dispose();native_fences=undefined;
  code_geometry?.dispose();code_geometry=undefined;
  code_copy?.dispose();code_copy=undefined;
  dispose_reading_action_events?.();
  dispose_reading_action_events = null;
  window.removeEventListener("resize", schedule_scan);
  close_reading_media();
  for(const entry of mermaid_buttons.values())entry.dispose();
  mermaid_entries?.dispose();mermaid_entries=undefined;
  mermaid_buttons.clear();
  document.querySelectorAll<HTMLElement>(".linux-note-code-collapsible").forEach(remove_code_collapse);
  for(const fence of document.querySelectorAll(".md-fences")){
    const editor=code_mirror_for_fence(fence);
    if(!editor || !original_code_modes.has(editor))continue;
    const mode=original_code_modes.get(editor);
    try{if(String(editor.getOption("mode")).startsWith("linux-note-vscode-textmate-"))editor.setOption("mode",mode);delete editor.state.linux_note_textmate_language;}catch(error){console.error("[Typora Code restore syntax]",error);}
  }
  original_code_modes=new WeakMap();
  runtime_lifetime.dispose();graph_binding=undefined;reading_binding=undefined;
  document.documentElement.removeAttribute("data-linux-note-workspace");
  extension_style?.remove();extension_style=undefined;
  document.documentElement.removeAttribute("data-linux-note-typora-enhancements");
}
