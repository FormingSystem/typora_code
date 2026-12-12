import {workspace_text} from "./workspace_i18n";

/** The folder opening and tag transfer share the native main process entry; the editor app.openFile only handles tag navigation. */
export async function open_workspace_window(root:string,anchor="#"):Promise<unknown>{
  const runtime=window as unknown as {JSBridge?:{invoke(command:string,...args:unknown[]):Promise<unknown>}};
  if(!runtime.JSBridge?.invoke)throw new Error(workspace_text("open_dialog_the_current_host_does_not_provide_a_new_window_entry"));
  if(!anchor.startsWith("#")||/[\u0000-\u0020]/u.test(anchor))throw new Error(workspace_text("open_dialog_the_new_window_anchor_must_be_a_safe_in_page_fragment"));
  return runtime.JSBridge.invoke("app.openFile",null,{mountFolder:root,anchor});
}
