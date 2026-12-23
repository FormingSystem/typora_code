import {workspace_text} from "./workspace_i18n";
import {register_workspace_dismissal,type workspace_dismiss_layer} from "./workspace_focus";
import {acquire_workspace_style} from "./workspace_styles";
import {acquire_workspace_interaction} from "./workspace_interaction";
import activity_css from "./workspace_activity.css";
import chrome_css from "./workspace_chrome.css";
import { git_icon } from "./git_icons";
import {start_pointer_drag,create_drop_marker,type pointer_drag_session,type pointer_drag_state} from "../vendor/workspace_core/src/ui/components/pointer-drag";

export type workspace_activity_options = {
  ribbon: HTMLElement;
  item_ids: readonly string[];
  read_state(): { active_id: string | null; sidebar_visible: boolean };
  storage_key?: string;
};

/** The activity bar is only responsible for presentation and sorting; the current panel identity is uniformly provided by the workspace. */
export function install_workspace_activity(options: workspace_activity_options): {
  refresh(): void; move(id: string, direction: -1 | 1): void; dispose(): void;
} {
  const ribbon = options.ribbon;
  const interaction=acquire_workspace_interaction(ribbon);
  const interaction_nodes=new Map<HTMLElement,string|null>();
  const allowed = new Set(options.item_ids);
  // The core may insert search first according to the registration sequence; only items without user sorting use the finalized order of files/search/outline/Git.
  const default_order = ["core.file-explorer", "core.search", "core.outline", "linux_note:source_control", "typora_code:extensions"].filter(id => allowed.has(id));
  const storage_key = options.storage_key || "linux-note:workspace:activity-order:v1";
  const style = acquire_workspace_style("typora-code-style:workspace_activity", activity_css, {"data-workspace-activity-style":"ready"});
  const chrome_style = acquire_workspace_style("typora-code-style:workspace_chrome", chrome_css);
  const reduced_motion = matchMedia("(prefers-reduced-motion: reduce)");
  const originals = new Map<HTMLElement, {draggable: string | null; role: string | null; tabindex: string | null; label: string | null; nodes: Node[]}>();
  const animations = new Map<HTMLElement, Animation>();
  let stored_order: string[] = [];
  try { const value: unknown = JSON.parse(localStorage.getItem(storage_key) || "[]"); if (Array.isArray(value)) stored_order = [...new Set(value.filter((id): id is string => typeof id === "string" && allowed.has(id)))]; } catch { /* Damaged local sorting does not affect the active bar. */ }
  let disposed = false; let scheduled = 0;
  type activity_drag = {invalidate(): void; session?: pointer_drag_session};
  let drag: activity_drag | undefined;
  const marker=create_drop_marker(document);
  let menu_layer:workspace_dismiss_layer|undefined;let menu: HTMLElement | undefined; let menu_owner: HTMLElement | undefined;
  const top_group = () => ribbon.querySelector<HTMLElement>(":scope > .group.top");
  const items = () => [...(top_group()?.children || [])].filter((item): item is HTMLElement => item instanceof HTMLElement && item.matches(".typ-ribbon-item[data-id]") && allowed.has(item.dataset.id || ""));
  const order = () => items().map(item => item.dataset.id!);
  const item_at = (target: EventTarget | null) => {
    const item = target instanceof Element ? target.closest<HTMLElement>(".typ-ribbon-item[data-id]") : null;
    return item && item.parentElement === top_group() && allowed.has(item.dataset.id || "") ? item : null;
  };
  const cancel_animations = () => { for (const animation of animations.values()) animation.cancel(); animations.clear(); };
  const reorder = (wanted: string[], animate: boolean, dropped?: HTMLElement) => {
    const existing = items(); const by_id = new Map(existing.map(item => [item.dataset.id!, item]));
    const ids = [...new Set([...wanted, ...existing.map(item => item.dataset.id!)])].filter(id => by_id.has(id));
    if (existing.every((item, index) => item.dataset.id === ids[index])) return;
    const motion = animate && !reduced_motion.matches;
    const before = motion && !dropped ? existing.map(item => item.getBoundingClientRect().top) : [];
    cancel_animations();
    // Use the original position as a placeholder, only swap the slots of the functional items, and keep other buttons in their original positions.
    const slots = existing.map((item, index) => {
      if (item.dataset.id === ids[index]) return;
      const slot = document.createComment("activity-slot");
      item.before(slot);
      return slot;
    });
    slots.forEach((slot, index) => { if (slot) slot.replaceWith(by_id.get(ids[index])!); });
    if (!motion) return;
    // A moving hit box can intercept the user's next click before the pointer reaches the new slot.
    // Keep pointer drops in their final positions and preserve sliding for keyboard and menu commands.
    const offsets = before.map((top, index) => top - existing[index].getBoundingClientRect().top);
    for (const [index, item] of existing.entries()) {
      if (item === dropped || (dropped ? !slots[index] : Math.abs(offsets[index]) < 1)) continue;
      const frames = dropped ? [{opacity: .45}, {opacity: 1}]
        : [{transform: `translateY(${offsets[index]}px)`}, {transform: "translateY(0)"}];
      const animation = item.animate(frames, {duration: 180, easing: "cubic-bezier(.2, 0, 0, 1)"});
      animations.set(item, animation); animation.onfinish = () => { if (animations.get(item) === animation) animations.delete(item); };
    }
  };
  const persist = () => { stored_order = order(); try { localStorage.setItem(storage_key, JSON.stringify(stored_order)); } catch { /* The sorting for the current window remains valid. */ } };
  const refresh = () => {
    if (disposed) return;
    const state = options.read_state();
    for(const item of ribbon.querySelectorAll<HTMLElement>(":scope > .group > .typ-ribbon-item[data-id]")){
      if(!interaction_nodes.has(item))interaction_nodes.set(item,item.getAttribute("data-workspace-interaction"));
      if(item.dataset.workspaceInteraction!=="activity")item.dataset.workspaceInteraction="activity";
    }
    for (const item of items()) {
      if (!originals.has(item)) {
        originals.set(item, {draggable: item.getAttribute("draggable"), role: item.getAttribute("role"), tabindex: item.getAttribute("tabindex"), label: item.getAttribute("aria-label"), nodes: [...item.childNodes]});
        // The outline retains the native fa-list directory icon and original nodes, and follows the user's finalized order without replacement.
        const icon_names = {"core.file-explorer":"files", "core.search":"search", "linux_note:source_control":"source-control", "typora_code:extensions":"extensions"} as const;
        const icon_name = icon_names[item.dataset.id as keyof typeof icon_names];
        if (icon_name) item.replaceChildren(git_icon(icon_name));
        item.classList.add("workspace-activity-item"); item.draggable = false; item.setAttribute("role", "button"); item.tabIndex = 0;
      }
      if (item.title && item.getAttribute("aria-label") !== item.title) item.setAttribute("aria-label", item.title);
      const active = state.sidebar_visible && state.active_id === item.dataset.id;
      if (item.dataset.activityActive !== String(active)) item.dataset.activityActive = String(active);
      if (item.getAttribute("aria-pressed") !== String(active)) item.setAttribute("aria-pressed", String(active));
      if (item.classList.contains("active") !== active) item.classList.toggle("active", active);
    }
    if (!drag) reorder([...stored_order, ...default_order], false);
    if (ribbon.dataset.workspaceActivity !== "ready") ribbon.dataset.workspaceActivity = "ready";
  };
  const schedule = () => {
    drag?.invalidate();
    if (!disposed && !scheduled) scheduled = requestAnimationFrame(() => { scheduled = 0; refresh(); });
  };
  const close_menu = (restore_focus = false) => {
    const owned=menu_layer?.owns_focus();menu_layer?.dispose();menu_layer=undefined;menu?.remove(); menu = undefined;
    if (restore_focus && owned && menu_owner?.isConnected) menu_owner.focus({preventScroll: true});
    menu_owner = undefined;
  };
  const move = (id: string, direction: -1 | 1) => {
    const ids = order(); const index = ids.indexOf(id); const target = index + direction;
    if (index < 0 || target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]]; reorder(ids, true); persist();
  };
  const show_menu = (item: HTMLElement, x: number, y: number) => {
    close_menu(); menu_owner = item; menu = document.createElement("div"); menu.className = "workspace-activity-menu";menu.setAttribute("data-workspace-surface",""); menu.setAttribute("role", "menu"); menu.setAttribute("aria-label", workspace_text("activity_activity_bar_order"));
    const ids = order(); const index = ids.indexOf(item.dataset.id!);
    for (const [direction, title] of [[-1, workspace_text("activity_move_up")], [1, workspace_text("activity_move_down")]] as const) {
      const button = document.createElement("button"); button.type = "button"; button.setAttribute("role", "menuitem"); button.dataset.activityMove = direction < 0 ? "up" : "down";
      button.disabled = index + direction < 0 || index + direction >= ids.length; button.append(git_icon("chevron-right"), document.createTextNode(title));
      button.onclick = () => { move(item.dataset.id!, direction); close_menu(true); }; menu.append(button);
    }
    menu.addEventListener("mousedown", event => { event.preventDefault(); event.stopPropagation(); });
    menu.addEventListener("keydown", event => {
      if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation(); const buttons = [...menu!.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")]; const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + (event.key === "ArrowDown" ? 1 : buttons.length - 1)) % buttons.length]?.focus();
    });
    document.body.append(menu); const bounds = menu.getBoundingClientRect(); menu.style.left = Math.max(4, Math.min(x, innerWidth - bounds.width - 4)) + "px"; menu.style.top = Math.max(4, Math.min(y, innerHeight - bounds.height - 4)) + "px";
    menu_layer=register_workspace_dismissal(()=>menu?[menu]:[],reason=>close_menu(reason==="escape"),{window_blur:true});
    const opened_menu = menu;
    // The host gains focus after the right-click event, and the next frame passes the focus to the menu.
    requestAnimationFrame(() => { if (menu === opened_menu) opened_menu.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus(); });
  };
  const on_context_menu = (event: MouseEvent) => {
    const item = item_at(event.target); if (!item) return;
    event.preventDefault(); event.stopImmediatePropagation(); const box = item.getBoundingClientRect(); show_menu(item, event.clientX || box.right, event.clientY || box.top);
  };
  const on_pointer_down = (event: PointerEvent) => {
    if (event.button !== 0 || !event.isPrimary) return;
    const item = item_at(event.target); if (!item) return;
    drag?.session?.cancel('replaced'); cancel_animations(); item.focus({preventScroll:true});
    const group = item.parentElement!;
    let resize: ResizeObserver | undefined;
    const measure = () => {
      const other = items().filter(node => node !== item);
      const slots = other.map((node, index) => ({node, index, box: node.getBoundingClientRect()}))
        .filter(({box}) => box.height > 0 && box.width > 0);
      // Include fixed spacers. Re-observing existing nodes does not reset their size observations.
      for (const child of group.children) resize?.observe(child);
      return {bounds: group.getBoundingClientRect(), other, slots};
    };
    let geometry: ReturnType<typeof measure> | undefined;
    const invalidate = () => { geometry = undefined; };
    const on_scroll = (event: Event) => {
      if (event.target instanceof Node && event.target.contains(group)) invalidate();
    };
    const transaction: activity_drag = {invalidate};
    drag = transaction;
    let last_target: HTMLElement | undefined, last_before = true, marker_visible = false;
    const locate = (state: pointer_drag_state, release: boolean) => {
      if (item.parentElement !== group || !ribbon.contains(group)) return;
      // Always check the final layout even if an observer has not run since the last move.
      const changed = release || !geometry;
      if (release || !geometry) geometry = measure();
      const {bounds, slots, other} = geometry;
      if (state.client_x < bounds.left || state.client_x > bounds.right || state.client_y < bounds.top || state.client_y > bounds.bottom) return;
      const target = slots.find(slot => state.client_y < slot.box.bottom) || slots[slots.length - 1];
      if (!target) return;
      const {box, node, index} = target;
      const position = (state.client_y - box.top) / box.height;
      // Fixed VS Code compositeBarActions.ts: preserve the 40%/60% hysteresis around the midpoint.
      const before = position <= .4 ? true : position >= .6 ? false : last_target === node ? last_before : position <= .5;
      if (release) {
        const ids = other.map(candidate => candidate.dataset.id!);
        ids.splice(index + (before ? 0 : 1), 0, item.dataset.id!);
        reorder(ids, true, item);
        persist();
      } else if (!marker_visible || changed || node !== last_target || before !== last_before) {
        marker.show({left: bounds.left, top: before ? box.top : box.bottom - 2, width: bounds.width, height: 2});
        marker_visible = true;
        last_target = node;
        last_before = before;
      }
      return true;
    };
    transaction.session=start_pointer_drag(event,{
      source: item, coordinate_only: true,
      on_start(){
        item.classList.add("workspace-activity-dragging");ribbon.dataset.activityDragging="true";
        resize = new ResizeObserver(invalidate);
        resize.observe(group);
        window.addEventListener("resize", invalidate);
        window.addEventListener("scroll", on_scroll, true);
      },
      on_move(state){
        const valid = locate(state, false);
        transaction.session?.set_drop_effect(valid ? "move" : "none");
        if (!valid && marker_visible) { marker.hide(); marker_visible = false; }
      },
      on_drop(state){ locate(state, true); },
      on_end(started){
        if (drag === transaction) drag = undefined;
        if (!started) return;
        resize?.disconnect();
        window.removeEventListener("resize", invalidate);
        window.removeEventListener("scroll", on_scroll, true);
        item.classList.remove("workspace-activity-dragging");
        marker.hide();
        delete ribbon.dataset.activityDragging;
        schedule();
      }
    });
  };
  // The core's mousedown cannot start the second sorting; click is still switched by the core.
  const on_mouse_down = (event: MouseEvent) => { const item = item_at(event.target); if (item && event.button === 0) { event.preventDefault(); event.stopImmediatePropagation(); item.focus({preventScroll: true}); } };
  const on_cancel = () => { drag?.session?.cancel(); close_menu(); };
  // The shared session already consumes the trailing click and releases on a new pointerdown.
  const on_click = (event: MouseEvent) => { if (item_at(event.target)) schedule(); };
  const on_key_down = (event: KeyboardEvent) => {
    const item = item_at(event.target); if (!item || event.target !== item) return;
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) { event.preventDefault(); event.stopImmediatePropagation(); const box = item.getBoundingClientRect(); show_menu(item, box.right, box.top); }
    else if (event.altKey && ["ArrowUp", "ArrowDown"].includes(event.key)) { event.preventDefault(); event.stopImmediatePropagation(); move(item.dataset.id!, event.key === "ArrowUp" ? -1 : 1); }
    else if (!event.ctrlKey && !event.metaKey && !event.altKey && ["Enter", " "].includes(event.key)) { event.preventDefault(); event.stopImmediatePropagation(); item.click(); }
    else if (!event.ctrlKey && !event.metaKey && !event.altKey && ["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
      event.preventDefault(); event.stopImmediatePropagation(); const visible = items().filter(node => node.getBoundingClientRect().height > 0); const index = visible.indexOf(item);
      visible[event.key === "Home" ? 0 : event.key === "End" ? visible.length - 1 : (index + (event.key === "ArrowDown" ? 1 : visible.length - 1)) % visible.length]?.focus();
    }
  };
  const on_motion_change = () => { if (reduced_motion.matches) cancel_animations(); };
  const observer = new MutationObserver(schedule); observer.observe(ribbon, {subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style", "title", "hidden"]});
  observer.observe(document.body, {attributes: true, attributeFilter: ["class"]}); const sidebar = document.querySelector("#typora-sidebar"); if (sidebar) observer.observe(sidebar, {attributes: true, attributeFilter: ["class", "style", "hidden"]});
  ribbon.addEventListener("mousedown", on_mouse_down, true); ribbon.addEventListener("contextmenu", on_context_menu, true); ribbon.addEventListener("click", on_click, true);
  document.addEventListener("pointerdown", on_pointer_down, true); document.addEventListener("keydown", on_key_down, true);
  window.addEventListener("blur", on_cancel); reduced_motion.addEventListener("change", on_motion_change); refresh();
  return {refresh, move, dispose() {
    disposed = true; drag?.session?.cancel("dispose"); marker.dispose(); close_menu(); observer.disconnect(); if (scheduled) cancelAnimationFrame(scheduled); cancel_animations(); style.remove();interaction.remove();for(const [node,value] of interaction_nodes){if(value===null)node.removeAttribute("data-workspace-interaction");else node.setAttribute("data-workspace-interaction",value);}interaction_nodes.clear(); chrome_style.remove(); delete ribbon.dataset.workspaceActivity;
    ribbon.removeEventListener("mousedown", on_mouse_down, true); ribbon.removeEventListener("contextmenu", on_context_menu, true); ribbon.removeEventListener("click", on_click, true);
    document.removeEventListener("pointerdown", on_pointer_down, true); document.removeEventListener("keydown", on_key_down, true);
    window.removeEventListener("blur", on_cancel); reduced_motion.removeEventListener("change", on_motion_change);
    for (const [item, original] of originals) { item.replaceChildren(...original.nodes); item.classList.remove("workspace-activity-item", "workspace-activity-dragging"); delete item.dataset.activityActive; item.removeAttribute("aria-pressed"); for (const [name, value] of [["draggable", original.draggable], ["role", original.role], ["tabindex", original.tabindex], ["aria-label", original.label]] as const) if (value === null) item.removeAttribute(name); else item.setAttribute(name, value); }
  }};
}
