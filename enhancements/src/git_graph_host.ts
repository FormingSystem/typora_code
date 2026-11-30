import {create_image_document,type image_file_side} from './workspace_image_document';
import {monaco_line_target} from './workspace_line_target';
import {workspace_text} from "./workspace_i18n";
import type {git_diff_source} from './git_diff_source';
import {git_workspace_resources} from './git_workspace_resources';
import {install_missing_git} from './git_runtime_environment';
import {workspace_resource_fs} from './remote_workspace_files';
import {discover_git_repositories} from "./git_repository_discovery";
import {trash_native_path} from "./workspace_native_trash";
import {request_workspace_editor_title_entries} from "./workspace_editor_actions";
import {select_workspace_editor_group} from "./workspace_editor_settings";
import {workspace_file_icon, acquire_workspace_file_icons} from "./workspace_file_icons";
import { bind_terminal_workspace } from "./terminal_workspace";
import { git_diff_editor, type diff_document, type diff_range_snapshot } from "./git_diff_editor";
import { append_git_ignore } from "./git_ignore";
import { create_git_runner } from "./git_graph_runtime";
import { EMPTY, INDEX, WORKTREE, require_revision } from "./git_graph_repository";
import { workspace_button, workspace_dialog, workspace_element, type workspace_menu_entry } from "./workspace_widgets";
import type { graph_settings } from "./git_graph_settings";
import { git_icon, git_icon_button } from "./git_icons";
import { get_workspace_files } from "./workspace_files";
import { bind_workspace_editor_status } from "./workspace_editor_status";
import { git_graph_language_tag, git_graph_text as text } from "./git_graph_i18n";
import {is_markdown_file} from "./file_language";
import type {markdown_image_reader} from './reading_markdown_images';
import {reading_image_mime} from './reading_image_mime';
import {create_git_revision_reader} from "./git_revision_reader";
import {create_text_document} from "./workspace_text_document";
import {register_navigation_editor, notify_navigation_selection} from './reading_navigation_ports';

const graph_dialog = (title: string) => workspace_dialog(title, text("common.close"));

export type graph_leaf = { state: { path: string; git_cwd?: string; workspace_preview?: boolean; workspace_pinned?: boolean }; view: { containerEl: HTMLElement }; containerEl: HTMLElement;
  parent: { containerEl?: HTMLElement; tabHeader?: {getTabById(path:string):HTMLElement|undefined}; appendChild(leaf: graph_leaf): void; append_inactive(leaves:graph_leaf[]):void; toggleTab(path: string): graph_leaf; removeTab?(path: string): unknown } };
