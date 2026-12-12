// Open distinct native image windows and keep the source document interactive on a private desktop.
(async () => {
  const fs=reqnode('fs'),path=reqnode('path'),base=__CASE_ROOT__,qa=window.media_window_qa;
  const checks=[],results={};
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const wait=async (fn,label)=>{
    for(let i=0;i<150;i++){if(await fn())return;await pause(50);}
    throw Error(label);
  };
  const check=(condition,label)=>{if(!condition)throw Error(label);checks.push(label);};
  const same_view=(a,b)=>a.id===b.id&&a.hwnd===b.hwnd&&a.src===b.src&&a.scale===b.scale&&a.x===b.x&&a.y===b.y;
  const root=path.join(base,'workspace'),source_path=path.join(root,'focus.md');
  const markdown='# Window focus\n\n![Embedded](focus.png)\n\n[Linked PNG](focus.png)\n\nOriginal note.\n\n'+
    Array.from({length:80},(_,i)=>'Paragraph '+i+'.').join('\n\n')+'\n';
  function make_png(name,width,height) {
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    canvas.getContext('2d').fillRect(0,0,width/2,height/2);
    const bytes=reqnode('buffer').Buffer.from(canvas.toDataURL('image/png').split(',')[1],'base64');
    fs.writeFileSync(path.join(root,name),bytes);return bytes;
  }
  try {
    const bytes=make_png('focus.png',1600,1000); make_png('other.png',910,450);
    fs.writeFileSync(source_path,markdown);
    const app=window[Symbol.for('typora-code:workspace')].app,files=app[Symbol.for('linux-note.workspace-files@v1')].host;
    await wait(()=>fs.existsSync(path.join(base,'window_bounds_ready.json')),'Private source window bounds');
    await files.open_file(source_path);
    const original=await qa.identify();
    const source_input=async (kind,options={})=>{
      const r=await qa.input(kind,{hwnd:original.hwnd,...options});
      if(!r.delivered)throw Error('Source window rejected '+kind);
      return r.window;
    };
    const double_click=element=>element.dispatchEvent(new MouseEvent('dblclick',{button:0,bubbles:true}));
    const embed=()=>document.querySelector('#write img[alt="Embedded"]');
    await wait(()=>embed()?.naturalWidth===1600,'Embedded source decoded');
    double_click(embed());
    const first=await qa.next();
    const initial=await qa.call(first,'snapshot');
    check(initial.width===1600&&initial.hwnd!==original.hwnd&&!document.querySelector('.reading-media-viewer'),'The enlarged image occupies a separate top-level window');
    await qa.call(first,'zoom-in');
    await qa.native(first,'focus_window');
    const canvas=initial.canvas;
    await qa.native(first,'drag',{x:canvas.x+canvas.width/2,y:canvas.y+canvas.height/2,dx:80,dy:50,steps:5,interval:12});
    const before=await qa.call(first,'snapshot');
    check(before.scale>initial.scale&&before.x>60&&before.y>30,'Zoom and pan change the image window');
    await qa.native(first,'switch_application');
    await wait(async()=>{
      const state=await qa.call(first,'snapshot');
      const last=state.focus.slice(-2);
      return last.length===2&&last[0].trusted&&!last[0].focused&&last[0].type==='blur'&&last[1].trusted&&last[1].focused&&last[1].type==='focus';
    },'Real cross-process blur and focus');
    check(same_view(before,await qa.call(first,'snapshot')),'Switching applications preserves the same image, zoom and pan');
    const bar=before.titlebar;
    const placement=await qa.native(first,'inspect_window',{x:bar.left+bar.width/2,y:bar.top+bar.height/2});
    check(placement.hit===2,'The native window manager recognizes the image title bar as draggable');
    const moved=await qa.native(first,'move_window');
    const source_after_move=await source_input('inspect_window');
    results.movement={original,placement,moved,source_after_move};
    check((placement.x!==moved.x||placement.y!==moved.y)&&original.x===source_after_move.x&&original.y===source_after_move.y,'The image HWND moves independently of the document HWND');
    if(moved.screens>1)check(placement.screen!==moved.screen,'Moved to a different monitor');
    await source_input('focus_window');
    const content=document.querySelector('content'),start=content.scrollTop,write=document.querySelector('#write');
    const reading_area=content.getBoundingClientRect();
    await source_input('wheel',{x:reading_area.left+reading_area.width/2,y:reading_area.top+reading_area.height/2,delta:-240});
    await wait(()=>content.scrollTop>start+5,'Native wheel scrolled the source');
    const note=[...write.querySelectorAll('p')].find(node=>node.textContent.trim()==='Original note.');
    note.scrollIntoView({block:'center'});
    const range=document.createRange();range.selectNodeContents(note);getSelection().removeAllRanges();getSelection().addRange(range);
    document.execCommand('insertText',false,'Edited note.');
    const expected=markdown.replace('Original note.','Edited note.');
    await wait(()=>File.changeCounter.isDocumentEdited(),'Native editor accepts text with an image open');
    await files.save_active();await wait(()=>fs.readFileSync(source_path,'utf8')===expected,'Saved source text');
    check(same_view(before,await qa.call(first,'snapshot')),'The document scrolls, edits and saves while the enlarged image stays in place');
    write.querySelector('a[href="focus.png"]').scrollIntoView({block:'start'});
    const entry=()=>[...document.querySelectorAll('.reading-image-open')].find(node=>node.getAttribute('aria-label')?.includes('Linked PNG'));
    await wait(()=>entry()&&!entry().disabled&&!entry().hidden,'Visible linked image entry');entry().click();
    const second=await qa.next([first]),second_before=await qa.call(second,'snapshot');
    check(second_before.width===1600&&new Set([first,second]).size===2&&second_before.hwnd!==before.hwnd,'Opening the same PNG again creates a second image window');
    await files.open_file(path.join(root,'other.png'));
    const other=()=>[...document.querySelectorAll('.workspace-preview-image img')].find(node=>node.getClientRects().length&&node.naturalWidth===910);
    await wait(other,'A different standalone image is available');double_click(other());
    const third=await qa.next([first,second]),third_before=await qa.call(third,'snapshot');
    check(third_before.width===910&&new Set([before.hwnd,second_before.hwnd,third_before.hwnd]).size===3,'Three independent image windows are simultaneously open');
    await qa.call(third,'zoom-in');
    check(same_view(second_before,await qa.call(second,'snapshot'))&&same_view(before,await qa.call(first,'snapshot')),'The other windows retain their individual zoom and pan');
    await qa.close(second);await qa.close(third,true);
    check(qa.list().length===1&&same_view(before,await qa.call(first,'snapshot')),'Close and Escape affect only the corresponding image window');
    check(fs.readFileSync(path.join(root,'focus.png')).equals(bytes),'The original PNG bytes are intact');
    results.views=[before,second_before,third_before].map(({id,hwnd,width,scale,x,y})=>({id,hwnd,width,scale,x,y}));
    await qa.call(first,'after-parent-exit',{source_hwnd:original.hwnd,checks,results});
    await JSBridge.invoke('window.close');
  } catch(error) {
    fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'ERROR',error:String(error.stack||error),checks,results},null,2));
  }
})();
