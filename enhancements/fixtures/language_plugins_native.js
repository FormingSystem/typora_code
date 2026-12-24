// Native first-party setup and first navigation start without a downloaded language server.
(async()=>{
 const fs=reqnode('fs'),path=reqnode('path'),base=__CASE_ROOT__,checks=[],mouse_events=[];
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 let progress=()=>undefined,update_progress=()=>{};
 const started=Date.now(),stages=[];
 const record_progress=stage=>{
  const language=progress(),elapsed_ms=Date.now()-started;
  const previous=stages.at(-1);
  if(previous?.stage!==stage||previous.message!==language?.message)
   stages.push({stage,elapsed_ms,message:language?.message});
  fs.writeFileSync(path.join(base,'language_progress.json'),JSON.stringify({stage,checks,language,elapsed_ms,stages},null,2));
 };
 const wait=async(fn,label,limit_ms=120000)=>{const deadline=Date.now()+limit_ms;for(let index=0;Date.now()<deadline;index++){if(index%300===0)record_progress(label);if(fn())return;await pause(50);}throw Error(label);};
 const assert=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
 try{
  await wait(()=>fs.existsSync(path.join(base,'window_bounds_ready.json')),'window ready');
  const core=window[Symbol.for('typora-code:workspace')];await wait(()=>core.app.language_support&&core.app.extensions,'independent language service');
  const service=core.app.language_support;
  progress=()=>{const entry=service.list().find(item=>item.id==='typora_code.language_cmake');return entry&&{enabled:entry.enabled,busy:entry.busy,message:entry.message,error:entry.error,installed:!!entry.record};};
  record_progress('language registry ready');await service.ready;
  core.app.extensions.open();assert(document.querySelectorAll('.language-support-row').length===9,'nine independent language entries');
  assert(!document.querySelector('.workspace-community-manager'),'language view does not mount community manager');
  const cancelled_id='typora_code.language_java',cancelled=()=>service.list().find(item=>item.id===cancelled_id);
  const cancel_row=document.querySelector('[data-workspace-row-key="'+cancelled_id+'"]');
  cancel_row.querySelector('.language-support-install').click();
  await wait(()=>cancelled().installed&&cancelled().busy,'Java install in progress',15000);
  cancel_row.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
  const cancel_panel=document.querySelector('.language-support-settings');
  const cancel_button=[...cancel_panel.querySelectorAll('button')].find(button=>button.textContent==='取消下载 / 安装');
  assert(cancel_button&&!cancel_button.disabled,'cancel an active installation from language settings');
  cancel_button.click();
  await wait(()=>!cancelled().busy&&!cancelled().use_environment,'cancelled and persisted',20000);
  assert(!cancelled().error&&!cancelled().message&&!cancelled().record,'cancelled job leaves no error or tool record');
  await service.uninstall(cancelled_id);
  await wait(()=>!cancel_panel.isConnected,'uninstalled language settings closed');
  assert(!cancelled().installed&&!cancelled().error,'uninstalled cancelled entry stays clean');
  const id='typora_code.language_cmake',files=core.app[Symbol.for('linux-note.workspace-files@v1')].host;
  const sample=path.join(base,'workspace','CMakeLists.txt'),helper=path.join(base,'workspace','helpers.cmake');
  fs.writeFileSync(sample,'set(PYTHON_EXECUTABLE python)\nmessage("${PYTHON_EXECUTABLE}")\ninclude(helpers.cmake)\nmessage("${PROJECT_VAR}")\nproject_command()\nexecute_process(COMMAND tool OUTPUT_VARIABLE WORDSIZE)\nmessage(${WORDSIZE})\n');fs.writeFileSync(path.join(base,'workspace','definitions.cmake'),'set(PROJECT_VAR yes)\nfunction(project_command)\nendfunction()\n');fs.writeFileSync(helper,'function(sample)\nendfunction()\n');
  await files.open_file(sample);await wait(()=>core.app.workspace.activeLeaf.view?.loaded,'CMake source ready');
  const editor=core.app.workspace.activeLeaf.view.editor.focused_editor();
  const row=document.querySelector('[data-workspace-row-key="'+id+'"]');row.querySelector('.language-support-install').click();
  await wait(()=>service.list().find(item=>item.id===id).enabled,'installation registered');
  await pause(100);const available=document.querySelectorAll('.language-support-items')[1],mutations=[];const observer=new MutationObserver(records=>mutations.push(...records));observer.observe(available,{subtree:true,childList:true,attributes:true,characterData:true});
  update_progress=service.subscribe(()=>record_progress('installation progress'));
  editor.setPosition({lineNumber:2,column:15});editor.focus();editor.getDomNode().dispatchEvent(new KeyboardEvent('keydown',{key:'F12',bubbles:true}));
  const current=()=>service.list().find(item=>item.id===id);
  await wait(()=>{
   const state=current();
   return state.error || state.record;
  },'automatic managed installation',660000);
  update_progress();record_progress(current().error?'installation failed':'managed record visible');
  observer.disconnect();assert(mutations.length===0,'actual automatic download leaves available subtree unchanged');
  const record=current().record;assert(record&&fs.existsSync(record.command),'install automatically downloads CMake: '+current().message);
  await wait(()=>editor.getPosition().lineNumber===1,'first definition waits for automatic setup');
  assert(!current().busy&&!current().error,'first definition arrives only after CMake setup completes');
  assert(editor.getPosition().lineNumber===1,'pending F12 reaches variable definition after preparation');
  editor.setPosition({lineNumber:3,column:14});editor.focus();editor.getDomNode().dispatchEvent(new KeyboardEvent('keydown',{key:'F12',bubbles:true}));
  const installation_progress=progress;
  let expected=helper;
  progress=()=>{
   const leaf=core.app.workspace.activeLeaf;
   return {...installation_progress(),active:files.editor_state(leaf).file_path,position:leaf.view.editor?.focused_editor?.()?.getPosition(),expected};
  };
  await wait(()=>files.editor_state(core.app.workspace.activeLeaf).file_path===helper,'cross-file definition');assert(true,'CMake include opens exact helper file');
  for(const [line,column,target,target_line]of [[4,15,path.join(base,'workspace','definitions.cmake'),1],[5,6,path.join(base,'workspace','definitions.cmake'),2],[7,13,sample,6]]){
   expected=sample;
   await files.open_file(sample);await wait(()=>core.app.workspace.activeLeaf.view?.loaded,'source ready for project definition');
   expected=target;
   const active=core.app.workspace.activeLeaf.view.editor.focused_editor();active.revealLine(line);active.focus();await pause(100);
   const point=active.getScrolledVisiblePosition({lineNumber:line,column}),rect=active.getDomNode().getBoundingClientRect(),x=rect.left+point.left+2,y=rect.top+point.top+point.height/2,node=document.elementFromPoint(x,y);
   const events=[active.onMouseDown(event=>mouse_events.push({kind:'down',ctrl:event.event.ctrlKey,trusted:event.event.browserEvent.isTrusted,type:event.target.type,position:event.target.position})),active.onMouseUp(event=>mouse_events.push({kind:'up',ctrl:event.event.ctrlKey,trusted:event.event.browserEvent.isTrusted,type:event.target.type,position:event.target.position}))];
   fs.writeFileSync(path.join(base,'native_input_request.json'),JSON.stringify({id:'cmake_'+line,kind:'ctrl_click',x,y,width:innerWidth,height:innerHeight}));
   await wait(()=>{try{const receipt=JSON.parse(fs.readFileSync(path.join(base,'native_input_result.json'),'utf8').replace(/^\uFEFF/,''));return receipt.id==='cmake_'+line&&receipt.delivered;}catch{return false;}},'native Ctrl input delivered');
   await wait(()=>files.editor_state(core.app.workspace.activeLeaf).file_path===target&&core.app.workspace.activeLeaf.view.editor.focused_editor().getPosition().lineNumber===target_line,'native CMake project Ctrl+click '+line);assert(true,'native source Ctrl+click reaches project definition from line '+line);for(const event of events)event.dispose();assert(mouse_events.slice(-2).every(event=>event.ctrl&&event.trusted),'trusted native Ctrl input '+line);
  }
  const profile=service.profile(id,path.dirname(sample),'cmake');assert(profile.initialization_options.semantic_token===false,'CMake managed profile keeps TextMate syntax coloring independent of LSP navigation');
  core.app.extensions.open();row.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
  await wait(()=>document.querySelector('.language-support-settings'),'independent settings');
  const click=(label,scope=document)=>{const button=[...scope.querySelectorAll('button')].find(item=>item.textContent===label);assert(button&&!button.disabled,'enabled action: '+label);button.click();};
  const panel=document.querySelector('.language-support-settings');assert(!panel.closest('.workspace-community-settings-root'),'settings do not use community SettingTab');
  click('配置外部工具及语言参数…',panel);await pause(100);click('将已安装工具链填入配置草稿');assert(document.querySelector('[data-field=command]').value===record.command,'managed command in optional draft');
  window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));window.dispatchEvent(new KeyboardEvent('keyup',{key:'Escape',bubbles:true}));await pause(100);assert(!document.querySelector('.source-outline-settings'),'cancel advanced draft');
  for(const theme of ['night.css','github.css']){await JSBridge.invoke('setting.setCurTheme',theme,theme==='night.css'?'Night':'Github');File.setTheme(theme);await pause(250);const input=panel.querySelector('input[type=checkbox]');input.focus();assert(document.activeElement===input,'settings keyboard focus: '+theme);const box=panel.querySelector('.git-graph-dialog').getBoundingClientRect();assert(box.width>100&&box.left>=0&&box.right<=innerWidth+1&&box.bottom<=innerHeight+1,'settings viewport bounds: '+theme);}
  click('清除受管分析环境',panel);assert(current().removing&&current().busy,'clear owns the language lifecycle');let rejected=false;try{await service.retry(id);}catch{rejected=true;}assert(rejected,'retry cannot race with clear');await wait(()=>!current().record&&!current().busy,'clear environment');assert(!fs.existsSync(record.directory)&&!panel.querySelector('input[type=checkbox]').checked,'clear opts out and removes only owned files');
  await service.set_enabled(id,false);await service.set_enabled(id,true);await pause(500);assert(!current().record&&!current().busy,'re-enable respects cleared automatic opt-out');
  await service.uninstall(id);assert(!current().installed,'independent uninstall removes registration');assert(!core.app.community_plugins.service.list().some(item=>item.id===id),'language was never registered in community');
  core.app.extensions.open();
  fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'PASS',checks,mouse_events,stages,limits:'Windows x64 original Typora 1.14.10; real CMake server, trusted HWND Ctrl+click, synthetic F12 and real download; Chromium input events are independently tested. Dynamic CMake evaluation remains unsupported.'},null,2));
 }catch(error){update_progress();fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'ERROR',checks,mouse_events,stages,error:String(error.stack)},null,2));}
})();
