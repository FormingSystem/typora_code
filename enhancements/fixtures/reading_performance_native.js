// Officially build the composite scenario of the original host; record program rolling and real hardware acceptance separately.
(async()=>{
 const fs=reqnode('fs'),path=reqnode('path'),cp=reqnode('child_process'),base=__CASE_ROOT__,checks=[],samples=[];
 const pause=ms=>new Promise(r=>setTimeout(r,ms)),assert=(v,label)=>{if(!v)throw Error(label);checks.push(label);};
 const wait=async fn=>{for(let i=0;i<400;i++){if(fn())return;await pause(50);}throw Error('reading audit timeout');};
 const core=window[Symbol.for('typora-code:workspace')],files=core.app[Symbol.for('linux-note.workspace-files@v1')].host,audit=window.__reading_audit;
 const report=(status,error)=>fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status,error,checks,samples},null,2));
 try{
  await pause(2400);
  // Retain the background rendering/source code comparison consistent with feedback; these are actual Git results, not empty placeholder nodes.
  const cwd=path.join(base,'workspace'),names=['review-a.md','review-b.md','review.js'];
  const before='# Review\n\n'+Array.from({length:180},(_,i)=>'paragraph '+i+'\n\n').join('');
  for(const name of names)fs.writeFileSync(path.join(cwd,name),name.endsWith('.js')?'// source\n'+Array.from({length:1000},(_,i)=>'const value_'+i+' = '+i+';\n').join(''):before);
  const git=args=>cp.execFileSync('git',['-c','user.name=Native QA','-c','user.email=native@example.invalid','-c','commit.gpgsign=false','-c','core.hooksPath=.git/unused_hooks',...args],{cwd,windowsHide:true});
  git(['add','--',...names]);git(['commit','-m','test: reading performance fixture']);
  for(const name of names)fs.appendFileSync(path.join(cwd,name),'\nchanged\n');
  core.app.commands.run('linux_note:git_graph');await wait(()=>core.app.workspace.activeLeaf?.view.panel?.loaded);const panel=core.app.workspace.activeLeaf.view.panel;await wait(()=>!panel.pending);await panel.refresh();
  for(const name of names){await panel.workbench.open_file({path:name,status:'M'},'INDEX','WORKTREE',[{path:name,status:'M'}]);await wait(()=>name.endsWith('.js')?!!core.app.workspace.activeLeaf.view.editor:core.app.workspace.activeLeaf.view.editor?.markdown_preview?.container.dataset.ready==='true');}
  assert(document.querySelectorAll('.git-markdown-comparison').length===2||[...document.querySelectorAll('.git-markdown-diff')].length===2,'两个后台Markdown比较存在');
  const target=path.join(base,'workspace/preview.md');fs.writeFileSync(target,'# Preview\n\n'+Array.from({length:100},(_,i)=>'## Section '+i+'\n\n'+('preview paragraph '.repeat(30))+'\n\n').join(''));
  for(const count of [20,100,1000]){
   const source=path.join(base,'workspace/reading-'+count+'.md');fs.writeFileSync(source,'# Reading\n\n[Preview](preview.md)\n\n'+Array.from({length:count},(_,i)=>'## Section '+i+'\n\n'+('reading paragraph 中文排版 '.repeat(20))+'\n\n').join(''));
   await files.open_file(source);await wait(()=>File.bundle.filePath===source&&!File.isFileLoading());await pause(1800);
   const link=document.querySelector('#write a'),range=document.createRange();range.selectNodeContents(link);getSelection().removeAllRanges();getSelection().addRange(range);
   const preview_body=()=>[...document.querySelectorAll('.workspace-link-dock .workspace-lookup-preview-body')]
    .find(body=>body.dataset.previewKind==='markdown'&&body.clientHeight>0&&body.scrollHeight-body.clientHeight>=600);
   await wait(preview_body);
   const pin=document.querySelector('.workspace-link-dock .workspace-link-preview-pin');
   if(pin?.getAttribute('aria-pressed')==='false')pin.click();
   assert(pin?.getAttribute('aria-pressed')==='true','预览在正文滚动前固定 '+count);
   await pause(1000);
   const main=document.querySelector('content');
   for(const name of ['main','preview','idle',...(count===1000?['host-state']:[])]){
    main.scrollTop=main.scrollHeight-main.clientHeight-2500;await pause(300);
    if(name==='preview')await wait(preview_body);
    const node=name==='main'?main:name==='preview'?preview_body():null;
    if(name==='preview')node.scrollTop=0;
    if(node)assert(node.clientHeight>0&&node.scrollHeight-node.clientHeight-node.scrollTop>=600,'可滚动范围 '+count+' '+name);
    const movement={down:0,up:0,start:node?.scrollTop};
    let position=movement.start;
    audit.stats={};audit.bounds=0;audit.ranges=0;audit.styles=0;const frames=[];let last=performance.now(),running=true;
    const frame=now=>{frames.push(now-last);last=now;if(running)requestAnimationFrame(frame);};requestAnimationFrame(frame);audit.enabled=true;
    for(let i=0;i<100;i++){
     if(node)node.scrollTop=position+(i<50?12:-12);
     if(name==='host-state')document.body.classList.toggle('qa-host-state',!!(i%2));
     await pause(16);
     if(node){
      const next=node.scrollTop;
      if(i<50&&next>position)movement.down++;
      if(i>=50&&next<position)movement.up++;
      position=next;
     }
    }
    audit.enabled=false;running=false;
    samples.push({count,phase:name,movement:node?{...movement,end:position}:undefined,bounds:audit.bounds,ranges:audit.ranges,styles:audit.styles,frames:[...frames].sort((a,b)=>a-b),callbacks:Object.entries(audit.stats).sort((a,b)=>b[1].total-a[1].total)});report('RUNNING');
    if(node)assert(node.isConnected&&node.clientHeight>0&&movement.down===50&&movement.up===50,'双向各50次有效滚动 '+count+' '+name);
    assert(File.bundle.filePath===source,'正文身份保持 '+count+' '+name);
    if(!fs.existsSync(path.join(base,'baseline'))&&['main','preview'].includes(name))assert(audit.bounds<12000,'100次滚动布局读取有界 '+count+' '+name);
   }
   document.querySelector('.workspace-link-dock [aria-label="关闭预览"]')?.click();
  }
  report('PASS');
 }catch(error){audit.enabled=false;report('FAIL',String(error.stack||error));}
})();
