import {workspace_text} from "./workspace_i18n";
import {bind_reading_image_layout} from "./reading_image_layout";
import {bind_reading_image_selection} from "./reading_image_selection";
import {create_reading_image_controls} from "./reading_image_controls";
import {reading_image_container} from "./reading_image_dimensions";
import {open_reading_media} from "./reading_media_viewer";
import {can_open_image_window,try_open_image_window} from "./reading_image_window";
import {bind_reading_media_entries,type reading_media_entry} from "./reading_media_entry";
import type * as native_links from "./reading_native_image_links";

type linked_images_port=Pick<typeof native_links,"native_link_images"|"native_link_image"|"observe_native_link_images">;
type image_entry={
  image:HTMLImageElement;
  control:reading_media_entry;
  extras:ReturnType<typeof create_reading_image_controls>;
  url:string;
};
const selected_url=(image:HTMLImageElement)=>image.currentSrc||image.src;
const image_url=(image:HTMLImageElement)=>image.complete&&image.naturalWidth&&image.naturalHeight?selected_url(image):"";

function image_resource(url:string){
  // Typora appends a cache timestamp when it refreshes local images on window activation.
  return /^(?:file|wkfile):/i.test(url)?url.replace(/\?lastModify=\d+$/,""):url;
}

/** A native embed owns its DOM box. A displayed link owns the decoded image and supplies its painted box. */
export function bind_reading_images(root:HTMLElement,selector="img",links?:linked_images_port){
  const layout=bind_reading_image_layout(root,selector);
  const selection=bind_reading_image_selection(root,selector);
  const controls=bind_reading_media_entries(root),entries=new Map<HTMLElement,image_entry>();
  const blocks=new Map<HTMLElement,HTMLAnchorElement[]>();
  const controller=new AbortController(),{signal}=controller;
  let disposed=false,frame=0,write:HTMLElement|null=null,hovered:image_entry|undefined;
  let session:{source:HTMLElement;resource:string;close:(restore?:boolean)=>void}|undefined;
  const close_session=()=>{session?.close(false);session=undefined;};
  const schedule=()=>{if(!disposed&&!frame)frame=requestAnimationFrame(update);};
  const linked=(anchor:HTMLAnchorElement)=>write&&links?links.native_link_image(write,anchor):undefined;

  function open(source:HTMLElement,from_image=false){
    const entry=entries.get(source);
    if(!entry)return;
    const {image,control}=entry,url=image_url(image);
    if(!url)return;
    control.collapse();close_session();
    const label=source instanceof HTMLAnchorElement?source.textContent?.trim():image.alt;
    if(try_open_image_window(image,label||""))return;
    const copy=new Image();
    copy.alt=source instanceof HTMLAnchorElement?source.textContent?.trim()||"":image.alt;
    copy.draggable=false;
    const close=open_reading_media({content:copy,source,width:image.naturalWidth,height:image.naturalHeight,label:copy.alt||workspace_text("reading_image_viewer_view_image_in_full_screen"),origin:from_image?undefined:control.button,initial_fit:true});
    session={source,resource:image_resource(url),close};copy.src=url;
  }
  function remove(source:HTMLElement,entry:image_entry){
    if(hovered===entry)hovered=undefined;
    entry.extras.dispose();entry.control.dispose();entries.delete(source);
  }
  function attach(source:HTMLElement,image:HTMLImageElement){
    const projection=source instanceof HTMLAnchorElement?()=>linked(source):undefined;
    const alt=projection?source.textContent?.trim():image.alt;
    const extras=create_reading_image_controls(image,projection);
    const control=controls.add({
      source,host:source,bounds:projection?()=>projection()?.frame_bounds:undefined,
      label:alt?workspace_text("reading_image_viewer_view_image_in_full_screen_0c6eb1c6",{value_0:alt}):workspace_text("reading_image_viewer_view_image_in_full_screen_376a36ca"),
      caption:can_open_image_window()?workspace_text("reading_image_open_window"):undefined,
      button_class:"reading-image-open",controls:extras.controls,refresh_controls:extras.refresh,
      cancel_controls:extras.cancel,open:()=>open(source)
    });
    const entry={image,control,extras,url:image_url(image)};
    entries.set(source,entry);
    return entry;
  }
  function update(){
    frame=0;if(disposed)return;
    const images=[...root.querySelectorAll<HTMLImageElement>(selector)].filter(image=>!image.closest(".md-diagram-panel-preview,.reading-media-viewer,.CodeMirror"));
    layout.update(images);
    selection.update();
    const sources=new Map<HTMLElement,HTMLImageElement>(images.map(image=>[image,image]));
    blocks.clear();
    if(links){
      write=root.querySelector<HTMLElement>("content > #write");
      if(write)for(const {anchor,image} of links.native_link_images(write)){
        sources.set(anchor,image);
        const block=reading_image_container(anchor);
        if(block){
          const list=blocks.get(block);
          if(list)list.push(anchor);else blocks.set(block,[anchor]);
        }
      }
    }
    for(const [source,entry] of entries){
      if(sources.get(source)!==entry.image||!entry.control.button.isConnected)remove(source,entry);
    }
    for(const [source,image] of sources){
      const entry=entries.get(source)??attach(source,image);
      const url=image_url(image);
      if(entry.url!==url){entry.control.collapse();entry.url=url;}
      entry.control.set_enabled(Boolean(url));entry.extras.refresh();
      if(source instanceof HTMLAnchorElement)entry.control.reposition();
    }
    if(session){
      const image=sources.get(session.source);
      if(!image || (image.complete && !image.naturalWidth) || image_resource(selected_url(image))!==session.resource)close_session();
    }
  }
  function projected_at(event:MouseEvent){
    for(const node of event.composedPath()){
      if(!(node instanceof HTMLElement))continue;
      for(const anchor of blocks.get(node)??[]){
        const box=linked(anchor)?.frame_bounds;
        if(box&&event.clientX>=box.left&&event.clientX<box.right&&event.clientY>=box.top&&event.clientY<box.bottom)return anchor;
      }
    }
  }
  function reveal(next?:image_entry){
    if(hovered!==next)hovered?.control.reveal(false);
    hovered=next;
    if(hovered)hovered.control.reveal(true);
  }
  const stop_links=links?.observe_native_link_images(root,schedule);
  if(links){
    root.addEventListener("pointermove",event=>{
      if(hovered?.control.button.parentElement?.contains(event.target as Node))return;
      const anchor=projected_at(event);reveal(anchor?entries.get(anchor):undefined);
    },{capture:true,passive:true,signal});
    root.addEventListener("pointerleave",()=>reveal(),{signal});
  }
  const observer=new MutationObserver(changes=>{
    if(changes.some(change=>!(change.target instanceof Element&&change.target.closest(".reading-media-entries,.reading-media-viewer"))))schedule();
  });
  observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:["src","srcset","width","height","class","style","hidden"]});
  root.addEventListener("load",schedule,{capture:true,signal});root.addEventListener("error",schedule,{capture:true,signal});
  // Single clicks and modified clicks retain the native document's selection and navigation.
  root.addEventListener("dblclick",event=>{
    if(event.button!==0||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
    const source=event.composedPath().find((node):node is HTMLImageElement=>node instanceof HTMLImageElement&&entries.has(node))??projected_at(event);
    if(!source||!entries.get(source)?.url)return;
    event.preventDefault();event.stopImmediatePropagation();open(source,true);
  },{capture:true,signal});
  schedule();
  return {dispose(){
    if(disposed)return;
    disposed=true;close_session();controller.abort();stop_links?.();cancelAnimationFrame(frame);observer.disconnect();
    for(const [source,entry] of entries)remove(source,entry);
    blocks.clear();controls.dispose();layout.dispose();selection.dispose();
  }};
}
