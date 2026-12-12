const {app, BrowserWindow, ipcMain} = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {randomUUID} = require('node:crypto');
const {build} = require('esbuild');
const {editor_plugins} = require('./editor_bundle.cjs');
const media = require('../fixtures/animated_image.json');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'reading_image_windows_'));
app.setPath('userData', path.join(root, 'profile'));
app.disableHardwareAcceleration();
const page = path.join(root, 'reader.html');
const startup_observer = fs.readFileSync(path.join(__dirname,'../runtime_head.html'),'utf8').match(/<script>\s*([\s\S]+?)<\/script>/)[1];
const windows = [];
const anchors = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const evaluate = (win, code) => win.webContents.executeJavaScript(code);
let bundle, source;

async function wait_for(label, predicate, timeout_ms = 5000) {
  const deadline = Date.now() + timeout_ms;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await delay(40);
  }
  throw Error('Timed out waiting for ' + label);
}

async function fresh_window() {
  const win = new BrowserWindow({show:false, width:800, height:620,
    webPreferences:{offscreen:true, backgroundThrottling:false, nodeIntegration:true, contextIsolation:false}});
  await win.loadFile(page);
  await evaluate(win, `window.JSBridge={invoke:(...args)=>require('electron').ipcRenderer.invoke('host-command',...args)};void 0`);
  await evaluate(win, bundle);
  return win;
}

async function start_receiver(token) {
  const win = await fresh_window();
  await evaluate(win, startup_observer);
  await evaluate(win, `window.started=qa.start_image_window(${JSON.stringify(token)}).catch(error=>{window.start_error=String(error)});void 0`);
  return win;
}

async function point_at(win, selector) {
  return evaluate(win, `(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return {x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()`);
}

async function click(win, selector, count = 1) {
  const point = await point_at(win, selector);
  win.webContents.sendInputEvent({type:'mouseMove', ...point});
  for (let click_count = 1; click_count <= count; click_count++) {
    for (const type of ['mouseDown','mouseUp']) {
      win.webContents.sendInputEvent({type, ...point, button:'left', clickCount:click_count});
      await delay(25);
    }
  }
}

async function open_picture(selector) {
  const index = windows.length;
  await click(source, selector, 2);
  await wait_for('another image window from ' + selector, () => windows.length === index + 1);
  const win = windows[index];
  await wait_for('decoded image and ready receiver', () => evaluate(win,
    "document.documentElement.dataset.typoraCodeImageWindow==='ready'&&!!document.querySelector('.reading-media-viewer img')?.naturalWidth"));
  await wait_for('initial zoom and pan after decoding', async () => {
    const {scale, x, y} = await viewport(win);
    return parseFloat(scale) > 0 && x === '0px' && y === '0px';
  });
  assert.equal(await evaluate(win, 'document.documentElement.dataset.typoraCodePresentation'), 'ready',
    'The startup guard releases the dedicated window when the media receiver takes ownership');
  return win;
}

function viewport(win) {
  return evaluate(win, `(()=>{const root=document.querySelector('.reading-media-viewer'), image=root.querySelector('.reading-media-content img');
    return {scale:root.querySelector('output').value, x:root.style.getPropertyValue('--reading-media-pan-x'),
      y:root.style.getPropertyValue('--reading-media-pan-y'), size:[image.naturalWidth,image.naturalHeight]}})()`);
}

async function verify_gif_frames(win) {
  const center = await point_at(win, '.reading-media-content img');
  const colors = new Set();
  await wait_for('red and blue GIF frames in the detached viewer', async () => {
    const pixel = await win.webContents.capturePage({...center, width:1, height:1});
    const [blue,green,red] = pixel.toBitmap();
    if (red > 220 && green < 30 && blue < 30) colors.add('red');
    if (blue > 220 && green < 30 && red < 30) colors.add('blue');
    return colors.size === 2;
  });
  return [...colors].sort();
}

