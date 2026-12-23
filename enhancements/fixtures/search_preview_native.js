// R023.1: production search previews in an isolated original Typora host.
(async()=>{
 const fs=reqnode('fs'),path=reqnode('path'),base=__CASE_ROOT__,checks=[],samples=[],wheel_samples=[];
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const wait=async(test,label)=>{for(let i=0;i<500;i++){if(await test())return;await pause(25);}throw Error(label);};
 const assert=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
 const core=window[Symbol.for('typora-code:workspace')],files=core.app[Symbol.for('linux-note.workspace-files@v1')].host;
 let input_id=0;
 const wheel=async body=>{
  const rect=body.getBoundingClientRect(),id=++input_id,kind=body.dataset.previewKind;
  // Monaco moves its view lines without scrolling the surrounding DOM node.
  // The source fixture has unique lines, so recycling a visible row also counts.
  const position=()=>{
   if(kind==='markdown')return body.scrollTop;
   const line=body.querySelector('.monaco-editor .view-lines .view-line');
   if(!line)return undefined;
   return line.textContent+'@'+line.getBoundingClientRect().top;
  };
  const before=position();
  assert(before!==undefined,'visible wheel target '+kind);
  let input_time,first_frame_ms,scroll_tail_ms,frame,previous=before;
  const tick=()=>{
   const current=position();
   if(current!==undefined&&current!==previous){
    previous=current;
    scroll_tail_ms=performance.now()-input_time;
    first_frame_ms??=scroll_tail_ms;
   }
   frame=requestAnimationFrame(tick);
  };
  const on_wheel=event=>{
   if(!event.isTrusted||input_time!==undefined)return;
   input_time=event.timeStamp;
   frame=requestAnimationFrame(tick);
  };
  body.addEventListener('wheel',on_wheel,true);
  try{
   fs.writeFileSync(path.join(base,'native_input_request.json'),JSON.stringify({id,kind:'wheel',x:rect.left+rect.width/2,y:rect.top+rect.height/2,delta:-1200,width:innerWidth,height:innerHeight}));
   await wait(()=>{try{const r=JSON.parse(fs.readFileSync(path.join(base,'native_input_result.json'),'utf8').replace(/^\uFEFF/,''));return r.id===id&&r.delivered;}catch{return false;}},'wheel delivery');
   await pause(500);
   assert(Number.isFinite(first_frame_ms)&&previous!==before,kind+' content moved after trusted wheel');
   wheel_samples.push({id,kind,first_frame_ms,scroll_tail_ms,trusted:true});
  }finally{
   body.removeEventListener('wheel',on_wheel,true);
   if(frame!==undefined)cancelAnimationFrame(frame);
  }
 };
 const capture=async(stage)=>{fs.writeFileSync(path.join(base,'capture_request.json'),JSON.stringify({stage}));await wait(()=>{try{return JSON.parse(fs.readFileSync(path.join(base,'capture_done.json'),'utf8').replace(/^\uFEFF/,'')).stage===stage;}catch{return false;}},'capture');};
 try{
  reqnode(path.join(_options.userDataPath,'typora_code/assets/update/workspace_update_service.cjs')).check_update=async()=>undefined;
  await wait(()=>fs.existsSync(path.join(base,'window_bounds_ready.json')),'window ready');
  const original=File.editor.getMarkdown(),original_path=files.current_file();
  const corpus=Array.from({length:100},(_,i)=>`Section ${i}: native_outline with ordinary **content**.\n\n`).join('');
  fs.writeFileSync(path.join(base,'workspace/outline.md'),corpus,'utf8');
  fs.writeFileSync(path.join(base,'workspace/outline.c'),Array.from({length:100},(_,i)=>`int native_outline_${i} = ${i};`).join('\n'),'utf8');
  await pause(600);
  window.dispatchEvent(new CustomEvent('linux-note-search-selection',{detail:{query:'native_outline'}}));
  const panel=()=>document.querySelector('.linux-note-workspace-search');
  await wait(()=>panel()?.dataset.state==='ready'&&panel().querySelectorAll('.workspace-search-match').length===200,'200 search matches');
  const preview=()=>panel().querySelector('.workspace-lookup-preview-body');
  const preview_in_sidebar=row=>{
   row.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:120,clientY:80}));
   [...document.querySelectorAll('.git-graph-menu button')].find(item=>item.textContent.includes('在侧栏预览匹配项')).click();
  };
  assert(panel().querySelector('.workspace-search-preview-section').hidden,'query only displays matches');
  for(const theme of ['vscode_default_light.css','vscode_default_dark.css']){
   ClientCommand.setTheme(theme,theme);await pause(600);
   const rows=[...panel().querySelectorAll('.workspace-search-file[data-path$="outline.md"] .workspace-search-match')];
   preview_in_sidebar(rows[20]);await wait(()=>preview()?.dataset.previewPath?.endsWith('outline.md'),'Markdown preview');await pause(200);
   const shadow=preview().querySelector('.workspace-lookup-markdown').shadowRoot;
   assert(shadow.querySelectorAll('mark[data-lookup-match]').length===100,theme+': all Markdown matches');
   const anchor=rows[20].dataset.matchId,mark=shadow.querySelector('.lookup-anchor-match'),ordinary=shadow.querySelector('mark:not(.lookup-anchor-match)');
   assert(getComputedStyle(mark).backgroundColor!==getComputedStyle(ordinary).backgroundColor,theme+': distinct anchor color');
   let trusted=0;const listener=event=>{if(event.isTrusted)trusted++;};preview().addEventListener('wheel',listener);
   await wheel(preview());preview().removeEventListener('wheel',listener);
   const current=panel().querySelector('.workspace-search-match[aria-current="location"]');
   assert(trusted>0,theme+': trusted wheel');assert(current?.dataset.matchId!==anchor,theme+': reading position moves');
   assert(panel().querySelector('.workspace-search-match.is-selected')?.dataset.matchId===anchor,theme+': explicit selection retained');
   const row=current.getBoundingClientRect(),list=panel().querySelector('.workspace-search-results').getBoundingClientRect();
   assert(row.top>=list.top-1&&row.bottom<=list.bottom+1,theme+': result outline follows locally');
   panel().querySelector('.workspace-search-return-anchor').click();await pause(180);
   const a=mark.getBoundingClientRect(),b=preview().getBoundingClientRect();assert(a.top>=b.top&&a.bottom<=b.bottom,theme+': return reveals anchor');
   assert(panel().querySelector('.workspace-search-match[aria-current="location"]')?.dataset.matchId===anchor,theme+': return synchronizes reading marker');
   samples.push({theme,anchor_color:getComputedStyle(mark).backgroundColor,other_color:getComputedStyle(ordinary).backgroundColor,trusted});await capture('search_'+theme.replace('.css',''));
  }
  preview_in_sidebar(panel().querySelectorAll('.workspace-search-file[data-path$="outline.c"] .workspace-search-match')[20]);
  await wait(()=>preview()?.dataset.previewKind==='source','source preview');await pause(200);
  const source_anchor=panel().querySelector('.workspace-search-match.is-selected').dataset.matchId;
  assert(preview().querySelectorAll('.lookup-search-match').length>1,'source displays multiple visible highlights');
  await wheel(preview());assert(panel().querySelector('.workspace-search-match[aria-current="location"]').dataset.matchId!==source_anchor,'source reading outline follows');
  assert(panel().querySelector('.workspace-search-match.is-selected').dataset.matchId===source_anchor,'source explicit anchor retained');
  panel().querySelector('.workspace-search-return-anchor').click();await pause(160);
  assert(panel().querySelector('.workspace-search-match[aria-current="location"]').dataset.matchId===source_anchor,'source returns to explicit anchor');
  assert(File.editor.getMarkdown()===original&&files.current_file()===original_path,'search never changes main document or file');
  assert(fs.readFileSync(path.join(base,'workspace/outline.md'),'utf8')===corpus,'search preserves file bytes');
  const origin=path.join(base,'workspace/link_origin.md');fs.writeFileSync(origin,'# Link origin\n\n[Preview](outline.md)\n','utf8');await files.open_file(origin);await pause(600);
  const link=document.querySelector('#write a[href="outline.md"],#write a[data-href="outline.md"]');assert(!!link,'native link source exists');
  link.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0}));const range=document.createRange();range.selectNodeContents(link);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);link.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,button:0}));
  const dock=document.querySelector('.workspace-link-dock');await wait(()=>!dock.hidden&&dock.querySelector('.workspace-link-preview')?.dataset.state==='ready','floating link ready');
  await wait(()=>dock.querySelector('.workspace-lookup-markdown')?.shadowRoot.querySelectorAll('mark[data-lookup-match]').length===100,'floating ordinary highlights');
  const link_shadow=dock.querySelector('.workspace-lookup-markdown').shadowRoot;
  assert(!link_shadow.querySelector('mark.lookup-anchor-match')&&!dock.querySelector('.workspace-search-return-anchor'),'link preview has no search anchor or return control');
  const sidebar_position=panel().querySelector('.workspace-search-match[aria-current="location"]').dataset.matchId;
  await wheel(dock.querySelector('.workspace-lookup-preview-body'));
  assert(panel().querySelector('.workspace-search-match[aria-current="location"]').dataset.matchId===sidebar_position,'floating scroll does not drive the search outline');
  assert(files.current_file()===origin&&File.editor.getMarkdown().includes('[Preview](outline.md)'),'link search highlights retain native source and selected link');
  await capture('floating_link_plain_search');
  const hit=(name,index)=>panel().querySelectorAll('.workspace-search-file[data-path$="'+name+'"] .workspace-search-match')[index];
  hit('outline.md',20).click();
  await wait(()=>files.current_file()===path.join(base,'workspace/outline.md')&&getSelection().toString()==='native_outline','native Markdown match selection');
  const markdown_leaf=core.app.workspace.activeLeaf;
  assert(markdown_leaf.state.workspace_preview&&panel().querySelector('.workspace-search-preview-section').hidden,'Markdown hit opens a replaceable editor preview');
  hit('outline.c',42).click();
  await wait(()=>files.current_file()===path.join(base,'workspace/outline.c')&&core.app.workspace.activeLeaf.view.editor?.focused_editor()?.getSelection()?.startLineNumber===43,'source match selection');
  const source_leaf=core.app.workspace.activeLeaf,editor=source_leaf.view.editor.focused_editor(),leaves=[];
  core.app.workspace.eachLeaves(leaf=>{leaves.push(leaf);});
  assert(source_leaf.state.workspace_preview&&!leaves.includes(markdown_leaf),'next source hit replaces the previous Markdown preview');
  assert(editor.getModel().getValueInRange(editor.getSelection())==='native_outline','source preview selects the exact text');
  hit('outline.c',42).dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
  await wait(()=>!source_leaf.state.workspace_preview,'Enter keeps the source tab open');
  assert(core.app.workspace.activeLeaf===source_leaf,'Enter retains the existing editor');
  const same_source=hit('outline.c',43);
  same_source.click();
  same_source.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:2}));
  same_source.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,detail:2}));
  await wait(()=>editor.getSelection()?.startLineNumber===44,'rapid double-click at next range');
  const matching_leaves=[];
  core.app.workspace.eachLeaves(leaf=>{if(leaf.view?.file_path===source_leaf.view.file_path)matching_leaves.push(leaf);});
  assert(matching_leaves.length===1&&matching_leaves[0]===source_leaf&&!source_leaf.state.workspace_preview,'double-click reuses and preserves the persistent source editor');
  const crlf_path=path.join(base,'workspace/newline-range.md');
  fs.writeFileSync(crlf_path,'😀\r\nnext','utf8');
  const include=panel().querySelector('#linux-note-search-include'),query=panel().querySelector('.workspace-search-query-box textarea');
  include.value='./newline-range.md';
  const regex=panel().querySelector('[data-search-option="regex"]');
  if(regex.getAttribute('aria-pressed')!=='true')regex.click();
  query.value='^';query.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
  await wait(()=>panel().dataset.state==='ready'&&panel().querySelectorAll('[data-path$="newline-range.md"] .workspace-search-match').length===3,'three native JS line-start matches');
  panel().querySelectorAll('[data-path$="newline-range.md"] .workspace-search-match')[1].click();
  await wait(()=>{
   const selection=getSelection(),node=selection.anchorNode;
   return files.current_file()===crlf_path&&selection.isCollapsed&&node?.nodeType===Node.TEXT_NODE&&
    document.querySelector('#write').contains(node)&&node.textContent.startsWith('😀')&&selection.anchorOffset===2;
  },'native Markdown caret at the preceding line end').catch(error=>{
   const selection=getSelection();
   throw Error(error.message+'; search='+panel().querySelector('.workspace-search-status').textContent+
    '; file='+files.current_file()+'; node='+selection.anchorNode?.nodeName+'; offset='+selection.anchorOffset);
  });
  assert(fs.readFileSync(crlf_path,'utf8')==='😀\r\nnext','CRLF-interior match locates native Markdown without changing the file');
  include.value='';
  window.dispatchEvent(new CustomEvent('linux-note-search-selection',{detail:{query:'native_outline'}}));
  await wait(()=>panel().dataset.state==='ready'&&panel().querySelectorAll('.workspace-search-match').length===200,'restore multi-file query before testing dirty Markdown');
  const markdown_hit=hit('outline.md',22);
  markdown_hit.click();
  await wait(()=>files.current_file()===path.join(base,'workspace/outline.md')&&getSelection().toString()==='native_outline','Markdown input range');
  document.execCommand('insertText',false,'draft_only_hit');
  await wait(()=>File.editor.getMarkdown().includes('draft_only_hit')&&File.changeCounter.isDocumentEdited(),'native Markdown dirty buffer');
  const dirty_leaf=core.app.workspace.activeLeaf,dirty_text=File.editor.getMarkdown();
  window.dispatchEvent(new CustomEvent('linux-note-search-selection',{detail:{query:'draft_only_hit'}}));
  await wait(()=>panel().dataset.state==='ready'&&panel().querySelectorAll('.workspace-search-match').length===1,'unsaved Markdown hit');
  panel().querySelector('.workspace-search-match').click();
  await wait(()=>getSelection().toString()==='draft_only_hit','same-document dirty range');
  assert(core.app.workspace.activeLeaf===dirty_leaf&&!dirty_leaf.state.workspace_preview&&File.editor.getMarkdown()===dirty_text,'same-file search retains the unsaved native Markdown tab and buffer');
  assert(fs.readFileSync(path.join(base,'workspace/outline.md'),'utf8')===corpus,'locating unsaved Markdown does not write to disk');
  const cold_path=path.join(base,'workspace/cold.c');
  fs.writeFileSync(cold_path,'int cold_match = 1;\n','utf8');
  window.dispatchEvent(new CustomEvent('linux-note-search-selection',{detail:{query:'cold_match'}}));
  await wait(()=>panel().dataset.state==='ready'&&panel().querySelector('[data-path$="cold.c"] .workspace-search-match'),'new source result');
  const cold_hit=panel().querySelector('[data-path$="cold.c"] .workspace-search-match');
  cold_hit.click();
  cold_hit.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:2}));
  cold_hit.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,detail:2}));
  await wait(()=>files.current_file()===cold_path&&core.app.workspace.activeLeaf.view.editor?.focused_editor()?.getSelection()?.startColumn===5,'double-click opens new source');
  const cold_leaves=[],live_leaves=[];
  core.app.workspace.eachLeaves(leaf=>{live_leaves.push(leaf);if(leaf.view?.file_path===cold_path)cold_leaves.push(leaf);});
  assert(cold_leaves.length===1&&!cold_leaves[0].state.workspace_preview,'double-click on a newly searched file creates one persistent tab');
  assert(live_leaves.includes(dirty_leaf)&&await files.read_text(path.join(base,'workspace/outline.md'))===dirty_text,'opening a different result retains the existing dirty Markdown document');

  fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'PASS',checks,samples,wheel_samples},null,2));
 }catch(error){fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'ERROR',error:String(error.stack||error),checks,samples,wheel_samples},null,2));}
})();
