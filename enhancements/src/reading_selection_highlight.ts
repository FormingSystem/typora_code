import {create_workspace_lifetime} from './workspace_lifetime';

const highlight_name = 'typora-selection-match';
const readers = '#write,.typ-markdown-preview,#typora-source';
const blocks = 'p,li,blockquote,pre,h1,h2,h3,h4,h5,h6,td,th,figcaption,[data-side]';
const excluded = 'button,input,textarea,select,script,style,svg,math,[hidden],.monaco-editor,.CodeMirror-measure,.CodeMirror-gutters,.CodeMirror-gutter-wrapper,.CodeMirror-cursors,.CodeMirror-selection-layer,.md-meta,.md-diagram-panel-preview,.md-math-block,.md-math-inline';
const max_length = 200;
const max_marks = 10000;
const work_slice_ms = 4;
type position = {line:number;ch:number};
type code_view = {
  getCursor(which:'from'|'to'):position;
  getSelection():string;
  getViewport():{from:number};
  getLineHandleVisualStart?(line:number):object;
  display?:{view?:{line:object;text:Element}[]};
  on(event:'cursorActivity',callback:()=>void):void;
  off(event:'cursorActivity',callback:()=>void):void;
};
type code_wrapper = HTMLElement & {CodeMirror?:code_view};
type selection_target = {root:HTMLElement;text:string;range?:Range;line?:Element;column?:number};

function element_of(node:Node) {
  return node.nodeType===Node.ELEMENT_NODE ? node as Element : node.parentElement;
}

function selected_code(wrapper:code_wrapper):selection_target|undefined {
  const root=wrapper.closest<HTMLElement>(readers),editor=wrapper.CodeMirror;
  if(!editor||!root)return;
  const from=editor.getCursor('from'),to=editor.getCursor('to');
  if(from.line!==to.line||to.ch===from.ch||to.ch-from.ch>max_length)return;
  // CodeMirror owns a hidden input. Only its rendered rows participate in painting.
  const handle=editor.getLineHandleVisualStart?.(from.line);
  const rendered=handle&&editor.display?.view?.find(row=>row.line===handle);
  const line=rendered?.text??wrapper.querySelectorAll('.CodeMirror-code .CodeMirror-line')[from.line-editor.getViewport().from];
  return {root,text:editor.getSelection(),line,column:from.ch};
}

function selected_text(selection:Selection|null):selection_target|undefined {
  if(!selection?.rangeCount||selection.isCollapsed)return;
  const range=selection.getRangeAt(0);
  const start=element_of(range.startContainer),end=element_of(range.endContainer);
  const root=start?.closest<HTMLElement>(readers);
  if(!root||!root.contains(range.endContainer)||!root.isConnected||start?.closest('.CodeMirror')||
     start?.closest(excluded)||end?.closest(excluded)||start?.closest(blocks)!==end?.closest(blocks))return;
  if(range.startContainer===range.endContainer&&range.endOffset-range.startOffset>max_length)return;
  return {root,text:range.toString(),range};
}

type text_run = {block:Element;text:string;nodes:{node:Text;offset:number;length:number}[]};

/** Join inline text across token boundaries, but keep paragraphs and code lines separate. */
function* text_runs(root:HTMLElement):Generator<text_run> {
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT,{
    acceptNode(node){
      if(node instanceof Element){
        if(node.matches(excluded))return NodeFilter.FILTER_REJECT;
        return node.tagName==='BR'?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP;
      }
      return node.nodeValue?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP;
    }
  });
  let run:text_run|undefined;
  for(let node=walker.nextNode();node;node=walker.nextNode()){
    if(!(node instanceof Text)){
      if(run)yield run;
      run=undefined;
      continue;
    }
    const parent=node.parentElement!;
    const block=parent.closest(blocks)??root;
    // A tab renders as multiple spaces but consumes only one CodeMirror column.
    const value=block.classList.contains('CodeMirror-line')?parent.getAttribute('cm-text')??node.data:node.data;
    if(!value)continue;
    if(!run||block!==run.block){
      if(run)yield run;
      run={block,text:'',nodes:[]};
    }
    run.nodes.push({node,offset:run.text.length,length:value.length});
    run.text+=value;
  }
  if(run)yield run;
}

function* match_ranges(run:text_run,pattern:RegExp,selected:selection_target) {
  const {nodes,text,block}=run;
  let first=0,last=0;
  pattern.lastIndex=0;
  for(let match;(match=pattern.exec(text));){
    const start=match.index,end=pattern.lastIndex;
    if(block===selected.line&&start<selected.column!+selected.text.length&&end>selected.column!)continue;
    while(first+1<nodes.length&&nodes[first+1].offset<=start)first++;
    last=Math.max(first,last);
    while(last+1<nodes.length&&nodes[last+1].offset<end)last++;
    const startContainer=nodes[first].node,startOffset=start-nodes[first].offset;
    const endContainer=nodes[last].node,logical_end=end-nodes[last].offset;
    const endOffset=logical_end===nodes[last].length?endContainer.length:logical_end;
    const current=selected.range;
    if(current&&current.comparePoint(startContainer,startOffset)<=0&&current.comparePoint(endContainer,endOffset)>=0){
      // Adjacent matches can share a boundary with the active range.
      if(!(current.startContainer===endContainer&&current.startOffset===endOffset)&&
         !(current.endContainer===startContainer&&current.endOffset===startOffset))continue;
    }
    yield new StaticRange({startContainer,startOffset,endContainer,endOffset});
  }
}

