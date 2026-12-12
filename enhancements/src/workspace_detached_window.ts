import {workspace_text} from "./workspace_i18n";
import {open_workspace_window} from "./workspace_native_window";
import type {graph_leaf} from "./git_graph_host";
import type {workspace_file_host} from "./workspace_files";
import {TRANSFER_WINDOW_ANCHOR_PREFIX as WINDOW_ANCHOR_PREFIX, TRANSFER_TOKEN_PATTERN as TOKEN_PATTERN, window_transfer_token} from "./workspace_window_intent";

// anchor will be consumed again by the Typora delayed file loading process, and can only use intra-text fragments without side effects.
const CHANNEL_PREFIX = "typora-code:tab-transfer:";
const TRANSFER_TIMEOUT_MS = 25000;
export type detached_window_binding = {open(leaf:graph_leaf,copy?:boolean):void;dispose():void};
const bindings = new WeakMap<object, detached_window_binding>();
type transfer_snapshot = Awaited<ReturnType<workspace_file_host["capture_transfer"]>>;
type transfer_target = {group: graph_leaf["parent"]; index: number};
type transfer_message = {kind: "ready" | "payload" | "accepted" | "committed" | "retained" | "error" | "cancel"; peer_id: string; snapshot?: transfer_snapshot; error?: string};
type channel_like = Pick<BroadcastChannel, "postMessage" | "close" | "onmessage" | "onmessageerror">;
type window_runtime = {
  _options?: {initAnchor?: string; initFilePath?: string};
  File?: {option?: {initAnchor?: string}; bundle?: {filePath?: string}; editor?: {getMarkdown(): string}; changeCounter?: {isDocumentEdited(): boolean}; isFileLoading?(): boolean; inSavingProcess?: boolean; _onFileSwitching?: boolean; _onInitParse?: boolean};
  JSBridge?: {invoke(command: string, ...args: unknown[]): Promise<unknown>};
};
type detached_window_options = {
  channel?: (name: string) => channel_like;
  open_window?: (anchor: string, root: string) => Promise<unknown>;
  notify?: (message: string) => void;
  timeout_ms?: number;
  initial_anchor?: string;
};
type drag_detail = {leaf?: graph_leaf; transfer_token?: string; local_drop?: boolean; cancelled?: boolean; drop_effect?: string; screen_x?: number; screen_y?: number};

