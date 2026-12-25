const {app,BrowserWindow}=require('electron');
const {build}=require('esbuild');const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'typora_code_geometry_'));app.setPath('userData',path.join(root,'profile'));app.disableHardwareAcceleration();let win;
const pause=ms=>new Promise(r=>setTimeout(r,ms));const evaluate=s=>win.webContents.executeJavaScript(s);

// Exercise the host handoff with real layout, nested scrolling and frame boundaries.
async function test_native_fences(){
 const check=(value,reason)=>{if(!value)throw Error(reason);};
 let scrolling=true,frame=0;
 const frames=async(count=4)=>{for(let i=0;i<count;i++)await new Promise(resolve=>requestAnimationFrame(()=>{frame++;resolve();}));};
 const owner=document.createElement('content'),write=document.createElement('div');
 owner.style.cssText='display:block;height:350px;overflow:auto';write.id='write';owner.append(write);
 document.getElementById('viewport').replaceWith(owner);
 const mounted=[],released=[],elapsed=[],timers=[],nodes=new Map();
 const delay=node=>{
   const timer=window.setTimeout(()=>elapsed.push(node.id),450);
   timers.push(timer);host.scrollEntities.set(node,timer);
 };
 const host={
   modeLoaded:true,scrollEntities:new WeakMap(),queue:{},intersectionObserver:{unobserve(node){released.push(node.id);}},
   getCm(cid){
     const node=nodes.get(cid);
     if(cid==='failed')return;
     const wrapper=document.createElement('div'),cm={};
     wrapper.CodeMirror=cm;wrapper.className='CodeMirror';node.append(wrapper);
     node.classList.remove('mock-cm');mounted.push({cid,frame});this.queue[cid]=cm;
     if(cid==='replaced')delay(node);
     return cm;
   }
 };
 File.inBusyMode=true;File.bundle={filePath:'document.md'};
 File.editor={fences:host,sourceView:{inSourceMode:false},isScrolling:()=>scrolling,
   getNode:()=>({get:()=> 'fences'}),findElemById:cid=>[nodes.get(cid)]};
 const binding=geometry.bind_reading_native_fences(node=>node.lang==='mermaid');
 const add=(cid,wait=true)=>{
   const node=document.createElement('pre');
   node.id=cid;node.className='md-fences mock-cm';node.setAttribute('mdtype','fences');node.setAttribute('cid',cid);
   node.style.cssText='margin:0;height:24px';node.lang='unknown';write.append(node);nodes.set(cid,node);
   if(wait)delay(node);
   return node;
 };
 const reconcile=()=>binding.reconcile(write.querySelectorAll('pre'));
 const reset=()=>{write.replaceChildren();reconcile();};
 try{
   const first=add('first'),next=add('next');add('unrelated',false);
   const spacer=document.createElement('div');spacer.style.height='1000px';write.append(spacer);
   const jump=add('jump');reconcile();await frames();
   check(!mounted.length,'scrolling does not create code editors');
   scrolling=false;await frames(6);
   check(mounted.length===2 && mounted[0].frame!==mounted[1].frame,'create one visible editor per frame without a grammar');
   check(!host.scrollEntities.has(first) && !host.scrollEntities.has(next) && host.scrollEntities.has(jump),'release only promoted timers');
   scrolling=true;jump.scrollIntoView();await frames();owner.scrollTop=0;await frames();
   scrolling=false;await frames();
   check(mounted.length===2 && host.scrollEntities.has(jump),'rapidly passing a block keeps it lazy');
   // Typora clears a timer on exit but keeps its handle in the WeakMap. Its
   // observer may be notified after ours when that same node re-enters.
   const reenter=new IntersectionObserver(records=>{
     if(records.some(record=>record.intersectionRatio>0))delay(jump);
   });
   reenter.observe(jump);jump.scrollIntoView();await frames();reenter.disconnect();
   check(mounted.length===3 && released.includes('jump'),'programmatic navigation promotes a visible block');
   reset();add('failed');const replaced=add('replaced');add('diagram').lang='mermaid';
   add('focused').classList.add('md-focus');add('cached');host.queue.cached={};
   const selected=add('selected');selected.textContent='keep';
   document.getSelection().selectAllChildren(selected);
   reconcile();await frames(9);
   check(mounted.length===4 && host.scrollEntities.has(replaced) && released.length===3,'keep replacement and failed timers and respect focus, selection, diagrams and cached editors');
   check(document.getSelection().toString()==='keep','selection stays intact');document.getSelection().removeAllRanges();
   await new Promise(resolve=>setTimeout(resolve,480));
   check(!elapsed.includes('first') && !elapsed.includes('next') && elapsed.includes('failed') && elapsed.includes('replaced'),'only cancel successful native timers');
   reset();scrolling=true;add('stale');reconcile();await frames();File.bundle.filePath='other.md';scrolling=false;await frames();
   reset();scrolling=true;const changed=add('changed');reconcile();await frames();delay(changed);scrolling=false;await frames();
   reset();File.inBusyMode=false;add('normal');reconcile();await frames();File.inBusyMode=true;
   reset();File.editor.sourceView.inSourceMode=true;add('source');reconcile();await frames();File.editor.sourceView.inSourceMode=false;
   reset();document.dispatchEvent(new CompositionEvent('compositionstart'));add('ime');reconcile();await frames();document.dispatchEvent(new CompositionEvent('compositionend'));
   reset();scrolling=true;const removed=add('removed');reconcile();await frames();removed.remove();scrolling=false;await frames();
   check(mounted.length===4,'stale documents, source view, IME and detached placeholders use the native path');
   reset();for(let i=0;i<12;i++)add('dense'+i);reconcile();await frames(14);
   check(mounted.length===12,'dense views have at most eight pending promotions');
   reset();scrolling=true;add('disposed');reconcile();await frames();binding.dispose();scrolling=false;await frames();
   check(mounted.length===12 && document.activeElement.id==='focus','dispose drops queued work and preserves focus');
 }finally{binding.dispose();timers.forEach(timer=>window.clearTimeout(timer));}
}
app.whenReady().then(async()=>{
 win=new BrowserWindow({show:false,width:1000,height:700,webPreferences:{nodeIntegration:true,contextIsolation:false,backgroundThrottling:false,offscreen:true}});
 await win.loadURL('data:text/html,<html><body><input id="focus"><div id="viewport" style="height:350px;width:600px;overflow:auto"><div id="long" class="fence"><div class="CodeMirror" style="height:80px">long</div></div><div id="short" class="fence"><div class="CodeMirror" style="height:150px">short</div></div><div style="height:1500px"></div><div id="off" class="fence"><div class="CodeMirror" style="height:150px">offscreen</div></div></div></body></html>');
 const bundle=await build({stdin:{contents:'export {acquire_reading_blocks} from "./src/reading_blocks";export {bind_reading_code_geometry,fence_structure_changed} from "./src/reading_code_geometry";export {bind_reading_native_fences} from "./src/reading_native_fences";',resolveDir:path.join(__dirname,'..')},bundle:true,format:'iife',globalName:'geometry',write:false});await evaluate(bundle.outputFiles[0].text);
 await evaluate(`window.counts={long:0,short:0,off:0};for(const f of document.querySelectorAll('.fence'))f.firstElementChild.CodeMirror={refresh(){counts[f.id]++;f.firstElementChild.style.height=f.id==='long'?'80px':'24px';}};window.resized=[];window.exports_pending=[];window.original_export=()=>new Promise((ok,fail)=>exports_pending.push({ok,fail}));File.editor={export:{exportToHTML:original_export}};window.binding=geometry.bind_reading_code_geometry(batch=>resized.push(...batch.map(node=>node.id)),10);binding.reconcile(document.querySelectorAll('.fence'));document.querySelector('#focus').focus();void 0`);await pause(150);
 assert.equal(await evaluate(`document.querySelector('#short .CodeMirror').offsetHeight`),24);assert.equal(await evaluate('counts.off'),0,'offscreen measurement deferred');
 const counts=await evaluate('({...counts})');await pause(200);assert.deepEqual(await evaluate('({...counts})'),counts,'height changes do not cause refresh loop');
 for(let i=0;i<20;i++){await evaluate(`binding.refresh(document.querySelector('#long'));binding.refresh(document.querySelector('#long'));void 0`);await pause(25);}
 assert.equal(await evaluate('counts.short'),counts.short,'another block toggle does not refresh unrelated visible blocks');assert.equal(await evaluate('counts.long'),counts.long+20,'one refresh per frame');
 await evaluate(`window.resize_target=document.createElement('div');resize_target.className='CodeMirror-sizer';resize_target.style.height='10px';
   const wrapper=document.querySelector('#long .CodeMirror');wrapper.append(resize_target);wrapper.CodeMirror={refresh(){counts.long++;}};
   binding.reconcile(document.querySelectorAll('.fence'));void 0`);await pause(100);
 await evaluate("resized.length=0;resize_target.style.height='180px'");await pause(100);
 assert.deepEqual(await evaluate('[...resized]'),['long'],'inner content can grow while outer height stays fixed');
 await evaluate("resized.length=0;resize_target.style.height='8px'");await pause(100);
 assert.deepEqual(await evaluate('[...resized]'),['long'],'only the shrinking block is remeasured');
 const drag=await evaluate(`(async()=>{
   const viewport=document.querySelector('#viewport'),root=document.createElement('div');
   root.id='write';root.append(...viewport.childNodes);viewport.append(root);
   const blocks=geometry.acquire_reading_blocks(root);
   const frames=async count=>{while(count--)await new Promise(requestAnimationFrame);};
   await frames(5);
   const initial=counts.long,widths=new Set();
   for(let i=0;i<20;i++){
     viewport.style.width=(600-i*5)+'px';
     await frames(1);widths.add(document.querySelector('#long').offsetWidth);
   }
   const during=counts.long-initial;
   await frames(5);
   const settled=counts.long-initial;
   const explicit=counts.long;
   viewport.style.width='600px';await frames(1);binding.refresh(document.querySelector('#long'));await frames(1);
   const urgent=counts.long-explicit;
   await frames(5);blocks.dispose();root.replaceWith(...root.childNodes);
   return {widths:widths.size,during,settled,urgent};
 })()`);
 assert.deepEqual(drag,{widths:20,during:0,settled:1,urgent:1},'live width changes coalesce token rebuilds without delaying explicit refresh');
 const pauses=await evaluate(`(async()=>{
   const viewport=document.querySelector('#viewport');
   const start=()=>{const owner=new AbortController();document.dispatchEvent(new CustomEvent('typora-code:layout-resize',{detail:owner.signal}));return owner;};
   const wait=()=>new Promise(resolve=>setTimeout(resolve,90));
   await wait();
   const sidebar=start(),split=start(),initial=counts.long;
   viewport.style.width='550px';await wait();
   const held=counts.long-initial;sidebar.abort();await wait();
   const overlapping=counts.long-initial;
   viewport.style.width='600px';await wait();split.abort();await wait();
   return [held,overlapping,counts.long-initial];
 })()`);
 assert.deepEqual(pauses,[0,0,1],'a pause between moves or a second active gesture must not rebuild tokens');
 const events=await evaluate(`(()=>{
   const tracker=new MutationObserver(()=>{});
   const changed=fn=>{fn();return tracker.takeRecords().some(geometry.fence_structure_changed);};
   const host=document.createElement('div'),pre=document.createElement('pre'),cm=document.createElement('div');
   tracker.observe(host,{subtree:true,childList:true,attributes:true,attributeOldValue:true,attributeFilter:['class','hidden','lang']});
   pre.className='md-fences';cm.className='CodeMirror';
   const results=[
     changed(()=>host.append(pre)),changed(()=>pre.append(cm)),changed(()=>pre.classList.add('md-focus')),
     changed(()=>cm.innerHTML='<pre class="CodeMirror-line"><span>token</span></pre>'),
     changed(()=>cm.classList.add('CodeMirror-focused')),changed(()=>pre.lang='cpp'),changed(()=>pre.lang='cpp'),
     changed(()=>cm.remove()),changed(()=>pre.classList.add('md-fences-math')),changed(()=>pre.remove()),
     changed(()=>host.innerHTML='<article><pre class="md-fences"></pre></article>'),
     changed(()=>host.replaceChildren())
   ];tracker.disconnect();return results;
 })()`);
 assert.deepEqual(events,[true,true,false,false,false,true,false,true,true,true,true,true],'only structural changes renew the registry');
 const before_focus=await evaluate('({...counts})');
 await evaluate("window.dispatchEvent(new FocusEvent('focus'))");await pause(100);
 assert.deepEqual(await evaluate('({...counts})'),before_focus,'regaining focus keeps reading geometry');
 await evaluate("document.documentElement.setAttribute('data-theme','changed')");await pause(100);
 assert((await evaluate('counts.long'))>before_focus.long,'changing the theme refreshes a visible fence');
 await evaluate(`document.querySelector('#off').scrollIntoView();void 0`);await pause(150);assert.equal(await evaluate(`document.querySelector('#off .CodeMirror').offsetHeight`),24,'entering view corrects stale height without click');
 await evaluate(`document.querySelector('#viewport').style.width='400px';void 0`);await pause(100);const changed=await evaluate('counts.off');assert(changed>=2,'width change refreshes visible block');
 await evaluate(`document.querySelector('#off .CodeMirror').CodeMirror={refresh(){counts.off++;}};binding.reconcile(document.querySelectorAll('.fence'));void 0`);await pause(100);assert((await evaluate('counts.off'))>changed,'same node new editor registered');
 await evaluate(`document.querySelector('#viewport').scrollTop=0;const f=document.createElement('div');f.id='diagram';f.className='fence';f.innerHTML='<div class="CodeMirror" style="display:none;height:70px">SVG source</div>';document.querySelector('#viewport').prepend(f);counts.diagram=0;f.firstChild.CodeMirror={refresh(){counts.diagram++;}};binding.reconcile(document.querySelectorAll('.fence'));`);await pause(100);assert.equal(await evaluate('counts.diagram'),0,'hidden diagram source is not refreshed');
 await evaluate(`document.querySelector('#diagram .CodeMirror').style.display='block'`);await pause(100);assert.equal(await evaluate('counts.diagram'),1,'first source reveal refreshes once');
 await evaluate(`document.querySelector('#diagram .CodeMirror').style.display='none'`);await pause(60);await evaluate(`document.querySelector('#diagram .CodeMirror').style.display='block'`);await pause(100);assert.equal(await evaluate('counts.diagram'),1,'unchanged source reveal reuses geometry');
 await evaluate(`document.querySelector('#diagram .CodeMirror').style.display='none';binding.refresh(document.querySelector('#diagram'))`);await pause(60);assert.equal(await evaluate('counts.diagram'),1);await evaluate(`document.querySelector('#diagram .CodeMirror').style.display='block'`);await pause(100);assert.equal(await evaluate('counts.diagram'),2,'hidden invalidation survives unchanged width');
 await evaluate(`document.querySelector('#diagram .CodeMirror').style.display='none';binding.refresh(document.querySelector('#diagram'))`);await pause(60);
 assert.equal(await evaluate(`(()=>{
   const fence=document.querySelector('#diagram'),wrapper=fence.firstChild;
   binding.reveal(fence);if(counts.diagram!==2)return -1;
   wrapper.style.width='340px';wrapper.style.display='block';
   binding.reveal(fence);binding.reveal(fence);return counts.diagram;
 })()`),3,'source activation consumes pending syntax before the first frame');
 await pause(100);assert.equal(await evaluate('counts.diagram'),3,'observer and repeated entry reuse the painted source');
 assert.equal(await evaluate(`(()=>{
   const fence=document.createElement('div'),editor=document.createElement('div');
   fence.id='opening';fence.className='fence';editor.className='CodeMirror';editor.tabIndex=-1;editor.textContent='Opening source';
   counts.opening=0;editor.CodeMirror={refresh(){counts.opening++;}};
   fence.append(editor);document.querySelector('#viewport').prepend(fence);
   binding.reconcile(document.querySelectorAll('.fence'));
   binding.reveal(fence);if(counts.opening)return -1;
   window.previous_source_focus=document.activeElement;
   editor.focus();binding.reveal(fence);return counts.opening;
 })()`),1,'focused source can open before the first intersection callback');
 await pause(100);assert.equal(await evaluate('counts.opening'),1,'initial observer records do not redraw a focused source');
 assert.equal(await evaluate("document.activeElement===document.querySelector('#opening .CodeMirror')"),true,'source activation retains editor focus');
 await evaluate("window.previous_source_focus.focus();delete window.previous_source_focus;document.querySelector('#opening').remove();binding.reconcile(document.querySelectorAll('.fence'));");
 const margins=await evaluate(`(()=>{
   const long=document.querySelector('#long'),short=document.querySelector('#short');
   const model=value=>({work:100,getOption(name){return name==='workTime'?this.work:value;},setOption(name,next){if(name==='viewportMargin')value=next;else this.work=next;},refresh(){}});
   window.unlimited=model(Infinity);
   const finite=model(42);
   long.firstElementChild.CodeMirror=unlimited;short.firstElementChild.CodeMirror=finite;
   long.classList.add('is-code-collapsed');short.classList.add('is-code-collapsed');
   binding.reconcile(document.querySelectorAll('.fence'));
   const samples=[],measure=()=>samples.push([String(unlimited.getOption()),finite.getOption()]);
   measure();window.dispatchEvent(new Event('beforeprint'));measure();window.dispatchEvent(new Event('afterprint'));measure();
   long.classList.remove('is-code-collapsed');binding.sync_fold(long);measure();
   long.classList.add('is-code-collapsed');binding.sync_fold(long);measure();
   return samples;
 })()`);
 assert.deepEqual(margins,[['10',42],['Infinity',42],['10',42],['Infinity',42],['10',42]],'only collapsed unlimited viewports borrow the native buffer');
 await pause(100);
 assert(await evaluate(`(async()=>{
   const host=File.editor.export,first=host.exportToHTML(),second=host.exportToHTML();
   const full=()=>unlimited.getOption()===Infinity && unlimited.work===100;
   if(!full())return false;
   exports_pending[0].ok('html');
   if(await first!=='html'||!full())return false;
   exports_pending[1].fail(Error('cancel'));
   try{await second;return false;}catch(error){if(error.message!=='cancel')return false;}
   return unlimited.getOption()===10 && unlimited.work===6;
 })()`),'overlapping exports restore all rows and release them after rejection');
 await evaluate(`binding.refresh(document.querySelector('#off'));binding.dispose();void 0`);const disposed=await evaluate('({...counts})');await pause(100);assert.deepEqual(await evaluate('({...counts})'),disposed,'pending frame cancelled on dispose');
 assert(await evaluate('unlimited.getOption()===Infinity && unlimited.work===100 && File.editor.export.exportToHTML===original_export'),'teardown releases the borrowed viewport');
 assert.equal(await evaluate('document.activeElement.id'),'focus','measurement preserves focus');
 await evaluate('('+test_native_fences.toString()+')()');
 console.log(JSON.stringify({status:'PASS',cycles:20,checks:['visible measurement','offscreen deferred','height no loop','per-block isolation','frame coalescing','width change','editor replacement','dispose','focus','hidden diagram reveal and invalidation','busy-mode viewport handoff','native timer identity','stale work cancellation'],evidence:root}));win.destroy();app.exit(0);
}).catch(e=>{console.error(e);win?.destroy();app.exit(1);});