async function run() {
  fs.writeFileSync(path.join(root,'static.png'), Buffer.from(media.png_base64,'base64'));
  fs.writeFileSync(page, '<!doctype html><meta charset="utf-8"><title>Reader</title><article id="write" style="height:180px;overflow:auto"><img id="photo" alt="Static PNG" src="static.png" width="100" height="100"><p contenteditable id="draft">Original draft</p><div style="height:850px"></div></article>');
  const compiled = await build({plugins:editor_plugins(), stdin:{resolveDir:path.join(__dirname,'..'), contents:[
    'export {start_image_window,open_image_window} from "./src/reading_image_window";',
    'export {bind_reading_images} from "./src/reading_image_viewer";',
    'export {create_image_document} from "./src/workspace_image_document";'
  ].join('\n')}, bundle:true, write:false, format:'iife', globalName:'qa', loader:{'.css':'text'}});
  bundle = compiled.outputFiles[0].text;
  let reject_open = false;
  ipcMain.handle('host-command', async (event, command, file, options) => {
    if (command === 'window.close') {
      const caller = BrowserWindow.fromWebContents(event.sender);
      assert.notEqual(caller, source, 'An image-window close must never close the source');
      setImmediate(() => caller.close());
      return;
    }
    assert.equal(command, 'app.openFile');
    assert.equal(event.sender, source.webContents);
    assert.equal(file, null);
    assert.equal(options.mountFolder, '');
    const prefix = '#typora-code-image-';
    assert(options.anchor.startsWith(prefix));
    if (reject_open) throw Error('Host rejected image window');
    anchors.push(options.anchor);
    windows.push(await start_receiver(options.anchor.slice(prefix.length)));
  });
  source = await fresh_window();
  await evaluate(source, `window.binding=qa.bind_reading_images(document.body,'#write img');
    const bytes=Uint8Array.from(atob(${JSON.stringify(media.base64)}),ch=>ch.charCodeAt(0));
    const png=Uint8Array.from(atob(${JSON.stringify(media.png_base64)}),ch=>ch.charCodeAt(0));
    window.preview=qa.create_image_document([
      {label:'Index GIF',read:async()=>new Blob([bytes],{type:'image/gif'})},
      {label:'Working tree PNG',read:async()=>new Blob([png],{type:'image/png'})}
    ],true);
    preview.container.style.cssText='width:720px;height:250px';document.body.append(preview.container);preview.ready`);
  await wait_for('source image entry', () => evaluate(source, "!!document.querySelector('.reading-image-open:not([hidden])')"));
  const first = await open_picture('#photo');
  const second = await open_picture('#photo');
  const animation = await open_picture('.workspace-image-pane:first-child .reading-media-canvas');
  assert.equal(new Set(anchors).size, 3);
  assert.equal(new Set(windows.map(win => win.webContents.id)).size, 3);
  const titles = await Promise.all(windows.map(win => evaluate(win, 'document.title')));
  assert.deepEqual(titles, ['Static PNG', 'Static PNG', 'Index GIF']);
  assert.equal(await evaluate(source, "document.querySelector('.reading-media-viewer')"), null);
  const second_before = await viewport(second);
  const animation_before = await viewport(animation);
  const second_bounds = second.getBounds();
  first.setBounds({x:25,y:36,width:610,height:440});
  assert.deepEqual(second.getBounds(), second_bounds);
  await click(first, '[data-action="zoom-in"]');
  const point = await point_at(first, '.reading-media-canvas');
  first.webContents.sendInputEvent({type:'mouseDown',...point,button:'left',clickCount:1});
  first.webContents.sendInputEvent({type:'mouseMove',x:point.x+40,y:point.y+28,button:'left'});
  first.webContents.sendInputEvent({type:'mouseUp',x:point.x+40,y:point.y+28,button:'left',clickCount:1});
  await wait_for('first picture zoom and pan', async () => {
    const view = await viewport(first);
    return view.scale !== second_before.scale && parseFloat(view.x) === 40 && parseFloat(view.y) === 28;
  });
  const first_after = await viewport(first);
  const debugger_api = first.webContents.debugger;
  debugger_api.attach();
  try {
    const set_focused = enabled => debugger_api.sendCommand('Emulation.setFocusEmulationEnabled', {enabled});
    await set_focused(true);
    await evaluate(first, `window.focus_events=[];for(const name of ['blur','focus'])window.addEventListener(name,event=>{
      if(event.isTrusted)focus_events.push(event.type);
    },{once:true});void 0`);
    await set_focused(false);
    await set_focused(true);
    assert.deepEqual(await evaluate(first, 'focus_events'), ['blur','focus']);
    assert.deepEqual(await viewport(first), first_after);
  } finally {debugger_api.detach();}
  assert.deepEqual(await viewport(second), second_before);
  assert.deepEqual(await viewport(animation), animation_before);
  await evaluate(source, "draft.focus();getSelection().selectAllChildren(draft)");
  await source.webContents.insertText('Edited while comparing');
  assert.equal(await evaluate(source, 'draft.textContent'), 'Edited while comparing');
  source.webContents.sendInputEvent({type:'mouseWheel',x:145,y:130,deltaY:-120,canScroll:true});
  await wait_for('source scroll while image windows remain open', () => evaluate(source, 'write.scrollTop>0'));
  reject_open = true;
  await assert.rejects(evaluate(source, "qa.open_image_window(photo,'Static PNG')"), /reject/i);
  assert.deepEqual(await viewport(second), second_before);
  await click(first, '[data-action="close"]');
  await wait_for('first viewer closes independently', () => first.isDestroyed());
  assert.equal(source.isDestroyed(), false);
  await evaluate(source, 'binding.dispose();preview.dispose();void 0');
  source.close();
  await wait_for('source window closes', () => source.isDestroyed());
  const frames = await verify_gif_frames(animation);
  assert.deepEqual(await viewport(second), second_before);
  second.webContents.sendInputEvent({type:'keyDown', keyCode:'Escape'});
  second.webContents.sendInputEvent({type:'keyUp', keyCode:'Escape'});
  await wait_for('Escape closes only its image', () => second.isDestroyed());
  assert.deepEqual(await viewport(animation), animation_before);
  await click(animation, '[data-action="close"]');
  await wait_for('last viewer closes', () => animation.isDestroyed());
  const orphan = await start_receiver(randomUUID());
  await evaluate(orphan, `setTimeout(()=>{window.presentation_after_startup_deadline=
    document.documentElement.dataset.typoraCodePresentation;},16000);void 0`);
  await wait_for('receiver without a sender reports failure', () => evaluate(orphan,
    "document.documentElement.dataset.typoraCodeImageWindow==='error'"), 45000);
  assert.deepEqual(await evaluate(orphan,
    '[window.presentation_after_startup_deadline,document.documentElement.dataset.typoraCodePresentation]'),
    ['loading','error'], 'The startup deadline leaves the pending handoff to report its own timeout');
  assert.equal(await evaluate(orphan, "!!document.querySelector('.reading-image-window-status [type=button]')"), true);
  await click(orphan, '.reading-image-window-status button');
  await wait_for('orphan can be closed', () => orphan.isDestroyed());
  console.log(JSON.stringify({status:'PASS', windows:titles, first_after, second_before, animation_before,
    frames_after_source_closed:frames, independent_zoom:true, independent_bounds:true, trusted_focus_round_trip:true,
    source_edited_and_scrolled:true, host_rejection:true, orphan_timeout_and_close:true}));
}

app.on('window-all-closed', () => {});
app.whenReady().then(run).catch(error => {console.error(error);process.exitCode=1;}).finally(() => {
  ipcMain.removeHandler('host-command');
  for (const win of BrowserWindow.getAllWindows()) win.destroy();
  app.exit(process.exitCode || 0);
});
