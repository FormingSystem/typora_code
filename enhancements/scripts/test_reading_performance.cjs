// Real Chromium layout: measure complexity, failure, and position fidelity, without using time threshold instead of functional assertions.
const {app,BrowserWindow}=require('electron'),{build}=require('esbuild');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const evidence=fs.mkdtempSync(path.join(os.tmpdir(),'typora_reading_performance_')),checks=[];app.setPath('userData',path.join(evidence,'profile'));app.disableHardwareAcceleration();
let win;const pause=ms=>new Promise(r=>setTimeout(r,ms)),read=s=>win.webContents.executeJavaScript(s),check=async(s,label)=>{assert(await read(s),label);checks.push(label);};
app.whenReady().then(async()=>{
 win=new BrowserWindow({show:false,width:1000,height:800,webPreferences:{contextIsolation:false,offscreen:true,backgroundThrottling:false}});
 const html=path.join(evidence,'fixture.html');fs.writeFileSync(html,'<!doctype html><meta charset="utf-8"><style>body{margin:0}content{display:block;height:500px;overflow:auto}#write{font:18px/1.5 sans-serif;width:800px;margin:0}p{margin:12px 0}</style><content><article id="write"></article></content>');await win.loadFile(html);
 const bundle=await build({stdin:{contents:'export * from "./src/workspace_theme";export * from "./src/reading_blocks";export * from "./src/reading_reflow";export * from "./src/reading_positions";export * from "./src/workspace_markdown_theme";export * from "./src/reading_font_zoom";export * from "./src/workspace_content_zoom";',resolveDir:path.join(__dirname,'..')},bundle:true,format:'iife',globalName:'qa',write:false});await read(bundle.outputFiles[0].text);
 await read(`window.root=document.querySelector('#write');window.scroller=document.querySelector('content');window.binding=qa.bind_reading_reflow(scroller,root);window.bounds=0;window.original=Element.prototype.getBoundingClientRect;Element.prototype.getBoundingClientRect=function(){bounds++;return original.call(this)};window.reference=()=>{const top=original.call(scroller).top,blocks=[...root.children].filter(n=>original.call(n).height>0&&!n.matches('script,style,button'));return blocks.find(n=>original.call(n).bottom>top+16)||blocks.at(-1)};void 0;`);
 for(const count of [20,100,1000]){
  await read(`root.innerHTML=Array.from({length:${count}},(_,i)=>'<p id="p'+i+'">Paragraph '+i+' '+('long 中文 paragraph '.repeat(20))+'</p>').join('');scroller.scrollTop=scroller.scrollHeight-1600`);await pause(80);
  await read('qa.capture_position(scroller,root);bounds=0;window.correct=true;for(let i=0;i<1000;i++){scroller.scrollTop+=i%2?12:-12;const p=qa.capture_position(scroller,root),a=qa.capture_reflow_anchor(scroller,root);correct=correct&&p.block.text===reference().textContent.trim().slice(0,160)&&!!a;}window.cost=bounds;void 0;');
  await check('correct','1000次采样与实际块一致 '+count);await check('cost<15000','滚动几何读取有界而非随正文增长 '+count);
 }
 await read(`window.revision=qa.reading_block_revision(root);bounds=0;root.style.width='799px';window.same_revision=qa.reading_block_revision(root)===revision;window.revision_bounds=bounds;void 0;`);
 await check('revision_bounds===0','content revision never measures document geometry');
 await read(`window.revision=qa.reading_block_revision(root);document.body.style.setProperty('--fixture-width','42px');window.same_revision=qa.reading_block_revision(root)===revision;bounds=0;qa.reading_block_snapshot(root,'h1,h2,h3,h4,h5,h6');window.heading_bounds=bounds;`);
 await check('same_revision&&heading_bounds<5','ancestor layout leaves content revision stable and headings skip unrelated paragraphs');
 await read(`root.querySelector('#p997').hidden=true;root.querySelector('#p995').textContent='Changed '+ 'wrap '.repeat(300);window.position=qa.capture_position(scroller,root);`);
 await check('position.block.text===reference().textContent.trim().slice(0,160)','同一任务修改/隐藏后立即失效');await pause(80);
 await read('window.anchor=qa.capture_reflow_anchor(scroller,root);binding.change(()=>{root.style.width="450px"});');await pause(80);
 await check(`(()=>{const r=document.createRange();r.setStart(anchor.node,anchor.offset);r.setEnd(anchor.node,anchor.offset+1);return Math.abs(r.getBoundingClientRect().top-original.call(scroller).top-anchor.top)<3})()`,'窄宽重排保持当前字符');
 await read('window.anchor=qa.capture_reflow_anchor(scroller,root);binding.change(()=>{root.style.zoom="0.85"});');await pause(80);
 await check(`(()=>{const r=document.createRange();r.setStart(anchor.node,anchor.offset);r.setEnd(anchor.node,anchor.offset+1);return Math.abs(r.getBoundingClientRect().top-original.call(scroller).top-anchor.top)<3})()`,'分数缩放保持当前字符');
 await read(`window.style=document.createElement('style');style.textContent='#write p{padding:7px}';document.head.append(style);`);await pause(80);
 await check('qa.capture_position(scroller,root).block.text===reference().textContent.trim().slice(0,160)','主题规则改变使块几何失效');
 await read(`root.style.zoom='1';root.innerHTML='<p id="one">one</p><p id="two">two</p>';style.textContent='#write p{margin:0;height:80px}body.swap #one{height:120px}body.swap #two{height:40px}';qa.capture_position(scroller,root);document.body.classList.add('swap');scroller.style.height='90px';scroller.scrollTop=90;`);
 await check(`qa.capture_position(scroller,root).block.text===reference().textContent.trim().slice(0,160)`,'祖先主题改变两块高度但总高不变仍失效');
 // Exercise both observer delivery and a same-task read before MutationObserver runs.
 const fence_stats=await read(`(async()=>{
   const selector='h1,h2,h3,h4,h5,h6',headings=()=>qa.reading_block_snapshot(root,selector);
   root.innerHTML=Array.from({length:160},(_,i)=>'<h2 style="margin:0">Section '+i+'</h2><pre class="md-fences" style="margin:0"><div class="CodeMirror" style="height:40px"><span>code</span><i style="position:absolute"></i></div></pre>').join('');
   const [first,second,third]=root.querySelectorAll('.CodeMirror'),cursor=first.lastChild;
   let token=first.firstChild;
   const revision=qa.reading_block_revision(root),all=qa.reading_block_snapshot(root).items,initial=headings().items;
   let stable=true,revision_bounds=0;
   bounds=0;
   for(let i=0;i<1000;i++){
     cursor.style.left=i%20+'px';
     if(i%2) token.firstChild.data='code '+i;else token.textContent='code '+i;
     if(i%5===0){token.replaceWith(token.cloneNode(true));token=first.firstChild;}
     if(i%3===0) await Promise.resolve();
     const before=bounds,next=qa.reading_block_revision(root);
     revision_bounds+=bounds-before;
     const blocks=qa.reading_block_snapshot(root).items,titles=headings().items;
     stable=stable&&next===revision&&blocks===all&&titles===initial;
   }
   const reads=bounds,height=original.call(root).height;
   first.style.height='60px';second.style.height='20px';
   const moved=headings().items[1],same_height=original.call(root).height===height;
   const accurate=same_height&&moved.top===initial[1].top+20&&qa.reading_block_at(root,original.call(moved.node).top+1)?.node===moved.node;
   first.style.height='90px';
   const wrapped=headings().items[1].top===moved.top+30;
   first.parentElement.hidden=true;
   const folded=headings().items[1].top===moved.top-60;
   const previous=qa.reading_block_revision(root);
   token.textContent='x';moved.node.textContent='Changed heading';
   const renamed=previous!==qa.reading_block_revision(root);
   moved.node.remove();
   const removed=headings().items[1].node===initial[2].node;
   // Without an anchor reader, only heading positions are initially known.
   bounds=0;
   for(let i=0;i<100;i++){
     (i%2?second:third).lastChild.style.left=i+'px';
     headings();
   }
   return {stable,reads,revision_bounds,accurate,wrapped,folded,renamed,removed,heading_reads:bounds};
 })()`);
 console.log(JSON.stringify({fence_stats}));
 assert(fence_stats.stable&&fence_stats.reads<=3000&&fence_stats.revision_bounds===0,'1000 local edits retain projections and read at most root twice and one fence per edit');
 checks.push('1000 次代码光标、换字和换节点复用正文与标题几何');
 assert(fence_stats.heading_reads<=2*159+2*100,'heading-only reads learn each active fence once');
 checks.push('单独读取标题时交替编辑两块仅各补测一次');
 assert(fence_stats.accurate&&fence_stats.wrapped&&fence_stats.folded&&fence_stats.renamed&&fence_stats.removed,'height changes, folding, heading edits and navigation remain synchronous');
 checks.push('代码换行、总高不变的高度交换、折叠和混合标题改动立即生效');
 // Native CodeMirror rebuilds its syntax tokens during every sash resize.
 // Count both element reads and which live text the anchor actually touches.
 const resize_stats=await read(`(async()=>{
   const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
   const settle=async()=>{await next();await next();};
   const article=Array.from({length:1000},(_,i)=>'<pre class="md-fences" style="margin:0;height:48px"><div class="CodeMirror">code '+i+'</div></pre>').join('');
   const token=i=>root.children[i].firstElementChild;
   scroller.style.overflowAnchor='none';
   scroller.style.height='480px';
   root.style.width='100%';
   root.innerHTML=article;
   scroller.scrollTop=610*48-150;
   await settle();binding.capture();
   const measure=Range.prototype.getBoundingClientRect;
   let latest;
   Range.prototype.getBoundingClientRect=function(){latest=this.startContainer;return measure.call(this);};
   try{
     bounds=0;
     let hits=0;
     for(let i=0;i<20;i++){
       token(610).textContent='new token '+i;
       scroller.style.width=(650+i)+'px';
       await next();
       if(latest===token(610).firstChild)hits++;
     }
     const reads=bounds;
     scroller.scrollTop=750*48-150;
     await settle();
     token(750).textContent='after scroll';
     scroller.style.width='670px';await settle();
     const moved=latest===token(750).firstChild,before=scroller.scrollTop;
     root.children[750].hidden=true;
     scroller.style.width='671px';await settle();
     const hidden=latest===token(751).firstChild&&Math.abs(scroller.scrollTop-before)<2;
     root.innerHTML=article;
     scroller.style.width='672px';await settle();
     const replaced=latest===token(750).firstChild;
     root.children[0].style.transform='translateY('+(750*48)+'px)';
     token(750).textContent='overlap';
     scroller.style.width='673px';await settle();
     const overlap=latest===token(0).firstChild;
     token(0).textContent='first';
     bounds=0;
     scroller.style.width='674px';await settle();
     return {hits,reads,moved,hidden,replaced,overlap,unordered:latest===token(0).firstChild&&bounds>=1000};
   }finally{
     Range.prototype.getBoundingClientRect=measure;
     scroller.style.removeProperty('overflow-anchor');
     scroller.style.removeProperty('width');
   }
 })()`);
 console.log(JSON.stringify({resize_stats}));
 assert(resize_stats.hits===20&&resize_stats.reads<20*20,'each width uses fresh token geometry without rescanning a thousand fences');
 assert(resize_stats.moved&&resize_stats.hidden&&resize_stats.replaced&&resize_stats.overlap&&resize_stats.unordered,'scroll, hiding, replacement and non-monotonic geometry invalidate the old fence');
 checks.push('千块连续拖动时重取当前代码字符，滚动、隐藏、换文和非单调块保留准确回退');
 await read(`style.textContent='#write p{padding:7px}';root.style.width='800px';scroller.style.height='500px';`);
 await read(`window.calls=0;window.stop1=qa.observe_markdown_theme(()=>{calls++;qa.markdown_theme_rules()});window.stop2=qa.observe_markdown_theme(()=>{calls++;qa.markdown_theme_rules()});void 0;`);await pause(60);
 await check(`qa.markdown_theme_rules().includes('padding: 7px')`,'多个主题消费者读当前样式');
 await read(`style.textContent='#write p{padding:9px}';window.new_rules=qa.markdown_theme_rules();`);
 await check(`new_rules.includes('padding: 9px')&&!new_rules.includes('padding: 7px')`,'同一任务修改样式后同步读取不命中旧缓存');
 await read(`window.before=calls;for(let i=0;i<1000;i++)document.body.classList.toggle('irrelevant',!!(i%2));`);await pause(80);
 await check('calls-before<=2','1000次宿主状态变化每消费者只刷新一帧');
 await read('window.theme_calls=0;window.theme_stop=qa.observe_workspace_theme(()=>theme_calls++);void 0;');await pause(80);
 await read(`window.theme_before=theme_calls;for(let i=0;i<1000;i++)document.documentElement.style.setProperty('--sidebar-width',(170+i%300)+'px');`);await pause(80);
 await check('theme_calls===theme_before','1000 local widths do not refresh theme consumers');
 await read(`for(let i=0;i<100;i++)document.body.className=document.body.className;`);await pause(80);
 await check('theme_calls===theme_before','same body class on code focus does not invalidate typography');
 await read(`document.body.classList.add('dark-mode');`);await pause(80);
 await check('theme_calls>theme_before','different body class reaches theme subscribers');
 await read('document.body.classList.remove("dark-mode");');await pause(80);
 await read('theme_before=theme_calls;');
 await read(`document.documentElement.style.setProperty('--test-theme-color','red');`);await pause(80);
 await check('theme_calls>theme_before','real style changes still reach theme consumers');await read('theme_stop();');
 // A burst of width changes retains a single latest request per consumer.
 await read(`(async()=>{
   const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
   const lease=qa.acquire_reading_blocks(root);
   const first={},second={};
   window.settled=[];await next();
   for(let i=0;i<20;i++){
     root.style.width=(700+i)+'px';await next();
     for(let j=0;j<50;j++)if(!qa.defer_reading_projection(root,first,()=>settled.push(i*50+j)))throw Error('projection not deferred');
     qa.defer_reading_projection(root,second,()=>settled.push('other'));
   }
   await next();await next();
   lease.dispose();
 })()`);
 await check("settled.join(',')==='999,other' && !qa.defer_reading_projection(root,root,()=>{})",'latest secondary measurements run once per owner after the final layout');
 await read(`(async()=>{
   await new Promise(resolve=>requestAnimationFrame(resolve));
   root.style.width='800px';
   await new Promise(resolve=>requestAnimationFrame(resolve));
   if(!qa.defer_reading_projection(root,root,()=>settled.push('stale')))throw Error('missing pending work');
   binding.dispose();
 })()`);await pause(80);
 await check('settled.length===2','releasing the last owner cancels pending layout work');
 await read('stop1();stop2();window.before=calls;document.body.classList.toggle("irrelevant");scroller.scrollTop=50');await pause(80);
 await check('calls===before','销毁不保留主题回调');
 const delivery=await read(`(async()=>{
   const next=()=>new Promise(resolve=>requestAnimationFrame(resolve)),events=[];
   let cancel,late;
   const close=qa.observe_workspace_theme(()=>events.push('reader'));
   const palette=qa.observe_workspace_theme(()=>{
     events.push('palette');
     if(cancel){cancel();late=qa.observe_workspace_theme(()=>events.push('late'));}
   },'palette');
   await next();
   cancel=qa.observe_workspace_theme(()=>events.push('cancelled'));
   const preview=qa.observe_workspace_theme(()=>events.push('preview'));
   document.body.classList.toggle('changed-theme');
   await next();const batch=events.slice();await next();
   close();palette();preview();late();
   return {batch,events};
 })()`);
 assert.deepEqual(delivery.batch,['palette','reader','palette','reader','preview']);
 assert.deepEqual(delivery.events,[...delivery.batch,'late']);
 checks.push('theme changes deliver palette first and honor cancellation and nested registration');
 const edits=await read(`(async()=>{
   const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
   root.innerHTML=Array.from({length:1000},(_,i)=>'<h2>Heading '+i+'</h2><pre class="md-fences"><div class="CodeMirror"><span>code</span></div></pre>').join('');
   window.readers=qa.bind_workspace_reading_reflow();
   await next();await next();await next();
   const editor=root.querySelector('.CodeMirror');
   const query=document.querySelectorAll,select=root.querySelectorAll,style=window.getComputedStyle;
   let scans=0,vectors=0,styles=0;
   document.querySelectorAll=function(s){if(s.includes('#write')||s.includes('typora-source'))scans++;return query.call(this,s);};
   root.querySelectorAll=function(s){if(s.includes('svg'))vectors++;return select.call(this,s);};
   window.getComputedStyle=function(e,p){if(e===scroller)styles++;return style(e,p);};
   try{
     for(let i=0;i<24;i++){
       const token=editor.firstChild.cloneNode();
       token.textContent='code '+i;
       editor.replaceChildren(token);await next();
     }
     await next();await next();
     return {scans,vectors,styles};
   }finally{
     delete document.querySelectorAll;delete root.querySelectorAll;window.getComputedStyle=style;
   }
 })()`);
 console.log(JSON.stringify({edits}));
 assert.deepEqual(edits,{scans:0,vectors:0,styles:0});
 checks.push('24 token replacements in 1000 fences avoid root and vector discovery and scroll parent measurements');
 const owners=await read(`(async()=>{
   const next=()=>new Promise(resolve=>requestAnimationFrame(resolve)),events=[];
   const pane=document.createElement('section'),other=pane.cloneNode(),wrap=document.createElement('div');
   const reader=document.createElement('article'),active=node=>!!qa.reading_base_font(node);
   for(const [i,host] of [pane,other].entries()){
     host.style.cssText='height:100px;overflow:auto';
     document.body.append(host);
     for(const op of ['addEventListener','removeEventListener']){
       host[op]=function(type,...args){
         if(type==='scroll')events.push(op+':'+i);
         return EventTarget.prototype[op].call(this,type,...args);
       };
     }
   }
   pane.append(wrap);wrap.append(reader);await next();await next();
   reader.className='typ-markdown-preview';await next();await next();
   const attached=active(reader);
   other.append(wrap);await next();await next();
   const moved=active(reader);
   wrap.className='workspace-lookup-preview';await next();await next();
   const excluded=!active(reader);
   wrap.className='';await next();await next();
   const restored=active(reader);
   other.remove();pane.remove();await next();await next();
   return {attached,moved,excluded,restored,detached:!active(reader),events};
 })()`);
 assert.deepEqual(owners,{attached:true,moved:true,excluded:true,restored:true,detached:true,events:[
   'addEventListener:0','removeEventListener:0','addEventListener:1','removeEventListener:1','addEventListener:1','removeEventListener:1']});
 checks.push('late preview identity, scroll parent replacement, exclusion and removal release each owner once');
 const source=await read(`(async()=>{
   const settle=async()=>{for(let i=0;i<3;i++)await new Promise(resolve=>requestAnimationFrame(resolve));};
   const pane=document.createElement('div'),wrapper=document.createElement('div'),events=[];
   pane.id='typora-source';pane.hidden=true;wrapper.className='CodeMirror';
   pane.append(wrapper);document.body.append(pane);await settle();
   wrapper.CodeMirror={on:name=>events.push('on '+name),off:name=>events.push('off '+name),refresh(){}};
   wrapper.append(document.createElement('div'));await settle();
   wrapper.firstChild.textContent='code';await settle();
   pane.id='retired';await settle();
   pane.remove();return events;
 })()`);
 assert.deepEqual(source,['on scroll','on changes','off scroll','off changes']);
 checks.push('a late source editor attaches once and changing source mode releases its handlers');
 const diagrams=await read(`(async()=>{
   const settle=async()=>{for(let i=0;i<4;i++)await new Promise(resolve=>requestAnimationFrame(resolve));};
   const panel=document.createElement('div');
   panel.className='md-diagram-panel-preview';
   panel.innerHTML='<svg viewBox="0 0 100 30"><g font-size="10"><text y="15"> </text></g></svg>';
   root.replaceChildren(panel);await settle();
   const svg=panel.firstChild,measure=node=>Math.round(parseFloat(node.style.width));
   svg.querySelector('text').firstChild.data='label';await settle();
   const text=measure(svg);
   svg.querySelector('g').setAttribute('font-size','20');await settle();
   const changed=measure(svg);
   svg.querySelector('g').setAttribute('transform','scale(0.5)');await settle();
   const transformed=measure(svg);
   svg.innerHTML='<text font-size="12">new</text>';await settle();
   const nested=measure(svg);
   const replacement=svg.cloneNode(true);replacement.removeAttribute('style');
   svg.replaceWith(replacement);await settle();
   const replaced=measure(replacement);
   style.textContent='#write{font-size:24px}';await settle();
   const themed=measure(replacement);
   qa.change_content_font('editor',3);await settle();
   const zoomed=measure(replacement);
   qa.reset_content_font('editor');await settle();
   replacement.firstChild.setAttribute('font-size','30');readers.dispose();await settle();
   return {text,changed,transformed,nested,replaced,themed,zoomed,disposed:measure(replacement),detached:measure(svg)};
 })()`);
 assert.deepEqual(diagrams,{text:180,changed:90,transformed:180,nested:150,replaced:150,themed:200,zoomed:225,disposed:200,detached:150});
 checks.push('diagram labels, transforms, replacement, theme and zoom follow the live owner and stop at disposal');
 fs.writeFileSync(path.join(evidence,'checks.json'),JSON.stringify({status:'PASS',checks},null,2));console.log(JSON.stringify({status:'PASS',checks:checks.length,evidence}));win.destroy();app.exit(0);
}).catch(error=>{console.error(error);fs.writeFileSync(path.join(evidence,'checks.json'),JSON.stringify({status:'FAIL',checks,error:String(error.stack)},null,2));console.error(evidence);win?.destroy();app.exit(1)});
