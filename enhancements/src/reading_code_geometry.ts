import {observe_content_zoom} from './workspace_content_zoom';
import {observe_workspace_theme} from './workspace_theme';
/** The layout measurement of native fences belongs to their respective CodeMirror; off-screen rendering is deferred, and merged refresh is performed when visible. */
type fence_editor = {refresh():void};
type fence_measurement = {wrapper:HTMLElement;editor:fence_editor;sizer:Element|null;visible:boolean;width:number;pending:boolean};
const structure = '.md-fences,.CodeMirror,.md-diagram-panel-preview';

/** Cursor, token and toolbar changes are private to their owners. Only structural changes need a new registry. */
export function fence_structure_changed(record: MutationRecord): boolean {
  const target = record.target;
  if (!(target instanceof Element)) return false;
  if (target === document.documentElement) return true;
  if (record.type === 'attributes') {
    if (record.attributeName === 'lang') return target.matches('.md-fences') && target.getAttribute('lang') !== record.oldValue;
    if (record.attributeName === 'hidden') return target.matches('.md-diagram-panel-preview');
    const previous = record.oldValue?.split(/\s+/u) ?? [];
    return ['md-fences','md-fences-math','CodeMirror','md-diagram-panel-preview'].some(name => target.classList.contains(name) !== previous.includes(name));
  }
  if (target.closest('.CodeMirror')) return false;
  if (target.closest('.md-diagram-panel-preview')) return true;
  for (const nodes of [record.addedNodes,record.removedNodes]) {
    for (const node of nodes) {
      if (node instanceof Element && (node.matches(structure) || node.querySelector(structure))) return true;
    }
  }
  return false;
}

export function bind_reading_code_geometry(on_height_change?:(fences:HTMLElement[])=>void) {
  const entries=new Map<HTMLElement,fence_measurement>();
  const wrappers=new Map<Element,HTMLElement>();
  const queued=new Set<HTMLElement>();let frame=0,disposed=false;
  const enqueue=(fence:HTMLElement)=>{
    const entry=entries.get(fence);if(!entry||disposed)return;entry.pending=true;
    if(!entry.visible)return;
    queued.add(fence);
    if(!frame)frame=requestAnimationFrame(()=>{
      frame=0;const batch=[...queued];queued.clear();
      for(const current of batch){const item=entries.get(current);
        if(disposed||!item?.pending||!item.visible||!current.isConnected||!item.wrapper.getBoundingClientRect().width)continue;
        if((item.wrapper as HTMLElement&{CodeMirror?:fence_editor}).CodeMirror!==item.editor)continue;
        item.pending=false;item.editor.refresh();
      }
    });
  };
  const intersection=new IntersectionObserver(records=>{
    for(const record of records){const fence=record.target as HTMLElement,entry=entries.get(fence);if(!entry)continue;
      const entered=record.isIntersecting&&!entry.visible;entry.visible=record.isIntersecting;
      if(entered && entry.pending)enqueue(fence);
    }
  });
  const resize=new ResizeObserver(records=>{
    const changed=new Set<HTMLElement>();
    for(const record of records){const fence=wrappers.get(record.target),entry=fence&&entries.get(fence);if(!entry||!fence)continue;
      // The inner sizer can grow or shrink while the collapsed viewport stays fixed.
      if(record.contentRect.height>0 || record.target===entry.sizer)changed.add(fence);
      if(record.target!==entry.wrapper)continue;
      const width=record.contentRect.width;if(width>0&&(width!==entry.width||entry.pending)){entry.width=width;enqueue(fence);}
    }
    if(changed.size&&!disposed)on_height_change?.([...changed]);
  });
  const invalidate=()=>{for(const fence of entries.keys())enqueue(fence);};
  const stop_zoom=observe_content_zoom(invalidate),stop_theme=observe_workspace_theme(invalidate);
  window.addEventListener('resize',invalidate,{passive:true});document.fonts?.addEventListener('loadingdone',invalidate);
  const remove=(fence:HTMLElement,entry:fence_measurement)=>{
    intersection.unobserve(fence);
    for(const node of [entry.wrapper,entry.sizer])if(node){resize.unobserve(node);wrappers.delete(node);}
    entries.delete(fence);queued.delete(fence);
  };
  return {
    reconcile(fences:Iterable<HTMLElement>){
      if(disposed)return;const current=new Set(fences);
      for(const [fence,entry]of entries)if(!current.has(fence)||!fence.isConnected)remove(fence,entry);
      for(const fence of current){
        const wrapper=fence.querySelector<HTMLElement>('.CodeMirror');
        const editor=(wrapper as (HTMLElement&{CodeMirror?:fence_editor})|null)?.CodeMirror;
        const previous=entries.get(fence);
        if(previous?.wrapper===wrapper&&previous.editor===editor)continue;
        if(previous)remove(fence,previous);
        if(!wrapper||!editor?.refresh)continue;
        const sizer=wrapper.querySelector('.CodeMirror-sizer');
        entries.set(fence,{wrapper,editor,sizer,visible:false,width:0,pending:true});intersection.observe(fence);
        for(const node of [wrapper,sizer])if(node){wrappers.set(node,fence);resize.observe(node);}
      }
    },
    refresh:enqueue,
    dispose(){if(disposed)return;disposed=true;stop_zoom();stop_theme();cancelAnimationFrame(frame);frame=0;intersection.disconnect();resize.disconnect();queued.clear();entries.clear();wrappers.clear();window.removeEventListener('resize',invalidate);document.fonts?.removeEventListener('loadingdone',invalidate);}
  };
}
