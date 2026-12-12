import {open_reading_media} from "./reading_media_viewer";
import {open_workspace_window} from "./workspace_native_window";
import {IMAGE_WINDOW_ANCHOR_PREFIX} from "./workspace_window_intent";
import {workspace_text} from "./workspace_i18n";
import {workspace_button,workspace_element} from "./workspace_widgets";

const channel_prefix="typora-code:image-window:";
const timeout_ms=25000;
type image_payload={label:string;image:string|Blob};
type window_message={kind:"ready"|"accepted"|"cancel"}|{kind:"image";payload:image_payload};
type native_window=Window&{JSBridge?:{invoke(command:string):Promise<unknown>}};
const unavailable=()=>workspace_text("reading_image_window_unavailable");
const image_address=(url:string)=>/^(?:file:|wkfile:|typora:|https?:|data:image\/)/i.test(url);

// An object URL belongs to its creator. Transfer its encoded bytes before the source view can revoke it.
async function image_payload_for(image:HTMLImageElement,label:string):Promise<image_payload>{
  const url=image.currentSrc||image.src;
  if(!label){
    const name=/^(?:file|wkfile|https?):/i.test(url)?new URL(url).pathname.split("/").pop():"";
    try{label=decodeURIComponent(name||"");}catch{label=name||"";}
    label ||= workspace_text("reading_image_window_title");
  }
  if(url.startsWith("blob:")){
    const response=await fetch(url);
    if(!response.ok)throw Error(unavailable());
    return {image:await response.blob(),label};
  }
  if(!image_address(url))throw Error(unavailable());
  return {image:url,label};
}

export async function open_image_window(image:HTMLImageElement,label:string):Promise<void>{
  const payload=await image_payload_for(image,label);
  const token=crypto.randomUUID(),channel=new BroadcastChannel(channel_prefix+token);
  return new Promise<void>((resolve,reject)=>{
    const finish=(error?:unknown)=>{
      clearTimeout(timer);
      window.removeEventListener("pagehide",cancel);
      channel.close();
      if(error)reject(error);else resolve();
    };
    const cancel=()=>{channel.postMessage({kind:"cancel"});finish(Error(unavailable()));};
    const timer=window.setTimeout(cancel,timeout_ms);
    window.addEventListener("pagehide",cancel,{once:true});
    channel.onmessage=({data}:MessageEvent<window_message>)=>{
      if(data?.kind==="ready")channel.postMessage({kind:"image",payload});
      else if(data?.kind==="accepted")finish();
      else if(data?.kind==="cancel")finish(Error(unavailable()));
    };
    channel.onmessageerror=cancel;
    void open_workspace_window("",IMAGE_WINDOW_ANCHOR_PREFIX+token).catch(finish);
  });
}

export function can_open_image_window():boolean{
  return typeof (window as native_window).JSBridge?.invoke==="function";
}

export function try_open_image_window(image:HTMLImageElement,label:string):boolean{
  if(!can_open_image_window())return false;
  void open_image_window(image,label).catch(error=>{
    const core=(window as unknown as Record<symbol,{Notice?:new(message:string)=>unknown}>)[Symbol.for("typora-code:workspace")];
    if(core?.Notice)new core.Notice(unavailable());
    console.error(unavailable(),error);
  });
  return true;
}

export function start_image_window(token:string):Promise<void>{
  const root=document.documentElement;
  const host=window as unknown as {_options?:{initAnchor?:string};File?:{option?:{initAnchor?:string}}};
  const anchor=IMAGE_WINDOW_ANCHOR_PREFIX+token;
  for(const options of [host._options,host.File?.option]){
    if(options?.initAnchor===anchor)options.initAnchor="";
  }
  delete root.dataset.typoraCodeImageToken;
  root.dataset.typoraCodeImageWindow="loading";
  const exit=()=>{void (window as native_window).JSBridge?.invoke("window.close");};
  const status=workspace_element("section","reading-image-window-status");
  const message=workspace_element("p","",workspace_text("reading_image_window_loading"));
  status.setAttribute("role","status");
  status.append(message,workspace_button(workspace_text("reading_image_close_window"),exit));
  document.body.append(status);
  const channel=new BroadcastChannel(channel_prefix+token);
  let finish_start!:()=>void;
  const started=new Promise<void>(resolve=>{finish_start=resolve;});
  let object_url="",close_view:(()=>void)|undefined,loading=true;
  const leave=()=>{
    if(loading)channel.postMessage({kind:"cancel"});
    loading=false;
    clearTimeout(timer);channel.close();close_view?.();
    if(object_url)URL.revokeObjectURL(object_url);
    finish_start();
  };
  const cancel_key=(event:KeyboardEvent)=>{if(event.key==="Escape"&&root.dataset.typoraCodeImageWindow!=="ready"){event.preventDefault();exit();}};
  window.addEventListener("keydown",cancel_key);
  window.addEventListener("pagehide",leave,{once:true});
  function fail(){
    if(!loading)return;
    channel.postMessage({kind:"cancel"});
    loading=false;clearTimeout(timer);channel.close();
    if(object_url){URL.revokeObjectURL(object_url);object_url="";}
    root.dataset.typoraCodeImageWindow="error";
    message.textContent=unavailable();
    finish_start();
  }
  const timer=window.setTimeout(fail,timeout_ms);
  channel.onmessageerror=fail;
  channel.onmessage=async({data}:MessageEvent<window_message>)=>{
    if(data?.kind==="cancel"){fail();return;}
    if(data?.kind!=="image"||!loading)return;
    const payload=data.payload;
    channel.onmessage=({data}:MessageEvent<window_message>)=>{if(data?.kind==="cancel")fail();};
    try{
      if(typeof payload?.label!=="string")throw Error(unavailable());
      const image=new Image();
      if(payload.image instanceof Blob)object_url=URL.createObjectURL(payload.image);
      else if(typeof payload.image!=="string"||!image_address(payload.image))throw Error(unavailable());
      image.alt=payload.label;image.draggable=false;
      image.src=object_url||String(payload.image);
      await image.decode();
      if(!loading)return;
      document.title=payload.label;
      const bar=document.querySelector("#w-titlebar-left");
      if(bar)bar.append(workspace_element("span","reading-image-window-title",payload.label));
      const close=open_reading_media({content:image,width:image.naturalWidth,height:image.naturalHeight,label:payload.label,initial_fit:true},exit);
      close_view=()=>close(false);
      root.dataset.typoraCodeImageWindow="ready";
      status.remove();window.removeEventListener("keydown",cancel_key);
      channel.postMessage({kind:"accepted"});
      loading=false;clearTimeout(timer);channel.close();
      finish_start();
    }catch{fail();}
  };
  channel.postMessage({kind:"ready"});
  return started;
}
