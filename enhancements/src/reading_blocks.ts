/** Document content geometry is measured only when layout is invalid; normal scrolling reuses document coordinates, and does not rescan off-screen blocks. */
type block_geometry={node:HTMLElement;bottom:number;top:number};
type block_index=ReturnType<typeof create_block_index>;
const indexes=new WeakMap<HTMLElement,{index:block_index;users:number}>();
function create_block_index(root:HTMLElement){
  let dirty=true,width=-1,height=-1;
  const projections=new Map<string,{items:block_geometry[];ordered:boolean}>();
  let content_revision = {};
  const invalidate=()=>{dirty=true;};
  const changed_blocks = new Set<HTMLElement>();
  const measured_blocks = new Map<HTMLElement,block_geometry>();
  const collect_changes = (records: MutationRecord[]) => {
    for (const record of records) {
      // CodeMirror replaces tokens, cursors and selections inside a Markdown
      // fence. These cannot change the heading tree but may change line wrapping.
      const target = record.target instanceof Element ? record.target : record.target.parentElement;
      let block = target?.closest('.CodeMirror')?.closest<HTMLElement>('pre.md-fences');
      while (block && block.parentElement !== root) block = block.parentElement;
      if (!block) {
        // A replaced token can already be detached at delivery. Its removal
        // is covered by the childList record on the surviving parent.
        if (!root.contains(record.target)) continue;
        content_revision = {};
        changed_blocks.clear();
        invalidate();
        return;
      }
      if (!dirty) changed_blocks.add(block);
    }
  };
  const mutation=new MutationObserver(collect_changes);mutation.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','style','hidden']});
  // Only secondary projections may wait for a quiet layout frame. Character
  // anchors and explicit navigation still read the current geometry immediately.
  const pending = new Map<object, () => void>();
  let observed_width: number | undefined, settle_frame = 0;
  const settle = () => {
    settle_frame = 0;
    const jobs = Array.from(pending.values());
    pending.clear();
    for (const job of jobs) job();
  };
  const wait_for_layout = () => {
    cancelAnimationFrame(settle_frame);
    // Allow ResizeObserver to report another size change before running projections.
    settle_frame = requestAnimationFrame(() => { settle_frame = requestAnimationFrame(settle); });
  };
  const resize = new ResizeObserver(([entry]) => {
    invalidate();
    const next = entry.contentRect.width;
    if (observed_width !== undefined && observed_width !== next) wait_for_layout();
    observed_width = next;
  });
  resize.observe(root);
  // StyleSheet replacement/font loading does not necessarily modify document nodes.
  const styles=new MutationObserver(invalidate);styles.observe(document.head,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['href','media','disabled']});
  // Themes can be changed by an ancestor class/style; even if the height of two blocks is swapped and the total height remains unchanged, re-measurement is required.
  styles.observe(document.body,{attributes:true,attributeFilter:['class','style']});styles.observe(document.documentElement,{attributes:true,attributeFilter:['class','style']});
  document.fonts?.addEventListener('loadingdone',invalidate);
  document.head.addEventListener('load',invalidate,true);
  return {
    hold(owner: object, release: () => void) {
      pending.set(owner,release);
      wait_for_layout();
    },
    cancel(owner: object) { pending.delete(owner); },
    defer(owner: object, run: () => void) {
      if (!settle_frame) return false;
      pending.set(owner, run);
      return true;
    },
    revision(){collect_changes(mutation.takeRecords());return content_revision;},
    read(selector=''){
      collect_changes(mutation.takeRecords());
      if(styles.takeRecords().length)dirty=true;
      // Moving positions does not make internal geometry invalid; changes in width/height are handled in a timely manner, and are not asynchronous observers.
      const box=root.getBoundingClientRect();
      if(dirty||width!==box.width||height!==box.height){
        dirty=false;width=box.width;height=box.height;projections.clear();measured_blocks.clear();
      } else {
        // A fixed-height root or two compensating edits can hide a height
        // change. Validate just the affected outer blocks before navigation.
        for (const node of changed_blocks) {
          const previous = measured_blocks.get(node);
          const rect = node.getBoundingClientRect(), top = rect.top - box.top, bottom = rect.bottom - box.top;
          if (previous && previous.top === top && previous.bottom === bottom) continue;
          projections.clear();
          // A heading-only reader learns each fence on first use. Keep its
          // other samples until a known block actually moves.
          if (previous) measured_blocks.clear();
          measured_blocks.set(node, {node, top, bottom});
        }
      }
      changed_blocks.clear();
      let projection=projections.get(selector);
      if(!projection){
        const items:block_geometry[]=[];let ordered=true,previous=-Infinity;
        for(const node of root.children){
          if(!(node instanceof HTMLElement)||node.matches('script,style,button')||(selector&&!node.matches(selector)))continue;
          const rect=node.getBoundingClientRect();if(!rect.height)continue;
          const bottom=rect.bottom-box.top;
          if(bottom<previous)ordered=false;previous=bottom;
          const item={node,top:rect.top-box.top,bottom};
          items.push(item);
          if(!selector)measured_blocks.set(node,item);
        }
        projection={items,ordered};projections.set(selector,projection);
      }
      return {...projection,top:box.top};
    },
    invalidate,
    dispose(){cancelAnimationFrame(settle_frame);pending.clear();mutation.disconnect();resize.disconnect();styles.disconnect();document.fonts?.removeEventListener('loadingdone',invalidate);document.head.removeEventListener('load',invalidate,true);projections.clear();changed_blocks.clear();measured_blocks.clear();}
  };
}
export function acquire_reading_blocks(root:HTMLElement){
  let entry=indexes.get(root);if(!entry){entry={index:create_block_index(root),users:0};indexes.set(root,entry);}entry.users++;
  let disposed=false;
  const owner = {}, index=entry.index;
  return {
    invalidate:index.invalidate,
    hold:(release:()=>void)=>index.hold(owner,release),
    dispose(){
      if(disposed)return;
      disposed=true;index.cancel(owner);
      if(!--entry.users){index.dispose();indexes.delete(root);}
    }
  };
}
export function defer_reading_projection(root: HTMLElement, owner: object, run: () => void): boolean {
  return indexes.get(root)?.index.defer(owner, run) ?? false;
}
export function reading_block_at(root:HTMLElement,target:number){
  const owned=indexes.get(root)?.index,temporary=owned?undefined:create_block_index(root),index=owned||temporary!;
  try{
    const {items,top,ordered}=index.read(),relative=target-top;
    let low=0,high=items.length;
    if(ordered){while(low<high){const mid=(low+high)>>>1;if(items[mid].bottom<=relative)low=mid+1;else high=mid;}}
    else {low=items.findIndex(item=>item.bottom>relative);if(low<0)low=items.length;}
    const at=Math.min(low,items.length-1),item=items[at];
    return item?{node:item.node,index:at,top:item.top+top,ordered}:undefined;
  }finally{temporary?.dispose();}
}
export function reading_block_snapshot(root:HTMLElement,selector=''){
  const owned=indexes.get(root)?.index,temporary=owned?undefined:create_block_index(root);
  try{return (owned||temporary!).read(selector);}finally{temporary?.dispose();}
}
/** The outer Markdown tree excludes CodeMirror's private DOM. Reading its revision never forces layout. */
export function reading_block_revision(root:HTMLElement){
  return indexes.get(root)?.index.revision();
}
