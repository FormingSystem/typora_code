// Original host, exclusive repository, actual diff layout and confirmed file writes.
(async()=>{
 const fs=reqnode('fs'),path=reqnode('path'),cp=reqnode('child_process'),base=__CASE_ROOT__,root=path.join(base,'workspace'),checks=[];
 let panel;
 const pause=ms=>new Promise(r=>setTimeout(r,ms)),wait=async fn=>{for(let i=0;i<600;i++){if(fn())return;await pause(30);}throw Error('Native interaction timeout');},assert=(v,label)=>{if(!v)throw Error(label);checks.push(label);};
 async function verify_wrapped_source_anchor(app,git){
  const filename='wrapped-anchor.md',file=path.join(root,filename);
  const text=Array.from({length:120},(_,i)=>'## Section '+i+'\n\nParagraph '+i+' '+('long line '.repeat(55))+'\n\n').join('');
  fs.writeFileSync(file,text,'utf8');git(['add','--',filename]);fs.writeFileSync(file,text.replace('Paragraph 60','Changed 60'),'utf8');
  await panel.refresh();await panel.workbench.open_file({path:filename,status:'M'},'INDEX','WORKTREE');
  const editor=app.workspace.activeLeaf.view.editor;
  await editor.set_markdown_mode(true);
  await wait(()=>editor.markdown_preview?.container.dataset.ready==='true');
  for(const [side,line] of [['right',241],['left',301]]){
   editor.markdown_preview.restore({side,line,fraction:0});
   const before=editor.capture_content_anchor();
   await editor.set_markdown_mode(false);
   await pause(350);
   const view=side==='right'?editor.editor.getModifiedEditor():editor.editor.getOriginalEditor();
   const visible=view.getVisibleRanges()[0].startLineNumber;
   assert(Math.abs(before.line-line)<=2&&Math.abs(visible-before.line)<=2,'Wrapped source retains '+side+' line '+line+' after Monaco reflow (visible '+visible+')');
   await editor.set_markdown_mode(true);
   await wait(()=>editor.markdown_preview.container.dataset.ready==='true');
  }
 }
 try{
  const core=window[Symbol.for('typora-code:workspace')],app=core.app;
  await wait(()=>fs.existsSync(path.join(base,'window_bounds_ready.json'))&&!File.isFileLoading());
  const git=args=>cp.execFileSync('git',['-c','user.name=Native QA','-c','user.email=native@example.invalid','-c','commit.gpgsign=false','-c','core.hooksPath=.git/unused_hooks',...args],{cwd:root,windowsHide:true});
  git(['config','core.autocrlf','true']);
  const file='long.md',target=path.join(root,file),original='Long source '.repeat(120)+'\n';fs.writeFileSync(target,original);git(['add','--',file]);git(['commit','-m','test: native source wrapping']);fs.writeFileSync(target,original+'Changed\n');
  app.commands.run('linux_note:git_graph');await wait(()=>app.workspace.activeLeaf?.view.panel?.loaded);panel=app.workspace.activeLeaf.view.panel;await wait(()=>!panel.pending);
  await panel.workbench.open_file({path:file,status:'M'},'INDEX','WORKTREE',[{path:file,status:'M'}]);await wait(()=>!!app.workspace.activeLeaf?.view.editor?.editor?.getLineChanges());
  const diff_leaf=app.workspace.activeLeaf,diff=diff_leaf.view.editor;diff.set_markdown_mode(false);diff.apply_wrap(true);diff.editor.updateOptions({renderSideBySide:true,useInlineViewWhenSpaceIsLimited:true});
  for(let i=0;i<20;i++){for(const width of [400,1000]){diff.body.style.width=width+'px';diff.editor.layout({width,height:600});await pause(50);}for(const editor of [diff.editor.getOriginalEditor(),diff.editor.getModifiedEditor()])assert(editor.getScrollWidth()<=editor.getLayoutInfo().width+2,'wrapped side cycle '+i);}
  diff.body.style.width='';
  for(let i=0;i<20;i++){
   fs.writeFileSync(target,original+'Changed '+i+'\n');
   await panel.refresh();
   const action=panel.workbench.groups.querySelector('[data-scm-group="changes"] [data-file="long.md"] [data-scm-file-action="discard"]');
   assert(action&&!action.disabled,'Changes row offers restore '+i);
   action.click();
   await wait(()=>document.querySelector('[data-git-discard-state=ready]'));
   const choice=document.querySelector('[data-git-discard-scope=all]');
   assert(!!choice&&!choice.disabled,'confirmation available '+i);
   choice.click();
   await wait(()=>!panel.writing&&!panel.pending&&!document.querySelector('[data-git-discard-state]'));
   assert(fs.readFileSync(target,'utf8').replace(/\r\n/g,'\n')===original,'confirmed disk restoration '+i);
   assert(!panel.state.changes.some(item=>item.path===file),'refreshed file status '+i);
   await wait(()=>diff.editor.getModifiedEditor().getValue().replace(/\r\n/g,'\n')===original);
   assert(app.workspace.activeLeaf===diff_leaf,'restore updates the worktree comparison in its existing tab '+i);
  }
  const opened_file='opened.txt',opened_path=path.join(root,opened_file);
  fs.writeFileSync(opened_path,'staged text\n');
  git(['add','--',opened_file]);
  fs.writeFileSync(opened_path,'worktree text\n');
  const files=app[Symbol.for('linux-note.workspace-files@v1')].host;
  await files.open_file(opened_path);
  await wait(()=>app.workspace.activeLeaf.view?.loaded);
  const leaf=app.workspace.activeLeaf,model=leaf.view.editor.models[0];
  assert(model.getValue().trim()==='worktree text','open source starts with the worktree version');
  await panel.refresh();
  panel.workbench.groups.querySelector('[data-scm-group="changes"] [data-file="opened.txt"] [data-scm-file-action="discard"]').click();
  await wait(()=>document.querySelector('[data-git-discard-state=ready]'));
  document.querySelector('[data-git-discard-scope=all]').click();
  await wait(()=>!panel.writing&&!panel.pending&&!document.querySelector('[data-git-discard-state]'));
  assert(fs.readFileSync(opened_path,'utf8').trim()==='staged text','disk restores the indexed version');
  await wait(()=>model.getValue().trim()==='staged text');
  assert(leaf.view.editor.models[0]===model&&!files.editor_state(leaf).dirty,'open source reflects restoration without replacing its model or creating a draft');
  assert(git(['show',':opened.txt']).toString().trim()==='staged text','staged content survives restore');
  const note='opened.md',note_path=path.join(root,note);
  fs.writeFileSync(note_path,'# Staged note\n');
  git(['add','--',note]);
  fs.writeFileSync(note_path,'# Worktree note\n');
  await files.open_file(note_path);
  await wait(()=>File.bundle.filePath===note_path&&!File.isFileLoading()&&File.editor.getMarkdown().includes('Worktree note'));
  await panel.refresh();
  panel.workbench.groups.querySelector('[data-scm-group="changes"] [data-file="opened.md"] [data-scm-file-action="discard"]').click();
  await wait(()=>document.querySelector('[data-git-discard-state=ready]'));
  document.querySelector('[data-git-discard-scope=all]').click();
  await wait(()=>!panel.writing&&!panel.pending&&!document.querySelector('[data-git-discard-state]'));
  assert(fs.readFileSync(note_path,'utf8').trim()==='# Staged note','Markdown disk content restores from the index');
  await wait(()=>File.bundle.filePath===note_path&&File.editor.getMarkdown().includes('Staged note'));
  assert(!File.changeCounter.isDocumentEdited(),'active Markdown shows restored content without creating a draft');
  await verify_wrapped_source_anchor(app,git);
  fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'PASS',checks,scope:'Original host with DOM commands/clicks, actual Git and layout; no physical OS input or user files'},null,2));
 }catch(error){fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'ERROR',error:String(error.stack),checks,notice:panel?.workbench.notice.textContent,pending:panel?.pending,writing:panel?.writing,dirty:File.changeCounter.isDocumentEdited(),can_change:panel?.host.can_change_files(),changes:panel?.state?.changes,git_status:cp.execFileSync('git',['status','--porcelain=v1'],{cwd:root,windowsHide:true}).toString(),git_diff:cp.execFileSync('git',['diff','--','long.md'],{cwd:root,windowsHide:true}).toString(),git_config:cp.execFileSync('git',['config','--get','core.autocrlf'],{cwd:root,windowsHide:true}).toString()},null,2));}
})();
