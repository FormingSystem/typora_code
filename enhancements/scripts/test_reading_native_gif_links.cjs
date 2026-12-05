const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {app, BrowserWindow, ipcMain} = require('electron');
const {build} = require('esbuild');

const run_root = fs.mkdtempSync(path.join(os.tmpdir(),'typora-native-gif-'));
app.setPath('userData',path.join(run_root,'profile'));
app.disableHardwareAcceleration();

async function check_links(root) {
  const fs = require('node:fs/promises');
  const path = require('node:path');
  const assert = require('node:assert/strict');
  const pause = ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function wait(check,label) {
    for(let attempt=0;attempt<200;attempt++){if(check())return;await pause(15);}
    throw Error(label);
  }
  const events=new Map(),reads=[],urls=[],revoked=[];
  const delayed=new Map();
  const workspace={on(name,callback){events.set(name,callback);return ()=>events.delete(name);}};
  const files={path_api:path,context_root:()=>root,fs:{promises:{realpath:fs.realpath,stat:fs.stat,
    async readFile(file,options){
      reads.push({file,signal:options.signal});
      if(file.endsWith('late.gif'))await new Promise(resolve=>delayed.set(file,resolve));
      // This reader deliberately completes even when its caller has cancelled.
      return fs.readFile(file);
    }
  }}};
  const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);
  URL.createObjectURL=blob=>{const url=create(blob);urls.push(url);return url;};
  URL.revokeObjectURL=url=>{revoked.push(url);revoke(url);};
  const write=document.querySelector('#write');
  write.innerHTML='<ul><li><a href="same.gif">First</a> between <a href="same.gif">Second</a></li></ul>'+
    '<p><a href="same.gif"><img alt="embedded"></a> <a href="text.md">ordinary link</a> '+
    '<a href="https://example.invalid/x.gif">remote</a> <a href="broken.gif">broken</a></p>'+
    '<p style="margin-top:200vh"><a href="below.gif">offscreen</a></p>';
  const [first,old_second,embedded,ordinary,remote,broken,below]=write.querySelectorAll('a');
  let second=old_second;
  const before=write.innerHTML;
  const initial_settings={reading_images:{padding_x:0,padding_y:0,frame_width:'content',alignment:'left'}};
  window[Symbol.for('typora-code:workspace')]={app:{settings:{get:key=>initial_settings[key],
    set_and_save(key,value){initial_settings[key]=value;}}}};
  const visible_images=()=>[...qa.native_link_images(write)];
  const notices=[];
  const stop=qa.observe_native_link_images(write,()=>notices.push(visible_images().length));
  const decoration=node=>getComputedStyle(node,'::after');
  const shown=node=>decoration(node).backgroundImage.includes('blob:');
  File.bundle={filePath:path.join(root,'a','doc.md')};
  const dispose=qa.bind_native_image_links(workspace,files);
  await wait(()=>shown(first)&&shown(second)&&revoked.length===1,'shared GIF and broken file decoding');
  assert.equal(reads.filter(read=>read.file.endsWith('same.gif')).length,1);
  assert.equal(qa.native_link_image(write,first).bounds.height,32);
  assert.equal(visible_images().length,2);
  assert.equal(visible_images()[0].image,visible_images()[1].image);
  assert.ok(notices.includes(2));
  assert.equal(decoration(first).backgroundImage,decoration(second).backgroundImage);
  assert.equal(write.innerHTML,before);
  assert.ok([embedded,ordinary,remote,broken].every(node=>!shown(node)));
  assert.ok(!reads.some(read=>read.file.endsWith('below.gif')));

  const original=urls.find(url=>decoration(first).backgroundImage.includes(url));
  first.remove();await pause(40);
  assert.ok(shown(second)&&!revoked.includes(original));
  const changed=second.cloneNode(false);changed.textContent='edited label';
  second.replaceWith(changed);second=changed;await pause(40);
  assert.ok(decoration(second).backgroundImage.includes(original));
  assert.equal(reads.filter(read=>read.file.endsWith('same.gif')).length,1);
  const li=second.closest('li');li.style.width='16px';
  assert.equal(qa.native_link_image(write,second).bounds.width,16);
  assert.equal(qa.native_link_image(write,second).bounds.height,16);li.style.width='';
  below.scrollIntoView();await wait(()=>shown(below),'offscreen GIF loads after entering the viewport');
  below.closest('p').remove();second.scrollIntoView();
  second.href='late.gif';
  const old_path=path.join(root,'a','late.gif');
  await wait(()=>revoked.includes(original)&&delayed.has(old_path),'last old link released and new read started');

  second.setAttribute('href','same.gif');
  File.bundle.filePath=path.join(root,'b','doc.md');events.get('file:open')();
  await wait(()=>shown(second),'new document decodes its own relative path');
  assert.ok(reads.some(read=>read.file===path.join(root,'b','same.gif')));
  assert.ok(reads.find(read=>read.file===old_path).signal.aborted);
  const current_url=qa.native_link_image(write,second).image.src;
  assert.ok(decoration(second).backgroundImage.includes(current_url));assert.notEqual(current_url,original);
  const count=urls.length;delayed.get(old_path)();await pause(75);
  assert.equal(urls.length,count);

  document.body.classList.add('typora-sourceview-on');
  await wait(()=>!shown(second)&&revoked.length===urls.length,'source mode releases decoded resources');
  assert.equal(visible_images().length,0);assert.equal(notices.at(-1),0);
  document.body.classList.remove('typora-sourceview-on');
  await wait(()=>shown(second),'the Markdown owner resumes inline playback');
  const native_content=write.parentElement;
  const pane_url=urls.find(url=>decoration(second).backgroundImage.includes(url));
  workspace.activeLeaf={state:{path:'other.txt'}};events.get('active-leaf:change')();
  assert.ok(decoration(second).backgroundImage.includes(pane_url));assert.ok(!revoked.includes(pane_url));
  const cached_path=File.bundle.filePath;
  native_content.classList.add('typ-deactive');native_content.classList.remove('typ-workspace-binding');
  await wait(()=>revoked.includes(pane_url)&&!shown(second),'closing the final Markdown leaf releases its cached native document');
  assert.equal(File.bundle.filePath,cached_path);assert.ok(write.contains(second));
  native_content.classList.remove('typ-deactive');native_content.classList.add('typ-workspace-binding');
  await wait(()=>shown(second),'reopen the same cached native path');
  assert.ok(!decoration(second).backgroundImage.includes(pane_url));
  second.remove();await wait(()=>revoked.length===urls.length,'deleting the final matching link releases the URL');
  assert.equal(notices.at(-1),0);
  const late=document.createElement('a');late.href='late.gif';late.textContent='pending';write.append(late);
  const last_path=path.join(root,'b','late.gif');
  await wait(()=>delayed.has(last_path),'pending disposal sample');dispose();
  const last_count=urls.length;delayed.get(last_path)();await pause(50);
  assert.equal(events.size,0);assert.equal(urls.length,last_count);assert.equal(revoked.length,urls.length);
  stop();
  URL.createObjectURL=create;URL.revokeObjectURL=revoke;
  return {reads:reads.length,created:urls.length,revoked:revoked.length};
}

