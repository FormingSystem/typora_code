import {workspace_text} from "./workspace_i18n";
import {workspace_element as el,workspace_button} from "./workspace_widgets";
import {register_workspace_dismissal,type workspace_dismiss_layer} from "./workspace_focus";
import {acquire_workspace_style} from "./workspace_styles";
import {acquire_workspace_interaction} from "./workspace_interaction";
import {reading_viewport_bounds} from "./reading_viewport";
import {git_icon,type git_icon_name} from "./git_icons";
import css from "./reading_media_entry.css";

type entry_options={bounds?:()=>DOMRectReadOnly|undefined;source:HTMLElement|SVGSVGElement;host:Element;label:string;caption?:string;button_class:string;open:()=>void;icon?:git_icon_name;compact?:boolean;controls?:HTMLElement[];controls_label?:string;refresh_controls?:()=>void;cancel_controls?:()=>boolean};
type entry_anchor={left:number;top:number};
type entry_state={options:entry_options;toolbar:HTMLElement;enabled:boolean;events:AbortController;anchor?:entry_anchor;panel?:HTMLElement;close_controls?:()=>void};
export type reading_media_entry={button:HTMLButtonElement;source:Element;reveal(value:boolean):void;reposition():void;set_enabled(value:boolean):void;collapse():void;dispose():void};
const parent_element=(node:Element):Element|null=>node.parentElement||(node.getRootNode() instanceof ShadowRoot?(node.getRootNode() as ShadowRoot).host:null);

