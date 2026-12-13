// Use the real host CodeMirror to create a cursor and selection; do not modify the user document.
(async()=>{
 const fs=reqnode('fs'),path=reqnode('path'),base=__CASE_ROOT__,checks=[],samples=[];
 const core=window[Symbol.for('typora-code:workspace')],files=core.app[Symbol.for('linux-note.workspace-files@v1')].host;
 const pause=ms=>new Promise(r=>setTimeout(r,ms)),assert=(v,label)=>{if(!v)throw Error(label);checks.push(label);};
 const wait=async(fn,label)=>{for(let i=0;i<300;i++){if(fn())return;await pause(30);}throw Error(label);};
 const text='# 编辑状态\n\n```c\np = rcu_dereference(table[id]);\nconst char *s = "hello";\n```\n\n```bash\nmkdir -p build/learning-tools\necho $?\n```\n\n```\np = plain;\n```\n',file=path.join(base,'workspace/editor.md');
 try{
  await wait(()=>fs.existsSync(path.join(base,'window_bounds_ready.json')),'窗口准备');fs.writeFileSync(file,text);await files.open_file(file);
  await wait(()=>document.querySelector('.md-fences[lang=c] .CodeMirror')?.CodeMirror,'原生围栏');
  // Modern themes use the editor defaults. The 2026 profiles override these colors.
  const palettes={
   dark:['vscode_default_dark.css','rgb(174, 175, 173)','rgb(38, 79, 120)','rgb(58, 61, 65)'],
   light:['vscode_default_light.css','rgb(0, 0, 0)','rgb(173, 214, 255)','rgb(229, 235, 241)'],
   dark_2026:['vscode_2026_default_dark.css','rgb(187, 190, 191)','rgba(39, 103, 130, 0.867)','rgba(39, 103, 130, 0.376)'],
   light_2026:['vscode_2026_default_light.css','rgb(32, 32, 32)','rgba(0, 105, 204, 0.25)','rgba(0, 105, 204, 0.1)'],
   night:['night.css','rgb(174, 175, 173)','rgb(38, 79, 120)','rgb(58, 61, 65)']
  };
  for(const mode of ['dark','light','dark_2026','light_2026','night','dark']){
   const [theme,caret,focused,blurred]=palettes[mode];
   ClientCommand.setTheme(theme,theme);
   const root=document.documentElement;
   await wait(()=>root.dataset.workspaceCodeTheme===(mode==='night'?'dark':mode),'theme '+mode+' '+root.dataset.workspaceCodeTheme);
   samples.push({theme,mode:root.dataset.workspaceCodeTheme,href:document.querySelector('#theme_css').href,css:getComputedStyle(root).getPropertyValue('--workspace-code-theme')});
   for(const lang of ['c','bash','plain']){
    const fence=(lang==='plain'?[...document.querySelectorAll('.md-fences')].find(n=>!n.getAttribute('lang')):document.querySelector('.md-fences[lang='+lang+']'));fence.scrollIntoView({block:'center'});await pause(250);
    const node=fence.querySelector('.CodeMirror'),cm=node.CodeMirror;cm.refresh();cm.setOption('cursorBlinkRate',0);cm.focus();cm.setCursor({line:0,ch:4});await pause(150);
    await wait(()=>node.classList.contains('CodeMirror-focused'),'focus '+mode+' '+lang);
    const before=cm.getValue(),cursor=node.querySelector('.CodeMirror-cursor');assert(!!cursor,'真实光标 '+mode+' '+lang);
    const color=getComputedStyle(cursor).borderLeftColor;assert(color===caret,'光标颜色 '+mode+' '+lang+' '+color);
    cm.setSelection({line:0,ch:0},{line:0,ch:10});await pause(150);
    const selected=node.querySelector('.CodeMirror-selected');assert(!!selected,'真实选区 '+mode+' '+lang);
    const state=()=>JSON.stringify({mode,lang,paint:getComputedStyle(selected).backgroundColor,connected:selected.isConnected,active:document.hasFocus(),editor:cm.hasFocus(),classes:node.className});
    assert(getComputedStyle(selected).backgroundColor===focused,'聚焦选区 '+state());
    assert([...node.querySelectorAll('.CodeMirror-line')].every(n=>getComputedStyle(n).backgroundColor==='rgba(0, 0, 0, 0)'),'行背景不遮选区 '+mode+' '+lang);
    cm.getInputField().blur();await pause(80);assert(getComputedStyle(selected).backgroundColor===blurred,'失焦选区 '+state());
    assert(cm.getValue()===before,'内容保持 '+mode+' '+lang);samples.push({mode,lang,color,selected:getComputedStyle(selected).backgroundColor});
    cm.focus();cm.setCursor({line:0,ch:4});
   }
   fs.writeFileSync(path.join(base,'capture_request.json'),JSON.stringify({stage:'editor_'+mode}));await pause(300);
  }
  assert(fs.readFileSync(file,'utf8')===text,'磁盘正文不变');assert(document.querySelectorAll('#typora-code-official-code-theme').length===1,'主题样式唯一');
  fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'PASS',checks,samples,asset_sha256:reqnode('crypto').createHash('sha256').update(fs.readFileSync(path.join(window._options.userDataPath,'typora_code/workbench.js'))).digest('hex')},null,2));
 }catch(error){fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'ERROR',error:String(error.stack),checks,samples},null,2));}
})();
