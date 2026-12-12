// Original host, formal build, temporary document content; do not operate user window or user files.
(async()=>{
 const fs=reqnode('fs'),path=reqnode('path'),base=__CASE_ROOT__,checks=[],samples=[];
 const core=window[Symbol.for('typora-code:workspace')],files=core.app[Symbol.for('linux-note.workspace-files@v1')].host;
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const assert=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
 const a=path.join(base,'workspace/nav_a.md'),b=path.join(base,'workspace/nav_b.md'),encoded=path.join(base,'workspace/nav space#%.md'),code=path.join(base,'workspace/nav.txt');
 const text=title=>'# '+title+'\n\n[文内](#终点) [跨文](nav_b.md#终点)\n\n'+Array.from({length:35},(_,i)=>'段落 '+i+'，阅读导航测试。\n\n').join('')+'## 终点\n\n结束。\n';
 const originals=new Map([[a,text('来源')],[b,text('目标')],[encoded,text('编码目标')],[code,Array.from({length:100},(_,i)=>'line '+(i+1)).join('\n')]]);
 for(const [file,value]of originals)fs.writeFileSync(file,value);
 const snapshot=()=>({file:files.current_file(),cursor:File.editor.selection.buildUndo(),top:document.querySelector('content').scrollTop,back:document.documentElement.dataset.linuxNoteHistoryBack,forward:document.documentElement.dataset.linuxNoteHistoryForward});
 const travel=async direction=>{
  const button=document.querySelectorAll('.workspace-titlebar-history')[direction<0?0:1];
  if(!button||button.disabled)throw Error('历史按钮不可用 '+direction);
  button.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'mouse',bubbles:true,cancelable:true,button:0,buttons:1}));
  button.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,button:0,buttons:1}));
  button.dispatchEvent(new PointerEvent('pointerup',{pointerType:'mouse',bubbles:true,button:0}));
  button.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,button:0}));
  button.click();await pause(850);
 };
 const link=async url=>{const key=typeof File.editor.tryOpenUrl_==='function'?'tryOpenUrl_':'tryOpenUrl';File.editor[key](url);await pause(700);};
 try{
  reqnode(path.join(window._options.userDataPath,'typora_code/assets/update/workspace_update_service.cjs')).check_update=async()=>undefined;
  for(let i=0;i<100&&(File.isFileLoading()||!File.bundle.filePath.endsWith('front.md'));i++)await pause(50);await pause(2400);
  await files.open_file(a);await pause(600);
  const origin=document.querySelector('#write p');File.editor.undo.exeCommand({type:'cursor',id:origin.getAttribute('cid'),start:0,end:0});document.querySelector('content').scrollTop=0;await pause(150);
  const before=snapshot();
  const anchor=document.querySelector('#write a[href^="#"]');assert(!!anchor,'原生渲染链接存在');
  for(const selector of ['#write a[href^="#"]','#write a[href^="nav_b"]']){
   const editable_link=document.querySelector(selector);
   editable_link.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,button:0}));await pause(200);
   assert(files.current_file()===a,'普通正文链接点击不切文件 '+selector);
   assert(Math.abs(snapshot().top-before.top)<3,'普通正文链接点击不跳标题 '+selector);
   assert(snapshot().back===before.back&&snapshot().forward===before.forward,'普通点击不新增导航 '+selector);
  }
  File.editor.undo.exeCommand({type:'cursor',id:origin.getAttribute('cid'),start:0,end:0});await pause(200);
  const explicit_link=document.querySelector('#write a[href^="#"]');
  samples.push({departure:snapshot(),anchor_connected:anchor.isConnected,explicit_connected:explicit_link.isConnected,body_inside_root:!!explicit_link.closest('.typ-workspace-root')});
  // Exercise the host's pointer, focus and selection sequence before the history checkpoint.
  const follow=async anchor=>{
   anchor.scrollIntoView({block:'nearest'});await pause(150);
   const box=anchor.getBoundingClientRect();
   let clicked=false;
   anchor.addEventListener('click',event=>{clicked=event.isTrusted&&event.ctrlKey;},{capture:true,once:true});
   fs.writeFileSync(path.join(base,'native_input_request.json'),JSON.stringify({id:crypto.randomUUID(),kind:'ctrl_click',x:box.x+box.width/2,y:box.y+box.height/2,width:innerWidth,height:innerHeight}));
   for(let i=0;i<100&&!clicked;i++)await pause(30);
   assert(clicked,'原生 Ctrl 点击 '+anchor.getAttribute('href'));await pause(1200);
  };
  await follow(explicit_link);
  const target=snapshot();samples.push({before,target,internal_link:typeof File.editor.tryOpenUrl_});
  assert(target.top>before.top+200,'同文链接跳到远端标题');
  await travel(-1);samples.push({back:snapshot()});assert(Math.abs(snapshot().top-before.top)<3,'后退恢复链接来源滚动');assert(snapshot().cursor.id===before.cursor.id,'后退恢复链接来源光标');
  await travel(1);samples.push({forward:snapshot()});assert(Math.abs(snapshot().top-target.top)<3,'前进恢复标题滚动');
  await follow(document.querySelector('#write a[href^="nav_b"]'));assert(files.current_file()===b,'跨文件标题链接打开目标');const cross=snapshot();samples.push({cross});
  await travel(-1);assert(files.current_file()===a,'跨文后退一次即回来源');
  await travel(1);assert(files.current_file()===b&&Math.abs(snapshot().top-cross.top)<3,'跨文前进恢复标题位置');
  await link(encodeURIComponent(path.basename(encoded))+'#'+encodeURIComponent('终点'));assert(files.current_file()===encoded,'URL空格百分号和井号路径只解码一次');
  await travel(-1);assert(files.current_file()===b,'编码文件链接仍返回正确来源');
  await files.open_file(code);await pause(650);let editor=core.app.workspace.activeLeaf.view.editor.focused_editor();
  editor.setPosition({lineNumber:30,column:3});editor.revealLineInCenter(30);await pause(150);
  editor.setPosition({lineNumber:31,column:2});editor.revealLineInCenter(31);await pause(150);
  await travel(-1);assert(editor.getPosition().lineNumber===30,'源码明确近邻跳转可后退');
  await travel(1);assert(editor.getPosition().lineNumber===31,'源码近邻跳转可前进');
  await files.open_file(a);await pause(550);await travel(-1);assert(files.current_file()===code,'Markdown后退到源码');
  assert(editor.getPosition().lineNumber===31,'跨编辑器保留源码行列');
  await travel(1);assert(files.current_file()===a,'源码前进到Markdown');
  for(let i=0;i<10;i++){await travel(-1);assert(files.current_file()===code,'反复返回源码 '+i);await travel(1);assert(files.current_file()===a,'反复前进Markdown '+i);}
  const code_leaf=[...(()=>{const leaves=[];core.app.workspace.eachLeaves(leaf=>{leaves.push(leaf);});return leaves;})()].find(leaf=>leaf.view.editor?.focused_editor()===editor);
  await files.close_leaf(code_leaf);await pause(150);await travel(-1);
  assert(files.current_file()===code,'已关闭源码标签可由历史重开');
  assert(core.app.workspace.activeLeaf.view.editor.focused_editor().getPosition().lineNumber===31,'重开保留源码行列');
  await travel(1);assert(files.current_file()===a,'关闭重开源码后仍可前进Markdown');
  await travel(-1);assert(files.current_file()===code,'关闭重开后连续返回源码');
  // Truly release tab, then wait for notification after re-opening; override Markdown and Monaco, cannot just assert that file path has switched.
  const leaves=()=>{const result=[];core.app.workspace.eachLeaves(leaf=>{result.push(leaf);});return result;};
  await travel(1);assert(files.current_file()===a,'关闭压力从Markdown开始');
  for(let round=0;round<20;round++){
   const old_code=leaves().find(leaf=>leaf.view.file_path===code);assert(!!old_code,'源码标签确实存在 '+round);
   const old_model=old_code.view.editor.focused_editor().getModel();
   assert(await files.close_leaf(old_code),'源码关闭成功 '+round);assert(old_model.isDisposed(),'关闭释放最后源码模型 '+round);
   await pause(150);await travel(-1);assert(files.current_file()===code,'关闭源码后返回 '+round);
   const source_view=core.app.workspace.activeLeaf;
   assert(source_view!==old_code,'源码重开创建新视图 '+round);
   assert(source_view.view.editor.focused_editor().getPosition().lineNumber===31,'源码重开位置 '+round);
   const old_md=leaves().find(leaf=>path.normalize(leaf.state.path).toLowerCase()===path.normalize(a).toLowerCase());assert(!!old_md,'Markdown标签确实存在 '+round+' '+JSON.stringify(leaves().map(leaf=>leaf.state.path)));assert(await files.close_leaf(old_md),'Markdown关闭成功 '+round);
   await pause(150);await travel(1);assert(files.current_file()===a,'关闭Markdown后前进 '+round);
   assert(core.app.workspace.activeLeaf!==old_md,'Markdown重开创建新视图 '+round);
  }
  // First close non-active source, finally close active target, avoid automatic activation of other files as new navigation.
  const final_leaf=core.app.workspace.activeLeaf;
  for(const leaf of leaves())if(leaf!==final_leaf){assert(await files.close_leaf(leaf),'关闭其余文件');await pause(150);}
  assert(await files.close_leaf(final_leaf),'关闭最后活动文件');
  await pause(650);samples.push({empty:leaves().map(leaf=>leaf.state.path)});
  assert(leaves().every(leaf=>leaf.state.path.startsWith('typ://core.empty/')),'关闭全部编辑器后仅保留空视图');
  await travel(-1);assert(files.current_file()===code,'空编辑区后退重开源码');
  await travel(1);assert(files.current_file()===a,'空编辑区恢复后仍能前进Markdown');
  await travel(-1);assert(files.current_file()===code,'关闭全部后继续后退源码');
  const left=core.app.workspace.activeLeaf;
  await files.open_file(code,{line:60,column:4},'right');await pause(600);const right=core.app.workspace.activeLeaf;
  assert(left!==right&&left.parent!==right.parent,'同源码在独立编辑组打开');
  await travel(-1);assert(core.app.workspace.activeLeaf===left,'跨组后退恢复原编辑组');
  assert(left.view.editor.focused_editor().getPosition().lineNumber===31,'原编辑组光标不被另一组覆盖');
  await travel(1);assert(core.app.workspace.activeLeaf===right,'跨组前进恢复目标编辑组');
  assert(right.view.editor.focused_editor().getPosition().lineNumber===60,'目标组保留明确行列');
  await files.open_file(a);await pause(650);
  const main_leaf=core.app.workspace.activeLeaf;
  await files.open_file(b,undefined,'right');await pause(700);
  const preview_link=main_leaf.view.containerEl.querySelector('a[href*="nav_b"]');
  assert(!!preview_link,'非活动Markdown分栏存在链接');
  let opened_links=0;const original_open_link=core.app.openLink;core.app.openLink=function(...args){opened_links++;return original_open_link.apply(this,args);};
  preview_link.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,button:0}));await pause(200);
  core.app.openLink=original_open_link;
  assert(opened_links===0&&File.bundle.filePath===b,'仅click不调用非活动分栏链接导航');
  preview_link.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,button:0}));await pause(850);
  assert(File.bundle.filePath===a&&main_leaf.view.isEditor(),'普通左键链接按下进入来源分栏编辑');
  const edit_link=document.querySelector('#write a[href*="nav_b"]');
  edit_link.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,button:0}));await pause(200);
  assert(File.bundle.filePath===a,'进入编辑后普通链接点击不打开目标');
  await files.open_file(code,{line:60,column:4},'active');await pause(600);
  const current_leaf=core.app.workspace.activeLeaf;
  let failed=false;try{await files.open_file(path.join(base,'workspace/missing.md'));}catch{failed=true;}
  assert(failed&&core.app.workspace.activeLeaf===current_leaf,'失效链接不替换当前编辑器');
  await travel(-1);assert(File.bundle.filePath===a,'失效链接不污染返回位置');
  for(const [file,value]of originals)assert(fs.readFileSync(file,'utf8')===value,'导航未修改正文 '+path.basename(file));
  assert(!File.changeCounter.isDocumentEdited(),'导航未产生Markdown草稿');
  fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'PASS',checks,samples,limits:'原始Typora1.14.10正式构建，DOM合成鼠标事件、内部链接入口和公共历史命令；未模拟操作系统物理鼠标/键盘，不代表真人输入或跨平台验收'},null,2));
 }catch(error){samples.push(snapshot());fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'ERROR',error:String(error.stack||error),checks,samples},null,2));}
})();