/** Images and charts share the hover entry outside of the document content, do not insert placeholders, and do not change the document layout. */
export function bind_reading_media_entries(root:HTMLElement|ShadowRoot=document.body){
  const layer=el("div","reading-media-entries"),style=acquire_workspace_style("typora-code-style:reading_media_entry",css),interaction=acquire_workspace_interaction(layer);
  layer.contentEditable="false";document.body.append(layer);
  const controller=new AbortController(),{signal}=controller;
  const entries=new Map<HTMLButtonElement,entry_state>();
  // Keep copy feedback and keyboard targets alive, but only measure fences in view.
  // Image controls and custom diagram bounds retain their own visibility rules.
  const active=new Map<HTMLButtonElement,entry_state>();
  const compact_buttons=new Map<Element,HTMLButtonElement>();
  let intersection:IntersectionObserver|undefined;
  let disposed=false,frame=0;
  const schedule=()=>{if(!disposed&&active.size&&!frame)frame=requestAnimationFrame(update);};
  const resize=new ResizeObserver(schedule);
  const activate_layout=(button:HTMLButtonElement,entry:entry_state)=>{
    if(active.has(button))return;
    active.set(button,entry);
    resize.observe(entry.options.source);resize.observe(entry.toolbar);schedule();
  };
  const stop_layout=(button:HTMLButtonElement,entry:entry_state)=>{
    if(!active.delete(button))return;
    resize.unobserve(entry.options.source);resize.unobserve(entry.toolbar);
  };
  const on_intersection=(records:IntersectionObserverEntry[])=>{
    if(disposed)return;
    for(const record of records){
      const button=compact_buttons.get(record.target);
      if(!button)continue;
      const entry=entries.get(button);
      if(!entry)continue;
      if(record.isIntersecting)activate_layout(button,entry);
      else if(active.has(button)){
        stop_layout(button,entry);
        if(!button.hidden)button.hidden=true;
        entry.toolbar.classList.toggle('is-offscreen',true);
      }
    }
  };
  function update(){
    frame=0;if(disposed||!active.size)return;
    const viewports=new Map<HTMLElement,ReturnType<typeof reading_viewport_bounds>>();
    const copy_updates:Array<()=>void>=[];
    for(const [button,entry]of active){
      entry.options.refresh_controls?.();
      const {source,bounds}=entry.options,rect=bounds?(bounds()??new DOMRectReadOnly()):source.getBoundingClientRect(),width=rect.width;
      const enabled=entry.enabled&&source.isConnected&&width>=(entry.options.controls?1:48)&&rect.height>0;
      if(!entry.options.compact)button.classList.toggle("is-small",!!entry.options.controls||width<160);
      let left=0,right=innerWidth,top=0,bottom=innerHeight,shown=enabled;
      for(let node:Element|null=source;shown&&node;node=parent_element(node)){
        const computed=getComputedStyle(node);
        if(computed.display==="none"||computed.visibility!=="visible"||Number(computed.opacity)===0||node.hasAttribute("hidden")||node.hasAttribute("inert")){shown=false;break;}
        if(node!==source&&node!==document.body&&node!==document.documentElement){
          const bounds=node.getBoundingClientRect();
          if(/auto|scroll|hidden|clip/.test(computed.overflowX)){left=Math.max(left,bounds.left+node.clientLeft);right=Math.min(right,bounds.left+node.clientLeft+node.clientWidth);}
          if(/auto|scroll|hidden|clip/.test(computed.overflowY)){
            const clip_top=bounds.top+node.clientTop,clip_bottom=clip_top+node.clientHeight;
            // Reading scroll container constrains the entire entry; the media's own clipping shell only constrains whether the source is visible.
            // Outer floating layer can cross over the unrolled clipping shell, without relying on adding empty lines to the chart to accommodate the button.
            if(/auto|scroll/.test(computed.overflowY)||node===root||node.scrollTop!==0){top=Math.max(top,clip_top);bottom=Math.min(bottom,clip_bottom);}
            else shown=rect.top>=clip_top&&rect.top<clip_bottom;
          }
        }
        if(node instanceof HTMLElement&&node.tagName==="CONTENT"){
          let viewport=viewports.get(node);
          if(!viewport){viewport=reading_viewport_bounds(node);viewports.set(node,viewport);}
          left=Math.max(left,viewport.left);right=Math.min(right,viewport.right);top=Math.max(top,viewport.top);bottom=Math.min(bottom,viewport.bottom);
        }
      }
      const x=Math.max(left,rect.left),end=Math.min(right,rect.right);
      const controls=entry.options.controls;
      const preferred=controls?56:button.offsetWidth+16;
      const entry_width=Math.min(Math.max(0,controls?right-left:end-x),preferred);
      if(!entry.options.compact)entry.toolbar.style.width=`${entry_width}px`;
      const height=entry.toolbar.offsetHeight;
      const entry_top=entry.anchor?Math.max(top,Math.min(entry.anchor.top,bottom-height)):entry.options.compact?rect.top+4:Math.max(controls?top:-Infinity,rect.top-height);
      const entry_left=entry.anchor?Math.max(left,Math.min(entry.anchor.left,right-entry_width)):Math.max(left,end-entry_width);
      // Image controls stay reachable at the viewport edge while their source remains visible.
      shown=shown&&rect.bottom>top&&rect.top<bottom&&entry_top>=top&&entry_top+height<=bottom&&end-x>=(controls?1:48);
      const place=()=>{
        const hidden=!shown;
        if(button.hidden!==hidden)button.hidden=hidden;
        entry.toolbar.classList.toggle('is-offscreen',hidden);
        if(!shown){entry.anchor=undefined;entry.close_controls?.();}
        // Keep the hit bridge confined to the button.
        const style=entry.toolbar.style;
        if(style.left!==`${entry_left}px`)style.left=`${entry_left}px`;
        if(style.top!==`${entry_top}px`)style.top=`${entry_top}px`;
      };
      if(entry.options.compact){
        // The compact toolbar has fixed height. Read all visible geometry before moving it.
        copy_updates.push(()=>{
          button.classList.toggle('is-small',width<160);
          if(entry.toolbar.style.width!==`${entry_width}px`)entry.toolbar.style.width=`${entry_width}px`;
          place();
        });
        continue;
      }
      place();
      if(entry.panel&&!entry.panel.hidden){
        const panel=entry.panel;
        panel.style.width=`${Math.min(340,right-left)}px`;
        panel.style.maxHeight=`${Math.max(0,bottom-top-height)}px`;
        const panel_height=panel.offsetHeight,panel_width=panel.offsetWidth;
        panel.style.left=`${Math.max(left,Math.min(entry_left+entry_width-panel_width,right-panel_width))-entry_left}px`;
        panel.style.top=`${entry_top+height+panel_height<=bottom?height:Math.max(top-entry_top,-panel_height)}px`;
      }
    }
    for(const apply of copy_updates)apply();
  }
  const observer=new MutationObserver(changes=>{
    if(active.size&&changes.some(change=>!(change.target instanceof Element&&change.target.closest(".reading-media-entries,.reading-media-viewer"))))schedule();
  });
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:["class","style","hidden"]});
  if(root.getRootNode() instanceof ShadowRoot)observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:["class","style","hidden"]});
  const interacting=(entry:entry_state)=>entry.toolbar.matches(':hover')||entry.toolbar.contains(document.activeElement);
  // Shrinking images can clamp the document scroll offset; keep an active control anchored through that layout change.
  const scroll=(event:Event)=>{for(const entry of active.values()){if(entry.anchor&&!interacting(entry)&&event.target instanceof Node&&event.target.contains(entry.options.source))entry.anchor=undefined;}schedule();};
  const release_scroll=()=>{for(const entry of active.values())entry.anchor=undefined;schedule();};
  document.addEventListener('wheel',release_scroll,{capture:true,passive:true,signal});
  document.addEventListener("scroll",scroll,{capture:true,passive:true,signal});
  if(root!==document.body)root.addEventListener("scroll",scroll,{capture:true,passive:true,signal});
  window.addEventListener("resize",schedule,{passive:true,signal});
  // Capture entry only manages its own button, avoids the host's first click rebuilding the document; image single click does not go here.
  const activate=(event:Event)=>{
    const control=event.composedPath().find(node=>node instanceof HTMLElement&&node.closest('.reading-media-extra')) as HTMLElement|undefined;
    if(control&&layer.contains(control))return;
    const button=event.composedPath().find(node=>node instanceof HTMLButtonElement&&entries.has(node)) as HTMLButtonElement|undefined;
    if(!button||button.hidden)return;const entry=entries.get(button)!;
    if(event instanceof KeyboardEvent){
      if(event.key!=="Enter"&&event.key!==" ")return;
      event.preventDefault();event.stopPropagation();
      if(!event.repeat&&((event.key==="Enter"&&event.type==="keydown")||(event.key===" "&&event.type==="keyup"))){entry.close_controls?.();entry.options.open();}return;
    }
    event.stopPropagation();if(event.type==="mousedown"||event.type==="click")event.preventDefault();
    if(event.type==="click"){entry.close_controls?.();entry.options.open();}
  };
  for(const name of ["pointerdown","pointerup","mousedown","mouseup","click","dblclick","keydown","keypress","keyup"])document.addEventListener(name,activate,{capture:true,signal});
  return {
    add(options:entry_options):reading_media_entry{
      const toolbar=el("div","reading-media-entry"+(options.compact?" is-compact":"")),button=el("button",`reading-media-open ${options.button_class}`);
      button.type="button";button.hidden=true;button.title=options.label;button.setAttribute("aria-label",options.label);button.append(git_icon(options.icon||"screen-full"));if(!options.compact)button.append(el("span","",options.caption??workspace_text("reading_media_entry_view_in_full_screen")));toolbar.append(button);layer.append(toolbar);
      const entry_events=new AbortController();
      const state:entry_state={options,toolbar,enabled:true,events:entry_events};
      if(options.controls){
        toolbar.classList.add('has-controls');
        const panel=el('div','reading-image-panel reading-media-extra');panel.hidden=true;panel.setAttribute('role','group');panel.setAttribute('aria-label',options.controls_label||workspace_text('image_layout_menu'));
        panel.append(...options.controls);state.panel=panel;
        let dismissal:workspace_dismiss_layer|undefined;
        const close=()=>{if(panel.hidden)return;options.cancel_controls?.();dismissal?.dispose();dismissal=undefined;panel.hidden=true;more.setAttribute('aria-expanded','false');toolbar.classList.remove('is-expanded');schedule();};
        const more=workspace_button(options.controls_label||workspace_text('image_layout_menu'),()=>{
          if(!panel.hidden){close();return;}
          panel.hidden=false;more.setAttribute('aria-expanded','true');toolbar.classList.add('is-expanded');
          dismissal=register_workspace_dismissal(()=>[toolbar],reason=>{if(reason==='escape'&&options.cancel_controls?.())return;close();if(reason==='escape')more.focus({preventScroll:true});},{window_blur:true});
          // Keep keyboard access local without moving the native document selection.
          more.focus({preventScroll:true});schedule();
        },'reading-media-open reading-image-more reading-media-extra');
        more.replaceChildren(git_icon('more'));more.setAttribute('aria-expanded','false');
        state.close_controls=close;toolbar.prepend(more);toolbar.append(panel);
        const pin=()=>{if(state.anchor||button.hidden)return;const rect=toolbar.getBoundingClientRect();state.anchor={left:rect.left,top:rect.top};};
        const release=()=>{if(!toolbar.matches(':hover')&&!toolbar.contains(document.activeElement)){state.anchor=undefined;schedule();}};
        toolbar.addEventListener('pointerenter',pin,{signal:entry_events.signal});
        toolbar.addEventListener('focusin',pin,{signal:entry_events.signal});
        toolbar.addEventListener('pointerdown',pin,{capture:true,signal:entry_events.signal});
        toolbar.addEventListener('keydown',pin,{capture:true,signal:entry_events.signal});
        toolbar.addEventListener('pointerleave',release,{signal:entry_events.signal});
        toolbar.addEventListener('focusout',event=>{if(!(event.relatedTarget instanceof Node&&toolbar.contains(event.relatedTarget))&&!toolbar.matches(':hover')){state.anchor=undefined;schedule();}},{signal:entry_events.signal});
      }
      if(options.controls)for(const name of ['pointerdown','pointerup','mousedown','mouseup','click','dblclick','keydown','keyup'])toolbar.addEventListener(name,event=>{event.stopPropagation();if(name==='mousedown'&&(event.target as Element).closest('button'))event.preventDefault();},{signal:entry_events.signal});
      const reveal=(event:PointerEvent)=>{const target=event.relatedTarget;const inside=target instanceof Node&&(options.host.contains(target)||toolbar.contains(target));if(event.type==='pointerenter'||!inside)toolbar.classList.toggle('is-revealed',event.type==='pointerenter');};
      for(const node of options.bounds?[toolbar]:[options.host,toolbar])for(const name of ['pointerenter','pointerleave'])node.addEventListener(name,reveal as EventListener,{signal:entry_events.signal});
      if(!options.bounds&&options.host.matches(':hover'))toolbar.classList.add('is-revealed');
      entries.set(button,state);
      if(options.compact){
        toolbar.classList.add('is-offscreen');
        compact_buttons.set(options.source,button);
        intersection??=new IntersectionObserver(on_intersection);
        intersection.observe(options.source);
      }else activate_layout(button,state);
      let removed=false;
      return {button,source:options.source,reveal(value){toolbar.classList.toggle('is-revealed',value);},reposition:schedule,collapse(){state.close_controls?.();},set_enabled(value){if(state.enabled!==value){state.enabled=value;schedule();}},dispose(){
        if(removed)return;removed=true;state.close_controls?.();entry_events.abort();
        if(options.compact){intersection?.unobserve(options.source);compact_buttons.delete(options.source);}
        entries.delete(button);stop_layout(button,state);toolbar.remove();
      }};
    },
    dispose(){if(disposed)return;disposed=true;controller.abort();cancelAnimationFrame(frame);observer.disconnect();intersection?.disconnect();resize.disconnect();for(const entry of entries.values()){entry.close_controls?.();entry.events.abort();}entries.clear();active.clear();compact_buttons.clear();layer.remove();interaction.remove();style.remove();}
  };
}
