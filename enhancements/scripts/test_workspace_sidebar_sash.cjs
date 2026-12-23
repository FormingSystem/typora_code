// Hide Electron by verifying real pointer capture validation of the native sidebar divider, no installation of Typora is required.
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const os=require('node:os');const {build}=require('esbuild');
const evidence=fs.mkdtempSync(path.join(os.tmpdir(),'typora_sidebar_sash_'));
app.setPath('userData',path.join(evidence,'user_data'));app.disableHardwareAcceleration();
let test_window;const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const evaluate=source=>test_window.webContents.executeJavaScript(source);
const wait=async(source)=>{for(let index=0;index<160;index++){if(await evaluate(source))return;await delay(20)}throw new Error('Timed out: '+source)};
app.whenReady().then(async()=>{
  test_window=new BrowserWindow({show:false,width:1280,height:800,webPreferences:{contextIsolation:false,nodeIntegration:true,backgroundThrottling:false,offscreen:true}});
  const html=path.join(evidence,'fixture.html');fs.writeFileSync(html,`<!doctype html><meta charset="utf-8"><style>
  :root{--sidebar-width:300px}html,body{height:100%;margin:0;overflow:hidden}body{--typ-ribbon-width:48px;--typ-sidedock-width:0px;font:13px Arial;color:#333}.typ-ribbon{position:fixed;left:0;top:var(--typ-workspace-top,0px);bottom:0;width:48px;background:#f3f3f3}.typ-ribbon button{display:block;width:48px;height:48px;border:0}
  #top-titlebar{position:fixed;inset:0 0 auto;height:var(--typ-workspace-top,0px);z-index:890;background:#f3f3f3}
  #typora-sidebar{position:fixed;top:var(--typ-workspace-top,0px);bottom:0;left:-30000px;width:var(--sidebar-width);background:#fafafa;transition:left .3s}.pin-outline #typora-sidebar{left:48px}#sidebar-content{height:100%;overflow:hidden}.panel{white-space:nowrap;padding:14px}
  .typ-workspace-root{position:absolute;left:48px;right:var(--typ-sidedock-width);top:var(--typ-workspace-top,0px);bottom:0;background:white;transition:left .3s}.pin-outline .typ-workspace-root{left:calc(48px + var(--sidebar-width))}
  #typora-sidebar-resizer{display:none;position:fixed;top:0;bottom:0;left:var(--sidebar-width);width:6px;margin-left:-2px;z-index:99;cursor:col-resize}.pin-outline #typora-sidebar-resizer{display:block;left:calc(48px + var(--sidebar-width))}#typora-sidebar-resizer.dragging{left:0;right:0;width:100%;margin-left:0}.typora-sidebar-resizer-bar{height:100%;width:3px;opacity:.4}
  </style><body class="typ-ribbon--enable typora-node pin-outline"><div id="top-titlebar"></div><div class="typ-workspace-root">编辑区</div><div id="typora-sidebar"><div id="sidebar-content"></div></div><div aria-hidden="true" id="typora-sidebar-resizer"><div class="typora-sidebar-resizer-bar"></div></div><nav class="typ-ribbon"></nav>`);
  await test_window.loadFile(html);
  const bundle=await build({stdin:{contents:'export * from "./src/workspace_sidebar_sash";',resolveDir:path.join(__dirname,'..')},bundle:true,loader:{'.css':'text'},format:'iife',globalName:'sash_qa',write:false});await evaluate(bundle.outputFiles[0].text);
  await evaluate(`(()=>{
    window.saved=[];window.native_mouse=0;window.panel_changes=[];window.active_panel='文件';window.shows=0;window.hides=0;window.resize_count=0;
    const panel=document.createElement('div');panel.className='panel';panel.textContent=active_panel;document.querySelector('#sidebar-content').append(panel);
    window.sidebar={get isShown(){return document.body.classList.contains('pin-outline')},show(){shows++;document.body.classList.add('pin-outline');document.querySelector('#sidebar-content').append(panel)},hide(){hides++;document.body.classList.remove('pin-outline');panel.remove()}};
    for(const name of ['文件','搜索','大纲','源代码管理','跳转预览']){const button=document.createElement('button');button.textContent=name;button.dataset.panel=name;button.onclick=()=>{if(active_panel===name&&sidebar.isShown)sidebar.hide();else{active_panel=name;panel.textContent=name;sidebar.show()}panel_changes.push(name)};document.querySelector('.typ-ribbon').append(button)}
    document.querySelector('#typora-sidebar-resizer').addEventListener('mousedown',()=>native_mouse++);window.addEventListener('resize',()=>resize_count++);
    window.sash_events=[];for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','blur'])window.addEventListener(type,event=>sash_events.push({type,x:event.clientX,target:event.target.id,pointer:event.pointerId}),true);
    document.addEventListener('typora-code:layout-resize',event=>{window.gesture=event.detail});
    window.binding=sash_qa.install_workspace_sidebar_sash({sidebar,save_width:width=>saved.push(width)});
    window.state=()=>({visible:sidebar.isShown,width:document.querySelector('#typora-sidebar').getBoundingClientRect().width,committed:parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-width')),editor:document.querySelector('.typ-workspace-root').getBoundingClientRect().width,ribbon:document.querySelector('.typ-ribbon').getBoundingClientRect().width,viewport:document.documentElement.clientWidth,dragging:document.body.hasAttribute('data-workspace-sidebar-dragging'),sash:document.querySelector('#typora-sidebar-resizer').getBoundingClientRect().left});
  })()`);
  await delay(100);const initial=await evaluate('state()');assert.equal(initial.width,300);assert.equal(initial.ribbon,48);
  assert.equal(await evaluate('binding.element.getBoundingClientRect().top'),0,'native mode retains sash top 0');
  await evaluate('document.body.style.setProperty("--typ-workspace-top","35px")');
  assert.equal(await evaluate('binding.element.getBoundingClientRect().top'),35,'single-row mode starts the actual draggable sash exactly below the titlebar');
  assert.equal(await evaluate('(()=>{const box=binding.element.getBoundingClientRect();return document.elementFromPoint(box.left+box.width/2,20)?.id})()'),'top-titlebar','the titlebar remains the only pointer target above the sash');
  let mouse_down=false;
  const input=async(type,point,button='left')=>{if(type==='mouseDown')mouse_down=true;if(type==='mouseUp')mouse_down=false;test_window.webContents.sendInputEvent({type,...point,button,clickCount:1,modifiers:mouse_down?['leftButtonDown']:[]});await delay(35)};
  const start_drag=async()=>{const point=await evaluate('(()=>{const r=binding.element.getBoundingClientRect();return{x:Math.round(r.left+r.width/2),y:100,width:sidebar.isShown?state().width:0}})()');await input('mouseMove',{x:point.x,y:point.y});await input('mouseDown',{x:point.x,y:point.y});return point};
  const move_drag=async(start,width)=>input('mouseMove',{x:start.x+width-start.width,y:start.y});
  const end_drag=async(start,width)=>{await input('mouseUp',{x:start.x+width-start.width,y:start.y});await delay(70)};
  const click_panel=async(name)=>{const point=await evaluate(`(()=>{const r=document.querySelector('[data-panel="${name}"]').getBoundingClientRect();return{x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()`);await input('mouseMove',point);await input('mouseDown',point);await input('mouseUp',point);await delay(350)};
  let drag=await start_drag();await move_drag(drag,210);assert.equal((await evaluate('state()')).width,210,'live drag updates before release');assert.equal(await evaluate('saved.length'),0);
  const live=await evaluate('state()');
  assert.equal(await evaluate('gesture.aborted'),false);
  assert(live.dragging);assert.equal(live.committed,initial.width);
  assert.equal(await evaluate("getComputedStyle(document.querySelector('#sidebar-content')).getPropertyValue('--sidebar-width')"),'300px','dragging does not propagate width changes through outline rows');
  assert(Math.abs(live.editor-(live.viewport-live.ribbon-210))<1,'the editor follows the live width');
  await move_drag(drag,160);assert.equal((await evaluate('state()')).width,170);await move_drag(drag,85);assert((await evaluate('state()')).visible);await move_drag(drag,84);assert(!(await evaluate('state()')).visible);assert.equal((await evaluate('state()')).ribbon,48);assert.equal((await evaluate('state()')).sash,45);
  assert(await evaluate('binding.element.hasPointerCapture(1)'),'captured pointer survives sidebar collapse');
  await move_drag(drag,85);assert((await evaluate('state()')).visible);assert.equal((await evaluate('state()')).width,170);await move_drag(drag,250);await end_drag(drag,250);assert.equal((await evaluate('state()')).width,250);assert.deepEqual(await evaluate('saved'),[250]);
  assert.equal(await evaluate("document.querySelector('#typora-sidebar').style.width"),'','release removes the temporary box width');
  assert.equal(await evaluate('gesture.aborted'),true);
  assert.equal((await evaluate('state()')).committed,250);
  assert(await evaluate(`['#typora-sidebar','.typ-workspace-root','#top-titlebar'].every(selector=>!document.querySelector(selector).style.getPropertyValue('--sidebar-width'))`));assert.equal(await evaluate('native_mouse'),0,'native drag-shadow handlers do not run in parallel');
  drag=await start_drag();await move_drag(drag,170);await move_drag(drag,84);await end_drag(drag,84);assert(!(await evaluate('state()')).visible);assert.equal((await evaluate('state()')).width,250,'collapsed drag retains its original visible width');
  fs.writeFileSync(path.join(evidence,'sidebar_collapsed.png'),(await test_window.webContents.capturePage()).toPNG());
  for(const name of ['文件','搜索','大纲','源代码管理','跳转预览']){await click_panel(name);assert((await evaluate('state()')).visible);assert.equal((await evaluate('state()')).width,250);assert.equal(await evaluate('document.querySelector(".panel").textContent'),name);await click_panel(name);assert(!(await evaluate('state()')).visible)}
  drag=await start_drag();await move_drag(drag,84);assert(!(await evaluate('state()')).visible);await move_drag(drag,85);assert((await evaluate('state()')).visible);await move_drag(drag,200);await end_drag(drag,200);assert.equal((await evaluate('state()')).width,200,'new drag from collapsed boundary restores the same panel');
  const key=async(key,modifiers=[])=>{await evaluate('binding.element.focus()');test_window.webContents.sendInputEvent({type:'keyDown',keyCode:key,modifiers});test_window.webContents.sendInputEvent({type:'keyUp',keyCode:key,modifiers});await delay(80)};
  await key('Home');assert.equal((await evaluate('state()')).width,170);await key('Right');assert.equal((await evaluate('state()')).width,180);await key('Enter');assert(!(await evaluate('state()')).visible);await key('Right');assert((await evaluate('state()')).visible);assert.equal((await evaluate('state()')).width,180);
  drag=await start_drag();const viewport=(await evaluate('state()')).viewport;await move_drag(drag,viewport-50);await end_drag(drag,viewport-50);await delay(350);const maximum=await evaluate('state()');assert.equal(maximum.width,maximum.viewport-48-220);assert(Math.abs(maximum.editor-220)<2);
  await evaluate('document.body.style.setProperty("--typ-sidedock-width","300px")');await delay(350);const docked=await evaluate('state()');assert.equal(docked.width,docked.viewport-48-300-220);assert(Math.abs(docked.editor-220)<2,'right dock retains editor space');
  await evaluate('document.body.style.setProperty("--typ-sidedock-width","0px")');await delay(350);await key('Home');await key('Right',['shift']);assert.equal((await evaluate('state()')).width,220);
  test_window.setContentSize(400,700);await wait('!sidebar.isShown');await delay(350);assert.equal((await evaluate('state()')).ribbon,48);assert((await evaluate('state()')).editor>=220);test_window.setContentSize(1280,800);await delay(200);assert(!(await evaluate('state()')).visible);await click_panel('跳转预览');assert.equal((await evaluate('state()')).width,220,'window size clamp does not overwrite last user width');
  fs.writeFileSync(path.join(evidence,'sidebar_narrow.png'),(await test_window.webContents.capturePage()).toPNG());
  await evaluate("document.querySelector('#typora-sidebar').style.setProperty('width','var(--sidebar-width)','important')");
  drag=await start_drag();await move_drag(drag,265);assert.equal((await evaluate('state()')).width,265);
  await move_drag(drag,220);await end_drag(drag,220);
  assert.deepEqual(await evaluate("(()=>{const style=document.querySelector('#typora-sidebar').style;return [style.width,style.getPropertyPriority('width')]})()"),['var(--sidebar-width)','important'],'restore original declaration');
  const events_before=await evaluate('resize_count');await delay(350);assert.equal(await evaluate('resize_count'),events_before,'resize observer has no self-sustaining event loop');
  assert.equal(await evaluate('binding.element.getAttribute("aria-valuenow")'),'220');assert.equal(await evaluate('binding.element.getAttribute("aria-hidden")'),null);
  assert.equal(await evaluate('binding.element.getBoundingClientRect().top'),35,'drag, collapse, panel changes and resize retain the same 35px boundary');
  await evaluate('window.before_resize=resize_count');
  drag=await start_drag();
  await evaluate(`(()=>{for(let i=0;i<1000;i++)document.dispatchEvent(new PointerEvent('pointermove',{pointerId:1,clientX:${drag.x}+i/10,bubbles:true}));})()`);
  await end_drag(drag,320);
  assert.equal(await evaluate('resize_count'),await evaluate('before_resize'),'local drag never broadcasts a window resize');
  assert.equal(await evaluate('document.documentElement.style.getPropertyValue("--linux-note-sidebar-sash-left")'),'','sash position is not inherited by document text');
  await evaluate('binding.dispose()');assert.equal(await evaluate('binding.element.getAttribute("aria-hidden")'),'true');assert.equal(await evaluate('binding.element.dataset.workspaceSidebarSash'),undefined);assert(!(await evaluate('state()')).dragging);
  console.log(JSON.stringify({status:'PASS',checks:['native top 0 and single-row top 35 share the exact editor boundary','actual pointer drag stays below the titlebar through panel changes and resize','170px minimum and 85px snap threshold match VS Code','drag resizes immediately before release','same pointer drag collapses and expands without losing capture','activity bar stays visible while all panels hide','width persists only after a completed expanded drag','collapsed drag preserves pre-drag width','all five panel activity entries restore the previous width','new drag from collapsed boundary expands the retained panel','native drag-shadow handlers are suppressed','keyboard arrows, Home and Enter operate the separator','editor retains 220px at maximum width','right dock is included in maximum width','narrow window collapses sidebar without overwriting remembered width','resize observation does not loop','dispose restores native accessibility and removes listeners'],initial,maximum,docked,evidence},null,2));
  test_window.destroy();app.exit(0);
}).catch(async error=>{console.error(error);if(test_window)console.error(await evaluate('JSON.stringify({state:state(),saved,sash_events})'));test_window?.destroy();app.exit(1)});
