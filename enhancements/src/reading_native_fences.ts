import {reading_viewport_bounds} from './reading_viewport';
import {workspace_context_switching} from './workspace_context';

type native_fences = {
  modeLoaded:boolean;
  queue:Record<string,unknown>;
  getCm(cid:string):unknown;
  scrollEntities:WeakMap<Element,number>;
  intersectionObserver:IntersectionObserver;
};
type native_editor = {
  fences:native_fences;
  isScrolling():boolean;
  sourceView?:{inSourceMode?:boolean};
  findElemById(cid:string):ArrayLike<Element>;
  getNode(cid:string):{get(field:string):unknown}|undefined;
};
type native_file = {
  editor?:native_editor;
  inBusyMode?:boolean;
  bundle?:{filePath?:string};
  isFileLoading?():boolean;
  _onFileSwitching?:boolean;
  _onInitParse?:boolean;
};
type pending_fence = {
  editor:native_editor;
  host:native_fences;
  path:string|undefined;
  cid:string;
  timer?:number;
  distance:number;
};

const current_file=()=>(window as unknown as {File?:native_file}).File;
const placeholder='#write .md-fences.mock-cm[mdtype="fences"][cid]:not(.md-fences-math,.visual-code-native)';
// Use the host's normal initial batch size as an upper bound, even for dense documents.
const pending_limit=8;

function visible_and_idle(fence:HTMLElement):boolean {
  const owner=fence.closest<HTMLElement>('content');
  if(!owner || fence.matches('.md-focus') || fence.contains(document.activeElement))return false;
  const selection=document.getSelection();
  if(selection?.rangeCount && selection.getRangeAt(0).intersectsNode(fence))return false;
  const box=fence.getBoundingClientRect(),bounds=reading_viewport_bounds(owner);
  return box.width>0 && box.height>0 && box.bottom>bounds.top && box.top<bounds.bottom
    && box.right>bounds.left && box.left<bounds.right && getComputedStyle(fence).visibility==='visible';
}

/** Only shorten Typora's delayed, busy-mode intersection work. The host still owns
 * creation, search hits, editing, undo and export, including all fallback paths. */
export function bind_reading_native_fences(is_diagram:(fence:HTMLElement)=>boolean) {
  const observed=new Set<HTMLElement>(),pending=new Map<HTMLElement,pending_fence>();
  let frame=0,composing=false,disposed=false;
  const cancel=()=>{
    cancelAnimationFrame(frame);frame=0;pending.clear();
  };
  const composition=(event:Event)=>{
    composing=event.type==='compositionstart';
    if(composing)cancel();
  };
  document.addEventListener('compositionstart',composition,true);
  document.addEventListener('compositionend',composition,true);

  const promote=(fence:HTMLElement,task:pending_fence)=>{
    const {editor,host,cid,timer}=task;
    const current=()=>!disposed && current_file()?.editor===editor && editor.fences===host
      && current_file()?.bundle?.filePath===task.path && fence.isConnected && fence.getAttribute('cid')===cid
      && editor.findElemById(cid)?.[0]===fence && host.scrollEntities.get(fence)===timer;
    if(!timer || !current() || host.queue[cid] || !fence.matches(placeholder) || is_diagram(fence)
      || fence.querySelector('.CodeMirror') || editor.getNode(cid)?.get('type')!=='fences' || !visible_and_idle(fence))return;
    const observer=host.intersectionObserver,cm=host.getCm(cid);
    // getCm does not release the delayed task in Typora 1.14.10/18. A synchronous
    // callback can replace the document, editor or timer, so recheck ownership.
    const wrapper=fence.querySelector<HTMLElement & {CodeMirror?:unknown}>('.CodeMirror');
    if(!cm || host.queue[cid]!==cm || wrapper?.CodeMirror!==cm || host.intersectionObserver!==observer || !current())return;
    observer.unobserve(fence);
    window.clearTimeout(timer);
    host.scrollEntities.delete(fence);
  };

  const schedule=()=>{
    if(!frame && pending.size)frame=requestAnimationFrame(run);
  };
  const run=()=>{
    frame=0;
    const file=current_file(),editor=file?.editor;
    if(!editor || !file?.inBusyMode || editor.sourceView?.inSourceMode || file._onFileSwitching || file._onInitParse
      || file.isFileLoading?.() || workspace_context_switching() || composing || disposed){cancel();return;}
    let nearest:HTMLElement|undefined;
    for(const [fence,task]of pending){
      // On exit Typora clears the timeout but leaves the old handle in its map.
      // Wait for both observers to run, then pin the handle on the first frame.
      const timer=editor.fences?.scrollEntities?.get(fence);
      task.timer??=timer;
      if(task.editor!==editor || task.host!==editor.fences || task.path!==file.bundle?.filePath
        || !Number.isSafeInteger(timer) || timer!==task.timer || !fence.isConnected){pending.delete(fence);continue;}
      if(!nearest || task.distance<pending.get(nearest)!.distance)nearest=fence;
    }
    if(nearest && !editor.isScrolling()){
      const task=pending.get(nearest)!;
      pending.delete(nearest);
      try{promote(nearest,task);}catch(error){console.warn('[Typora Code native fence]',error);}
    }
    schedule();
  };
  const intersection=new IntersectionObserver(records=>{
    const file=current_file(),editor=file?.editor,host=editor?.fences;
    for(const record of records){
      const fence=record.target as HTMLElement;
      pending.delete(fence);
      if(!record.isIntersecting || record.intersectionRatio<=0 || !observed.has(fence) || composing || disposed
        || !file?.inBusyMode || !editor?.isScrolling || !host?.modeLoaded || !host.queue || !host.getCm
        || !host.intersectionObserver?.unobserve || !host.scrollEntities?.get || !host.scrollEntities.delete)continue;
      const cid=fence.getAttribute('cid');
      if(!cid || host.queue[cid])continue;
      const rect=record.intersectionRect,distance=Math.abs(rect.top+rect.bottom-window.innerHeight);
      pending.set(fence,{editor,host,path:file.bundle?.filePath,cid,distance});
      if(pending.size>pending_limit){
        let farthest=fence;
        for(const [node,task]of pending)if(task.distance>pending.get(farthest)!.distance)farthest=node;
        pending.delete(farthest);
      }
    }
    schedule();
  });
  return {
    cancel,
    reconcile(fences:Iterable<HTMLElement>){
      if(disposed)return;
      const current=new Set<HTMLElement>();
      for(const fence of fences){
        if(!fence.matches(placeholder))continue;
        current.add(fence);
        if(!observed.has(fence)){observed.add(fence);intersection.observe(fence);}
      }
      for(const fence of observed)if(!current.has(fence)){
        intersection.unobserve(fence);observed.delete(fence);pending.delete(fence);
      }
    },
    dispose(){
      disposed=true;cancel();intersection.disconnect();observed.clear();
      document.removeEventListener('compositionstart',composition,true);
      document.removeEventListener('compositionend',composition,true);
    }
  };
}
