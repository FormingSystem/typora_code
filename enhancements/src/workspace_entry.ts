import {workspace_text} from "./workspace_i18n";
import { start_typora_code } from "./workspace_startup";
import { acquire_workspace_style } from "./workspace_styles";
import entry_css from "./workspace_entry.css";
import {start_image_window} from "./reading_image_window";

const entry_key = Symbol.for("typora-code:startup");
const runtime = window as unknown as Record<symbol, Promise<void>>;
if (!runtime[entry_key]) {
  runtime[entry_key] = (async()=>{
    const core=(window as unknown as Record<symbol,{ready?:Promise<void>}>)[Symbol.for("typora-code:workspace")];
    await core?.ready;
    const token=document.documentElement.dataset.typoraCodeImageToken;
    if(token)await start_image_window(token);
    else await start_typora_code();
  })();
  void runtime[entry_key].catch((error: unknown) => {
    acquire_workspace_style("typora-code-style:workspace_entry", entry_css);
    console.error("[Typora Code startup]", error);
    document.documentElement.dataset.typoraCodeStartup = "error";
    document.documentElement.dataset.typoraCodePresentation = "error";
    const message = document.createElement("div");
    message.setAttribute("role", "alert");
    message.className = "typora-code-startup-error";
    message.textContent = workspace_text("entry_typora_code_startup_failed") + String(error instanceof Error ? error.message : error);
    document.body.append(message);
  });
}