type sidebar_panel = {containerEl: HTMLElement; ribbonButton?: unknown; addRibbonButton(button: {id: string; title: string; icon: HTMLElement; group?: string}): void};
export type graph_core = {
  Notice: new(message:string,duration?:number)=>unknown;
  SidebarPanel: new () => sidebar_panel;
  WorkspaceView: new (leaf: graph_leaf) => { containerEl: HTMLElement; icon: string; leaf: graph_leaf };
  app: {
    vault?: { on(event: "mounted", callback: (path: string) => void): () => void };
    openFile(path: string): unknown;
    viewManager: { registerView(type: string, factory: (leaf: graph_leaf) => unknown): () => void };
    commands: { register(command: { id: string; title: string; scope: string; showInCommandPanel?:boolean; callback(...args:any[]): void }): () => void; run(id: string, args?: unknown[]): void };
    workspace: { sidebar: {addPanel(panel: sidebar_panel): () => void; switch(panel: new () => sidebar_panel): void; show(): void; hide(): void; toggle(): void; isShown: boolean; activePanel?: sidebar_panel}; activeLeaf: graph_leaf | null; activeFile: string; eachLeaves(callback: (leaf: graph_leaf) => void): void;
      createLeaf(state: { type: string; state: graph_leaf["state"] }): graph_leaf;
      on(event: string, callback: (context: any) => void): () => void;
      ribbon: { addButton(button: { id: string; title: string; group: string; icon: HTMLElement; onclick(): void }): () => void };
    };
  };
};
type native_file = { getMountFolder?(): string; bundle?: { filePath?: string }; changeCounter?: { isDocumentEdited(): boolean } };
export function create_graph_host(core: graph_core) {
  const runtime = window as unknown as { reqnode(name: string): any; File?: native_file; JSBridge: { invoke(command: string, ...args: unknown[]): Promise<unknown> }; _options: { userDataPath: string } };
  const fs = workspace_resource_fs(runtime.reqnode("fs")); const path_api = runtime.reqnode("path"); const process_api = runtime.reqnode("process");
  const editor_status=bind_workspace_editor_status(core);
  const file_icon_style=acquire_workspace_file_icons();
  const child_process = runtime.reqnode("child_process"); const crypto = runtime.reqnode("crypto");
  type document_options = {image_sides?:image_file_side[];source?:git_diff_source;range_action?:(action:"stage"|"revert",snapshot:diff_range_snapshot)=>Promise<void>;range_available?:()=>boolean;root?: string; key?: string; file?: string; dispose?: () => void; menu?: () => workspace_menu_entry[]; refresh?: () => void; adjacent?: (direction: number) => void;
    restored_worktree?:()=>Promise<{left:string;right:string;image_sides?:image_file_side[]}>;
    navigation?:{capture:()=>{scroll_top:number;scroll_left:number};restore:(state:{scroll_top:number;scroll_left:number})=>void;reopen:(parent?:graph_leaf['parent'])=>void}};
  const contents = new Map<string, {data?: diff_document; panel?: HTMLElement; options: document_options}>();
  const cache_path = path_api.join(runtime._options.userDataPath, "linux_note_enhancements", "git_graph", "avatars");
  let serial = 0, view_serial = 0, disposed = false;
  const views=new Set<graph_document_view>();
  const runners=new Set<ReturnType<typeof create_git_runner>>();
  const output_lines = new Map<string, string[]>();
  const redact = (text: string) => text.replace(/(https?:\/\/)[^\s/@]+:[^\s/@]+@/gu, "$1***@").replace(/([?&](?:access_token|token|password)=)[^&\s]+/giu, "$1***");
  const ensure_file_path = (root: string, file: string) => {
    const absolute = path_api.resolve(root, file); const relative = path_api.relative(root, absolute);
    if (path_api.isAbsolute(relative) || relative === ".." || relative.startsWith(".." + path_api.sep)) throw new Error(text("host.outside_repository"));
    return absolute;
  };
  function relative_target(root:string, file:string, href:string):string {
    const relative = decodeURIComponent(href.split(/[?#]/u)[0]).replace(/\\/gu,'/');
    if (!relative || /^[a-z][a-z\d+.-]*:|^\/\//iu.test(relative) || relative.includes('\0')) throw Error(text("host.historical_relative_only"));
    const target = path_api.posix.normalize(relative.startsWith('/') ? relative.slice(1) : path_api.posix.join(path_api.posix.dirname(file), relative));
    ensure_file_path(root, target);
    return target;
  }
  const revision_object = (revision:string, file:string) => revision === INDEX ? ':' + file : require_revision(revision) + ':' + file;
  const add_tab = (type: string, uri: string, group: string, previous_parent?:graph_leaf['parent']) => {
    if(disposed)return;
    if (group !== "active") { core.app.commands.run(group === "down" ? "core.workspace:split-down" : "core.workspace:split-right", [uri]); return; }
    const parent = previous_parent?.containerEl?.isConnected ? previous_parent : select_workspace_editor_group(core, uri);
    const leaf = core.app.workspace.createLeaf({ type, state: { path: uri } }); parent.appendChild(leaf); core.app.workspace.activeLeaf = leaf;
  };
  class graph_document_view extends core.WorkspaceView {
    readonly navigation_id=++view_serial;
    containerEl = workspace_element("section", "git-graph-document"); icon = "fa-code-fork";
    image?:ReturnType<typeof create_image_document>;
    editor?: git_diff_editor; document?: typeof contents extends Map<string, infer value> ? value : never;
    constructor(leaf: graph_leaf) { super(leaf); views.add(this); try { leaf.state.git_cwd ||= decodeURIComponent(leaf.state.path.split("/")[3]); } catch { /* Invalid URI is handled by the opened entry. */ } }
    // WorkspaceView.open/renameTab Use this upstream hook; custom file icons no longer start the base class delayed font icon writing.
    setIcon(_icon: string): void { this.sync_tab(); }
    sync_tab(): void {
      if (disposed) return;
      // createTabs View first open view then mount the entire new group; through the group API you can access tags that have not yet entered document.
      const tab = this.leaf.parent?.tabHeader?.getTabById(this.leaf.state.path); if (!tab) return;
      const payload = contents.get(this.leaf.state.path), icon = tab.querySelector('.typ-file-icon');
      if (icon) {
        const file_path = payload?.data?.file || payload?.options.file;
        icon.className = file_path ? 'typ-file-icon workspace-file-theme-slot' : 'typ-file-icon git-tab-icon';
        icon.replaceChildren(file_path ? workspace_file_icon(file_path) : git_icon('compare-changes'));
      }
      const title = payload?.data?.title || decodeURIComponent(this.leaf.state.path.split('/').at(-1)!);
      const label = tab.querySelector('.typ-file-basename'); if (label) label.textContent = title;
      tab.querySelector('.typ-file-ext')?.remove(); tab.title = title;
    }
    onOpen() {
      if(disposed)return;
      queueMicrotask(()=>{if(!disposed&&core.app.workspace.activeLeaf===this.leaf)notify_navigation_selection();});
      const payload = contents.get(this.leaf.state.path);
      this.sync_tab();
      if (!payload) { this.containerEl.textContent = text("host.expired_view"); return; }
      if (payload === this.document) { this.editor?.editor.layout();this.sync_file_action();this.attach_toolbar();editor_status.refresh(); return; }
      this.show_document(payload, true);
    }
    show_document(payload:NonNullable<graph_document_view['document']>, attach_toolbar:boolean) {
      this.image?.dispose();this.image=undefined;
      if(payload.options.image_sides){
        if(this.editor){this.editor.dispose();this.editor=undefined;editor_status.release(this.leaf);}
        this.document=payload;
        this.image=create_image_document(payload.options.image_sides,true);
        this.containerEl.replaceChildren(this.image.container);
        return;
      }
      if (this.editor && payload.data && this.document?.data) {
        try { this.editor.update(payload.data); this.document = payload;this.sync_file_action();if(attach_toolbar)this.attach_toolbar(); }
        catch (error) { this.editor.status.textContent = String(error); }
        return;
      }
      this.document = payload; this.containerEl.replaceChildren();
      if (payload.panel) { this.containerEl.append(payload.panel); return; }
      try {
        this.editor = new git_diff_editor(payload.data!, () => {
          const options = this.document?.options; const entries: workspace_menu_entry[] = [...(options?.menu?.() || [])];
          if (options?.adjacent) entries.push({id:"previous_file",title:text("host.previous_file"),action:()=>this.document?.options.adjacent?.(-1)}, {id:"next_file",title:text("host.next_file"),action:()=>this.document?.options.adjacent?.(1)});
          if (options?.refresh) entries.push({id:"refresh_diff",title:text("host.refresh_diff"),action:()=>this.document?.options.refresh?.()});
          entries.push({id:"toggle_sidebar",title:text("host.toggle_sidebar"),action:()=>core.app.workspace.sidebar.toggle()}); return entries;
        });
        this.editor.title_entries=()=>request_workspace_editor_title_entries(this.leaf);
        this.editor.report_error=error=>{new core.Notice(String(error instanceof Error?error.message:error),5000);};
        const split=git_icon_button("split-horizontal",text("diff.split_editor"),()=>{const current=this.document;if(current?.data)host.open_document(current.data,"right",current.options);});
        split.dataset.diffAction="split_editor";this.editor.toolbar.querySelector('[data-diff-action="more"]')?.before(split);
        this.sync_file_action();
        this.containerEl.append(this.editor.container);
        if(attach_toolbar)this.attach_toolbar();
        editor_status.register(this.leaf,this.editor.create_readonly_status());
      } catch (error) { this.containerEl.append(workspace_element("p", "git-scm-empty", String(error))); }
    }
    reveal_diff_source(){const source=this.document?.options.source;if(source)void host.reveal_diff_source(source).catch(error=>this.editor?.report_error?.(error));}
    attach_toolbar(){const header=this.leaf.parent.containerEl?.querySelector<HTMLElement>(".typ-workspace-tab-header");if(header)this.editor?.attach_toolbar(header);}
    sync_file_action(){
      if(!this.editor)return;
      this.editor.range_action=this.document?.options.range_action;
      this.editor.range_available=()=>Boolean(this.document?.options.range_available?.());
      const entry=this.document?.options.menu?.().find(item=>item.id==="open_file");
      let button=this.editor.toolbar.querySelector<HTMLButtonElement>("[data-diff-open-file]");
      if(!entry){button?.remove();return;}
      if(!button){button=git_icon_button("go-to-file",entry.title,()=>{const current=this.document?.options.menu?.().find(item=>item.id==="open_file");if(current&&!current.disabled)void current.action?.();});button.dataset.diffOpenFile="true";this.editor.toolbar.prepend(button);}
      button.disabled=Boolean(entry.disabled); button.title=entry.title; button.setAttribute("aria-label",entry.title);
    }
    onClose() {
      this.editor?.detach_toolbar();
      editor_status.schedule();
      setTimeout(() => { let payload_exists = false; let view_exists = false; core.app.workspace.eachLeaves(leaf => { if (leaf.state.path === this.leaf.state.path) payload_exists = true; if (leaf === this.leaf) view_exists = true; }); if (!view_exists) {views.delete(this);editor_status.release(this.leaf);this.image?.dispose();this.editor?.dispose();} if (!payload_exists) {contents.get(this.leaf.state.path)?.options.dispose?.();contents.delete(this.leaf.state.path);} }, 0);
    }
  }
  const unregister_view=core.app.viewManager.registerView("linux_note.git_document", leaf => new graph_document_view(leaf));
  let terminal_workspace: ReturnType<typeof bind_terminal_workspace>;
  const host = {
    core, fs, path_api, process_api,
    diff_source(leaf=core.app.workspace.activeLeaf){return leaf?contents.get(leaf.state.path)?.options.source:undefined;},
    reveal_diff_source: async (_source:git_diff_source)=>{},
    install_git(report:(message:string)=>void){return install_missing_git({child_process,process:process_api},report);},
    dispose(){
      if(disposed)return;disposed=true;unregister_navigation();if(typeof unregister_compare==="function")unregister_compare();file_icon_style.remove();terminal_workspace.dispose();
      for(const runner of runners)runner.cancel();runners.clear();
      for(const view of views){view.image?.dispose();view.editor?.dispose();editor_status.release(view.leaf);view.leaf.parent.removeTab?.(view.leaf.state.path);view.containerEl.remove();}
      views.clear();for(const payload of contents.values())payload.options.dispose?.();contents.clear();output_lines.clear();if(typeof unregister_view==="function")unregister_view();
    },
    ignore_file(root: string, file: string, settings: graph_settings) { if(get_workspace_files()?.can_write(path_api.join(root,".gitignore"))===false)throw new Error(text("action.error.unsaved_document"));return append_git_ignore({fs, path_api}, this.runner(settings).run, root, file); },
    show_history: (_root: string) => {},
    runner(settings: graph_settings, writable = false) {
      const resources=git_workspace_resources(path_api);
      const runner = create_git_runner({ child_process, process: process_api }, { executable: settings.git_path, writable });
      runners.add(runner);
      const run: typeof runner.run = async (root, args, execution) => {
        if(disposed)throw new Error(workspace_text("git_graph_host_typora_code_is_disabled"));resources.assert(root);
        const record = (text: string) => { const lines = output_lines.get(root) || []; lines.push(redact(text)); output_lines.set(root, lines.slice(-100)); };
        const start = Date.now(); record(new Date().toLocaleTimeString(git_graph_language_tag()) + " > git " + args.slice(0,40).map(arg => JSON.stringify(arg.slice(0,1000))).join(" ")+(args.length>40?workspace_text("git_graph_host_total_of_parameters", {value_0: String(args.length)}):""));
        try { const result = await runner.run(root, args, execution); record(text("host.run_complete", {duration: Date.now() - start}) + (writable ? "\n" + result.slice(0, 12000) : "")); return result; }
        catch (error) { record(String(error)); throw error; }
      };
      const run_bytes:typeof runner.run_bytes=(root,args,execution)=>{if(disposed)throw Error(workspace_text("git_graph_host_typora_code_is_disabled"));resources.assert(root);return runner.run_bytes(root,args,execution);};
      return {...runner, run, run_bytes, dispose:()=>{runner.cancel();runners.delete(runner);}};
    },
    show_output(root: string) {
      const view = workspace_element("div", "git-output"); const output = workspace_element("pre");
      const refresh = () => { output.textContent = (output_lines.get(root) || [text("host.no_git_output")]).join("\n"); output.scrollTop = output.scrollHeight; };
      view.append(workspace_button(text("host.refresh_output"), refresh), output); refresh(); this.open_panel(text("host.git_output"), "git_output", root, view);
    },
    context_path(use_active = true): string {
      const active = core.app.workspace.activeLeaf;
      const mounted=runtime.File?.getMountFolder?.();
      if(typeof mounted==="string")return mounted;
      return use_active && active?.state.path && path_api.isAbsolute(active.state.path) ? path_api.dirname(active.state.path)
        : active?.state.git_cwd || (runtime.File?.getMountFolder?.() ?? (core.app.workspace.activeFile ? path_api.dirname(core.app.workspace.activeFile) : ""));
    },
    can_change_files() {
      if(runtime.File?.changeCounter?.isDocumentEdited())return false;
      const files=get_workspace_files();let allowed=true;
      if(files)core.app.workspace.eachLeaves(leaf=>{const state=files.editor_state(leaf);if(state.dirty||state.busy)allowed=false;});
      return allowed;
    },
    async restored_files(root:string, files:string[]) {
      const paths = files.map(file => ensure_file_path(root, file));
      const restored = new Set(files);
      const refreshes:Promise<unknown>[] = [];
      for (const [uri, payload] of contents) {
        const {source, restored_worktree} = payload.options;
        if (!payload.data || !restored_worktree || source?.root !== root || !restored.has(source.file)) continue;
        const data = payload.data;
        refreshes.push(restored_worktree().then(({left, right, image_sides}) => {
          if (disposed || contents.get(uri) !== payload) return;
          const updated = {data:{...data,left,right},options:{...payload.options,image_sides}};
          contents.set(uri, updated);
          for (const view of views) if (view.leaf.state.path === uri && view.document === payload) view.show_document(updated, false);
        }).catch(error => {
          if (!disposed && contents.get(uri) === payload) new core.Notice(String(error instanceof Error ? error.message : error), 5000);
        }));
      }
      await Promise.all([get_workspace_files()?.refresh_files(paths, true), ...refreshes]);
    },
    async trash_files(root: string, files: string[]): Promise<void> {
      const real_root = await fs.promises.realpath(root);
      const targets: string[] = [];
      for (const file of files) {
        const target = ensure_file_path(root, file);
        const parent = await fs.promises.realpath(path_api.dirname(target));
        const relative = path_api.relative(real_root, parent);
        if (path_api.isAbsolute(relative) || relative === ".." || relative.startsWith(".." + path_api.sep)) throw new Error(text("host.real_directory_outside", {file}));
        const stat = await fs.promises.lstat(target);
        if (!stat.isFile() && !stat.isSymbolicLink()) throw new Error(text("host.files_only_trash", {file}));
        targets.push(target);
      }
      for (let index = 0; index < targets.length; index++) {
        try { await trash_native_path(runtime,targets[index]); }
        catch (error) { throw new Error(text("host.trash_partial_failure", {count: index, file: files[index], error: String(error)})); }
      }
    },
    async operation(git_dir: string): Promise<string> {
      for (const [file, operation] of [["rebase-merge", "rebase"], ["rebase-apply", "rebase"], ["MERGE_HEAD", "merge"], ["CHERRY_PICK_HEAD", "cherry-pick"], ["REVERT_HEAD", "revert"]]) {try{await fs.promises.lstat(path_api.join(git_dir,file));return operation;}catch(error){if((error as any).code!=='ENOENT')throw error;}}
      return "";
    },
    copy(text: string) { return runtime.JSBridge.invoke("clipboard.write", JSON.stringify({ text })); },
    open_url(url: string) {
      const parsed = new URL(url); if (!["https:", "http:"].includes(parsed.protocol)) throw new Error(text("host.http_only"));
      return runtime.reqnode("electron").shell.openExternal(parsed.href);
    },
    async open_file(root: string, file: string, settings: graph_settings) {
      const target = ensure_file_path(root, file);
      try{await fs.promises.stat(target);}catch(error){if((error as any).code==='ENOENT')throw new Error(text("host.current_file_missing"));throw error;}
      const file_host = get_workspace_files();
      if (file_host) { await file_host.open_file(target, {}, settings.new_tab_group); return; }
      if (/\.(md|markdown)$/iu.test(target)) {
        if (settings.new_tab_group === "active") core.app.openFile(target);
        else core.app.commands.run(settings.new_tab_group === "down" ? "core.workspace:split-down" : "core.workspace:split-right", [target]);
      } else {
        const text = await this.revision_text(root, WORKTREE, file, settings); this.open_document({title: file, file, left: text}, settings.new_tab_group, {root});
      }
    },
    file_path: ensure_file_path,
    open_folder(path:string,new_window=false){core.app.commands.run(new_window?"linux_note:open_folder_new_window":"linux_note:open_folder_path",[path]);},
    reveal_explorer(root:string,file:string){core.app.commands.run("linux_note:reveal_in_explorer",[ensure_file_path(root,file),root]);},
    reveal_file(root: string, file: string) { runtime.reqnode("electron").shell.showItemInFolder(ensure_file_path(root, file)); },
    revision_images(root:string, revision:string, file:string, settings:graph_settings):markdown_image_reader {
      return (href,signal)=>this.revision_image(root,revision,relative_target(root,file,href),settings,signal);
    },
    async revision_image(root:string,revision:string,target:string,settings:graph_settings,signal:AbortSignal):Promise<Blob> {
      const resources = git_workspace_resources(path_api);
      signal.throwIfAborted();
      resources.assert(root);
      const mime = reading_image_mime(target);
      if (!mime || revision === EMPTY) throw Error(text("host.historical_image_unsupported"));
      let bytes:Uint8Array;
      if (revision === WORKTREE) {
        const [real_root, real_file] = await Promise.all([fs.promises.realpath(root), fs.promises.realpath(ensure_file_path(root, target))]);
        const relative = path_api.relative(real_root, real_file);
        ensure_file_path(real_root, relative);
        if (relative.split(path_api.sep).some((part:string)=>part.toLowerCase()==='.git') || !(await fs.promises.stat(real_file)).isFile()) throw Error(text("host.outside_repository"));
        signal.throwIfAborted();
        bytes = await fs.promises.readFile(real_file,{signal});
      } else {
        const runner = this.runner(settings);
        signal.addEventListener('abort', runner.cancel, {once:true});
        try { bytes = await runner.run_bytes(root, ['show', revision_object(revision, target)]); }
        finally { signal.removeEventListener('abort', runner.cancel); runner.dispose(); }
      }
      signal.throwIfAborted();
      resources.assert(root);
      return new Blob([new Uint8Array(bytes)], {type:mime});
    },
    async revision_text(root: string, revision: string, file: string, settings: graph_settings): Promise<string> {
      if (revision === EMPTY) return "";
      if (revision === WORKTREE) {
        const target = ensure_file_path(root, file);
        try{await fs.promises.lstat(target);}catch(error){if((error as any).code==='ENOENT')return "";throw error;}
        const stat = await fs.promises.lstat(target);
        if (stat.isSymbolicLink()) return fs.promises.readlink(target);
        if (!stat.isFile()) throw new Error(text("host.non_text_comparison"));
        return new TextDecoder(settings.encoding).decode(await fs.promises.readFile(target));
      }
      const reader = create_git_runner({ child_process, process: process_api }, { executable: settings.git_path });
      return new TextDecoder(settings.encoding).decode(await reader.run_bytes(root, ["show", revision_object(revision, file)]));
    },
    open_document(data: diff_document, group = "active", options: document_options = {}, previous_parent?:graph_leaf['parent']) {
      notify_navigation_selection('departure');
      const uri = `typ://linux_note.git_document/${encodeURIComponent(options.root || "")}/${encodeURIComponent(options.key || String(++serial))}/${encodeURIComponent(data.title)}`;
      contents.set(uri, {data, options});
      let existing: graph_leaf | undefined;
      core.app.workspace.eachLeaves(leaf => { if (leaf.state.path === uri) existing = leaf; });
      if (existing && group === "active") { core.app.workspace.activeLeaf = existing.parent.toggleTab(uri); (existing.view as unknown as {onOpen(): void}).onOpen(); }
      else add_tab("linux_note.git_document", uri, group,previous_parent);
    },
    workspace_path():string {
      return get_workspace_files()?.context_root() || this.context_path() || process_api.env.USERPROFILE || process_api.env.HOME || process_api.cwd();
    },
    open_revision_document(root: string, revision: string, file: string, content: string, settings: graph_settings, fragment = "", previous_parent?:graph_leaf['parent']) {
      const group = settings.new_tab_group; let reader_disposed = false;
      const title = `${revision.slice(0, 8)} · ${file}`, label = text("scm.readonly_label", {file, revision: revision.slice(0, 8)});
      if (reading_image_mime(file)) {
        this.open_document({title,file,left:""},group,{root,key:JSON.stringify(["revision",revision,file]),
          image_sides:[{label,read:signal=>this.revision_image(root,revision,file,settings,signal)}]},previous_parent);
        return;
      }
      if (!is_markdown_file(file)) { this.open_document({title, file, left: content, left_label: label}, group, {root, key: JSON.stringify(["revision", revision, file])}); return; }
      const reader = create_git_revision_reader(content, label, async href => {
        if (/^https?:\/\//iu.test(href)) { await this.open_url(href); return; }
        const target = relative_target(root, file, href);
        const value = reading_image_mime(target) ? "" : await this.revision_text(root, revision, target, settings);
        if (!disposed && !reader_disposed) this.open_revision_document(root, revision, target, value, settings, href.includes('#') ? href.slice(href.indexOf('#')) : '');
      }, this.revision_images(root, revision, file, settings),explicit=>{if(core.app.workspace.activeLeaf?.view.containerEl.contains(reader.container))notify_navigation_selection(explicit || 'departure');});
      this.open_panel(title, JSON.stringify(["revision", revision, file]), root, reader.container, {file, dispose: () => {reader_disposed = true; reader.dispose();},
        navigation:{capture:reader.capture,restore:reader.restore,reopen:parent=>this.open_revision_document(root,revision,file,content,{...settings,new_tab_group:'active'},'',parent)}}, group,previous_parent);
      reader.reveal_fragment(fragment);
    },
    open_panel(title: string, key: string, root: string, panel: HTMLElement, options: document_options = {}, group = "active",previous_parent?:graph_leaf['parent']) {
      notify_navigation_selection('departure');
      const uri = `typ://linux_note.git_document/${encodeURIComponent(root)}/${encodeURIComponent(key)}/${encodeURIComponent(title)}`;
      contents.get(uri)?.options.dispose?.(); contents.set(uri, {panel, options: {...options, root}}); let existing: graph_leaf | undefined;
      core.app.workspace.eachLeaves(leaf => { if (leaf.state.path === uri) existing = leaf; });
      if (existing) { core.app.workspace.activeLeaf = existing.parent.toggleTab(uri); (existing.view as unknown as {onOpen(): void}).onOpen(); }
      else add_tab("linux_note.git_document", uri, group,previous_parent);
    },
    async discover(root: string, depth: number, signal?: AbortSignal) {
      const resources=git_workspace_resources(path_api);resources.assert(root);
      const reader = create_git_runner({child_process: runtime.reqnode("child_process"), process: runtime.reqnode("process")});
      const cancel = () => reader.cancel(); signal?.addEventListener("abort", cancel, {once: true});
      try { return await discover_git_repositories({root, depth, run: (cwd,args)=>{resources.assert(cwd);return reader.run(cwd,args);}, fs, path: path_api, signal}); }
      finally { signal?.removeEventListener("abort", cancel); reader.cancel(); }
    },
    async avatar(email: string): Promise<string> {
      const hash = crypto.createHash("md5").update(email.trim().toLowerCase()).digest("hex");
      const target = path_api.join(cache_path, hash + ".png");
      if (fs.existsSync(target)) return "data:image/png;base64," + fs.readFileSync(target).toString("base64");
      return new Promise((resolve, reject) => {
        const request = runtime.reqnode("https").get(`https://www.gravatar.com/avatar/${hash}?s=32&d=identicon`, (response: any) => {
          if (response.statusCode !== 200 || !String(response.headers["content-type"]).startsWith("image/png")) { response.resume(); reject(new Error(text("host.avatar_unavailable"))); return; }
          const chunks: Uint8Array[] = []; let size = 0;
          response.on("data", (chunk: Uint8Array) => { chunks.push(chunk); });
          response.on("end", () => { const data = runtime.reqnode("buffer").Buffer.concat(chunks); fs.mkdirSync(cache_path, { recursive: true }); fs.writeFileSync(target, data); resolve("data:image/png;base64," + data.toString("base64")); });
        }); request.setTimeout(10000, () => request.destroy(new Error(text("host.avatar_timeout")))); request.on("error", reject);
      });
    },
    clear_avatars() {
      if (!fs.existsSync(cache_path)) return;
      for (const file of fs.readdirSync(cache_path)) if (/^[a-f\d]{32}\.png$/u.test(file)) fs.unlinkSync(path_api.join(cache_path, file));
    },
    terminal(root: string, program: string, admin = false) { if (admin) terminal_workspace.admin(root); else terminal_workspace.open(root, program); },
    export_file(root: string, filename: string, content: string) {
      const dialog = graph_dialog(text("host.export_configuration")); const target = workspace_element("input"); target.value = path_api.join(root, filename);
      const preview = workspace_element("pre", "", content); const error = workspace_element("p"); dialog.content.append(target, preview, error);
      dialog.footer.prepend(workspace_button(text("host.save_to_path"), () => {
        try { fs.writeFileSync(target.value, content, { encoding: "utf8", flag: "wx" }); dialog.close(); }
        catch (problem) { error.textContent = text("host.export_failure_hint", {error: String(problem)}); }
      }));
    },
  };
  type navigation_state={data?:diff_document;options?:document_options;reopen?:NonNullable<document_options['navigation']>['reopen'];parent:graph_leaf['parent'];position:ReturnType<git_diff_editor['capture_navigation_state']>|{scroll_top:number;scroll_left:number}};
  const unregister_navigation=register_navigation_editor({
    line_target(){const view=core.app.workspace.activeLeaf?.view;if(!(view instanceof graph_document_view)||!view.editor||view.editor.rendered_markdown)return;return monaco_line_target(view.editor.focused_editor(),()=>!disposed&&core.app.workspace.activeLeaf?.view===view&&!view.editor?.rendered_markdown);},
    capture(){
      const view=core.app.workspace.activeLeaf?.view;
      if(!(view instanceof graph_document_view)||!view.document)return null;
      const position=view.editor?.capture_navigation_state()??view.document.options.navigation?.capture()??(view.image?{scroll_top:0,scroll_left:0}:undefined);
      if(!position)return null;
      const cursor='cursor' in position&&position.cursor?{...position.cursor,rendered_markdown:false}:{rendered_markdown:'rendered_markdown' in position?position.rendered_markdown:true};
      const state:navigation_state={data:view.document.data,options:view.document.data?view.document.options:undefined,reopen:view.document.options.navigation?.reopen,parent:view.leaf.parent,position};
      return {kind:'git',file_path:view.leaf.state.path,view_id:view.navigation_id,scroll_top:position.scroll_top,scroll_left:position.scroll_left,cursor,editor_state:state};
    },
    async restore(location,signal){
      if(disposed||signal.aborted||location.kind!=='git')return false;
      const state=location.editor_state as navigation_state|undefined;if(!state)return false;
      let target:graph_document_view|undefined,fallback:graph_document_view|undefined;
      core.app.workspace.eachLeaves(leaf=>{if(leaf.state.path===location.file_path&&leaf.view instanceof graph_document_view){fallback=leaf.view;if(leaf.view.navigation_id===location.view_id)target=leaf.view;}});
      target??=fallback;
      if(!target){
        if(state.data){
          // Snapshot is recycled with 50 navigation stack; reopening comparison retains the same resource identity, without additional maintenance of content archives.
          contents.set(location.file_path,{data:state.data,options:state.options??{}});add_tab('linux_note.git_document',location.file_path,'active',state.parent);
        }else state.reopen?.(state.parent);
        const view=core.app.workspace.activeLeaf?.view;if(view instanceof graph_document_view)target=view;
      }
      if(disposed||signal.aborted||!target)return false;
      core.app.workspace.activeLeaf=target.leaf.parent.toggleTab(target.leaf.state.path);target.onOpen();
      if(target.image)return true;
      if(target.editor&&'view_state' in state.position)return target.editor.restore_navigation_state(state.position,signal);
      if(target.document?.options.navigation){target.document.options.navigation.restore(state.position);return true;}
      return false;
    }
  },'git');
  const unregister_compare=core.app.commands.register({id:"linux_note:compare_files",title:workspace_text("git_graph_host_file_compare_selected_file"),scope:"global",showInCommandPanel:false,callback:(left:string,right:string)=>{
    void (async()=>{
      const files=get_workspace_files();
      const read=async(target:string)=>{
        if(typeof target!=="string"||!path_api.isAbsolute(target))throw new Error(workspace_text("git_graph_host_the_comparison_target_must_be_a_file"));
        // Current document content takes precedence over memory; comparisons do not automatically save or discard unsaved content.
        if(files)return files.read_text(target);
        return (await create_text_document({fs,path_api},target).load()).text;
      };
      const [before,after]=await Promise.all([read(left),read(right)]);if(disposed)return;
      host.open_document({title:path_api.basename(left)+" ↔ "+path_api.basename(right),file:right,left:before,right:after,left_label:path_api.basename(left),right_label:path_api.basename(right)},"active",{root:files?.context_root(),key:JSON.stringify(["compare",left,right]),menu:()=>[{id:"open_file",title:workspace_text("git_graph_host_open_right_side_file"),action:()=>void files?.open_file(right)}]});
    })().catch(error=>{if(!disposed){const dialog=graph_dialog(workspace_text("git_graph_host_compare_file"));dialog.content.textContent=String(error instanceof Error?error.message:error);}});
  }});
  terminal_workspace = bind_terminal_workspace(host);
  return host;
}
export type graph_host = ReturnType<typeof create_graph_host>;
