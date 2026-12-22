const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {build}=require('esbuild');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'typora_visual_code_')),checks=[];
app.setPath('userData',path.join(root,'profile'));app.disableHardwareAcceleration();let win;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const ev=source=>win.webContents.executeJavaScript(source);
const samples={
 svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 80"><rect width="240" height="80" fill="lightblue"/><text x="10" y="40">架构 SVG</text></svg>',
 html:'<style>.card{color:red;padding:12px}</style><div class="card">HTML 组成</div>',
 mermaid:'flowchart LR\n A[设备] --> B[驱动]',
 graphviz:'digraph { A -> B }',
 wavedrom:"{signal:[{name:'clk',wave:'p.....'},{name:'data',wave:'x.345x',data:['A','B','C']}]}",
 vega:JSON.stringify({$schema:'https://vega.github.io/schema/vega/v6.json',width:200,height:100,data:[{name:'table',values:[{x:10,y:20}]}],marks:[{type:'rect',from:{data:'table'},encode:{enter:{x:{field:'x'},y:{field:'y'},width:{value:80},height:{value:40},fill:{value:'steelblue'}}}}]}),
 vega_lite:JSON.stringify({data:{values:[{a:'A',b:3},{a:'B',b:5}]},mark:'bar',encoding:{x:{field:'a',type:'nominal'},y:{field:'b',type:'quantitative'}}}),
 echarts:JSON.stringify({animation:false,xAxis:{data:['A','B']},yAxis:{},series:[{type:'bar',data:[2,3]}]}),
 plantuml:'@startuml\nAlice -> Bob : hello\n@enduml',
 flow:'st=>start: Start\ne=>end: End\nst->e',sequence:'Alice->Bob: hello',
 react:'import React, {useState} from "react"; export default function App(){const [n,set_n]=useState(0);return <button onClick={()=>set_n(n+1)}>Count {n}</button>}',
 html_live:'<button id="count">0</button><script>document.getElementById("count").onclick=e=>e.target.textContent=Number(e.target.textContent)+1;</script>',
 javascript_live:'root.textContent="isolated="+(typeof require)+","+(typeof process);try{parent.document.body.dataset.compromised="yes"}catch{root.dataset.isolated="yes"}'
};
async function render(format,source){
 await ev(`window.result=null;window.binding?.dispose();document.getElementById('out').replaceChildren();window.binding=qa.create_visual_sandbox(document.getElementById('out'),${JSON.stringify(format)},${JSON.stringify(source)},v=>{if(v.ready||v.error)window.result=v;});void 0;`);
 const start=Date.now();while(Date.now()-start<45000){const result=await ev('window.result');if(result)return result;await pause(30);}throw Error('No response: '+format);
}
app.whenReady().then(async()=>{
 fs.mkdirSync(path.join(root,'typora_code/assets'),{recursive:true});fs.cpSync(path.join(__dirname,'../dist/assets/visual'),path.join(root,'typora_code/assets/visual'),{recursive:true});
 win=new BrowserWindow({show:false,width:1000,height:850,webPreferences:{offscreen:true,nodeIntegration:true,contextIsolation:false,backgroundThrottling:false}});
 const page=path.join(root,'test.html');fs.writeFileSync(page,'<!doctype html><body style="color:rgb(20,20,20);background:white"><div id="out"></div></body>');await win.loadFile(page);
 win.webContents.on('console-message',(_event,_level,message)=>{if(/error|failed/i.test(message))console.error(message.slice(0,300));});
 await ev(`window.reqnode=require;window._options={userDataPath:${JSON.stringify(root)}};`);
 const {inline_css_assets}=await import('./build_workspace_styles.mjs');
 const bundle=await build({plugins:[{name:'shadow-style-fixture',setup(context){context.onLoad({filter:/_shadow\.css$/},args=>({contents:inline_css_assets(args.path),loader:'text'}));}},...require('./editor_bundle.cjs').editor_plugins()],stdin:{contents:"export {create_visual_sandbox} from './src/visual_code_sandbox';export {create_visual_code_view,create_visual_code_previews} from './src/visual_code_view';export {bind_reading_visual_code} from './src/reading_visual_code';export {visual_marked,render_visual_math} from './src/visual_markdown_math';export {export_visual_svg,export_visual_png} from './src/visual_code_export';export {create_git_markdown_diff} from './src/git_markdown_diff';export {create_lookup_preview} from './src/workspace_lookup_preview';export {bind_workspace_split_markdown} from './src/workspace_split_markdown';",resolveDir:path.join(__dirname,'..')},bundle:true,write:false,format:'iife',globalName:'qa',loader:{'.css':'text'}});
 await ev(bundle.outputFiles[0].text);
 // Exercise the production viewport owner with deterministic visibility and real Blob sizes.
 const cache_module=await build({entryPoints:[path.join(__dirname,'../src/reading_visual_code.ts')],bundle:true,write:false,format:'iife',globalName:'cache_qa',plugins:[{name:'cache-test-ports',setup(context){
  context.onResolve({filter:/^\.\//},args=>({path:args.path,namespace:'cache-test'}));
  context.onLoad({filter:/.*/,namespace:'cache-test'},({path:name})=>({contents:name.endsWith('.css')?"export default ''":name.endsWith('workspace_styles')?"export const acquire_workspace_style=()=>({remove(){}})":name.endsWith('reading_media_entry')?"export const bind_reading_media_entries=()=>({dispose(){}})":name.endsWith('visual_code_formats')?"export const visual_code_format=()=> 'svg'":"export const create_visual_code_view=(_,source)=>({root:document.createElement('div'),start(value){window.cache_hit=!!value},snapshot(){return {blob:new Blob([new Uint8Array(Number(source))]),theme:'test'}},dispose(){this.root.remove()}})"}));
 }}]});
 await ev(cache_module.outputFiles[0].text);
 assert(await ev(`(()=>{
  const original=window.IntersectionObserver;let notify;
  window.IntersectionObserver=class{constructor(cb){notify=cb}observe(){}unobserve(){}disconnect(){}};
  const binding=cache_qa.bind_reading_visual_code(),nodes=[];
  try{for(let i=0;i<133;i++){const node=document.createElement('div'),cm=document.createElement('i');node.setAttribute('lang','svg');cm.className='CodeMirror';cm.CodeMirror={getValue:()=>String(i<130?4:i===132?4194305:2097152)};node.append(cm);nodes.push(node);document.body.append(node);}
   binding.reconcile(nodes);const visit=i=>{notify([{target:nodes[i],isIntersecting:true}]);const hit=window.cache_hit;notify([{target:nodes[i],isIntersecting:false}]);return hit;};
   for(let i=0;i<128;i++)visit(i);if(!visit(0)||visit(128)||!visit(0)||visit(1))return false;
   visit(130);visit(131);if(!visit(130)||!visit(131)||visit(0))return false;
   return !visit(132)&&!visit(132);
  }finally{binding.dispose();nodes.forEach(node=>node.remove());window.IntersectionObserver=original;}
 })()`),'count limit, promotion, byte limit and oversized snapshot fallback');checks.push('bounded-offscreen-svg-cache');
 for(const [format,source] of Object.entries(samples)){
  const result=await render(format,source);assert(!result.error,format+': '+result.error);assert(result.ready,format);
  if(!['html','react','html_live','javascript_live'].includes(format))assert(result.svg?.includes('<svg'),format+' SVG');
  const frame=win.webContents.mainFrame.frames.find(frame=>frame.url==='about:srcdoc');assert(frame,format+' iframe');
  assert.equal(await frame.executeJavaScript('typeof require'),'undefined',format+' Node isolation');
  assert(await ev('binding.frame.srcdoc.length<16384&&!binding.frame.srcdoc.includes('+JSON.stringify(source)+')'),format+' keeps libraries and user data out of editable HTML');

  assert.equal(await ev('document.body.dataset.compromised'),undefined,'parent intact');
  if(format==='react'||format==='html_live'){await pause(100);await frame.executeJavaScript('document.querySelector("button").click()');await pause(80);assert.match(await frame.executeJavaScript('document.querySelector("button").textContent'),/1/);}
  checks.push(format);console.log('PASS '+format);
 }
 checks.push('bounded-frame-bootstrap');
 const stable_sandbox=await ev(`(async()=>{
  window.binding.dispose();
  const out=document.getElementById('out'),views=[];
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const add=async()=>{
   const view=qa.create_visual_code_view('html','<div>fixture</div>');views.push(view);
   out.append(view.root);view.start();await frame();return view.root.querySelector('iframe');
  };
  try{
   const first=await add();
   for(let i=0;i<4;i++)await add();
   document.body.classList.add('unrelated-state');await frame();await frame();
   if(!first.isConnected)return false;
   document.body.style.color='rgb(30, 50, 70)';await frame();await frame();
   const updated=views[0].root.querySelector('iframe');
   if(first.isConnected||!updated)return false;
   document.body.classList.remove('unrelated-state');await frame();await frame();
   return updated.isConnected;
  }finally{views.forEach(view=>view.dispose());document.body.style.color='rgb(20,20,20)';}
 })()`);
 assert(stable_sandbox,'unchanged theme preserves sibling frames and actual color changes refresh them');checks.push('stable-static-theme');
 const sizing=[];
 for(const sample of [{name:'natural',width:240,height:80,attributes:''},{name:'explicit',width:240,height:80,attributes:'width="240" height="80"'},{name:'wide',width:1120,height:730,attributes:''},{name:'tall',width:120,height:10000,attributes:''}]){
  for(const zoom of [1,1.25]){
   win.webContents.setZoomFactor(zoom);await render('svg',`<svg xmlns="http://www.w3.org/2000/svg" ${sample.attributes} viewBox="0 0 ${sample.width} ${sample.height}"><rect width="${sample.width}" height="${sample.height}"/><text font-size="16" x="2" y="${sample.height-2}">bottom</text></svg>`);await pause(100);
   const frame=win.webContents.mainFrame.frames.find(frame=>frame.url==='about:srcdoc');const size=await frame.executeJavaScript('(()=>{const svg=document.querySelector("svg"),root=document.getElementById("root"),rect=svg.getBoundingClientRect();return {width:rect.width,height:rect.height,bottom:rect.bottom,available:root.clientWidth,viewport:innerHeight,scroll:document.documentElement.scrollHeight,client:document.documentElement.clientHeight,root_scroll:root.scrollHeight,root_client:root.clientHeight};})()');
   assert(Math.abs(size.width-Math.min(sample.width,size.available))<1,sample.name+' natural/fit width');assert(Math.abs(size.height-size.width*sample.height/sample.width)<1,sample.name+' aspect');assert(size.bottom<=size.viewport+1,sample.name+' full height');assert(size.scroll<=size.client+1&&size.root_scroll<=size.root_client+1,sample.name+' no internal scroll range');sizing.push({sample:sample.name,zoom,...size});
  }
 }
 win.webContents.setZoomFactor(1);checks.push('natural-wide-tall-svg-no-scroll-and-zoom');fs.writeFileSync(path.join(root,'sizing.json'),JSON.stringify(sizing,null,2));
 await render('html_live','<div id="scrollable" style="height:40px;overflow:auto"><div style="height:200px">Author content</div></div>');await pause(80);
 const live_frame=win.webContents.mainFrame.frames.find(frame=>frame.url==='about:srcdoc');assert(await live_frame.executeJavaScript('document.querySelector("#scrollable").scrollHeight>document.querySelector("#scrollable").clientHeight'),'author scrolling preserved');checks.push('interactive-author-scroll-preserved');
 let result=await render('graphviz','not a graph');assert(result.error,'syntax failure');checks.push('syntax-error');
 result=await render('svg','<svg xmlns="http://www.w3.org/2000/svg"><script>parent.document.body.dataset.compromised="yes"</script><rect width="20" height="20"/></svg>');assert(!result.error);assert(!result.svg.includes('<script'));checks.push('svg-script-stripped');
 await ev('window.binding.dispose();window.result=null;window.binding=qa.create_visual_sandbox(document.getElementById("out"),"plantuml","@startuml\\nA->B:x\\n@enduml",v=>window.result=v);window.binding.dispose();');await pause(500);assert.equal(await ev('window.result'),null);assert.equal(await ev('document.querySelectorAll("iframe").length'),0);checks.push('cancel-cleanup');
 await ev(`(async()=>{const root=document.getElementById('out');root.innerHTML=qa.visual_marked.parse('Inline $x^2$ .\\n\\n$$\\n\\frac{1}{2}\\n$$');await qa.render_visual_math(root,()=>true);})()`);
 assert.equal(await ev('document.querySelectorAll(".katex").length'),2);checks.push('inline-and-block-math');
 const math_checks=await ev(`(async()=>{
  const root=document.getElementById('out'),initial=document.adoptedStyleSheets.length;
  root.replaceChildren();
  const pending=qa.create_visual_code_view('math','x');root.append(pending.root);
  const loading=pending.start();pending.dispose();await loading;
  const cancelled=!pending.root.querySelector('.visual-code-output').shadowRoot.querySelector('.katex')&&document.adoptedStyleSheets.length===initial;
  const views=qa.create_visual_code_previews(async()=>{});
  async function add(language,source){
   const pre=document.createElement('pre'),code=document.createElement('code');
   code.className='language-'+language;code.textContent=source;pre.append(code);root.append(pre);
   return views.render(code,600,false,()=>true);
  }
  const examples=!await add('latex','x^2')&&!await add('tex','y^2')&&root.querySelectorAll('pre > code').length===2;
  const output=()=>[...root.querySelectorAll('.visual-code-output')].map(node=>node.shadowRoot);
  await add('math','x^2');
  const first=output()[0].querySelector('.katex'),frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  for(let i=0;i<19;i++){await add('math','x_'+i);await frame();}
  const outputs=output(),layout=outputs[0].adoptedStyleSheets[0];
  const shared=!!layout&&document.adoptedStyleSheets.length===initial+1&&outputs.every(item=>item.adoptedStyleSheets[0]===layout);
  const fonts=(await document.fonts.load('16px KaTeX_Main')).some(face=>face.status==='loaded');
  const displayed=outputs.length===20&&outputs.every(item=>item.querySelector('.katex-html')?.getBoundingClientRect().height>0);
  root.style.color='rgb(32, 64, 96)';document.body.classList.add('theme-notification');await frame();await frame();
  const stable=first===output()[0].querySelector('.katex')&&getComputedStyle(first).color==='rgb(32, 64, 96)';
  root.style.removeProperty('color');document.body.classList.remove('theme-notification');
  const actions=document.querySelectorAll('.reading-image-panel button');
  actions[0].click();const source=root.querySelector('.visual-code-view pre');
  const visible=!source.hidden&&source.textContent==='x^2';actions[0].click();actions[2].click();await frame();
  const refreshed=source.hidden&&first!==output()[0].querySelector('.katex')&&!!output()[0].querySelector('.katex');
  await add('math','x^{');const bad=root.lastElementChild;
  const local_error=bad.dataset.visualState==='error'&&!bad.querySelector('pre').hidden&&bad.querySelector('code').textContent==='x^{'&&!!bad.querySelector('.visual-code-error').textContent;
  await add('math','\\\\href{https://example.invalid}{x}');
  const restricted=!output().at(-1).querySelector('a')&&!root.querySelector('iframe');
  views.dispose();const cleaned=document.adoptedStyleSheets.length===initial&&!root.querySelector('.visual-code-view');
  root.replaceChildren();return {cancelled,examples,shared,fonts,displayed,stable,visible,refreshed,local_error,restricted,cleaned};
 })()`);
 for(const [label,ok] of Object.entries(math_checks)){assert(ok,'fenced math '+label);checks.push('math-'+label);}
 for(let i=0;i<20;i++){
  await ev(`window.preview?.dispose();document.getElementById('out').innerHTML='<pre><code class="language-svg"></code></pre>';document.querySelector('code').textContent=${JSON.stringify(samples.svg)};window.preview=qa.create_visual_code_previews(async code=>{code.dataset.highlighted=code.textContent;});void 0;`);
  await ev(`preview.render(document.querySelector('code'),600,false,()=>true)`);
  assert.equal(await ev('document.querySelector(".visual-code-view pre code").dataset.highlighted'),samples.svg,'SVG source reaches the reader highlighter intact');
  for(let n=0;n<200&&await ev('!document.querySelector("[data-visual-state=ready]")');n++)await pause(10);
  assert.equal(await ev('document.querySelector(".visual-code-view").dataset.visualState'),'ready');
 }
 await pause(500);
 const painted=win.webContents.mainFrame.frames.find(frame=>frame.url==='about:srcdoc');assert(await painted.executeJavaScript('document.querySelector("svg").getBoundingClientRect().height>0'),'visible SVG geometry');
 fs.writeFileSync(path.join(root,'visual-toolbar.png'),(await win.webContents.capturePage()).toPNG());
 checks.push('20-preview-render-dispose');await ev('preview.dispose();');assert.equal(await ev('document.querySelectorAll("iframe").length'),0);
 await ev(`window.control_view=qa.create_visual_code_view('react',${JSON.stringify(samples.react)});document.getElementById('out').id='write';document.getElementById('write').append(control_view.root);control_view.start();control_view.root.querySelector('button').focus();`);
 assert.equal(await ev('getComputedStyle(control_view.root.querySelector("button")).borderRadius'),'4px');assert.equal(await ev('document.querySelector(".visual-code-enlarge").disabled'),true);
 await ev(`control_view.dispose();document.getElementById('write').id='out';const host=document.createElement('div');document.getElementById('out').append(host);const shadow=host.attachShadow({mode:'open'});const article=document.createElement('article');article.id='write';shadow.append(article);window.control_view=qa.create_visual_code_view('react',${JSON.stringify(samples.react)});article.append(control_view.root);control_view.start();`);
 assert.equal(await ev('getComputedStyle(control_view.root.querySelector("button")).borderRadius'),'4px');await ev('control_view.dispose();document.getElementById("out").replaceChildren()');checks.push('native-and-shadow-control-states');
 await ev(`window.native=document.createElement('pre');native.className='md-fences';native.setAttribute('lang','svg');const cm=document.createElement('div');cm.className='CodeMirror';cm.innerHTML='<textarea></textarea>';cm.CodeMirror={getValue:()=>${JSON.stringify(samples.svg)},focus(){cm.querySelector('textarea').focus();},refresh(){},on(){},off(){}};native.append(cm);document.getElementById('out').append(native);window.native_binding=qa.bind_reading_visual_code();native_binding.reconcile([native]);`);
 for(let n=0;n<200&&await ev('!native.querySelector("[data-visual-state=ready]")');n++)await pause(10);
 assert.equal(await ev('getComputedStyle(native.querySelector(".CodeMirror")).display'),'none','source hidden in reading state');
 assert.equal(await ev('native.querySelectorAll(".visual-code-toolbar").length'),0);
 assert.equal(await ev('document.querySelector(".visual-code-enlarge").closest(".reading-media-entry").classList.contains("is-revealed")'),false,'controls hidden until hover');
 await ev('native.querySelector(".visual-code-view").dispatchEvent(new PointerEvent("pointerenter"));');await pause(80);
 assert.equal(await ev('document.querySelector(".visual-code-enlarge").closest(".reading-media-entry").classList.contains("is-revealed")'),true,'shared hover entry revealed');
 await ev('document.querySelector(".visual-code-enlarge").closest(".reading-media-entry").querySelector(".reading-image-more").click()');
 assert.equal(await ev('document.querySelector(".reading-image-panel").hidden'),false,'more opens shared panel');
 assert(await ev('[...document.querySelectorAll(".reading-image-panel button")].every(b=>b.getBoundingClientRect().height===24&&b.scrollWidth<=b.clientWidth+1)'), 'shared controls use complete text and 24px height');
 await pause(100);fs.writeFileSync(path.join(root,'visual-hover.png'),(await win.webContents.capturePage()).toPNG());

 await ev('document.querySelector(".reading-image-panel button").click()');
 assert.notEqual(await ev('getComputedStyle(native.querySelector(".CodeMirror")).display'),'none','source action focuses original editor');
 await ev('document.activeElement.blur();native.classList.add("md-focus")');assert.notEqual(await ev('getComputedStyle(native.querySelector(".CodeMirror")).display'),'none','native selection shows source');
 await ev('native.classList.remove("md-focus")');assert.equal(await ev('getComputedStyle(native.querySelector(".CodeMirror")).display'),'none','leaving selection hides source');
 const readable_height=await ev('native.querySelector(".visual-code-output").getBoundingClientRect().height');
 await ev('native.style.marginTop="2500px"');await pause(200);
 assert.equal(await ev('native.querySelectorAll("iframe").length'),0,'offscreen releases iframe');
 assert(await ev('native.getBoundingClientRect().height>50'),'offscreen placeholder preserves height');
 assert.equal(await ev('getComputedStyle(native.querySelector(".CodeMirror")).display'),'none','offscreen source stays hidden');
 await ev('native.style.marginTop="0"');for(let n=0;n<200&&await ev('!native.querySelector("[data-visual-state=ready]")');n++)await pause(10);
 assert.equal(await ev('native.querySelectorAll("iframe").length'),0,'scroll return reuses the static SVG without a renderer');
 await pause(150);assert(Math.abs(await ev('native.querySelector(".visual-code-output").getBoundingClientRect().height')-readable_height)<1,'cached image retains readable aspect and size');
 await ev('native.querySelector(".visual-code-view").dispatchEvent(new PointerEvent("pointerenter"));document.querySelector(".visual-code-enlarge").closest(".reading-media-entry").querySelectorAll(".reading-image-panel button")[2].click()');await pause(120);
 assert.equal(await ev('native.querySelectorAll("iframe").length'),1,'manual refresh renders afresh');
 const cycle_native=async change=>{await ev('native.style.marginTop="2500px"');await pause(180);await ev(change+';void 0');await ev('native.style.marginTop="0"');for(let n=0;n<200&&await ev('!native.querySelector("[data-visual-state=ready]")');n++)await pause(15);assert(await ev('!!native.querySelector("[data-visual-state=ready]")'));};
 await cycle_native(`native.querySelector(".CodeMirror").CodeMirror.getValue=()=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40"><rect width="100" height="40"/></svg>'`);
 assert.equal(await ev('native.querySelectorAll("iframe").length'),1,'changed source cannot use the old snapshot');
 await cycle_native('document.body.style.color="rgb(55,33,11)"');
 assert.equal(await ev('native.querySelectorAll("iframe").length'),1,'changed rendering color invalidates the snapshot');
 await ev('native_binding.dispose();native.remove()');assert.equal(await ev('document.querySelectorAll(".visual-code-enlarge").length'),0,'media entries cleaned');checks.push('native-reading-focus-hover-offscreen-cleanup');
 await ev(`window.shadow_host=document.createElement('div');document.getElementById('out').append(shadow_host);window.qa_shadow_root=shadow_host.attachShadow({mode:'open'});qa_shadow_root.innerHTML='<div id="scroll" style="height:220px;width:400px;overflow:auto"><div style="height:120px"></div><pre><code class="language-svg"></code></pre><div style="height:600px"></div></div>';qa_shadow_root.querySelector('code').textContent=${JSON.stringify(samples.svg)};window.shadow_preview=qa.create_visual_code_previews(async code=>{code.dataset.highlighted=code.textContent;});shadow_preview.render(qa_shadow_root.querySelector('code'),400,false,()=>true);`);
 assert.equal(await ev('qa_shadow_root.querySelector(".visual-code-view pre code").dataset.highlighted'),samples.svg,'shadow reader retains the original source');
 for(let n=0;n<200&&await ev('!qa_shadow_root.querySelector("[data-visual-state=ready]")');n++)await pause(10);
 await pause(100);const overlay_top=await ev('document.querySelector(".visual-code-enlarge").parentElement.getBoundingClientRect().top');
 await ev('qa_shadow_root.getElementById("scroll").scrollTop=60');await pause(100);
 assert.equal(await ev('document.querySelector(".visual-code-enlarge").parentElement.getBoundingClientRect().top'),overlay_top-60,'Shadow scroll moves external menu with diagram');
 await ev('shadow_preview.dispose();shadow_host.remove()');checks.push('shadow-scroll-hover-position');


 async function check_math_reader(owner,count){
  const stats=await ev(`(()=>{
   const root=${owner};
   const math=[...root.querySelectorAll('[data-visual-format=math] .visual-code-output')];
   const examples=[...root.querySelectorAll('pre code.language-latex, pre code.language-tex')];
   return [math.filter(output=>output.shadowRoot?.querySelector('.katex')).length,examples.filter(code=>!code.closest('.visual-code-view')&&code.textContent.trim()).length];
  })()`);
  assert.deepEqual(stats,[count,count*2],owner+' equations alongside code examples');
 }
 const markdown='# Diagram\n\n```svg\n'+samples.svg+'\n```\n\nInline $x^2$ .\n\n```latex\na^2\n```\n\n```tex\nb^2\n```\n\n```math\nc^2\n```';
 await ev(`window.diff=qa.create_git_markdown_diff();document.getElementById('out').append(diff.container);diff.render(${JSON.stringify(markdown)},${JSON.stringify(markdown)},[],['old','new']);void 0;`);
 for(let n=0;n<400&&await ev('diff.shadow.querySelectorAll("[data-visual-state=ready]").length!==4');n++)await pause(25);
 assert.equal(await ev('diff.shadow.querySelectorAll("[data-visual-state=ready]").length'),4);assert.equal(await ev('diff.shadow.querySelectorAll(".katex").length'),2);await check_math_reader('diff.shadow',2);await ev('diff.dispose()');checks.push('git-both-sides-svg-and-math');
 await ev(`window.lookup=qa.create_lookup_preview({copy(){}},async()=>${JSON.stringify(markdown)});document.getElementById('out').append(lookup.container);void 0;`);
 await ev(`lookup.show({file_path:'F:/fixture.md',relative_path:'fixture.md',matches:[]},{id:'fixture',line:1,column:1,end_line:1,end_column:2,text:'#'})`);
 for(let n=0;n<400&&await ev('lookup.container.querySelector(".workspace-lookup-markdown").shadowRoot.querySelectorAll("[data-visual-state=ready]").length!==2');n++)await pause(25);
 assert.equal(await ev('lookup.container.querySelector(".workspace-lookup-markdown").shadowRoot.querySelectorAll("[data-visual-state=ready]").length'),2);assert.equal(await ev('lookup.container.querySelector(".workspace-lookup-markdown").shadowRoot.querySelectorAll(".katex").length'),1);await check_math_reader('lookup.container.querySelector(".workspace-lookup-markdown").shadowRoot',1);await ev('lookup.dispose()');checks.push('lookup-svg-and-math');
 await ev(`window.split=qa.bind_workspace_split_markdown({copy(){}});const pane=document.createElement('div');pane.className='typ-markdown-preview';pane.innerHTML='<pre><code class="language-svg"></code></pre><pre><code class="language-math">c^2</code></pre><pre><code class="language-latex">a^2</code></pre><pre><code class="language-tex">b^2</code></pre>';pane.querySelector('code').textContent=${JSON.stringify(samples.svg)};document.getElementById('out').append(pane);pane.dispatchEvent(new CustomEvent('typora-code:markdown-pane-rendered',{bubbles:true,detail:{root:pane}}));`);
 for(let n=0;n<400&&await ev('document.querySelectorAll("[data-visual-state=ready]").length!==2');n++)await pause(25);
 assert.equal(await ev('document.querySelectorAll("[data-visual-state=ready]").length'),2);await check_math_reader('document.querySelector(".typ-markdown-preview")',1);await ev('split.dispose();document.getElementById("out").replaceChildren()');checks.push('split-svg');
 const save=path.join(root,'saved.svg');await ev(`window.JSBridge={invoke:async()=>({filePath:${JSON.stringify(save)}})};qa.export_visual_svg(${JSON.stringify(samples.svg)},()=>true)`);assert.equal(fs.readFileSync(save,'utf8'),samples.svg);
 await ev(`window.JSBridge={invoke:async()=>({canceled:true})};qa.export_visual_svg('cancel',()=>true)`);assert.equal(fs.readFileSync(save,'utf8'),samples.svg);checks.push('export-save-and-cancel');
 const source_bundle=await build({plugins:[{name:'source-file-port',setup(context){context.onResolve({filter:/^\.\/workspace_files$/},()=>({path:'files',namespace:'source-port'}));context.onLoad({filter:/.*/,namespace:'source-port'},()=>({contents:'export const get_workspace_files=()=>window.svg_files'}));}},...require('./editor_bundle.cjs').editor_plugins()],stdin:{contents:"export {create_reading_svg_controls,linked_svg_path} from './src/reading_svg_source';export {publish_workspace_file_saved} from './src/workspace_file_events';",resolveDir:path.join(__dirname,'..')},bundle:true,write:false,format:'iife',globalName:'source_qa',loader:{'.css':'text'}});
 await ev(source_bundle.outputFiles[0].text);
 const linked=path.join(root,'图 space.svg');fs.writeFileSync(linked,samples.svg);
 await ev(`window.svg_files={path_api:require('path'),read_text:p=>require('fs').promises.readFile(p,'utf8'),open_file:async(p,o)=>window.svg_open={p,o}};window.linked_image=new Image();linked_image.src=require('url').pathToFileURL(${JSON.stringify(linked)}).href;document.body.append(linked_image);linked_image.decode()`);
 assert.equal(await ev('source_qa.linked_svg_path(linked_image)'),linked);
 await ev(`window.svg_controls=source_qa.create_reading_svg_controls(linked_image);document.body.append(svg_controls.row);svg_controls.refresh();svg_controls.row.querySelector('button').click();void 0`);
 assert.deepEqual(await ev('window.svg_open'),{p:linked,o:{source:true,preview:false}});
 fs.writeFileSync(linked,'<svg xmlns="http://www.w3.org/2000/svg" width="90" height="30"/>');
 await ev(`source_qa.publish_workspace_file_saved({file_path:${JSON.stringify(linked)}});void 0`);
 for(let n=0;n<100&&await ev('linked_image.naturalWidth!==90');n++)await pause(20);
 assert.equal(await ev('linked_image.naturalWidth'),90);assert(await ev('linked_image.src.startsWith("blob:")'));assert.equal(await ev('svg_controls.row.hidden'),false);checks.push('linked Unicode source open and saved image refresh');
 await ev('svg_controls.dispose();void 0');assert.equal(await ev('linked_image.getAttribute("src")'),require('url').pathToFileURL(linked).href);checks.push('source controls dispose restores original URL');
 await ev(`linked_image.src='https://example.invalid/diagram.svg';window.svg_controls=source_qa.create_reading_svg_controls(linked_image);svg_controls.refresh();void 0`);assert(await ev('svg_controls.row.hidden'));await ev('svg_controls.dispose();linked_image.remove()');checks.push('remote URL never mapped to local source');
 const png=path.join(root,'export.png');await ev(`window.JSBridge={invoke:async()=>({filePath:${JSON.stringify(png)}})};qa.export_visual_png('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="10" height="10" fill="red"/></svg>',()=>true)`);
 const png_before=fs.readFileSync(png),raster=require('electron').nativeImage.createFromPath(png);assert.deepEqual(raster.getSize(),{width:40,height:20});const pixels=raster.toBitmap();assert.equal(pixels[3],255);assert.equal(pixels[(19*40+39)*4+3],0);checks.push('PNG real decode dimensions and transparency');
 await ev(`window.JSBridge={invoke:async()=>({canceled:true})};qa.export_visual_png(${JSON.stringify(samples.svg)},()=>true)`);assert.deepEqual(fs.readFileSync(png),png_before);
 await ev(`window.JSBridge={invoke:async()=>({filePath:${JSON.stringify(save)}})};window.protected_error=false;qa.export_visual_svg('overwrite',()=>true,${JSON.stringify(save)}).catch(()=>window.protected_error=true)`);assert(await ev('window.protected_error'));assert.equal(fs.readFileSync(save,'utf8'),samples.svg);checks.push('source overwrite rejected');
 await ev(`window.JSBridge={invoke:async()=>{throw Error('stale dialog')}};qa.export_visual_png(${JSON.stringify(samples.svg)},()=>false)`);checks.push('stale PNG does not open dialog');

 fs.writeFileSync(path.join(root,'checks.json'),JSON.stringify({status:'PASS',checks},null,2));console.log(JSON.stringify({status:'PASS',checks,evidence:root}));win.destroy();app.exit(0);
}).catch(error=>{console.error(error);fs.writeFileSync(path.join(root,'checks.json'),JSON.stringify({status:'FAIL',checks,error:String(error)},null,2));win?.destroy();app.exit(1);});
