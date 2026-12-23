const {app,BrowserWindow}=require('electron');
const {build}=require('esbuild');const assert=require('node:assert/strict'),fs=require('fs'),os=require('os'),path=require('path');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'typora_code_geometry_'));app.setPath('userData',path.join(root,'profile'));app.disableHardwareAcceleration();let win;
const pause=ms=>new Promise(r=>setTimeout(r,ms));const evaluate=s=>win.webContents.executeJavaScript(s);
app.whenReady().then(async()=>{
 win=new BrowserWindow({show:false,width:1000,height:700,webPreferences:{nodeIntegration:true,contextIsolation:false,backgroundThrottling:false,offscreen:true}});
 await win.loadURL('data:text/html,<html><body><input id="focus"><div id="viewport" style="height:350px;width:600px;overflow:auto"><div id="long" class="fence"><div class="CodeMirror" style="height:80px">long</div></div><div id="short" class="fence"><div class="CodeMirror" style="height:150px">short</div></div><div style="height:1500px"></div><div id="off" class="fence"><div class="CodeMirror" style="height:150px">offscreen</div></div></div></body></html>');
 const bundle=await build({stdin:{contents:'export {bind_reading_code_geometry,fence_structure_changed} from "./src/reading_code_geometry";',resolveDir:path.join(__dirname,'..')},bundle:true,format:'iife',globalName:'geometry',write:false});await evaluate(bundle.outputFiles[0].text);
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
 console.log(JSON.stringify({status:'PASS',cycles:20,checks:['visible measurement','offscreen deferred','height no loop','per-block isolation','frame coalescing','width change','editor replacement','dispose','focus','hidden diagram reveal and invalidation'],evidence:root}));win.destroy();app.exit(0);
}).catch(e=>{console.error(e);win?.destroy();app.exit(1);});
