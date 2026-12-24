import {bind_reading_font_zoom} from './reading_font_zoom';
import {bind_native_source_font_zoom} from './native_source_font_zoom';
import {stop_native_reading_scroll} from "./reading_native_scroll";
import {acquire_reading_blocks,reading_block_at,reading_block_revision} from "./reading_blocks";
/** Living documents use character anchors; they are not written to disk and do not hold closed documents. */
type fence_anchor={node:HTMLElement;revision:object};
type text_anchor={node:Text;offset:number;top:number;fence?:fence_anchor};
const active_bindings=new WeakMap<HTMLElement,ReturnType<typeof bind_reading_reflow>>();
function character_rect(node:Text,offset:number){
  const range=document.createRange();range.setStart(node,Math.min(offset,node.length));range.setEnd(node,Math.min(offset+1,node.length));return range.getBoundingClientRect();
}
export function capture_reflow_anchor(scroller:HTMLElement,root:HTMLElement,retained_fence?:fence_anchor):text_anchor|undefined {
  if(!root.isConnected||!scroller.clientHeight||!root.getClientRects().length)return;
  const viewport=scroller.getBoundingClientRect(),target=viewport.top+viewport.height/3;
  // First prune the off-screen subtrees to avoid large documents traversing all characters every time they scroll.
  const find=(element:Element):text_anchor|undefined=>{
    const rect=element.getBoundingClientRect();if(rect.bottom<=target||rect.top>=viewport.bottom||!rect.width||!rect.height)return;
    for(const child of element.childNodes){
      if(child instanceof Element){if(child.matches('script,style,button,[aria-hidden="true"]'))continue;const anchor=find(child);if(anchor)return anchor;}
      else if(child instanceof Text&&child.textContent?.trim()){
        const range=document.createRange();range.selectNodeContents(child);const box=range.getBoundingClientRect();if(box.bottom<=target||box.top>=viewport.bottom)continue;
        let low=0,high=child.length-1;
        while(low<high){const mid=(low+high)>>>1;if(character_rect(child,mid).bottom<=target)low=mid+1;else high=mid;}
        const point=character_rect(child,low);if(point.height)return {node:child,offset:low,top:point.top-viewport.top};
      }
    }
  };
  // CodeMirror replaces the highlighted text on every width change. The outer
  // fence can survive those replacements, but never reuse its old rectangle.
  if(retained_fence?.node.parentElement===root&&retained_fence.revision===reading_block_revision(root)){
    const rect=retained_fence.node.getBoundingClientRect();
    if(rect.top<=target&&target<rect.bottom){
      const anchor=find(retained_fence.node);
      if(anchor)return {...anchor,fence:retained_fence};
    }
  }
  const block=reading_block_at(root,target);
  // GeneralMarkdown only traverses text within the target block; the originalHTML/ root text remains reverted according to its actual structure.
  if(!block)return find(root);
  for(let node:Element|null=block.node;node;node=node.nextElementSibling){
    if(node.getBoundingClientRect().top>=viewport.bottom)break;
    const anchor=find(node);
    if(anchor){
      if(block.ordered&&node===block.node&&node.matches('pre.md-fences')){
        const revision=reading_block_revision(root);
        if(revision)anchor.fence={node:block.node,revision};
      }
      return anchor;
    }
  }
}
export function restore_reflow_anchor(scroller:HTMLElement,root:HTMLElement,anchor:text_anchor|undefined){
  if(!anchor||!root.contains(anchor.node)||!root.getClientRects().length)return;
  const rect=character_rect(anchor.node,anchor.offset),viewport=scroller.getBoundingClientRect();
  if(!rect.height)return;
  // CSS zoom/DPI affects visual coordinates, scrollTop remains the container's CSS coordinate.
  // offsetHeight rounds integers; large displacements in long documents cannot be used to derive proportions.
  let ratio=1,node:HTMLElement|null=scroller;
  while(node){ratio*=Number.parseFloat(getComputedStyle(node).zoom)||1;node=node.parentElement;}
  scroller.scrollTop+=(rect.top-viewport.top-anchor.top)/ratio;
  return true;
}
export function prepare_reading_anchor(scroller:HTMLElement,root:HTMLElement,host_changed:boolean):text_anchor|undefined {
  const binding=active_bindings.get(root);
  return binding?binding.prepare(host_changed):capture_reflow_anchor(scroller,root);
}
export function change_reading_geometry(scroller:HTMLElement,root:HTMLElement,action:()=>void,retained?:text_anchor){
  const binding=active_bindings.get(root);
  if(binding){binding.change(action,retained);return;}
  stop_native_reading_scroll(scroller);
  const anchor=retained||capture_reflow_anchor(scroller,root);action();restore_reflow_anchor(scroller,root,anchor);
}
export function bind_reading_reflow(scroller:HTMLElement,root:HTMLElement){
  const blocks=acquire_reading_blocks(root);
  let disposed=false,frame=0,anchor:text_anchor|undefined;
  let geometry="", restored_scroll:number|undefined;
  let zooming=false;
  const release_zoom=()=>{zooming=false;};
  const interrupt=(event:Event)=>{
    if(event instanceof KeyboardEvent&&["Control","Shift"].includes(event.key))return;
    cancelAnimationFrame(frame);frame=0;
    release_zoom();
  };
  const prepare=(host_changed:boolean):text_anchor|undefined=>{
    // Reuse only a live character at the recorded position. During a zoom the
    // old width can still be on screen, so keep the first character until layout settles.
    cancelAnimationFrame(frame);frame=0;
    const fence=anchor?.fence;
    if(anchor&&root.contains(anchor.node)&&anchor.offset<anchor.node.length){
      if(zooming||host_changed){zooming=true;blocks.hold(release_zoom);return anchor;}
      const rect=character_rect(anchor.node,anchor.offset),view=scroller.getBoundingClientRect();
      if(!rect.height||rect.bottom<=view.top||rect.top>=view.bottom||Math.abs(rect.top-view.top-anchor.top)>=1)anchor=undefined;
    }else anchor=undefined;
    anchor??=capture_reflow_anchor(scroller,root,fence);
    zooming=!!anchor;
    if(zooming)blocks.hold(release_zoom);
    return anchor;
  };
  const lifetime=new AbortController();
  for(const type of ["pointerdown","wheel","keydown","beforeinput"])scroller.addEventListener(type,interrupt,{capture:true,passive:true,signal:lifetime.signal});
  window.addEventListener("blur",interrupt,{signal:lifetime.signal});
  const size=()=>`${scroller.clientWidth}:${scroller.clientHeight}:${root.getBoundingClientRect().width}:${getComputedStyle(root).fontSize}:${getComputedStyle(root).zoom}`;
  const capture=()=>{if(disposed)return;geometry=size();anchor=capture_reflow_anchor(scroller,root);};
  const restore=()=>{
    if(disposed)return;stop_native_reading_scroll(scroller);
    const restored=restore_reflow_anchor(scroller,root,anchor);
    // A resize retains the same character. Re-capturing would rescan the document and replace that anchor on every frame.
    geometry=size();restored_scroll=scroller.scrollTop;
    if(!restored){release_zoom();anchor=capture_reflow_anchor(scroller,root,anchor?.fence);}
    else if(zooming)blocks.hold(release_zoom);
  };
  const resize=new ResizeObserver(()=>{if(zooming||size()!==geometry)restore();});resize.observe(scroller);resize.observe(root);
  const scroll=()=>{
    if(zooming||size()!==geometry)return;
    if(restored_scroll===scroller.scrollTop){restored_scroll=undefined;return;}
    restored_scroll=undefined;anchor=capture_reflow_anchor(scroller,root);
  };
  scroller.addEventListener("scroll",scroll,{passive:true});capture();
  const binding={capture,prepare,change(action:()=>void,retained?:text_anchor){
    stop_native_reading_scroll(scroller);
    // A prepared zoom already has the pre-change anchor. Measuring after the host
    // has zoomed but before compensation forces a second full document layout.
    if(retained&&root.contains(retained.node)&&retained.offset<retained.node.length)anchor=retained;
    else {release_zoom();capture();}
    action();blocks.invalidate();
    restore();
    if(!zooming&&!frame)frame=requestAnimationFrame(()=>{frame=0;restore();});
  },dispose(){disposed=true;release_zoom();lifetime.abort();cancelAnimationFrame(frame);resize.disconnect();blocks.dispose();scroller.removeEventListener("scroll",scroll);anchor=undefined;if(active_bindings.get(root)===binding)active_bindings.delete(root);}};
  active_bindings.set(root,binding);return binding;
}