async function check_static_images(root) {
  const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises');
  const write=document.querySelector('#write'), reads=[];
  write.innerHTML='<p><a href="green%20sample.PNG">Raster</a> and <a href="chart.svg">Vector</a></p>'+
    '<p><a href="broken.svg">Invalid image</a> <a href="notes.html">Ordinary link</a></p>'+
    '<p><a href="chart.svg"><img alt="existing image"></a></p>';
  const [raster,vector,broken,ordinary,embedded]=write.querySelectorAll('a');
  const markup=write.innerHTML;
  const url=node=>getComputedStyle(node,'::after').backgroundImage.match(/^url\("(blob:[^"]+)"\)$/)?.[1];
  const files={path_api:path,context_root:()=>root,fs:{promises:{realpath:fs.realpath,stat:fs.stat,
    readFile(file,options){reads.push(path.basename(file));return fs.readFile(file,options);}
  }}};
  File.bundle={filePath:path.join(root,'a','doc.md')};
  const dispose=qa.bind_native_image_links({on(){return ()=>{};}},files);
  try {
    for(let attempt=0;attempt<200 && !(url(raster)&&url(vector)&&reads.includes('broken.svg'));attempt++)
      await new Promise(resolve=>setTimeout(resolve,15));
    async function verify_pixels(node,mime,width,height,rgba){
      const resource=url(node);assert.ok(resource,node.textContent+' has no inline image');
      assert.equal((await fetch(resource)).headers.get('content-type'),mime);
      const image=new Image();image.src=resource;await image.decode();
      assert.deepEqual([image.naturalWidth,image.naturalHeight],[width,height]);
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
      assert.deepEqual(Array.from(ctx.getImageData(1,1,1,1).data),rgba);
    }
    await verify_pixels(raster,'image/png',32,32,[0,255,0,255]);
    await verify_pixels(vector,'image/svg+xml',19,11,[0,170,34,255]);
    assert.deepEqual(reads.sort(),['broken.svg','chart.svg','green sample.PNG']);
    assert.ok([broken,ordinary,embedded].every(node=>!url(node)));
    assert.equal(write.querySelector('svg, object, iframe, #vector-shape'),null);
    assert.equal(write.innerHTML,markup);
    return {decoded:['PNG','SVG'],reads};
  } finally {dispose();}
}