/** One selection per window. Leave text, inline elements and editor history intact. */
export function bind_reading_selection_highlight() {
  const lifetime=create_workspace_lifetime();
  const registry=CSS.highlights;
  let frame=0,root:HTMLElement|undefined,shadow:ShadowRoot|undefined,code:code_wrapper|undefined;
  let index:text_run[]|undefined;
  const clear=()=>{
    cancelAnimationFrame(frame);frame=0;
    if(registry?.has(highlight_name))registry.delete(highlight_name);
  };
  const release=()=>{
    clear();mutation.disconnect();
    root?.removeAttribute('data-typora-selection-matches');
    root=undefined;index=undefined;
  };
  const draw=(selected:selection_target)=>{
    const pattern=new RegExp(selected.text.replace(/[.*+?^$(){}|[\]\\]/gu,'\\$&'),'giu');
    const hits=new Highlight();
    hits.priority=-1;
    const publish=()=>{
      if(!hits.size||registry.has(highlight_name))return;
      const source=selected.range?'prose':'code';
      if(selected.root.dataset.typoraSelectionMatches!==source)selected.root.dataset.typoraSelectionMatches=source;
      registry.set(highlight_name,hits);
    };
    const rows=index??[];
    function* work(){
      for(const row of index??text_runs(selected.root)){
        if(!index)rows.push(row);
        yield* match_ranges(row,pattern,selected);
        yield undefined;
      }
      index=rows;
    }
    const pending=work();
    const step=()=>{
      frame=0;
      if(!selected.root.isConnected){release();return;}
      const deadline=performance.now()+work_slice_ms;
      do{
        const entry=pending.next();
        if(entry.value)hits.add(entry.value);
        if(entry.done||hits.size>=max_marks){
          if(hits.size)publish();
          else selected.root.removeAttribute('data-typora-selection-matches');
          return;
        }
      }while(performance.now()<deadline);
      publish();
      frame=requestAnimationFrame(step);
    };
    step();
  };
  const refresh=()=>{
    frame=0;
    if(code&&!code.isConnected)set_code();
    if(shadow&&!shadow.isConnected)shadow=undefined;
    const active=code?.contains(document.activeElement)?code:undefined;
    const selected=active?selected_code(active):selected_text(shadow?.getSelection()??document.getSelection());
    if(!selected||!selected.text.trim()||selected.text.length>max_length||/[\r\n]/u.test(selected.text)){
      release();return;
    }
    if(root!==selected.root){
      release();root=selected.root;
      mutation.observe(root,{childList:true,subtree:true,characterData:true});
    }
    draw(selected);
  };
  const schedule=()=>{
    clear();
    // The window also receives collapsed selection events from unrelated inputs and Monaco.
    if(!code&&!shadow&&document.getSelection()?.isCollapsed){
      if(root)release();
      return;
    }
    frame=requestAnimationFrame(refresh);
  };
  const mutation=new MutationObserver(records=>{
    if(records.every(record=>element_of(record.target)?.closest('.CodeMirror-cursors,.CodeMirror-selection-layer,.CodeMirror-measure,.CodeMirror-gutters')))return;
    index=undefined;
    schedule();
  });
  const set_code=(next?:code_wrapper)=>{
    if(next===code)return;
    code?.CodeMirror?.off('cursorActivity',schedule);
    code=next;
    code?.CodeMirror?.on('cursorActivity',schedule);
  };
  const activate=(event:Event)=>{
    const target=event.composedPath()[0];
    if(!(target instanceof Element))return;
    if(!target.closest(readers)){reset();return;}
    const tree=target.getRootNode();
    shadow=tree instanceof ShadowRoot?tree:undefined;
    set_code(target.closest<code_wrapper>('.CodeMirror')??undefined);
    schedule();
  };
  const reset=()=>{
    release();set_code();shadow=undefined;
  };
  if(registry&&typeof Highlight!=='undefined'&&typeof StaticRange!=='undefined'){
    lifetime.listen(document,'selectionchange',schedule);
    lifetime.listen(document,'focusin',activate,true);
    lifetime.listen(document,'pointerdown',activate,true);
    lifetime.listen(window,'linux-note-workspace-context-changed',reset);
    lifetime.add(reset);
  }
  return {reset,dispose:lifetime.dispose};
}