/** Native document content and non-active group's Markdown are both retained with their own scroll owners. */
export function bind_workspace_reading_reflow(){
  const readers='#write,.typ-markdown-preview',source='#typora-source .CodeMirror';
  const targets=readers+','+source,excluded='.workspace-link-preview,.workspace-lookup-preview';
  const sources=new Map<HTMLElement,{dispose():void}>();
  const initializing=new Set<HTMLElement>();
  const bindings=new Map<HTMLElement,{scroller:HTMLElement;binding:ReturnType<typeof bind_reading_reflow>;font:ReturnType<typeof bind_reading_font_zoom>}>();
  let frame=0,disposed=false;
  const release=(root:HTMLElement)=>{
    const old=bindings.get(root);if(!old)return;
    old.font.dispose();old.binding.dispose();bindings.delete(root);
  };
  const refresh=()=>{
    frame=0;if(disposed)return;
    for(const [root,binding]of sources)if(!root.isConnected||!root.matches(source)){binding.dispose();sources.delete(root);}
    initializing.clear();
    for(const root of document.querySelectorAll<HTMLElement>(source))if(!sources.has(root)){
      const binding=bind_native_source_font_zoom(root);
      if(binding)sources.set(root,binding);else initializing.add(root);
    }
    for(const root of bindings.keys())if(!root.isConnected||!root.matches(readers))release(root);
    for(const root of document.querySelectorAll<HTMLElement>(readers)){
      let scroller=root.closest(excluded)?null:root.parentElement;
      while(scroller&&scroller!==document.body&&!/auto|scroll/.test(getComputedStyle(scroller).overflowY))scroller=scroller.parentElement;
      if(bindings.get(root)?.scroller===scroller)continue;
      release(root);
      if(scroller&&scroller!==document.body)bindings.set(root,{scroller,binding:bind_reading_reflow(scroller,root),font:bind_reading_font_zoom(scroller,root)});
    }
  };
  const ownership_changed=(record:MutationRecord)=>{
    const target=record.target;
    if(!(target instanceof Element))return false;
    if(record.type==='attributes'){
      if(record.attributeName==='id')return [record.oldValue,target.id].some(id=>id==='write'||id==='typora-source');
      const previous=record.oldValue?.split(/\s+/u);
      const toggled=(name:string)=>!!previous?.includes(name)!==target.classList.contains(name);
      return toggled('typ-markdown-preview')||toggled('workspace-link-preview')||toggled('workspace-lookup-preview')
        ||(toggled('CodeMirror')&&!!target.closest('#typora-source'));
    }
    // Some hosts attach the editor instance after inserting its wrapper.
    for(const wrapper of initializing)if(wrapper.contains(target))return true;
    // A detached source editor no longer matches its ancestor selector. Check
    // the current owners on removal and the inserted subtree on attachment.
    for(const node of record.removedNodes)if(node instanceof Element){
      for(const root of initializing)if(node.contains(root))return true;
      for(const root of sources.keys())if(node.contains(root))return true;
      for(const root of bindings.keys())if(node.contains(root))return true;
    }
    for(const node of record.addedNodes){
      if(node instanceof Element&&(node.matches(targets)||(node.childElementCount&&node.querySelector(targets))))return true;
    }
    return false;
  };
  const observer=new MutationObserver(records=>{
    if(!frame&&!disposed&&records.some(ownership_changed))frame=requestAnimationFrame(refresh);
  });
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','id'],attributeOldValue:true});
  refresh();
  return {dispose(){
    disposed=true;observer.disconnect();cancelAnimationFrame(frame);
    for(const root of bindings.keys())release(root);
    for(const binding of sources.values())binding.dispose();
    sources.clear();initializing.clear();
  }};
}