async function check_native_layout(root,check_controls) {
  const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises');
  const {ipcRenderer}=require('electron'),write=document.querySelector('#write'),reads=[];
  const href='./././././green%20sample.PNG';
  const link=label=>`<span md-inline="link" class="md-link md-expand"><span class="md-before">[</span><a href="${href}"><span class="md-plain">${label}</span></a><span class="md-before">](</span><span class="md-url">${href}</span><span class="md-link-title"></span><span class="md-after">)</span></span>`;
  write.innerHTML=`<p style="width: 620px; overflow-wrap: anywhere;">Prefix ${link('Brand icon')} and ${link('Repeated icon')} tail</p>`;
  qa.write_reading_image_setting('border',false);
  const row=write.firstElementChild,[first,second]=row.querySelectorAll('a'),owner=first.parentElement;
  const snapshot=write.innerHTML,events=[],body_events=[];
  const stop=qa.observe_native_link_images(write,()=>events.push([...qa.native_link_images(write)].length));
  const stop_body=qa.observe_native_link_images(document.body,()=>body_events.push(true));
  const files={path_api:path,context_root:()=>root,fs:{promises:{realpath:fs.realpath,stat:fs.stat,
    readFile(file,options){reads.push(file);return fs.readFile(file,options);}
  }}};
  File.bundle={filePath:path.join(root,'a','doc.md')};
  const dispose=qa.bind_native_image_links({on(){return ()=>{};}},files);
  const entry=anchor=>qa.native_link_image(write,anchor);
  const line_bounds=node=>{const range=document.createRange();range.selectNodeContents(node);return range.getBoundingClientRect();};
  const close=(value,expected,label,tolerance=1)=>assert.ok(Math.abs(value-expected)<=tolerance,label+': '+value+' vs '+expected);
  async function check_paint(anchor) {
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const {bounds,frame_bounds}=entry(anchor);
    const painted=await ipcRenderer.invoke('green-pixel-bounds',row.getBoundingClientRect().toJSON(),frame_bounds.toJSON(),innerWidth,innerHeight);
    assert.ok(painted,'generated picture painted inside its own row');
    // Capture resampling can blend one CSS pixel at each edge of the solid patch.
    for(const key of ['left','top','width','height'])close(painted[key],bounds[key],'pixel '+key+' '+JSON.stringify(painted),2);
  }
  try {
    for(let tries=0;tries<150 && !entry(second);tries++)await new Promise(resolve=>setTimeout(resolve,15));
    assert.ok(entry(first)&&entry(second));assert.ok(body_events.length&&events.includes(2));
    close(line_bounds(first).top,line_bounds(owner.lastChild).top,'last bracket stays on the same wide line');
    assert.ok(entry(first).bounds.top>=line_bounds(owner.lastChild).bottom-1);
    assert.equal(getComputedStyle(first,'::after').content,'none');
    assert.ok(entry(second).bounds.top>entry(first).bounds.bottom);
    assert.equal(entry(first).image,entry(second).image);assert.equal(reads.length,1);
    assert.equal(entry(first).anchor,first);assert.equal(entry(first).natural_width,32);assert.equal(entry(first).column_width,620);
    await check_paint(first);await check_paint(second);

    row.style.width='146px';
    assert.ok(line_bounds(owner.lastChild).top>line_bounds(first).top+5);
    assert.ok(entry(first).bounds.top>=line_bounds(owner.lastChild).bottom-1);
    await check_paint(first);
    const before=events.length;
    owner.classList.remove('md-expand');await new Promise(resolve=>setTimeout(resolve,20));
    assert.ok(events.length>before);assert.equal(getComputedStyle(owner.lastChild).display,'none');
    await check_paint(first);
    row.style.width='620px';owner.classList.add('md-expand');
    for(const [key,value] of [['frame_width','column'],['padding_x',12],['padding_y',6],['scale',150],['alignment','right'],['border_radius',7]])qa.write_reading_image_setting(key,value);
    const right=entry(first);
    assert.equal(right.frame_bounds.width,620);assert.equal(right.bounds.width,48);assert.equal(right.bounds.height,48);
    close(right.frame_bounds.right-right.bounds.right,12,'frame to right pixels');
    assert.equal(right.bounds.top-right.frame_bounds.top,6);assert.equal(getComputedStyle(owner,'::after').borderRadius,'7px');
    await check_paint(first);
    qa.write_reading_image_setting('frame_width','content');qa.write_reading_image_setting('alignment','center');
    const center=entry(second);close(center.frame_bounds.width,72,'content width with padding');
    close(center.bounds.left+center.bounds.width/2,row.getBoundingClientRect().left+310,'center image');
    await check_paint(second);

    assert.equal(write.innerHTML,snapshot);
    write.focus();
    const range=document.createRange();range.setStart(first.firstChild.firstChild,5);range.collapse(true);
    getSelection().removeAllRanges();getSelection().addRange(range);
    assert.ok(document.execCommand('insertText',false,' edited'));
    assert.equal(first.textContent,'Brand edited icon');assert.equal(first.getAttribute('href'),href);
    assert.equal(write.querySelectorAll('img').length,0);assert.ok(entry(first));assert.equal(reads.length,1);
    const controls=await check_controls(write,row,first,second,check_paint);
    assert.equal(reads.length,1);
    return {instances:2,painted_samples:7,reads:reads.length,controls};
  } finally {dispose();stop();stop_body();}
}

