// R014.4. Measure real window commands in a private desktop, not Ctrl+wheel.
(async () => {
  const fs = reqnode('fs'), path = reqnode('path'), base = __CASE_ROOT__;
  const files = window[Symbol.for('typora-code:workspace')].app[Symbol.for('linux-note.workspace-files@v1')].host;
  const frame = reqnode('electron').webFrame, owner = document.querySelector('content'), root = document.querySelector('#write');
  const now = () => performance.now(), pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const next = () => new Promise(resolve => requestAnimationFrame(resolve));
  const checks = [], samples = [], cleanup = [];
  const assert = (test, label) => { if (!test) throw Error(label); checks.push(label); };
  const report = (status, error) => fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status,error,checks,samples},null,2));
  const wait = async (fn,label) => {
    const deadline = now()+12000;
    do { if (fn()) return; await pause(20); } while (now()<deadline);
    throw Error(label+' '+JSON.stringify({file:File.bundle.filePath,loading:File.isFileLoading(),paragraphs:root.querySelectorAll('p').length,text:root.textContent.slice(0,45),level:frame.getZoomLevel()}));
  };
  const close = (a,b) => Math.abs(a-b)<0.01;
  const p95 = values => values.slice().sort((a,b)=>a-b)[Math.ceil(values.length*.95)-1];
  const body_size = () => parseFloat(getComputedStyle(root).fontSize)*frame.getZoomFactor();
  let sequence = 0, active, previous, frame_id;
  const deliver = async payload => {
    const id = ++sequence;
    fs.writeFileSync(path.join(base,'native_input_request.json'),JSON.stringify({id,x:0,y:0,width:innerWidth,height:innerHeight,...payload}));
    await wait(() => {
      try {
        const receipt = JSON.parse(fs.readFileSync(path.join(base,'native_input_result.json'),'utf8').replace(/^\uFEFF/,''));
        return receipt.id === id && receipt.delivered;
      } catch { return false; }
    }, 'HWND delivery: '+payload.kind);
  };
  const observe = () => {
    const item = active?.keys.at(-1);
    if (!item || item.factor_ms!==undefined) return;
    const actual = frame.getZoomFactor();
    if (close(actual,Math.pow(1.2,item.target))) {
      item.factor = actual;
      item.factor_ms = now()-item.stamp;
    }
  };
  const tick = () => {
    const time = now();
    if (active?.keys.length) {
      active.gaps.push(time-previous);
      observe();
      for (const key of active.keys) if (key.frame_ms===undefined) key.frame_ms = time-key.stamp;
    }
    previous = time;
    frame_id=requestAnimationFrame(tick);
  };
  const probe = window.window_zoom_probe;
  try {
    await wait(()=>fs.existsSync(path.join(base,'window_bounds_ready.json'))&&document.documentElement.dataset.linuxNoteTyporaEnhancements==='ready','host ready');
    await pause(600);
    assert(probe && close(frame.getZoomLevel(),0),'default ratio and early input listener');
    const rect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function(...args) {
      if (active?.keys.length && this.parentElement===root) active.block_bounds++;
      return rect.apply(this,args);
    };
    cleanup.push(()=>{Element.prototype.getBoundingClientRect=rect;});
    const refresh = CodeMirror.prototype.refresh;
    CodeMirror.prototype.refresh = function(...args) {
      if (active?.keys.length) active.refreshes++;
      return refresh.apply(this,args);
    };
    cleanup.push(()=>{CodeMirror.prototype.refresh=refresh;});
    probe.record = event => {
      if (!active) return;
      observe();
      if (event.type==='keyup') {active.releases++; return;}
      const step=event.code==='Equal'?1:-1;
      active.target+=step;
      active.keys.push({step,target:active.target,stamp:event.timeStamp,dispatch_ms:now()-event.timeStamp});
    };
    const track_scroll=()=>{const key=active?.keys.at(-1);if(key)key.last_scroll_ms=now()-key.stamp;};
    owner.addEventListener('scroll',track_scroll);
    cleanup.push(()=>owner.removeEventListener('scroll',track_scroll));
    frame_id=requestAnimationFrame(tick);
    for (const [name,count,fences] of [['short',30,0],['long',1000,0],['fences',200,200]]) {
      const file=path.join(base,'workspace','window_zoom_'+name+'.md');
      const source=Array.from({length:count},(_,index)=>'Paragraph '+index+' '+('Keep this reading position. '.repeat(4))+'\n\n'+
        (fences?'~~~cpp\nint value_'+index+' = '+index+';\n~~~\n\n':'')).join('');
      fs.writeFileSync(file,source,'utf8');
      await files.open_file(file);
      await wait(()=>!File.isFileLoading()&&File.bundle.filePath===file&&root.querySelectorAll(':scope > p').length>=count,name+' open');
      const paragraph=root.querySelectorAll(':scope > p')[count/2];
      const center = () => {owner.scrollTop+=paragraph.getBoundingClientRect().top-owner.getBoundingClientRect().top-owner.clientHeight/3+4;};
      center();
      await pause(1500);
      if (fences) await wait(()=>paragraph.nextElementSibling.querySelector('.CodeMirror'),name+' code ready');
      const caret=document.createTreeWalker(paragraph,NodeFilter.SHOW_TEXT).nextNode();
      const selection=window.getSelection();selection.collapse(caret,1);
      await deliver({kind:'text',text:'Q'});
      await wait(()=>File.editor.getMarkdown().includes('PQaragraph'),name+' unsaved edit');
      const draft=File.editor.getMarkdown(),font=body_size();
      center();await pause(450);
      const line=document.createTreeWalker(paragraph,NodeFilter.SHOW_TEXT).nextNode();
      const point=document.createRange();point.setStart(line,1);point.setEnd(line,2);
      const position=()=>point.getBoundingClientRect().top-owner.getBoundingClientRect().top;
      const original=position();
      const snapshot=()=>({scroll:owner.scrollTop,height:owner.scrollHeight,mounted:root.querySelectorAll('.md-fences .CodeMirror').length,focus:root.contains(document.activeElement)});
      const sample={name,paragraphs:count,fences,initial_font:font,initial_y:original,initial:snapshot()};
      samples.push(sample);
      assert(root.querySelectorAll('.md-fences').length===fences,name+' block count');
      for (const [label,steps] of [['in','+'],['out','-'],['burst','++--'.repeat(5)]]) {
        const phase={steps,keys:[],gaps:[],releases:0,target:Math.round(frame.getZoomLevel()),block_bounds:0,refreshes:0};
        active=sample[label]=phase;
        await deliver({kind:'zoom_keys',steps,spacing_ms:48});
        await wait(()=>phase.keys.length>=steps.length&&phase.releases>=steps.length,name+' '+label+' trusted press and release');
        await pause(400);await next();
        active=undefined;
        phase.final_factor=frame.getZoomFactor();
        phase.visual_font=body_size();
        phase.delta_y=position()-original;
        phase.final=snapshot();
        phase.dispatch_p95_ms=p95(phase.keys.map(k=>k.dispatch_ms));
        phase.frame_p95_ms=p95(phase.keys.map(k=>k.frame_ms));
        phase.factor_p95_ms=p95(phase.keys.map(k=>k.factor_ms));
        phase.max_gap_ms=Math.max(...phase.gaps);
        phase.scroll_tail_ms=phase.keys.at(-1).last_scroll_ms??null;
        assert(phase.final.focus,name+' '+label+' retained editing focus');
        assert(phase.keys.map(k=>k.step>0?'+':'-').join('')===steps && phase.releases===steps.length,name+' '+label+' every trusted key delivered once');
        assert(phase.keys.every(k=>Number.isFinite(k.factor_ms)&&Number.isFinite(k.frame_ms))&&close(phase.final_factor,Math.pow(1.2,phase.target)),name+' '+label+' every host zoom step measured');
        assert(Math.abs(phase.visual_font-font)<.05,name+' '+label+' retained visual font');
        assert(root.contains(point.startContainer)&&point.getBoundingClientRect().height>0,name+' '+label+' original text connected');
        assert(File.editor.getMarkdown()===draft&&fs.readFileSync(file,'utf8')===source,name+' '+label+' unsaved editor and saved file unchanged');
      }
      assert(close(frame.getZoomLevel(),0),name+' initial ratio restored');
      ClientCommand.undo();
      await wait(()=>!File.editor.getMarkdown().includes('PQaragraph'),name+' undo');
      assert(fs.readFileSync(file,'utf8')===source,name+' draft undo leaves original file');
    }
    for (const sample of samples) {
      for (const phase of ['in','out','burst']) assert(Math.abs(sample[phase].delta_y)<35,sample.name+' '+phase+' retained reading character');
    }
    // A settled key can update the saved position once. It must not also
    // rebuild the whole block index for every pre- and post-zoom layout.
    const long=samples.find(sample=>sample.name==='long');
    assert(long.burst.block_bounds<(long.burst.keys.length+2)*long.paragraphs,'no duplicate full-document scans on successive keys');
    report('PASS');
  } catch (error) {report('ERROR',String(error.stack));}
  finally {
    if (frame_id) cancelAnimationFrame(frame_id);
    for (const restore of cleanup) restore();
    probe?.dispose();
  }
})();
