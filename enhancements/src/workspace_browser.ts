import {bind_workspace_go_line} from './workspace_go_line';
import {workspace_text} from "./workspace_i18n";
import {bind_workspace_split_markdown} from './workspace_split_markdown';
import {bind_native_image_links} from './reading_native_image_links';
import {bind_workspace_onboarding} from './workspace_onboarding';
import {bind_native_vscode_menu,vscode_resource_entry} from "./workspace_open_vscode";
import {workspace_context_switching} from "./workspace_context";
import {bind_workspace_colors} from './workspace_colors';
import {is_composing_key} from "./workspace_keyboard";
import {bind_workspace_zoom_status} from "./workspace_zoom_status";
import {bind_workspace_breadcrumbs} from "./workspace_breadcrumbs";
import {bind_workspace_editor_actions} from "./workspace_editor_actions";
import {bind_workspace_file_header} from "./workspace_file_header";
import {read_workspace_sidebar_state} from "./workspace_view_state";
import {bind_workspace_native_toolbar} from "./workspace_native_toolbar";
import {bind_workspace_preferences} from "./workspace_preferences";
import { create_workspace_quick_open, get_workspace_quick_open } from "./workspace_quick_open";
import { bind_workspace_tab_controls } from "./workspace_tab_controls";
import { bind_workspace_detached_window } from "./workspace_detached_window";
import {bind_workspace_file_tab_icons} from "./workspace_file_icons";
import { create_workspace_lifetime } from "./workspace_lifetime";
import type { graph_core } from "./git_graph_host";
import { bind_workspace_files } from "./workspace_files";
import { bind_workspace_explorer, type workspace_explorer_core } from "./workspace_explorer";
import { bind_workspace_search } from "./workspace_search";
import { install_workspace_activity } from "./workspace_activity";
import { install_workspace_outline } from "./workspace_outline";
import { install_workspace_footer } from "./workspace_footer";
import { install_workspace_titlebar } from "./workspace_titlebar";
import { install_workspace_sidebar_sash } from "./workspace_sidebar_sash";
import {bind_workspace_file_commands} from "./workspace_file_commands";
import {bind_workspace_save_service} from "./workspace_save_service";
import {bind_workspace_explorer_sections} from "./workspace_explorer_sections";
import {bind_workspace_remote_ssh} from "./workspace_remote_ssh";
import {bind_workspace_settings_sections} from './workspace_settings_sections';
import {bind_workspace_settings_view} from './workspace_settings_view';
import {bind_workspace_reading_reflow} from './reading_reflow';
import {bind_workspace_link_dock} from './workspace_link_dock';
import {bind_remote_workspace_media} from './remote_workspace_media';
import {window_transfer_token} from './workspace_window_intent';

