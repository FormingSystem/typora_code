import {observe_content_zoom} from './workspace_content_zoom';
import {observe_workspace_theme} from './workspace_theme';
/** The layout measurement of native fences belongs to their respective CodeMirror; off-screen rendering is deferred, and merged refresh is performed when visible. */
type fence_editor = {refresh():void; getOption?(name:string):unknown; setOption?(name:string,value:number):void};
type html_exporter = {exportToHTML(...args:unknown[]):Promise<string>};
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

export function bind_reading_code_geometry(on_height_change?:(fences:HTMLElement[])=>void, buffer_lines?:number) {
  const entries=new Map<HTMLElement,fence_measurement>();
  const wrappers=new Map<Element,HTMLElement>();
  // A collapsed scroller has a real viewport. CodeMirror still owns the whole
  // document, selections and undo stack, including lines outside the DOM.
  const limited=new WeakMap<fence_editor,number|undefined>();
  const work_budget=6;
  let printing=false, snapshots=0;
  const exporter=(window as unknown as {File?:{editor?:{export?:html_exporter}}}).File?.editor?.export;
  const export_html=exporter?.exportToHTML;
  const sync_lines=(editor:fence_editor,collapsed:boolean)=>{
    if(!export_html || !editor.setOption || !editor.getOption || !buffer_lines || !Number.isFinite(buffer_lines))return;
    const margin=editor.getOption('viewportMargin');
    const limit=collapsed && !printing && !snapshots;
    if(limited.has(editor)){
      if(limit && margin===buffer_lines)return;
      const previous=limited.get(editor);
      limited.delete(editor);
      if(previous!==undefined && editor.getOption('workTime')===work_budget)editor.setOption('workTime',previous);
      if(margin===buffer_lines)editor.setOption('viewportMargin',Infinity);
    }
    if(limit){
      if(margin!==Infinity)return;
      const work=editor.getOption('workTime');
      const shorten=typeof work==='number' && work>work_budget;
      limited.set(editor,shorten?work:undefined);
      if(shorten)editor.setOption('workTime',work_budget);
      editor.setOption('viewportMargin',buffer_lines);
    }
  };
  const sync_fold=(fence:HTMLElement)=>{
    const item=entries.get(fence);
    if(item)sync_lines(item.editor,fence.classList.contains('is-code-collapsed'));
  };
  const sync_all=()=>{
    for(const fence of entries.keys())if(fence.isConnected)sync_fold(fence);
  };
  const set_printing=(event:Event)=>{printing=event.type==='beforeprint';sync_all();};
  // The host serializes rendered lines before HTML postprocessing, even for
  // print snapshots. Keep them mounted until the last export has settled.
  const snapshot=async function(this:html_exporter,...args:unknown[]){
    snapshots++;
    try{
      if(snapshots===1)sync_all();
      return await export_html!.apply(this,args);
    }finally{
      if(!--snapshots)sync_all();
    }
  };
  if(exporter && export_html)exporter.exportToHTML=snapshot;
  window.addEventListener('beforeprint',set_printing);
  window.addEventListener('afterprint',set_printing);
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
    if(entry.wrapper.isConnected)sync_lines(entry.editor,false);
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
        sync_fold(fence);
        for(const node of [wrapper,sizer])if(node){wrappers.set(node,fence);resize.observe(node);}
      }
    },
    sync_fold,
    refresh:enqueue,
    dispose(){
      if(disposed)return;
      disposed=true;stop_zoom();stop_theme();cancelAnimationFrame(frame);frame=0;
      intersection.disconnect();resize.disconnect();queued.clear();
      window.removeEventListener('beforeprint',set_printing);
      window.removeEventListener('afterprint',set_printing);
      if(exporter && export_html && exporter.exportToHTML===snapshot)exporter.exportToHTML=export_html;
      for(const item of entries.values())if(item.wrapper.isConnected)sync_lines(item.editor,false);
      entries.clear();wrappers.clear();window.removeEventListener('resize',invalidate);document.fonts?.removeEventListener('loadingdone',invalidate);
    }
  };
}
