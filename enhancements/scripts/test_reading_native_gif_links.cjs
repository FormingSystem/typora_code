const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {app, BrowserWindow} = require('electron');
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
  const decoration=node=>getComputedStyle(node,'::after');
  const shown=node=>decoration(node).backgroundImage.includes('blob:');
  File.bundle={filePath:path.join(root,'a','doc.md')};
  const dispose=qa.bind_native_image_links(workspace,files);
  await wait(()=>shown(first)&&shown(second)&&revoked.length===1,'shared GIF and broken file decoding');
  assert.equal(reads.filter(read=>read.file.endsWith('same.gif')).length,1);
  assert.equal(decoration(first).height,'32px');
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
  assert.equal(decoration(second).width,'16px');assert.equal(decoration(second).height,'16px');li.style.width='';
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
  const count=urls.length;delayed.get(old_path)();await pause(75);
  assert.equal(urls.length,count);

  document.body.classList.add('typora-sourceview-on');
  await wait(()=>!shown(second)&&revoked.length===urls.length,'source mode releases decoded resources');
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
  const late=document.createElement('a');late.href='late.gif';late.textContent='pending';write.append(late);
  const last_path=path.join(root,'b','late.gif');
  await wait(()=>delayed.has(last_path),'pending disposal sample');dispose();
  const last_count=urls.length;delayed.get(last_path)();await pause(50);
  assert.equal(events.size,0);assert.equal(urls.length,last_count);assert.equal(revoked.length,urls.length);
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
  await win.loadURL('data:text/html,<style>content{display:block}</style><content class="typ-workspace-binding"><div id="write" contenteditable></div></content>');
  const bundle=await build({plugins:require('./editor_bundle.cjs').editor_plugins(),entryPoints:[path.join(__dirname,'../src/reading_native_image_links.ts')],bundle:true,write:false,format:'iife',globalName:'qa',loader:{'.css':'text'}});
  await win.webContents.executeJavaScript(bundle.outputFiles[0].text);
  const result=await win.webContents.executeJavaScript(`(${check_links})(${JSON.stringify(run_root)})`);
  const static_result=await win.webContents.executeJavaScript(`(${check_static_images})(${JSON.stringify(run_root)})`);
  assert.ok(result.created>0);console.log(result,static_result);win.destroy();app.exit(0);
}).catch(error=>{console.error(error);app.exit(1);});