export function bind_workspace_browser() {
  const core=(window as unknown as Record<symbol,graph_core>)[Symbol.for("typora-code:workspace")];if(!core?.app)return;
  const lifetime=create_workspace_lifetime();
  try {
  lifetime.own(bind_workspace_colors());
  lifetime.own(bind_workspace_file_tab_icons(core));
  const files=lifetime.own(bind_workspace_files(core));
  lifetime.own(bind_native_image_links(core.app.workspace,files));
  lifetime.own(bind_workspace_split_markdown(files));
  lifetime.own(bind_native_vscode_menu(files));
  lifetime.own(bind_remote_workspace_media());
  lifetime.own(bind_workspace_link_dock(core,files));
  lifetime.own(bind_workspace_reading_reflow());
  lifetime.own(bind_workspace_settings_sections(files));
  lifetime.own(bind_workspace_settings_view(core));
  lifetime.own(create_workspace_quick_open(files));
  lifetime.own(bind_workspace_go_line(files));
  lifetime.own(bind_workspace_tab_controls(core,files));
  lifetime.own(bind_workspace_native_toolbar(files,window as any));
  lifetime.own(install_workspace_titlebar(files,()=>get_workspace_quick_open()?.open(),()=>get_workspace_quick_open()?.open_center()));
  lifetime.own(bind_workspace_preferences(core));
  const file_commands=lifetime.own(bind_workspace_file_commands(files,()=>context_changed(true)));
  const open_folder=file_commands.open_folder;
  const explorer=bind_workspace_explorer(core as unknown as workspace_explorer_core,{fs:files.fs,open_file:files.open_file,context_root:files.context_root,active_file:files.current_file,open_folder,copy:files.copy,rename:files.rename_file,file_history:files.file_history,replay_file_history:files.replay_file_history,transfer:files.transfer_entries,create:files.create_entry,file_clipboard:files.file_clipboard,trash:files.trash_entries,prepare_permanent_delete:files.prepare_permanent_delete,file_operations:files.file_operations,confirm_delete:()=>!(window as unknown as {File?:{option?:{noWarnigForDeleteFile?:boolean}}}).File?.option?.noWarnigForDeleteFile,
    reveal_system:path=>(window as unknown as {reqnode(name:string):any}).reqnode("electron").shell.showItemInFolder(path),
    find_in_folder:path=>search.find_in_folder(path),
    terminal:cwd=>window.dispatchEvent(new CustomEvent("linux-note-open-terminal",{detail:{cwd}})),
    compare:async(left,right)=>core.app.commands.run("linux_note:compare_files",[left,right]),
    extra_menu:(path,is_directory)=>[
      vscode_resource_entry(path),
      {title:workspace_text("browser_git_view_repository_commit_graph"),action:()=>window.dispatchEvent(new CustomEvent("linux-note-open-git",{detail:{path}}))},
      {title:workspace_text("browser_open_terminal_in_repository_root_directory"),action:()=>window.dispatchEvent(new CustomEvent("linux-note-open-terminal",{detail:{path}}))},
      {title:workspace_text("terminal_workspace_open_repository_terminal_as_administrator_uac"),disabled:(window as unknown as {reqnode(name:string):any}).reqnode("process").platform!=="win32",action:()=>window.dispatchEvent(new CustomEvent("linux-note-open-terminal",{detail:{path,admin:true}}))}
    ]});
  lifetime.own(explorer);
  const outline_binding=lifetime.own(install_workspace_outline({context_root:files.context_root,document_active:()=>Boolean(core.app.workspace.activeLeaf)&&core.app.workspace.activeLeaf?.view?.isEditor?.()!==false&&!String(core.app.workspace.activeLeaf?.state.path||"").startsWith("typ://"),outline:(window as unknown as {File?:{editor?:{library?:{outline?:any}}}}).File?.editor?.library?.outline}));
  lifetime.own(bind_workspace_breadcrumbs(core,files,outline_binding));
  lifetime.add(core.app.commands.register({id:"linux_note:source_outline_settings",title:workspace_text("browser_code_outline_parse_environment_settings"),scope:"global",callback:()=>outline_binding?.configure()}));
  lifetime.add(core.app.workspace.on("active-leaf:change",()=>outline_binding?.refresh()));
  const reveal_outline=()=>{
    const sidebar=core.app.workspace.sidebar as unknown as {panels:{ribbonButton?:{id:string};constructor:Function}[];activePanel?:unknown;switch(type:Function):void;show():void};
    const panel=sidebar.panels.find(item=>item.ribbonButton?.id==="core.outline");
    if(!panel)return;
    if(sidebar.activePanel!==panel)sidebar.switch(panel.constructor);
    sidebar.show();outline_binding?.refresh();
  };
  lifetime.add(core.app.commands.register({id:"linux_note:outline",title:workspace_text("browser_view_focus_outline"),scope:"global",callback:reveal_outline}));

  const search=lifetime.own(bind_workspace_search(core,files));
  lifetime.own(bind_workspace_remote_ssh(core,files,file_commands.set_folder));
  let known_context=files.context_root();
  const context_changed=(force=false)=>{
    if(lifetime.disposed||workspace_context_switching())return;
    const current=files.context_root();if(!force&&current===known_context)return;known_context=current;
    if(!force){window.dispatchEvent(new CustomEvent("linux-note-workspace-context-changed",{detail:{preserve_navigation:true}}));return;}
    void explorer.refresh().catch(error=>console.error("Typora Code folder refresh:",error));
    search.refresh_context();outline_binding?.refresh();
  };
  lifetime.add(core.app.vault?.on("mounted",()=>context_changed()));
  lifetime.listen(window,"linux-note-workspace-context-changed",()=>context_changed(true));
  const focus_explorer=()=>{explorer.show();requestAnimationFrame(()=>explorer.container.querySelector<HTMLElement>(".workspace-explorer-tree")?.focus({preventScroll:true}));};
  lifetime.add(core.app.commands.register({id:"linux_note:file_explorer",title:workspace_text("browser_view_explorer"),scope:"global",callback:focus_explorer}));
  let reveal_epoch=0;
  lifetime.add(core.app.commands.register({id:"linux_note:reveal_in_explorer",title:workspace_text("browser_view_locate_in_explorer"),scope:"global",showInCommandPanel:false,callback:(path:string,root:string)=>{
    const epoch=++reveal_epoch;
    void(async()=>{try{
      if(!files.path_api.isAbsolute(path)||!files.path_api.isAbsolute(root))throw new Error(workspace_text("browser_invalid_location_path"));
      const relative=files.path_api.relative(root,path);if(files.path_api.isAbsolute(relative)||relative===".."||relative.startsWith(".."+files.path_api.sep))throw new Error(workspace_text("browser_location_path_is_not_in_the_repository"));
      await files.fs.promises.stat(path);if(lifetime.disposed||epoch!==reveal_epoch)return;
      const mounted=files.context_root(),inside=mounted?files.path_api.relative(mounted,path):"..";
      if(!mounted||files.path_api.isAbsolute(inside)||inside===".."||inside.startsWith(".."+files.path_api.sep))await file_commands.set_folder(root);
      if(lifetime.disposed||epoch!==reveal_epoch)return;
      explorer.show();await explorer.reveal(path);
    }catch(error){if(!lifetime.disposed&&epoch===reveal_epoch)new core.Notice(String(error instanceof Error?error.message:error),5000);}})();
  }}));
  const explorer_shortcut=(event:KeyboardEvent)=>{
    if(is_composing_key(event)||!(event.ctrlKey||event.metaKey)||!event.shiftKey||event.altKey||event.code!=="KeyE"||document.querySelector('[role="dialog"][aria-modal="true"]'))return;
    event.preventDefault();event.stopImmediatePropagation();focus_explorer();
  };
  lifetime.listen(window,"keydown",explorer_shortcut as EventListener,true);
  lifetime.own(install_workspace_footer());
  lifetime.own(bind_workspace_zoom_status(core.app,window as any));
  lifetime.own(install_workspace_sidebar_sash({sidebar:core.app.workspace.sidebar,save_width:width=>(window as unknown as {JSBridge:{putSetting(key:string,value:number):void}}).JSBridge.putSetting("sidebar-width",width)}));
  const sidebar=core.app.workspace.sidebar as unknown as {isShown:boolean;activePanel?:{ribbonButton?:{id:string};containerEl?:HTMLElement}};
  const ribbon=document.querySelector<HTMLElement>(".typ-ribbon");
  if(ribbon)lifetime.own(install_workspace_activity({ribbon,item_ids:["core.search","core.file-explorer","core.outline","linux_note:source_control", "typora_code:extensions","typora_code:remote_ssh"],read_state:()=>read_workspace_sidebar_state(sidebar)}));
  const detached=lifetime.own(bind_workspace_detached_window(files));
  const editor_actions=lifetime.own(bind_workspace_editor_actions(files,detached));
  lifetime.own(bind_workspace_file_header(files,editor_actions));
  const saves=lifetime.own(bind_workspace_save_service(files));
  lifetime.own(bind_workspace_explorer_sections(files,explorer,saves,editor_actions.entries));
  const initial=(window as any)._options;
  if(initial?.mountFolder&&!initial.initFilePath&&!window_transfer_token(initial.initFilePath,initial.initAnchor||''))explorer.show();
  document.documentElement.setAttribute("data-linux-note-workspace-browser","ready");
  lifetime.add(()=>document.documentElement.removeAttribute("data-linux-note-workspace-browser"));
  lifetime.own(bind_workspace_onboarding(files));
  return{files,explorer,search,dispose(){files.assert_can_dispose();lifetime.dispose();}};
  } catch(error) {lifetime.dispose();throw error;}
}
