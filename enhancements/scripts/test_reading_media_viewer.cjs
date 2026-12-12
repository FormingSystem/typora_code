// Hide Electron using Chromium pointer and keyboard; do not start or modify user Typora.
const {app,BrowserWindow}=require("electron");
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {build}=require("esbuild");const {editor_plugins}=require("./editor_bundle.cjs");
const fixture=fs.mkdtempSync(path.join(os.tmpdir(),"typora_media_viewer_"));app.setPath("userData",path.join(fixture,"profile"));app.disableHardwareAcceleration();
let win;const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const evaluate=async code=>{try{return await win.webContents.executeJavaScript(code)}catch(error){throw new Error(code,{cause:error})}};
const checks=[];async function check(code,label){const passed=await evaluate(`Boolean(${code})`);if(!passed)console.log(await evaluate(`JSON.stringify([...document.querySelectorAll('.reading-media-open,#write img,#write svg')].map(n=>({class:n.className,hidden:n.hidden,rect:n.getBoundingClientRect().toJSON(),color:getComputedStyle(n).color,bg:getComputedStyle(n).backgroundColor,font:getComputedStyle(n).font})))`));assert(passed,label);checks.push(label);}
async function click(selector){if(selector==='.reading-image-open'){const source_point=await evaluate(`(()=>{const img=document.querySelector('#write img')||window.article?.querySelector('img');const r=img.getBoundingClientRect();return{x:Math.round(r.left+10),y:Math.round(r.top+10)}})()`);win.webContents.sendInputEvent({type:'mouseMove',...source_point});await delay(40);}const point=await evaluate(`(()=>{const b=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:Math.round(b.left+b.width/2),y:Math.round(b.top+b.height/2)}})()`);for(const type of ["mouseMove","mouseDown","mouseUp"]){win.webContents.sendInputEvent({type,...point,button:"left",clickCount:1});await delay(25);}await delay(60);}
async function double_click(selector){const point=await evaluate(`(()=>{const b=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:Math.round(b.left+b.width/2),y:Math.round(b.top+b.height/2)}})()`);for(const count of [1,2])for(const type of ['mouseDown','mouseUp']){win.webContents.sendInputEvent({type,...point,button:'left',clickCount:count});await delay(25)}await delay(120);}
async function key(keyCode,modifiers=[]){win.webContents.sendInputEvent({type:"keyDown",keyCode,modifiers});win.webContents.sendInputEvent({type:"keyUp",keyCode,modifiers});await delay(45);}
async function until(code){for(let i=0;i<100;i++){if(await evaluate(code))return;await delay(30);}throw Error("timeout: "+code);}
async function check_local_image_window_switch(){
 const png=await evaluate(`(()=>{const canvas=document.createElement('canvas');canvas.width=320;canvas.height=200;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#379';ctx.fillRect(0,0,320,200);
   return canvas.toDataURL('image/png').split(',')[1]})()`);
 for(const folder of ['first','second']){
  fs.mkdirSync(path.join(fixture,folder));
  fs.writeFileSync(path.join(fixture,folder,'detail.png'),Buffer.from(png,'base64'));
 }
 await evaluate(`window.local_block=document.createElement('p');
   local_block.innerHTML='<span class="md-image" data-src="first/detail.png"><img id="local_picture" src="first/detail.png"></span>';
   document.querySelector('#write').prepend(local_block);local_block.scrollIntoView();void 0`);
 await until("local_picture.complete&&local_picture.naturalWidth===320");
 await double_click('#local_picture');
 await until("!!document.querySelector('.reading-media-viewer img')");
 await click('.reading-media-viewer [data-action="zoom-in"]');
 for(const event of [{type:'mouseDown',x:350,y:240},{type:'mouseMove',x:390,y:270},{type:'mouseUp',x:390,y:270}]){
  win.webContents.sendInputEvent({...event,button:'left',clickCount:1});await delay(35);
 }
 await check(`document.querySelector('.reading-media-viewer output').value==='125%'
   &&document.querySelector('.reading-media-viewer').style.getPropertyValue('--reading-media-pan-x')==='40px'`,
   "Local PNG is visibly enlarged and panned before switching away");
 const debugger_api=win.webContents.debugger;
 const set_focused=enabled=>debugger_api.sendCommand('Emulation.setFocusEmulationEnabled',{enabled});
 debugger_api.attach();
 try {
  await set_focused(true);
  await until('document.hasFocus()');
  await evaluate(`window.fullscreen_before_switch=document.querySelector('.reading-media-viewer');
    window.fullscreen_image=fullscreen_before_switch.querySelector('img');
    window.fullscreen_bounds=fullscreen_image.getBoundingClientRect().toJSON();
    window.fullscreen_scale=fullscreen_before_switch.querySelector('output').value;
    window.editor_scroll=document.querySelector('content').scrollTop;
    window.focus_events=[];
    for(const name of ['blur','focus'])window.addEventListener(name,event=>{
      if(event.isTrusted)focus_events.push(event.type);
    },{once:true});
    window.addEventListener('focus',()=>{
      local_picture.src='first/detail.png?lastModify=1797048001';
    },{once:true});void 0`);
  await set_focused(false);
  await until("!document.hasFocus()&&focus_events[0]==='blur'");
  await check("document.querySelector('.reading-media-viewer')===fullscreen_before_switch",
   "Chromium window blur keeps the fullscreen viewer open");
  await set_focused(true);
  await until("document.hasFocus()&&focus_events[1]==='focus'");
  await until("local_picture.complete&&local_picture.naturalWidth===320&&local_picture.currentSrc.endsWith('?lastModify=1797048001')");
  await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  await check(`document.querySelector('.reading-media-viewer')===fullscreen_before_switch
    &&fullscreen_before_switch.querySelector('img')===fullscreen_image
    &&fullscreen_before_switch.querySelector('output').value===fullscreen_scale
    &&JSON.stringify(fullscreen_image.getBoundingClientRect().toJSON())===JSON.stringify(fullscreen_bounds)
    &&document.querySelector('content').scrollTop===editor_scroll
    &&local_picture.parentElement.dataset.src==='first/detail.png'`,
   "Returning to the window after Typora refreshes the local PNG retains the same fullscreen image, scale and painted pan position");
  await evaluate(`local_picture.parentElement.dataset.src='second/detail.png';local_picture.src='second/detail.png?lastModify=1797048001';void 0`);
  await until("local_picture.complete&&local_picture.currentSrc.includes('/second/detail.png')&&!document.querySelector('.reading-media-viewer')");
  checks.push('Changing to a different local file with the same basename closes the old fullscreen viewer');
 } finally {debugger_api.detach();}
 await evaluate('local_block.remove();void 0');
}
app.whenReady().then(async()=>{
 win=new BrowserWindow({show:false,width:1000,height:760,webPreferences:{offscreen:true,contextIsolation:false,backgroundThrottling:false}});
 const html=path.join(fixture,"test.html");fs.writeFileSync(html,`<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:#fff;color:#24292f}content{display:block;position:absolute;inset:40px 40px 70px;overflow:auto}#write{padding:20px;line-height:1.6}#write img{max-width:100%;height:auto}footer{position:fixed;height:30px;bottom:0}body.dark{background:#171717;color:#ddd;--text-color:#ddd;--bg-color:#171717}</style><input id="focus" value="draft unchanged"><content><article id="write" contenteditable="true"><p id="text">Selection stays here</p><p><a href="#target"><img id="large" alt="中文大图"></a></p><p id="multiple"><img id="small" alt="小图"><img id="other" alt="另一个图"></p><div style="height:1400px">Below</div></article></content><footer class="ty-footer">Footer</footer><div id="shadow-host"></div>`,"utf8");
 await win.loadFile(html);
 const bundled=await build({plugins:editor_plugins(),stdin:{contents:'export {create_image_document} from "./src/workspace_image_document";export {bind_reading_media_entries} from "./src/reading_media_entry";export {bind_reading_images} from "./src/reading_image_viewer";export {open_reading_media,close_reading_media} from "./src/reading_media_viewer";export {install_workspace_shortcuts} from "./src/workspace_shortcuts";export {acquire_workspace_file_icons} from "./src/workspace_file_icons";',resolveDir:path.join(__dirname,"..")},bundle:true,write:false,format:"iife",globalName:"qa",loader:{".css":"text"}});await evaluate(bundled.outputFiles[0].text);
 // Like the host workbench, observe lightness and darkness by actual document content color; test without directly writing theme attributes or hover variables.
 await evaluate('window.theme_binding=qa.acquire_workspace_file_icons();void 0');
 await evaluate(`window.svg_url=(w,h)=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><rect width="100%" height="100%" fill="#ace"/><text x="10" y="40" fill="#123">Image detail '+w+' x '+h+'</text></svg>');large.src=svg_url(12000,8000);small.src=svg_url(96,64);other.src=svg_url(160,80);window.binding;window.links=0;document.querySelector('a').onclick=e=>{links++;e.preventDefault()};document.querySelector('#focus').focus();window.selection=document.createRange();selection.selectNodeContents(document.querySelector('#text'));getSelection().removeAllRanges();getSelection().addRange(selection);window.before_html=document.querySelector('#write').innerHTML;window.selected_text=getSelection().toString();window.window_zoom=0;window.shortcuts=qa.install_workspace_shortcuts({commands:{run(){window_zoom++}},workspace:{}},{ClientCommand:{zoomIn(){},zoomOut(){},resetZoom(){}}});void 0;`);
 await until(`large.complete&&small.complete&&other.complete`);await evaluate(`window.original_geometry=[large,small,other,document.querySelector('#text'),document.querySelector('#multiple')].map(n=>n.getBoundingClientRect().toJSON());binding=qa.bind_reading_images(document.body,'content > #write img');void 0;`);
 await until(`document.querySelectorAll('.reading-image-open:not([hidden])').length>=1`);await delay(160);await evaluate(`window.original_geometry=[large,small,other,document.querySelector('#text'),document.querySelector('#multiple')].map(n=>n.getBoundingClientRect().toJSON());`);
 await check(`getComputedStyle(document.querySelector('.reading-image-open')).opacity==='0'`,"Image action is hidden while reading without hover");
 await evaluate(`window.entry_geometry=large.getBoundingClientRect().toJSON()`);
 const hover_point=await evaluate(`(()=>{const b=large.getBoundingClientRect();return{x:Math.round(b.left+20),y:Math.round(b.top+20)}})()`);win.webContents.sendInputEvent({type:'mouseMove',...hover_point});await delay(60);
 await check(`getComputedStyle(document.querySelector('.reading-image-open')).opacity==='1'&&large.getBoundingClientRect().top===entry_geometry.top`,"Hover reveals the outside entry without shifting image layout");
 const action_point=await evaluate(`(()=>{const b=document.querySelector('.reading-image-open').getBoundingClientRect();return{x:Math.round(b.left+12),y:Math.round(b.top+12)}})()`);win.webContents.sendInputEvent({type:'mouseMove',...action_point});await delay(60);
 await check(`getComputedStyle(document.querySelector('.reading-image-open')).opacity==='1'`,"Moving from image into its outside toolbar keeps action reachable");
 win.webContents.sendInputEvent({type:'mouseMove',x:5,y:5});await delay(60);
 await check(`getComputedStyle(document.querySelector('.reading-image-open')).opacity==='0'`,"Leaving the image and toolbar hides the action");
 await check(`document.querySelector('#write').innerHTML===before_html&&JSON.stringify([large,small,other,document.querySelector('#text'),document.querySelector('#multiple')].map(n=>n.getBoundingClientRect().toJSON()))===JSON.stringify(original_geometry)`,"Hover controls retain the configured image layout and leave document DOM unchanged");
 await evaluate(`binding.dispose()`);await check(`document.querySelector('#write').innerHTML===before_html`,"Disposal restores original image DOM without residual spacers or wrappers");
 await evaluate(`binding=qa.bind_reading_images(document.body,'content > #write img');void 0;`);await delay(160);await evaluate(`window.bound_html=document.querySelector('#write').innerHTML;window.original_image=large;window.original_attrs=large.outerHTML;void 0;`);
 await evaluate(`window.image_clicks=0;large.addEventListener('click',()=>image_clicks++);document.querySelector('a').onclick=e=>e.preventDefault();void 0;`);
 await click('#large');await check(`!document.querySelector('.reading-media-viewer')&&image_clicks===1`,"Single image click stays with native selection");
 const image_point=await evaluate(`(()=>{const b=large.getBoundingClientRect();return{x:Math.round(b.left+b.width/2),y:Math.round(b.top+b.height/2)}})()`);
 const document_position=await evaluate("document.querySelector('content').scrollTop");
 const document_width=await evaluate("large.getBoundingClientRect().width");
 win.webContents.sendInputEvent({type:'mouseWheel',...image_point,deltaY:-120,canScroll:true});
 await until(`document.querySelector('content').scrollTop>${document_position}`);
 await check(`large.getBoundingClientRect().width===${document_width}&&!document.querySelector('.reading-media-viewer')`,"Ordinary wheel on a clicked Markdown image scrolls its document at the original scale");
 await evaluate(`document.querySelector('content').scrollTop=${document_position}`);await delay(100);
 for(const count of [1,2])for(const type of ['mouseDown','mouseUp']){win.webContents.sendInputEvent({type,...image_point,button:'left',clickCount:count});await delay(25)}await delay(100);
 await check(`document.querySelectorAll('.reading-media-viewer').length===1&&document.querySelector('.reading-media-content img').naturalWidth===12000`,"Double image click opens one viewer");await key('Escape');
 await evaluate(`document.querySelector('#focus').focus();getSelection().removeAllRanges();getSelection().addRange(selection)`);
 await check(`document.querySelectorAll('#write button').length===0&&document.querySelectorAll('.reading-image-open').length===3`,"Buttons outside editable content; one per image");
 await click('.reading-image-open');await until(`!!document.querySelector('.reading-media-viewer')`);
 await check(`document.querySelector('.reading-media-content img').naturalWidth===12000&&parseFloat(document.querySelector('.reading-media-viewer output').value)<20`,"First click opens huge image completely below 20 percent");
 await check(`document.querySelector('#write').innerHTML===bound_html&&large===original_image&&large.outerHTML===original_attrs&&getSelection().toString()===selected_text&&links===0`,"Opening preserves source nodes, attributes, selection and linked-image navigation");
 await click('[data-action="reset"]');await check(`document.querySelector('.reading-media-viewer output').value==='100%'`,"100 percent returns natural size");
 await click('[data-action="zoom-in"]');await check(`document.querySelector('.reading-media-viewer output').value==='125%'`,"Zoom button uses existing 1.25 step");
 await key('-', ['control']);await check(`document.querySelector('.reading-media-viewer output').value==='100%'&&window_zoom===0`,"Keyboard zoom stays local");
 const point=await evaluate(`(()=>{const b=document.querySelector('.reading-media-canvas').getBoundingClientRect();return{x:Math.round(b.left+b.width/2),y:Math.round(b.top+b.height/2)}})()`);
 for(const event of [{type:'mouseDown',...point},{type:'mouseMove',x:point.x+75,y:point.y+40},{type:'mouseUp',x:point.x+75,y:point.y+40}]){win.webContents.sendInputEvent({...event,button:'left',clickCount:1});await delay(40);}
 await check(`document.querySelector('.reading-media-viewer').style.getPropertyValue('--reading-media-pan-x')==='75px'`,"Pointer drag pans image");
 const full_top=await evaluate("document.querySelector('.reading-media-viewer img').getBoundingClientRect().top");
 win.webContents.sendInputEvent({type:'mouseWheel',...point,deltaY:-90,canScroll:true});await delay(100);
 await check(`document.querySelector('.reading-media-viewer img').getBoundingClientRect().top<${full_top}-1&&document.querySelector('.reading-media-viewer output').value==='100%'`,"Plain wheel scrolls the enlarged fullscreen image without changing its scale");
 win.webContents.sendInputEvent({type:'mouseWheel',...point,deltaY:50,modifiers:['control'],canScroll:true});await delay(80);
 await check(`parseFloat(document.querySelector('.reading-media-viewer output').value)>100&&window_zoom===0`,"Ctrl wheel zoom does not change window scale");
 await click('[data-action="fit"]');await check(`document.querySelector('.reading-media-viewer').style.getPropertyValue('--reading-media-pan-x')==='0px'`,"Fit resets panning");
 await evaluate(`document.querySelector('[data-action="close"]').focus()`);await key('Tab');await check(`document.activeElement.dataset.action==='zoom-out'`,"Tab stays within viewer");
 await key('Escape');await check(`!document.querySelector('.reading-media-viewer')&&document.activeElement.id==='focus'&&document.querySelector('#write').innerHTML===bound_html`,"Escape closes and restores the pre-mouse editing focus without editing");
 await evaluate(`document.querySelector('.reading-image-open').focus()`);await key('Enter');await check(`!!document.querySelector('.reading-media-viewer')`,"Keyboard can open a normally hidden entry");await key('Escape');await check(`document.activeElement.classList.contains('reading-image-open')&&getComputedStyle(document.activeElement).opacity==='1'`,"Keyboard dismissal restores and reveals its entry");await evaluate(`document.querySelector('#focus').focus()`);
 await evaluate(`document.querySelector('content').scrollTop=large.offsetHeight/2`);await delay(100);
 await check(`!document.querySelector('.reading-image-open').hidden`,"Image controls remain available at the reading viewport edge while hovering a tall image");
 await evaluate(`document.querySelector('content').scrollTop=0;document.body.classList.add('dark')`);await delay(150);await click('.reading-image-open');await until(`document.querySelector('.reading-media-viewer')?.dataset.theme==='dark'`);
 const evidence=fixture;await click('[data-action="fit"]');fs.writeFileSync(path.join(evidence,'image_dark.png'),(await win.webContents.capturePage()).toPNG());
 win.setSize(440,540);await delay(150);
 await check(`(()=>{const c=document.querySelector('.reading-media-canvas').getBoundingClientRect();return [...document.querySelectorAll('.reading-media-header button')].every(n=>{const b=n.getBoundingClientRect();return b.left>=0&&b.right<=innerWidth&&b.bottom<=c.top})})()`,"Narrow toolbar wraps without covering canvas or controls");
 fs.writeFileSync(path.join(evidence,'image_narrow.png'),(await win.webContents.capturePage()).toPNG());
 await key('Escape');win.setSize(1000,760);await evaluate(`document.body.classList.remove('dark');large.src=svg_url(700,300)`);await delay(120);await click('.reading-image-open');await check(`document.querySelector('.reading-media-content img').naturalWidth===700`,"Reloaded image uses latest resource");
 await evaluate(`large.src=svg_url(800,320)`);await delay(150);await check(`!document.querySelector('.reading-media-viewer')`,"Resource replacement closes old viewer");
 await check_local_image_window_switch();
 win.webContents.sendInputEvent({type:'mouseMove',x:5,y:5});await evaluate(`document.querySelector('#focus').focus();document.querySelector('.reading-media-entry').dispatchEvent(new FocusEvent('focusout',{bubbles:true,relatedTarget:document.querySelector('#focus')}))`);await delay(60);
 for(const zoom of [1,1.25])for(const width of [1000,440])for(const dark of [false,true]){
  win.webContents.setZoomFactor(zoom);win.setSize(width,760);await evaluate(`document.body.classList.toggle('dark',${dark});document.querySelector('content').scrollTop=0`);await delay(140);
  await check(`(()=>{const b=document.querySelector('.reading-image-open'),t=b.parentElement.getBoundingClientRect(),i=large.getBoundingClientRect(),c=document.querySelector('content').getBoundingClientRect();return !b.hidden&&t.top>=c.top-1&&t.bottom<=c.bottom+1&&Math.abs(t.top-Math.max(c.top,i.top-t.height))<1&&[...b.parentElement.querySelectorAll('button,input')].filter(n=>n.getClientRects().length).every(n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=t.top-1&&r.bottom<=t.bottom+1})})()`,"Outside overlay stays aligned at width "+width+", zoom "+zoom+", dark "+dark);
 }
 win.webContents.setZoomFactor(1);win.setSize(1000,760);await evaluate(`document.body.classList.remove('dark')`);await delay(150);
 await evaluate(`window.mermaid_host=document.createElement('div');mermaid_host.style.cssText='width:700px';mermaid_host.innerHTML='<svg width="700" height="80"><rect width="700" height="80" fill="#aec"/></svg>';window.mermaid_clip=document.createElement('div');mermaid_clip.style.cssText='width:700px;max-width:100%;margin-top:50px;overflow-x:auto;overflow-y:hidden';mermaid_clip.append(mermaid_host);document.querySelector('#write').prepend(mermaid_clip);window.diagram_entries=qa.bind_reading_media_entries();window.diagram_entry=diagram_entries.add({source:mermaid_host,host:mermaid_host,label:'全屏查看 Mermaid 图表',button_class:'test-mermaid-open',open:()=>{}});void 0;`);await delay(160);
 win.webContents.sendInputEvent({type:'mouseMove',x:5,y:5});await delay(80);
 await check(`(()=>{const image=document.querySelector('.reading-image-open'),diagram=document.querySelector('.test-mermaid-open'),style=n=>{const c=getComputedStyle(n);return [c.borderRadius,c.color,c.backgroundColor].join('|')};return !diagram.hidden&&style(image)===style(diagram)&&image.getBoundingClientRect().height===24&&diagram.getBoundingClientRect().height===32&&diagram.getBoundingClientRect().bottom<=mermaid_host.querySelector('svg').getBoundingClientRect().top-8})()`,"Compact image and unchanged Mermaid share theme and shape without an external row");
 // Images and charts must reuse the same non-transparent entry; after complete collection, assert, and if old styles fail, leave four sets of evidence.
 const hover_evidence=path.join(fixture,'entry_hover');fs.mkdirSync(hover_evidence);
 const entry_hover_metrics=[];
 const luminance=rgb=>rgb.map(value=>{const srgb=value/255;return srgb<=.04045?srgb/12.92:((srgb+.055)/1.055)**2.4;}).reduce((sum,value,index)=>sum+value*[.2126,.7152,.0722][index],0);
 const contrast=(foreground,background)=>{const levels=[luminance(foreground),luminance(background)].sort((left,right)=>right-left);return(levels[0]+.05)/(levels[1]+.05);};
 await evaluate(`window.hover_sources=[large,mermaid_host,document.querySelector('#text'),document.querySelector('#multiple')];window.hover_geometry=hover_sources.map(node=>node.getBoundingClientRect().toJSON());window.hover_html=document.querySelector('#write').innerHTML;window.hover_buttons=[document.querySelector('.reading-image-open'),document.querySelector('.test-mermaid-open')];window.hover_draft=document.querySelector('#focus').value;void 0`);
 const sample_entry=async(kind,theme,state)=>{
  const sample=await evaluate(`(()=>{
   const source=${kind==='image'?'large':'mermaid_host'},button=document.querySelector(${JSON.stringify(kind==='image'?'.reading-image-open':'.test-mermaid-open')}),label=button.querySelector('span'),icon=button.querySelector('svg'),style=getComputedStyle(button);
   const canvas=document.createElement('canvas');canvas.width=canvas.height=1;const context=canvas.getContext('2d'),pixel=()=>Array.from(context.getImageData(0,0,1,1).data);
   context.fillStyle=style.backgroundColor;context.fillRect(0,0,1,1);const button_alpha=pixel()[3]/255;const surface_style=getComputedStyle(button.closest('.reading-media-entry'));context.fillStyle=surface_style.backgroundColor;context.fillRect(0,0,1,1);const background_alpha=pixel()[3]/255;
   context.fillStyle='#fff';context.fillRect(0,0,1,1);const chain=[];for(let node=button;node;node=node.parentElement)chain.unshift(node);for(const node of chain){context.fillStyle=getComputedStyle(node).backgroundColor;context.fillRect(0,0,1,1);}const background=pixel().slice(0,3);
   const foreground=color=>{context.fillStyle='rgb('+background.join(',')+')';context.fillRect(0,0,1,1);context.fillStyle=color;context.fillRect(0,0,1,1);return pixel().slice(0,3);};
   const rect=button.getBoundingClientRect(),source_rect=source.getBoundingClientRect();
   return{theme:document.documentElement.dataset.workspaceFileIconTheme,hidden:button.hidden,opacity:Number(style.opacity),background_css:style.backgroundColor,background_alpha,background,text:foreground(getComputedStyle(label).color),icon:foreground(getComputedStyle(icon).fill),hover:button.matches(':hover'),source_hover:source.matches(':hover'),height:rect.height,icon_width:icon.getBoundingClientRect().width,icon_height:icon.getBoundingClientRect().height,label_visible:getComputedStyle(label).display!=='none'&&label.getBoundingClientRect().width>0,outside:!button.closest('#write')&&getComputedStyle(button.closest('.reading-media-entries')).position==='fixed'&&rect.bottom<=source_rect.top-(button.classList.contains('reading-image-open')?4:8)+0.1,layout_unchanged:JSON.stringify(hover_sources.map(node=>node.getBoundingClientRect().toJSON()))===JSON.stringify(hover_geometry),source_unchanged:document.querySelector('#write').innerHTML===hover_html&&document.querySelector('#focus').value===hover_draft,button_identity:button===hover_buttons[${kind==='image'?0:1}]};
  })()`);
  sample.kind=kind;sample.expected_theme=theme;sample.state=state;sample.text_contrast=contrast(sample.text,sample.background);sample.icon_contrast=contrast(sample.icon,sample.background);entry_hover_metrics.push(sample);
  fs.writeFileSync(path.join(hover_evidence,'metrics.json'),JSON.stringify(entry_hover_metrics,null,2));fs.writeFileSync(path.join(hover_evidence,kind+'_'+theme+'_'+state+'.png'),(await win.webContents.capturePage()).toPNG());
 };
 const move_to_source=async kind=>{const point=await evaluate(`(()=>{const rect=${kind==='image'?'large':'mermaid_host'}.getBoundingClientRect();return{x:Math.round(rect.left+20),y:Math.round(rect.top+20)}})()`);win.webContents.sendInputEvent({type:'mouseMove',...point});await delay(70);};
 for(const theme of ['light','dark']){
  await evaluate(`document.body.classList.toggle('dark',${theme==='dark'});document.querySelector('#focus').focus();void 0`);await until(`document.documentElement.dataset.workspaceFileIconTheme===${JSON.stringify(theme)}`);await delay(70);
  for(const kind of ['image','mermaid']){
   win.webContents.sendInputEvent({type:'mouseMove',x:5,y:5});await delay(70);await sample_entry(kind,theme,'hidden');
   await move_to_source(kind);await sample_entry(kind,theme,'source');
   const point=await evaluate(`(()=>{const rect=document.querySelector(${JSON.stringify(kind==='image'?'.reading-image-open':'.test-mermaid-open')}).getBoundingClientRect();return{x:Math.round(rect.left+rect.width/2),y:Math.round(rect.top+rect.height/2)}})()`);
   win.webContents.sendInputEvent({type:'mouseMove',...point});await delay(70);await sample_entry(kind,theme,'button');
   win.webContents.sendInputEvent({type:'mouseMove',x:5,y:5});await delay(70);await sample_entry(kind,theme,'left');
  }
 }
 console.log('Media entry hover evidence: '+hover_evidence);
 for(const sample of entry_hover_metrics){
  const label=sample.kind+'/'+sample.expected_theme+'/'+sample.state,shown=sample.state==='source'||sample.state==='button';
  assert.equal(sample.theme,sample.expected_theme,label+' follows actual theme observation');assert.equal(sample.hidden,false,label+' stays geometrically available');assert.equal(sample.opacity,shown?1:0,label+' has the requested reveal state');assert.equal(sample.hover,sample.state==='button',label+' receives real button hover');assert.equal(sample.source_hover,sample.state==='source',label+' receives real source hover');
  assert(sample.outside&&sample.layout_unchanged&&sample.source_unchanged&&sample.button_identity,label+' preserves the outside overlay, source layout, DOM, draft and button identity');assert.equal(sample.height,sample.kind==='image'?24:32,label+' preserves the existing button height');assert.equal(sample.icon_width,16,label+' preserves the icon width');assert.equal(sample.icon_height,16,label+' preserves the icon height');assert.equal(sample.label_visible,sample.kind==='mermaid',label+' uses the intended compact image or labeled diagram action');
  if(shown){assert.equal(sample.background_alpha,1,label+' paints an opaque background when visible: '+sample.background_css);assert(sample.text_contrast>=4.5,label+' text remains readable: '+sample.text_contrast.toFixed(2));assert(sample.icon_contrast>=3,label+' icon remains readable: '+sample.icon_contrast.toFixed(2));}
 }
 checks.push('Light and dark image/Mermaid entries reveal on source hover, remain opaque and readable under button hover, then hide without changing source layout or DOM');
 await evaluate(`document.body.classList.remove('dark')`);await until(`document.documentElement.dataset.workspaceFileIconTheme==='light'`);await move_to_source('mermaid');
 await check(`(()=>{const b=document.querySelector('.test-mermaid-open'),t=b.parentElement.getBoundingClientRect(),r=b.getBoundingClientRect(),m=mermaid_host.getBoundingClientRect();return t.width<=r.width+16.1&&!document.elementFromPoint(m.left+2,r.top+4)?.closest('.reading-media-entry')})()`,"Hover hit bridge is limited to its button and leaves adjacent text selectable");
 fs.writeFileSync(path.join(evidence,'shared_entries.png'),(await win.webContents.capturePage()).toPNG());
 await evaluate(`mermaid_clip.style.height='20px';mermaid_clip.scrollTop=40`);await delay(100);
 await check(`document.querySelector('.test-mermaid-open').hidden`,"Scrolled clipping host hides the source entry instead of floating over a clipped diagram");
 await evaluate(`diagram_entries.dispose();mermaid_clip.remove()`);await delay(100);
 await evaluate(`large.src='file:///missing-image-for-viewer-test.png'`);await delay(150);await check(`document.querySelector('.reading-image-open').hidden`,"Broken image does not offer an invalid action");
 await evaluate(`large.remove();document.querySelector('#multiple').scrollIntoView({block:'center'})`);await delay(120);await check(`document.querySelectorAll('.reading-image-open').length===2`,"Removed images release their controls");
 await check(`(()=>{const buttons=[...document.querySelectorAll('.reading-image-open')];return buttons.every((b,index)=>{const i=[small,other][index].getBoundingClientRect(),r=b.getBoundingClientRect(),t=b.parentElement.getBoundingClientRect(),c=document.querySelector('content').getBoundingClientRect();return !b.hidden&&Math.abs(t.top-Math.max(c.top,i.top-t.height))<1&&t.bottom<=c.bottom&&r.left>=0&&r.right<=innerWidth})})()`,"Each image keeps a separate toolbar constrained to the reading viewport");
 await click('.reading-image-open');await check(`document.querySelector('.reading-media-viewer output').value==='100%'`,"Small image starts at natural size");
 await evaluate(`document.querySelector('.reading-media-content img').src='file:///missing-viewer-image.png'`);await delay(120);await check(`document.querySelector('.reading-media-error')&&document.querySelector('[data-action="fit"]').disabled&&!document.querySelector('[data-action="close"]').disabled`,"Viewer load failure remains closeable");await key('Escape');
 await evaluate(`small.src=svg_url(16,16)`);await delay(120);await double_click('#small');await check(`document.querySelector('.reading-media-content img')?.naturalWidth===16&&!document.querySelector('.reading-image-open').hidden`,"Tiny image supports double click and outside hover controls");await key('Escape');
 await evaluate(`binding.dispose();binding.dispose();window.shadow=document.querySelector('#shadow-host').attachShadow({mode:'open'});shadow.innerHTML='<article style="position:fixed;left:50px;top:70px;width:400px;height:250px;overflow:auto;padding-top:40px"><img alt="历史图像"></article>';window.article=shadow.querySelector('article');article.querySelector('img').src=svg_url(500,300);window.history_binding=qa.bind_reading_images(article);void 0;`);await delay(150);await click('.reading-image-open');await check(`document.querySelector('.reading-media-content img').naturalWidth===500`,"Historical Shadow DOM images use same viewer");
 await evaluate(`history_binding.dispose()`);await check(`!document.querySelector('.reading-media-viewer')&&!document.querySelector('.reading-media-entries')`,"Reader disposal removes open viewer and entry layer");
 await evaluate(`window.diagram=document.createElementNS('http://www.w3.org/2000/svg','svg');diagram.setAttribute('width','400');diagram.setAttribute('height','200');diagram.innerHTML='<rect width="400" height="200" fill="#acf"/>';qa.open_reading_media({content:diagram,width:400,height:200,label:'Mermaid 图表全屏查看'});void 0;`);await delay(80);await check(`document.querySelector('.reading-media-viewer output').value==='100%'&&document.querySelector('.reading-media-content svg')`,"Mermaid retains SVG content and original initial scale");await click('[data-action="fit-width"]');await key('Escape');
 await evaluate(`window.binding2=qa.bind_reading_images(document.body,'content > #write img');void 0;`);await delay(120);await check(`document.querySelectorAll('.reading-media-entries').length===1&&document.querySelectorAll('.reading-image-open').length===2`,"Rebinding does not leave duplicate buttons");await evaluate(`binding2.dispose();shortcuts.dispose()`);
 await evaluate(`window.panes=qa.create_image_document(['Index','Working tree'].map(label=>({label,read:async()=>new Blob([decodeURIComponent(svg_url(3200,1400).split(',')[1])],{type:'image/svg+xml'})})),true);
 panes.container.style.cssText='position:fixed;inset:0;z-index:99999;background:white';document.body.append(panes.container);panes.ready`);
 const panes='.workspace-image-pane';
 const canvas=panes+':first-child .reading-media-canvas';
 const left_output=panes+':first-child output',right_output=panes+':last-child output';
 const percent=selector=>evaluate(`parseFloat(document.querySelector(${JSON.stringify(selector)}).value)`);
 await until(`parseFloat(document.querySelector('${left_output}').value)<100`);
 const initial=await percent(right_output);
 const point_in_pane=await evaluate(`(()=>{const r=document.querySelector('${canvas}').getBoundingClientRect();return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()`);
 await click(canvas);
 const pane_wheel=async(deltaY,modifiers=[])=>{
   win.webContents.sendInputEvent({type:'mouseMove',...point_in_pane});await delay(70);
   win.webContents.sendInputEvent({type:'mouseWheel',...point_in_pane,deltaY,modifiers,canScroll:true});await delay(100);
 };
 const top=()=>evaluate(`document.querySelector('${panes} img').getBoundingClientRect().top`);
 await pane_wheel(-100);
 assert.equal(await percent(left_output),initial,'A plain wheel after clicking a fitted image preserves the scale');
 await click(panes+':first-child [data-action="reset"]');
 const center=await top();
 await pane_wheel(-100);
 assert(await top()<center-1,'Scrolling down reveals a lower part of the image');
 await pane_wheel(100);
 assert(Math.abs(await top()-center)<1,'Scrolling up returns to the original detail');
 assert.equal(await percent(left_output),100);
 await pane_wheel(100,['control']);
 assert(await percent(left_output)>100,'Ctrl+wheel over the left pane enlarges its image');
 assert.equal(await percent(right_output),initial);
 const pane_x=()=>evaluate(`document.querySelector('${panes} img').getBoundingClientRect().left`);
 const original_x=await pane_x();
 win.webContents.sendInputEvent({type:'mouseDown',...point_in_pane,button:'left',clickCount:1});
 win.webContents.sendInputEvent({type:'mouseMove',x:point_in_pane.x+80,y:point_in_pane.y+30,modifiers:['leftButtonDown']});
 win.webContents.sendInputEvent({type:'mouseUp',x:point_in_pane.x+80,y:point_in_pane.y+30,button:'left',clickCount:1});await delay(100);
 assert(Math.abs(await pane_x()-original_x-80)<1,'Dragging moves the actual image');
 const zoomed=await percent(left_output);
 await double_click(canvas);await until(`!!document.querySelector('.reading-media-viewer img')`);await key('Escape');
 assert.equal(await percent(left_output),zoomed);assert.equal(await percent(right_output),initial);
 await click(panes+':first-child [data-action="fit"]');assert.equal(await percent(left_output),initial);
 win.setSize(480,540);await evaluate(`document.body.classList.add('dark');panes.container.style.background='#171717';void 0`);await delay(140);
 await check(`[...panes.container.querySelectorAll('.reading-media-toolbar button')].every(button=>{
   const rect=button.getBoundingClientRect(),pane=button.closest('.workspace-image-pane');
   const bounds=pane.getBoundingClientRect(),canvas=pane.querySelector('.reading-media-canvas').getBoundingClientRect();
   return rect.width>0&&rect.left>=bounds.left-1&&rect.right<=bounds.right+1&&rect.bottom<=canvas.top+1&&canvas.height>0;
 })`,'Narrow dark comparison wraps each toolbar above its own canvas');
 await evaluate(`document.querySelector('${panes}:first-child [data-action="reset"]').focus();void 0`);
 await check(`document.activeElement.matches('${panes}:first-child [data-action="reset"]')`,'Keyboard focus can reach the actual-size button in a narrow pane');
 await key('Space');
 assert.equal(await percent(left_output),100,'Keyboard can restore actual pixels in a narrow pane');
 await evaluate('panes.dispose()');checks.push('Large images fit, plain wheel scrolls after a click, Ctrl+wheel zooms one pane, pointer drag pans rendered pixels and fullscreen returns to its previous scale');
 await evaluate('theme_binding.remove()');
 console.log(JSON.stringify({status:'PASS',checks:checks.length,details:checks,evidence,hover_evidence,entry_hover_metrics},null,2));
}).catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{win?.destroy();app.exit(process.exitCode||0)});
