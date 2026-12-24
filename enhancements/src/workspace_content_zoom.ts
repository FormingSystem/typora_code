/** Content font adjustments and their compensation baseline survive window restarts. */
export type content_zoom_role = "editor" | "terminal";
const STORAGE_KEY="typora-code:content-zoom:v1";
type zoom_source = content_zoom_role | "window" | "host";
type prepare_zoom = (role: zoom_source) => void;
const listeners = new Map<() => void, prepare_zoom|undefined>();
let startup_factor=1,window_factor=1,owners=0;
const steps:Record<content_zoom_role,number>={editor:0,terminal:0};
let reset_window:(()=>void)|undefined;
const emit=()=>{for(const listener of listeners.keys())listener();};
const persist=()=>{if(!owners)return;try{localStorage.setItem(STORAGE_KEY,JSON.stringify({schema:1,startup_factor,window_factor,...steps}));}catch(error){console.warn("Unable to save content appearance",error);}};
function prepare_content_zoom(role:zoom_source){for(const prepare of listeners.values())prepare?.(role);}
export function content_font_size(base:number,role:content_zoom_role="editor"){return Math.max(6,base+steps[role])*startup_factor/window_factor;}
export function change_content_font(role:content_zoom_role,direction:number,base=14){const next=Math.max(6,Math.min(role==="terminal"?100:1000,base+steps[role]+direction))-base;if(next!==steps[role]){prepare_content_zoom(role);steps[role]=next;persist();emit();}}
export function reset_content_font(role:content_zoom_role){if(steps[role]){prepare_content_zoom(role);steps[role]=0;persist();emit();}}
export function reset_content_appearance(){prepare_content_zoom("window");reset_window?.();startup_factor=1;steps.editor=steps.terminal=0;persist();emit();}
export function observe_content_zoom(listener:()=>void,prepare?:prepare_zoom){listeners.set(listener,prepare);return()=>{listeners.delete(listener);};}
export function bind_content_zoom(runtime:{reqnode?:(name:string)=>any;ClientCommand?:Record<string,(...args:any[])=>unknown>}){
  const read=()=>{try{const value=runtime.reqnode?.("electron")?.webFrame?.getZoomFactor();return Number.isFinite(value)&&value>0?value:1;}catch{return 1;}};
  if(!owners++){
    startup_factor=window_factor=read();steps.editor=steps.terminal=0;
    try{
      const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||"null");
      if(saved?.schema===1&&[saved.startup_factor,saved.window_factor].every(value=>Number.isFinite(value)&&value>=0.1&&value<=10)&&Number.isFinite(saved.editor)&&Math.abs(saved.editor)<=1000&&Number.isFinite(saved.terminal)&&Math.abs(saved.terminal)<=100){
        if(Math.abs(read()-saved.window_factor)>0.000001)runtime.ClientCommand?.setZoomLevel?.(Math.log(saved.window_factor)/Math.log(1.2));
        startup_factor=saved.startup_factor;window_factor=read();steps.editor=saved.editor;steps.terminal=saved.terminal;
      }
    }catch(error){console.warn("Unable to restore content appearance",error);}
    reset_window=()=>{runtime.ClientCommand?.resetZoom?.();window_factor=read();};
  }
  // Persist every actual host step. Only the layout work is shared by keys
  // arriving before the next paint, including a reversal within that frame.
  let frame=0,disposed=false,changed=false;
  let settle_frame=0;
  const previous_factors=new Set<number>();
  const end_sequence=()=>{
    cancelAnimationFrame(settle_frame);settle_frame=0;
    previous_factors.clear();
  };
  const update=(command=false)=>{
    const value=read();
    if(!command&&previous_factors.has(value))return;
    if(value===window_factor)return;
    // An external host change has no shortcut callback. Preserve the reader's
    // prior position before publishing the new split width.
    if(!command&&!changed)prepare_content_zoom("host");
    window_factor=value;persist();changed=true;
  };
  const flush=()=>{
    cancelAnimationFrame(frame);frame=0;
    update();
    if(!changed)return;
    changed=false;
    document.dispatchEvent(new Event("typora-code:window-zoom"));
    emit();
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(flush);};
  // Window shortcuts stop at window capture. Flush before unrelated document
  // input so the old reading position cannot override a new scroll or edit.
  const before_input=(event:Event)=>{
    if(event instanceof KeyboardEvent&&["Control","Shift"].includes(event.key))return;
    end_sequence();
    if(changed)flush();
  };
  const lifetime=new AbortController();
  for(const type of ["pointerdown","wheel","keydown","beforeinput"])document.addEventListener(type,before_input,{capture:true,passive:true,signal:lifetime.signal});
  window.addEventListener("blur",before_input,{signal:lifetime.signal});
  const sync=()=>{if(!disposed){update(true);schedule();}};
  const run=(command:"zoomIn"|"zoomOut"|"resetZoom")=>{
    const host=runtime.ClientCommand;
    if(disposed||!host?.[command])return;
    if(!changed)prepare_content_zoom("window");
    const before=read();
    // Electron can echo an earlier step between two key presses. Only correct
    // a known echo during this burst, using the last confirmed host factor.
    if(command!=="resetZoom"&&host.setZoomLevel&&before!==window_factor&&previous_factors.has(before)){
      const level=Math.log(window_factor)/Math.log(1.2);
      host.setZoomLevel(level+(command==="zoomIn"?1:-1));
    }else host[command]();
    previous_factors.add(before);
    sync();
    cancelAnimationFrame(settle_frame);
    settle_frame=requestAnimationFrame(()=>{
      settle_frame=requestAnimationFrame(()=>{end_sequence();flush();});
    });
  };
  window.addEventListener("resize",schedule);window.addEventListener("focus",schedule);
  const observer=new MutationObserver(schedule),hint=document.querySelector("#zoom-hint-current");
  if(hint)observer.observe(hint,{childList:true,subtree:true,characterData:true});
  return {
    sync,
    run,
    dispose(){
      if(disposed)return;
      disposed=true;end_sequence();lifetime.abort();cancelAnimationFrame(frame);observer.disconnect();
      window.removeEventListener("resize",schedule);window.removeEventListener("focus",schedule);
      if(!--owners){reset_window=undefined;startup_factor=window_factor=1;steps.editor=steps.terminal=0;emit();}
    }
  };
}
