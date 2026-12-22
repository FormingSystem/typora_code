// R087: verify original-host fence ownership and bundled renderers on a private desktop.
(async()=>{
 const fs=reqnode('fs'),path=reqnode('path'),base=__CASE_ROOT__,checks=[],timings=[],edit_latency=[];
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const wait=async(test,label)=>{for(let i=0;i<1000;i++){if(await test())return;await pause(25);}throw Error(label);};
 let input_id=0;const click=async(node)=>{node.scrollIntoView({block:'center'});await pause(300);const r=node.getBoundingClientRect(),id=++input_id;fs.writeFileSync(path.join(base,'native_input_request.json'),JSON.stringify({id,kind:'click',width:innerWidth,height:innerHeight,x:r.left+Math.min(20,r.width/2),y:r.top+Math.min(12,r.height/2)}));await wait(()=>{try{return JSON.parse(fs.readFileSync(path.join(base,'native_input_result.json'),'utf8').replace(/^\uFEFF/,'')).id===id}catch{return false}},'trusted click');await pause(250);};
 const assert=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
 try{
  await wait(()=>fs.existsSync(path.join(base,'window_bounds_ready.json')),'window ready');
  const core=window[Symbol.for('typora-code:workspace')],files=core.app[Symbol.for('linux-note.workspace-files@v1')].host;
  await pause(1200);
  const samples=JSON.parse(fs.readFileSync(path.join(base,'visual_code_samples.json'),'utf8'));
  const aliases={graphviz:'dot',vega_lite:'vega-lite',react:'tsx',html_live:'html-live',javascript_live:'javascript-live'};
  for(const [format,source] of Object.entries(samples)){
   const file=path.join(base,'workspace','visual-'+format+'.md');
   const language=aliases[format]||format,text='# Visual QA\n\n```'+language+'\n'+source+'\n```\n\nTail.\n';
   fs.writeFileSync(file,text,'utf8');await files.open_file(path.join(base,'workspace','front.md'));await files.open_file(file);
   await wait(()=>File.bundle.filePath===file&&!File.isFileLoading(),'open '+format);
   await wait(()=>document.querySelector('#write .md-fences'),'fence '+format);
   const fence=document.querySelector('#write .md-fences');fence.scrollIntoView({block:'center'});const start=performance.now();
   if(format==='math'){
    await wait(()=>fence.querySelector('mjx-container'),'native math');
    assert(fence.matches('.md-fences-math')&&!fence.querySelector('.visual-code-view'),'math uses only the native renderer');
    assert(fence.querySelector('.CodeMirror').CodeMirror.getValue().trim()===source.trim(),'math native source preserved');
    assert(fs.readFileSync(file,'utf8')===text,'math disk preserved');
    continue;
   }
   if(['mermaid','flow','sequence'].includes(format)){await wait(()=>fence.querySelector('svg'),'native '+format);checks.push(format+' native rendered');continue;}
   await wait(()=>fence.querySelector('.visual-code-view'),'adapter '+format);
   if(['react','html_live','javascript_live'].includes(format))fence.querySelector('.visual-code-view>button').click();
   await wait(()=>['ready','error'].includes(fence.querySelector('.visual-code-view')?.dataset.visualState),'result '+format);
   const view=fence.querySelector('.visual-code-view');assert(view.dataset.visualState==='ready',format+': '+view.querySelector('.visual-code-error').textContent);
   assert(fence.querySelector('iframe').getAttribute('sandbox')==='allow-scripts',format+' isolated');
   assert(fs.readFileSync(file,'utf8')===text,format+' disk preserved');
   const model=fence.querySelector('.CodeMirror').CodeMirror;assert(model.getValue().trim()===source.trim(),format+' native source preserved');
   timings.push({format,render_ms:performance.now()-start});
   if(format==='svg'||format==='graphviz'){await pause(300);fs.writeFileSync(path.join(base,'capture_request.json'),JSON.stringify({stage:'visual_'+format}));await wait(()=>{try{return JSON.parse(fs.readFileSync(path.join(base,'capture_done.json'),'utf8').replace(/^\uFEFF/,'')).stage==='visual_'+format}catch{return false}},'capture '+format);}
   if(format==='svg'){
    const original=model.getValue();model.focus();model.setCursor({line:0,ch:0});model.replaceRange(' ',{line:0,ch:0});await pause(400);assert(model.getValue()!==original,'native edit');await files.save_active();assert(fs.readFileSync(file,'utf8').includes(' '+source),'native save includes edit');assert(!fs.readFileSync(file,'utf8').includes('visual-code'),'render UI excluded from saved source');ClientCommand.undo();await pause(400);assert(model.getValue()===original,'native undo');await files.save_active();assert(fs.readFileSync(file,'utf8').includes(source),'undo save preserves source');
    const cm=fence.querySelector('.CodeMirror');
    await click(document.querySelector('#write>p:last-child'));
    assert(!fence.classList.contains('md-focus'),'native selection leaves SVG');assert(getComputedStyle(cm).display==='none','native reading source hidden');
    await click(fence.querySelector('.visual-code-view'));if(!cm.contains(document.activeElement)){await pause(200);await click(fence.querySelector('.visual-code-view'));}
    assert(getComputedStyle(cm).display!=='none','diagram click opens native source');assert(cm.contains(document.activeElement),'diagram click focuses original model');
    assert(!fence.querySelector('.visual-code-toolbar'),'no permanent toolbar');assert(!!document.querySelector('.visual-code-enlarge'),'shared hover actions outside document');

   }
  }
  const readable_svg=path.join(base,'workspace','readable.svg'),readable_doc=path.join(base,'workspace','readable.md');
  const readable_source='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 120"><rect width="280" height="120" fill="white"/><g font-size="19"><text x="10" y="40">硬件与驱动</text><text x="10" y="70">第二行保持</text></g></svg>';
  fs.writeFileSync(readable_svg,readable_source,'utf8');
  const readable_text='# Readable diagrams\n\nBody text.\n\n![Readable](readable.svg)\n\n```mermaid\nflowchart TD\n A[硬件身份] --> B[应用与驱动]\n```\n';fs.writeFileSync(readable_doc,readable_text,'utf8');await files.open_file(readable_doc);
  await wait(()=>File.bundle.filePath===readable_doc&&!File.isFileLoading(),'readable document');
  await wait(()=>document.querySelector('#write img')&&getComputedStyle(document.querySelector('#write img')).getPropertyValue('--reading-image-natural-width').includes('em'),'SVG text metadata');
  await wait(()=>document.querySelector('#write .mermaid-svg'),'readable native Mermaid');await pause(350);
  const reading=document.querySelector('#write'),reading_image=reading.querySelector('img'),diagram=reading.querySelector('.mermaid-svg');
  // A column-wide frame uses object-fit: contain. Measure the fitted image inside its content box.
  const painted_width=image=>{
   const style=getComputedStyle(image),rect=image.getBoundingClientRect();
   const inset=keys=>keys.reduce((sum,key)=>sum+parseFloat(style[key]),0);
   const width=rect.width-inset(['borderLeftWidth','borderRightWidth','paddingLeft','paddingRight']);
   const height=rect.height-inset(['borderTopWidth','borderBottomWidth','paddingTop','paddingBottom']);
   if(style.objectFit!=='contain'||!image.naturalHeight)throw Error('expected a decoded, contained image');
   return Math.min(width,height*image.naturalWidth/image.naturalHeight);
  };
  const sample_readable=()=>{const body_font=parseFloat(getComputedStyle(reading).fontSize),label=diagram.querySelector('.nodeLabel')||diagram.querySelector('text'),owner=label.closest('foreignObject')||label,matrix=owner.getScreenCTM(),label_font=parseFloat(getComputedStyle(label).fontSize)*Math.hypot(matrix.c,matrix.d);return {body_font,label_font,image:painted_width(reading_image),svg:diagram.getBoundingClientRect().width};};
  const before_readable=sample_readable();fs.writeFileSync(path.join(base,'readable-before.json'),JSON.stringify({sample:before_readable,image_font:getComputedStyle(reading_image).fontSize,image_style:getComputedStyle(reading_image).cssText,natural:getComputedStyle(reading_image).getPropertyValue('--reading-image-natural-width'),html:reading_image.outerHTML,parent:reading_image.parentElement.outerHTML,root:reading.getBoundingClientRect().toJSON(),settings:core.app.settings.get('reading_images')},null,2));assert(Math.abs(before_readable.image-280*before_readable.body_font/19)<3,'native viewBox SVG matches body label size');assert(Math.abs(before_readable.label_font-before_readable.body_font)<1,'native Mermaid label matches body font');
  const paragraph=reading.querySelector('p');paragraph.dispatchEvent(new WheelEvent('wheel',{deltaY:-100,ctrlKey:true,bubbles:true,cancelable:true}));await pause(350);
  const after_readable=sample_readable();assert(after_readable.body_font>before_readable.body_font,'shared content font gesture applied');assert(Math.abs(after_readable.image-280*after_readable.body_font/19)<3,'native linked SVG follows content font');assert(Math.abs(after_readable.label_font-after_readable.body_font)<1,'native Mermaid follows content font');
  assert(diagram===reading.querySelector('.mermaid-svg'),'font gesture preserves Mermaid renderer and node identity');
  paragraph.dispatchEvent(new WheelEvent('wheel',{deltaY:100,ctrlKey:true,bubbles:true,cancelable:true}));await pause(200);await files.save_active();assert(fs.readFileSync(readable_doc,'utf8')===readable_text,'font fitting leaves Markdown unchanged');
  fs.writeFileSync(path.join(base,'readable-diagrams.json'),JSON.stringify({before:before_readable,after:after_readable},null,2));
  const portable_svg=path.join(base,'workspace','portable.svg'),portable_doc=path.join(base,'workspace','portable.md');
  fs.copyFileSync(path.join(_options.userDataPath,'typora_code/assets/help/assets/visual_pipeline.svg'),portable_svg);
  const portable_text='# Portable SVG\n\n![Application through driver](portable.svg)\n';fs.writeFileSync(portable_doc,portable_text,'utf8');await files.open_file(portable_doc);
  await wait(()=>File.bundle.filePath===portable_doc&&!File.isFileLoading(),'portable image document');
  await wait(()=>document.querySelector('#write img')?.naturalWidth===640,'relative SVG image decoded');await pause(200);
  const portable_image=document.querySelector('#write img');await wait(()=>getComputedStyle(portable_image).getPropertyValue('--reading-image-natural-width').trim().endsWith('em'),'portable image dimensions applied');
  const portable_style=getComputedStyle(portable_image),portable_border=['borderLeftWidth','borderRightWidth','paddingLeft','paddingRight'].reduce((sum,key)=>sum+(parseFloat(portable_style[key])||0),0);
  fs.writeFileSync(path.join(base,'portable-image.json'),JSON.stringify({source:portable_image.src,current:portable_image.currentSrc,html:portable_image.outerHTML,wrapper:portable_image.parentElement.outerHTML,natural:portable_image.naturalWidth,rect:portable_image.getBoundingClientRect().toJSON(),border:portable_border,settings:core.app.settings.get('reading_images')},null,2));
  assert(painted_width(portable_image)>300,'linked SVG remains readable');assert(fs.readFileSync(portable_doc,'utf8')===portable_text,'portable image keeps Markdown reference');
  portable_image.dispatchEvent(new PointerEvent('pointerenter'));await pause(300);
  const svg_action=label=>[...document.querySelectorAll('.reading-image-panel button')].find(button=>button.textContent===label);
  await wait(()=>svg_action('编辑 SVG 源文件'),'linked source action');
  assert(!svg_action('编辑 SVG 源文件').parentElement.hidden,'SVG source row visible');
  const exported_svg=path.join(base,'linked-export.svg'),exported_png=path.join(base,'linked-export.png'),invoke=JSBridge.invoke;
  try{
   JSBridge.invoke=async function(command,...args){if(command==='dialog.showSaveDialog')return {filePath:args[0].defaultPath.endsWith('.png')?exported_png:exported_svg};return invoke.call(this,command,...args);};
   svg_action('导出 SVG').click();await wait(()=>fs.existsSync(exported_svg),'linked SVG export');assert(fs.readFileSync(exported_svg,'utf8')===fs.readFileSync(portable_svg,'utf8'),'linked export preserves SVG source');
   svg_action('导出 PNG').click();await wait(()=>fs.existsSync(exported_png),'linked PNG export');assert(fs.readFileSync(exported_png).subarray(0,8).toString('hex')==='89504e470d0a1a0a','linked PNG signature');
  }finally{JSBridge.invoke=invoke;}
  svg_action('编辑 SVG 源文件').click();await wait(()=>files.current_file()===portable_svg,'linked source editor opened');
  await wait(()=>core.app.workspace.activeLeaf?.view?.editor?.focused_editor()?.getModel(),'SVG source model ready');
  const source_leaf=core.app.workspace.activeLeaf,source_view=source_leaf.view;
  fs.writeFileSync(path.join(base,'svg-source-view.json'),JSON.stringify({keys:Object.keys(source_view),source:portable_image.src}));
  const source_editor=source_view.editor?.focused_editor();assert(!!source_editor?.getModel(),'SVG opens editable source model');
  source_editor.getModel().setValue('<svg xmlns="http://www.w3.org/2000/svg" width="123" height="45"><rect width="20" height="20" fill="red"/></svg>');
  await files.save_active();assert(fs.readFileSync(portable_svg,'utf8').includes('width="123"'),'SVG source save writes referenced resource');
  await files.open_file(portable_doc);await wait(()=>File.bundle.filePath===portable_doc&&!File.isFileLoading(),'return to linked Markdown');
  await wait(()=>document.querySelector('#write img')?.naturalWidth===123,'saved SVG redecoded on return');
  await files.save_active();assert(fs.readFileSync(portable_doc,'utf8')===portable_text,'source edit/export do not expand Markdown reference');
  const cache_file=path.join(base,'workspace','scroll-cache.md'),cache_text='# Cache\n\n```svg\n'+samples.svg+'\n```\n\n'+Array.from({length:150},(_,i)=>'Paragraph '+i+'.\n\n').join('');
  fs.writeFileSync(cache_file,cache_text,'utf8');await files.open_file(cache_file);
  await wait(()=>File.bundle.filePath===cache_file&&!File.isFileLoading(),'cache document');
  const cache_fence=document.querySelector('#write .md-fences');cache_fence.scrollIntoView();
  const cache_ready=()=>cache_fence.querySelector('[data-visual-state="ready"]');
  await wait(cache_ready,'cache first render');assert(!!cache_fence.querySelector('iframe'),'first render creates sandbox');
  const height=cache_ready().getBoundingClientRect().height;
  document.querySelector('#write>p:last-child').scrollIntoView();await wait(()=>!cache_fence.querySelector('.visual-code-view'),'offscreen release');
  cache_fence.scrollIntoView();await wait(cache_ready,'return to cached SVG');
  assert(!cache_fence.querySelector('iframe'),'scroll return skips sandbox');assert(Math.abs(cache_ready().getBoundingClientRect().height-height)<1,'scroll return retains size');assert(fs.readFileSync(cache_file,'utf8')===cache_text,'scroll return preserves Markdown');
  // R087.4: time renderer input independently from remote-desktop delivery and fixture polling.
  const percentile=(values,p)=>[...values].sort((a,b)=>a-b)[Math.min(values.length-1,Math.ceil(values.length*p)-1)];
  for(const scenario of [{name:'short',nodes:1,background:0},{name:'long',nodes:400,background:0},{name:'long_background',nodes:400,background:20}]){
   const source='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300">\n'+Array.from({length:scenario.nodes},(_,i)=>'<text x="'+(i%10)*60+'" y="'+(i%20)*15+'">node '+i+'</text>').join('\n')+'\n</svg>';
   const text='# Latency\n\n```svg\n'+source+'\n```\n\nTail.\n\n'+Array.from({length:scenario.background},()=>'```svg\n'+samples.svg+'\n```\n\nBackground.\n').join('\n');
   const file=path.join(base,'workspace','latency-'+scenario.name+'.md');fs.writeFileSync(file,text,'utf8');await files.open_file(file);
   await wait(()=>File.bundle.filePath===file&&!File.isFileLoading(),'latency document');
   const fence=document.querySelector('#write .md-fences'),tail=fence.nextElementSibling;fence.scrollIntoView({block:'start'});await wait(()=>fence.querySelector('[data-visual-state="ready"]'),'latency render');await pause(500);
   const cm=fence.querySelector('.CodeMirror'),model=cm.CodeMirror,original_refresh=model.refresh,original_focus=model.focus,focuses=[],refreshes=[],events=[],long_tasks=[];let pending,measuring=false;
   model.refresh=function(...args){const t=performance.now();try{return original_refresh.apply(this,args);}finally{refreshes.push(performance.now()-t);}};
   model.focus=function(...args){const t=performance.now();try{return original_focus.apply(this,args);}finally{focuses.push(performance.now()-t);}};
   const long_observer=new PerformanceObserver(list=>{for(const item of list.getEntries())long_tasks.push({start:item.startTime,duration:item.duration});});long_observer.observe({type:'longtask'});
   const capture=event=>{if(!measuring||!event.isTrusted||!fence.querySelector('.visual-code-view')?.contains(event.target))return;const started=performance.now(),count=refreshes.length;const item={trusted:event.isTrusted,started,was_focused:cm.contains(document.activeElement)};events.push(item);event.target.closest('.visual-code-view').addEventListener('mousedown',()=>{item.handler_ms=performance.now()-started;},{once:true});requestAnimationFrame(()=>{item.focused=cm.contains(document.activeElement);item.first_frame_ms=performance.now()-started;requestAnimationFrame(()=>{item.second_frame_ms=performance.now()-started;item.refresh_count=refreshes.length-count;item.refresh_ms=refreshes.slice(count).reduce((a,b)=>a+b,0);pending?.();pending=undefined;});});};
   document.addEventListener('mousedown',capture,true);
   const measured_click=async node=>{node.scrollIntoView({block:'center'});await pause(300);if(node.classList.contains('visual-code-view')){node=fence.querySelector('.visual-code-view');if(!node)return false;}const r=node.getBoundingClientRect(),id=++input_id;fs.writeFileSync(path.join(base,'native_input_request.json'),JSON.stringify({id,kind:'click',width:innerWidth,height:innerHeight,x:r.left+Math.min(20,r.width/2),y:r.top+Math.min(12,r.height/2)}));await wait(()=>{try{return JSON.parse(fs.readFileSync(path.join(base,'native_input_result.json'),'utf8').replace(/^\uFEFF/,'')).id===id}catch{return false}},'latency input');await pause(40);};
   try{
    for(let i=0;i<80&&events.length<20;i++){await measured_click(tail);if(cm.contains(document.activeElement)||fence.classList.contains('md-focus'))continue;fence.scrollIntoView({block:'center'});await wait(()=>fence.querySelector('[data-visual-state="ready"]'),'visible SVG');const done=new Promise(resolve=>pending=resolve);measuring=true;try{await measured_click(fence.querySelector('.visual-code-view'));await Promise.race([done,pause(2000)]);}finally{measuring=false;}}
    fs.writeFileSync(path.join(base,'latency-'+scenario.name+'.json'),JSON.stringify({events,refreshes,focuses,options:{viewportMargin:model.getOption('viewportMargin'),lineWrapping:model.getOption('lineWrapping')},focus_function:String(original_focus),connected:fence.isConnected,tail:tail.outerHTML.slice(0,400)},null,2));
    assert(events.length===20&&events.every(e=>!e.was_focused&&e.focused&&e.second_frame_ms!==undefined),scenario.name+' twenty trusted source activations');
    edit_latency.push({scenario:scenario.name,source_bytes:source.length,background_diagrams:scenario.background,samples:events,summary:{handler_p50:percentile(events.map(e=>e.handler_ms),.5),handler_p95:percentile(events.map(e=>e.handler_ms),.95),handler_max:Math.max(...events.map(e=>e.handler_ms)),frame_p95:percentile(events.map(e=>e.second_frame_ms),.95),refresh_count:events.reduce((a,e)=>a+e.refresh_count,0)},long_tasks,source_unchanged:model.getValue().trim()===source.trim()});
   }finally{model.refresh=original_refresh;model.focus=original_focus;document.removeEventListener('mousedown',capture,true);long_observer.disconnect();}
  }
  await files.open_file(path.join(base,'workspace','front.md'));await pause(500);assert(!document.querySelector('#write .visual-code-frame'),'native disposal');
  fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'PASS',checks,timings,edit_latency},null,2));
 }catch(error){fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'ERROR',checks,timings,edit_latency,error:String(error.stack||error)},null,2));}
})();