async function check_projection_controls(write,row,first,second,check_paint) {
  const assert=require('node:assert/strict'),event_root=document.body;
  const viewer=qa.bind_reading_images(event_root,'content > #write img',qa);
  const tools=()=>[...document.querySelectorAll('.reading-media-entry.has-controls')];
  const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function wait(check,label){for(let n=0;n<100;n++){if(check())return;await pause(15);}throw Error(label);}
  function move(x,y) {
    const target=document.elementFromPoint(x,y);assert.ok(target,'hit reading surface');
    target.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:x,clientY:y}));
  }
  function hover(anchor) {
    const box=qa.native_link_image(write,anchor).bounds;
    move(box.left+box.width/2,box.top+box.height/2);
    const active=tools().filter(node=>node.classList.contains('is-revealed'));
    assert.equal(active.length,1);
    const button=active[0].querySelector('.reading-image-open');
    assert.ok(button.title.includes(anchor.textContent));
    assert.ok(!button.hidden);
    return active[0];
  }
  const before=write.innerHTML;
  try {
    await wait(()=>tools().length===2&&tools().every(node=>!node.querySelector('.reading-image-open').hidden),'both projection controls attach');
    const first_tools=hover(first),second_tools=hover(second);
    assert.notEqual(first_tools,second_tools);
    let box=qa.native_link_image(write,second).frame_bounds;
    move(row.getBoundingClientRect().left+2,box.top+box.height/2);
    assert.ok(tools().every(node=>!node.classList.contains('is-revealed')));
    const toolbar=hover(first);
    toolbar.querySelector('.reading-image-open').click();
    await wait(()=>document.querySelector('.reading-media-viewer img')?.naturalWidth===32,'fullscreen original pixels');
    assert.equal(document.querySelector('.reading-media-viewer img').src,qa.native_link_image(write,first).image.src);
    for(const type of ['keydown','keyup'])document.activeElement.dispatchEvent(new KeyboardEvent(type,{key:'Escape',bubbles:true,cancelable:true}));
    await wait(()=>!document.querySelector('.reading-media-viewer'),'Escape closes full screen');
    hover(first).querySelector('.reading-image-more').click();
    assert.ok(!toolbar.querySelector('.reading-image-panel').hidden);
    const field=toolbar.querySelector('.reading-image-scale input');
    field.value='75';field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}));
    assert.equal(qa.native_link_image(write,first).bounds.width,24);assert.equal(qa.native_link_image(write,second).bounds.width,24);
    assert.ok([...toolbar.querySelectorAll('[data-image-align-scope="single"]')].every(button=>button.disabled));
    toolbar.querySelector('.reading-image-more').click();
    await check_paint(second);
    assert.equal(write.innerHTML,before);
    first.parentElement.remove();await wait(()=>tools().length===1,'only removed occurrence detaches');
    hover(second);
  } finally {viewer.dispose();}
  assert.equal(document.querySelector('.reading-media-entries,.reading-media-viewer'),null);
  return ['two hover targets','outside hit','fullscreen and Escape','scale command and pixels','release'];
}