/** Native tab drag and drop only carries random tokens; once the target is completed, restored and confirmed, the source will release the same tab. */
export function bind_workspace_detached_window(files: workspace_file_host, options: detached_window_options = {}) {
  const existing = bindings.get(files); if (existing) return existing;
  const runtime = window as unknown as window_runtime;
  const make_channel = options.channel || ((name: string) => new BroadcastChannel(name));
  const timeout_ms = options.timeout_ms ?? TRANSFER_TIMEOUT_MS;
  const notify = options.notify || ((message: string) => {
    // Notice interface receives HTML; first escape text, paths and errors cannot inject markers.
    const text = document.createElement("span"); text.textContent = workspace_text("detached_window_move_tab") + message;
    new files.core.Notice(text.innerHTML, 6000);
  });
  const open_window = options.open_window || ((anchor: string, root: string) => open_workspace_window(root,anchor));
  const cancellations = new Set<() => void>();
  const pending_leaves = new WeakSet<object>();
  const senders = new Map<string, {leaf: graph_leaf; cancel(): void; detach(): void; wait(): void; claimed(): boolean; releasing(): boolean}>();
  const receivers = new Set<string>();
  const anchor = options.initial_anchor ?? runtime._options?.initAnchor ?? runtime.File?.option?.initAnchor ?? "";
  const initial_token = window_transfer_token(runtime._options?.initFilePath, anchor);
  const auxiliary = Boolean(initial_token);
  let disposed = false;
  const report = (error: unknown) => { if (!disposed) notify(error instanceof Error ? error.message : String(error)); };
  const owns_leaf = (candidate: graph_leaf) => {
    let found = false; files.core.app.workspace.eachLeaves(leaf => { if (leaf === candidate) found = true; }); return found;
  };
  const close_empty_auxiliary = async (snapshot: transfer_snapshot) => {
    const empty = () => {
      let occupied = false; files.core.app.workspace.eachLeaves(leaf => { if (leaf.state.path && !leaf.state.path.startsWith("typ://core.empty")) occupied = true; });
      return !occupied && !disposed && !runtime.File?.isFileLoading?.() && !runtime.File?.inSavingProcess && !runtime.File?._onFileSwitching && !runtime.File?._onInitParse;
    };
    if (!auxiliary || !empty() || !runtime.JSBridge) return;
    // After the last tab of native Markdown is removed, the hidden edit buffer may still be dirty.
    // Only when the host confirms that the document is still held by another window does the native close entry proceed; it does not disguise as saved.
    if (runtime.File?.changeCounter?.isDocumentEdited()) {
      const file = runtime.File, bundle = file.bundle, counter = file.changeCounter;
      const same_draft = () => runtime.File === file && file.bundle === bundle && file.changeCounter === counter
        && file.bundle?.filePath === snapshot.file_path && counter?.isDocumentEdited()
        && file.editor?.getMarkdown().replace(/\r\n?/gu, "\n") === snapshot.text.replace(/\r\n?/gu, "\n");
      if (snapshot.kind !== "markdown" || !same_draft()
          || await runtime.JSBridge.invoke("document.noOtherWindow") !== false || !empty() || !same_draft()) return;
    }
    await runtime.JSBridge.invoke("window.close");
  };

  const start_sender = (leaf: graph_leaf, token: string, copy = false) => {
    if (disposed || pending_leaves.has(leaf) || senders.has(token) || !owns_leaf(leaf)) return;
    let channel: channel_like;
    try { channel = make_channel(CHANNEL_PREFIX + token); } catch (error) { report(error); return; }
    pending_leaves.add(leaf);
    const controller = new AbortController();
    let finished = false, peer_id = "", sent = false, accepted = false, opening = false;
    let snapshot_promise: Promise<transfer_snapshot> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const post = (kind: transfer_message["kind"], extra: Partial<transfer_message> = {}) => {
      if (!finished) try { channel.postMessage({kind, peer_id, ...extra}); } catch (error) { finish(error); }
    };
    const finish = (error?: unknown) => {
      if (finished) return; finished = true; controller.abort(); clearTimeout(timer);
      cancellations.delete(cancel); pending_leaves.delete(leaf); senders.delete(token);
      channel.onmessage = null; channel.onmessageerror = null;
      try { channel.close(); } catch (close_error) { if (!error) error = close_error; }
      if (error) report(error);
    };
    const cancel = () => { post("cancel"); finish(); };
    const arm_timeout = () => {
      if (timer) return;
      timer = setTimeout(() => { post("cancel"); finish(new Error(workspace_text("detached_window_window_not_timely_delivered_original_tab_remains"))); }, timeout_ms);
    };
    const capture = () => {
      arm_timeout();
      // Window sorting does not require reading files; drafts are captured only after actual cross-window drop or new window request.
      return snapshot_promise ||= Promise.resolve().then(() => files.capture_transfer(leaf, controller.signal));
    };
    const deliver = async () => {
      if (sent || finished) return; sent = true;
      try { const snapshot = await capture(); if (!finished) post("payload", {snapshot}); }
      catch (error) { post("error", {error: String(error instanceof Error ? error.message : error)}); finish(error); }
    };
    channel.onmessageerror = () => { post("cancel"); finish(new Error(workspace_text("detached_window_window_communication_failure_original_tab_remains"))); };
    channel.onmessage = event => {
      const message = event.data as transfer_message;
      if (finished || !message || !TOKEN_PATTERN.test(message.peer_id || "")) return;
      if (message.kind === "ready" && (!peer_id || message.peer_id === peer_id)) {
        peer_id = message.peer_id; void deliver();
      } else if (message.peer_id === peer_id && message.kind === "accepted" && sent && !accepted) {
        accepted = true;
        void (async () => {
          const snapshot = await capture(); if (finished) return;
          if(copy){post("committed");finish();return;}
          const released = await files.release_transfer(leaf, snapshot, controller.signal);
          if (finished) return;
          post(released ? "committed" : "retained"); finish();
          if (released) void close_empty_auxiliary(snapshot).catch(report);
          else report(workspace_text("detached_window_target_window_has_received_the_document_original_content_or"));
        })().catch(error => { if (!finished) { post("retained"); finish(error); } });
      } else if (message.peer_id === peer_id && message.kind === "error") finish(new Error(message.error || workspace_text("detached_window_target_window_read_failure_original_tab_remains")));
    };
    const detach = () => {
      if (finished || peer_id || opening) return; opening = true;
      void (async () => {
        const snapshot = await capture(); if (finished || peer_id) return;
        await open_window(WINDOW_ANCHOR_PREFIX + token, snapshot.root);
      })().catch(error => finish(error));
    };
    cancellations.add(cancel); senders.set(token, {leaf, cancel, detach, wait: arm_timeout, claimed: () => Boolean(peer_id), releasing: () => accepted});
  };

  const receive = (token: string, target: transfer_target) => {
    if (disposed || receivers.has(token) || senders.has(token)) return;
    let channel: channel_like;
    try { channel = make_channel(CHANNEL_PREFIX + token); } catch (error) { report(error); return; }
    receivers.add(token);
    const peer_id = crypto.randomUUID(), controller = new AbortController();
    let finished = false, importing = false, accepted = false;
    const post = (kind: transfer_message["kind"], extra: Partial<transfer_message> = {}) => {
      if (!finished) try { channel.postMessage({kind, peer_id, ...extra}); } catch (error) { finish(); report(error); }
    };
    const finish = () => {
      if (finished) return; finished = true; controller.abort(); clearInterval(ready_timer); clearTimeout(timer);
      cancellations.delete(cancel); receivers.delete(token); channel.onmessage = null; channel.onmessageerror = null;
      try { channel.close(); } catch (error) { report(error); }
    };
    const cancel = () => { post("error", {error: workspace_text("detached_window_target_window_has_canceled_the_receipt")}); finish(); };
    const timer = setTimeout(() => {
      post("error", {error: workspace_text("detached_window_target_window_waiting_for_delivery_timeout_original_tab_rema")}); finish();
      report(accepted ? workspace_text("detached_window_original_window_did_not_confirm_removal_of_the_tab_document") : workspace_text("detached_window_original_window_not_completed_delivery_original_tab_remains"));
    }, timeout_ms);
    const ready_timer = setInterval(() => { if (!importing) post("ready"); }, 150);
    cancellations.add(cancel);
    channel.onmessageerror = () => { finish(); report(workspace_text("detached_window_window_communication_failure_current_document_is_retained")); };
    channel.onmessage = event => {
      const message = event.data as transfer_message;
      if (finished || !message || (message.peer_id && message.peer_id !== peer_id)) return;
      if (message.kind === "payload" && message.snapshot && !importing) {
        importing = true; clearInterval(ready_timer);
        void files.receive_transfer(message.snapshot, target, controller.signal).then(() => {
          accepted = true; if (!finished) post("accepted");
        }).catch(error => {
          if (!finished) { post("error", {error: String(error instanceof Error ? error.message : error)}); finish(); report(error); }
        });
      } else if (message.kind === "committed" && accepted) finish();
      else if (message.kind === "retained" && accepted) { finish(); report(workspace_text("detached_window_original_window_still_retains_a_copy_of_the_document_content")); }
      else if (message.kind === "error") { finish(); report(message.error || workspace_text("detached_window_document_delivery_failure_original_tab_remains")); }
      else if (message.kind === "cancel") { finish(); if (importing) report(workspace_text("detached_window_original_window_has_canceled_the_delivery_existing_content_i")); }
    };
    post("ready");
  };
  const drag_start = (event: Event) => {
    const detail = (event as CustomEvent<drag_detail>).detail;
    if (detail?.leaf && TOKEN_PATTERN.test(detail.transfer_token || "")) start_sender(detail.leaf, detail.transfer_token!);
  };
  const drop = (event: Event) => {
    const detail = (event as CustomEvent<{transfer_token?: string; target_group?: graph_leaf["parent"]; target_index?: number}>).detail;
    if (!detail?.target_group || !TOKEN_PATTERN.test(detail.transfer_token || "") || disposed) return;
    let present = false; files.core.app.workspace.eachLeaves(leaf => { if (leaf.parent === detail.target_group) present = true; });
    if (!present) return;
    event.preventDefault(); receive(detail.transfer_token!, {group: detail.target_group, index: Math.max(0, Math.trunc(detail.target_index || 0))});
  };
  const drag_end = (event: Event) => {
    const detail = (event as CustomEvent<drag_detail>).detail;
    const sender = detail && senders.get(detail.transfer_token || ""); if (!sender || sender.leaf !== detail.leaf) return;
    // After the target is confirmed, normal release removes the source tab; the core observer then reports source-invalid.
    // At this point, the gesture has already fallen; it cannot be mistaken for the user canceling the own submission process. pagehide/dispose will still abort the protocol.
    if (detail.cancelled && sender.releasing()) return;
    if (detail.cancelled || detail.local_drop) { sender.cancel(); return; }
    if (detail.drop_effect === "move" || detail.drop_effect === "copy" || sender.claimed()) { sender.wait(); return; }
    const x = detail.screen_x, y = detail.screen_y;
    // The editing area, sidebar, zooming, and maximization share the actual outer window boundary; the editing group's 30px outer edge is no longer used for judgment.
    if (!Number.isFinite(x) || !Number.isFinite(y) || (x === 0 && y === 0)
        || (x! >= window.screenX && x! <= window.screenX + window.outerWidth && y! >= window.screenY && y! <= window.screenY + window.outerHeight)) {
      sender.cancel(); return;
    }
    sender.detach();
  };
  document.addEventListener("typora-code:tab-drag-start", drag_start);
  document.addEventListener("typora-code:tab-drop", drop);
  document.addEventListener("typora-code:tab-drag-end", drag_end);

  if (auxiliary && !runtime.File?.bundle?.filePath && !runtime.File?.changeCounter?.isDocumentEdited()) {
    if (runtime._options?.initAnchor === anchor) runtime._options.initAnchor = "";
    if (runtime.File?.option?.initAnchor === anchor) runtime.File.option.initAnchor = "";
    let initial_leaf = files.core.app.workspace.activeLeaf;
    if (!initial_leaf) files.core.app.workspace.eachLeaves(leaf => { initial_leaf ||= leaf; });
    if (initial_leaf) receive(initial_token, {group: initial_leaf.parent, index: 0});
  }
  const binding:detached_window_binding = {open(leaf,copy=false){
    const token=crypto.randomUUID();start_sender(leaf,token,copy);senders.get(token)?.detach();
  },dispose() {
    if (disposed) return; disposed = true;
    document.removeEventListener("typora-code:tab-drag-start", drag_start);
    document.removeEventListener("typora-code:tab-drop", drop);
    document.removeEventListener("typora-code:tab-drag-end", drag_end);
    window.removeEventListener("pagehide", binding.dispose);
    for (const cancel of [...cancellations]) cancel();
    bindings.delete(files);
  }};
  window.addEventListener("pagehide", binding.dispose);
  bindings.set(files, binding); return binding;
}