async function green_pixel_bounds(win,row,frame,width,height) {
  const shot=await win.webContents.capturePage(),size=shot.getSize(),pixels=shot.toBitmap();
  const sx=size.width/width,sy=size.height/height;
  const left=Math.max(0,Math.floor(row.left*sx)),right=Math.min(size.width,Math.ceil(row.right*sx));
  const top=Math.max(0,Math.floor(frame.top*sy)),bottom=Math.min(size.height,Math.ceil(frame.bottom*sy));
  let x1=right,y1=bottom,x2=-1,y2=-1;
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
    const i=4*(size.width*y+x);
    if(pixels[i]>2 || pixels[i+1]<253 || pixels[i+2]>2)continue;
    x1=Math.min(x,x1);y1=Math.min(y,y1);x2=Math.max(x,x2);y2=Math.max(y,y2);
  }
  return x2<0?null:{left:x1/sx,top:y1/sy,width:(x2-x1+1)/sx,height:(y2-y1+1)/sy,viewport:[width,height],shot:size};
}

app.whenReady().then(async()=>{
  const fixture=require('../fixtures/animated_image.json'),bytes=Buffer.from(fixture.base64,'base64');
  for(const dir of ['a','b']){
    const folder=path.join(run_root,dir);fs.mkdirSync(folder);
    for(const file of ['same.gif','late.gif','below.gif'])fs.writeFileSync(path.join(folder,file),bytes);
    fs.writeFileSync(path.join(folder,'broken.gif'),'invalid GIF');
  }
  const media=path.join(run_root,'a');
  fs.writeFileSync(path.join(media,'green sample.PNG'),Buffer.from(fixture.png_base64,'base64'));
  fs.writeFileSync(path.join(media,'chart.svg'),'<svg xmlns="http://www.w3.org/2000/svg" width="19" height="11"><rect id="vector-shape" width="19" height="11" fill="#00aa22"/></svg>');
  fs.writeFileSync(path.join(media,'broken.svg'),'<html><p>This is a text document.</p></html>');
  const win=new BrowserWindow({show:false,webPreferences:{offscreen:true,backgroundThrottling:false,contextIsolation:false,nodeIntegration:true}});
  ipcMain.handle('green-pixel-bounds',(_,row,frame,width,height)=>green_pixel_bounds(win,row,frame,width,height));
  await win.loadURL('data:text/html,'+encodeURIComponent('<style>content{display:block}.md-link:not(.md-expand)>:not(a){display:none}</style><content class="typ-workspace-binding"><div id="write" contenteditable></div></content>'));
  const bundle=await build({plugins:require('./editor_bundle.cjs').editor_plugins(),stdin:{resolveDir:path.join(__dirname,'../src'),
    contents:"export * from './reading_native_image_links'; export {write_reading_image_setting} from './reading_image_settings'; export {bind_reading_images} from './reading_image_viewer';"},
    bundle:true,write:false,format:'iife',globalName:'qa',loader:{'.css':'text'}});
  await win.webContents.executeJavaScript(bundle.outputFiles[0].text);
  const result=await win.webContents.executeJavaScript(`(${check_links})(${JSON.stringify(run_root)})`);
  const static_result=await win.webContents.executeJavaScript(`(${check_static_images})(${JSON.stringify(run_root)})`);
  const layout=await win.webContents.executeJavaScript(`(${check_native_layout})(${JSON.stringify(run_root)},${check_projection_controls})`);
  assert.ok(result.created>0);console.log(result,static_result,layout);win.destroy();app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
