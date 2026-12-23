// Use isolated Chromium window to verify actual text thumbnail, real mouse positioning, and multi-edit group cleanup.
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build } = require('esbuild');
const { editor_plugins } = require('./editor_bundle.cjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'typora_minimap_'));
app.setPath('userData', path.join(root, 'user_data')); app.disableHardwareAcceleration();
let test_window;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const evaluate = source => test_window.webContents.executeJavaScript(source);
const wait = async source => { for (let index = 0; index < 150; index += 1) { if (await evaluate(source)) return; await delay(40); } throw new Error('Timed out: ' + source); };

async function prepare_linked_images(directory) {
  const fs=require('node:fs/promises'),path=require('node:path');
  const write=document.querySelector('#write'), scroller=write.parentElement;
  const first_path='design/review/installed/an-example-with-a-long-build-path-that-wraps-in-the-editor/narrow-panel/first.png';
  const swatches={'first.png':'#e604b8','same-height.png':'#eb7613','second.png':'#0bce38','brand.png':'#19a6d3'};
  for(const [file,color] of Object.entries(swatches)){
    const image=document.createElement('canvas');image.width=128;image.height=56;
    const ctx=image.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,128,56);
    const target=path.join(directory,file==='first.png'?first_path:file);
    await fs.mkdir(path.dirname(target),{recursive:true});
    await fs.writeFile(target,Buffer.from(image.toDataURL().split(',')[1],'base64'));
  }
  const events=new Map(),workspace={on(name,fn){events.set(name,fn);return ()=>events.delete(name);},eachLeaves(){}};
  const reads=[];window.minimap_reads=reads;
  const files={path_api:path,context_root:()=>directory,fs:{promises:{realpath:fs.realpath,stat:fs.stat,async readFile(file,options){
    reads.push(path.basename(file));return fs.readFile(file,options);
  }}}};
  const {pathToFileURL}=require('node:url');
  write.innerHTML='<p><img width="64" height="64"></p><ul><li><span md-inline="link" class="md-link"><span class="md-meta">[</span><a href="'+first_path+'">First download</a><span class="md-meta">](</span><span class="md-url">'+first_path+'</span><span class="md-meta">)</span></span> and <a href="second.png">Second download</a></li></ul>';
  const brand=write.querySelector('img');brand.src=pathToFileURL(path.join(directory,'brand.png')).href;await brand.decode();
  const values=new Map();
  window[Symbol.for('typora-code:workspace')]={app:{workspace,settings:{get:key=>values.get(key),set_and_save:(key,value)=>values.set(key,value)}}};
  File.bundle={filePath:path.join(directory,'readme.md')};
  window.dispose_map=minimap_qa.bind_reading_minimap();
  window.start_links=()=>minimap_qa.bind_native_image_links(workspace,files);
  window.clear_file=()=>{File.bundle.filePath='';events.get('file:open')();};
  window.geometry=()=>{
    const rail=scroller.querySelector('.linux-note-reading-minimap'),canvas=rail.querySelector('canvas'),viewport=scroller.getBoundingClientRect();
    const width=Math.round(rail.getBoundingClientRect().left-write.getBoundingClientRect().left);
    return {crop:{x:Math.round(write.getBoundingClientRect().left),y:Math.round(viewport.top),width,height:scroller.clientHeight},
      scale_x:canvas.width/write.clientWidth,scale_y:Math.min(88/write.clientWidth,rail.clientHeight/scroller.scrollHeight)*canvas.height/rail.clientHeight,
      commits:Number(rail.dataset.commitCount),height:scroller.scrollHeight,scroll:scroller.scrollTop};
  };
  window.map_pixels=()=>{
    const canvas=scroller.querySelector('canvas'),data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
    return {width:data.width,pixels:Array.from(data.data)};
  };
}

function color_bounds(pixels,width,color,bgra=false) {
  let left=width,top=Infinity,right=-1,bottom=-1;
  for(let index=0;index<pixels.length;index+=4){
    if(pixels[index+3]<200 || color.some((channel,i)=>Math.abs(pixels[index+(bgra?2-i:i)]-channel)>3))continue;
    const x=(index/4)%width,y=Math.floor(index/4/width);
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  return right<0 ? null : {left,top,right:right+1,bottom:bottom+1};
}

// Count actual layout work in the renderer, independently of wall-clock speed.
async function measure_fence_work() {
  const write = document.querySelector('#write'), scroller = write.parentElement;
  const rail = scroller.querySelector('.linux-note-reading-minimap'), canvas = rail.querySelector('canvas');
  const commits = () => Number(rail.dataset.commitCount);
  const settle = async before => {
    const start = performance.now();
    while (commits() === before || rail.dataset.updating === 'true') {
      if (performance.now() - start > 6000) throw new Error('Fence thumbnail failed to settle');
      await new Promise(requestAnimationFrame);
    }
  };
  const initial = commits();
  const lines = Array.from({length: 240}, (_, index) =>
    '<div class="CodeMirror-line"><span style="color:blue">unsigned </span><span>int </span><span>index_' + index +
    '</span><span> = </span><span style="color:red">0</span><span>;</span></div>');
  write.innerHTML = '<div class="md-fences" style="overflow:auto;height:420px">' +
    '<div class="CodeMirror-cursors" hidden></div><div class="CodeMirror-measure" hidden></div><div class="CodeMirror-code">' +
    lines.join('') + '</div></div><div style="height:1200px"></div>';
  await settle(initial);
  const fence = write.firstElementChild, input = fence.querySelector('span').firstChild;
  const before = commits(), pixels = canvas.toDataURL();
  const counts = {tokens: fence.querySelectorAll('span').length, ranges: 0, root_bounds: 0, fence_bounds: 0, fence_styles: 0};
  const bounds = Element.prototype.getBoundingClientRect, style = window.getComputedStyle, rects = Range.prototype.getClientRects;
  Element.prototype.getBoundingClientRect = function() {
    if (this === write) counts.root_bounds++;
    if (this === fence) counts.fence_bounds++;
    return bounds.call(this);
  };
  window.getComputedStyle = function(node, ...args) {
    if (node === fence) counts.fence_styles++;
    return style.call(this, node, ...args);
  };
  Range.prototype.getClientRects = function() {
    if (fence.contains(this.startContainer)) counts.ranges++;
    return rects.call(this);
  };
  try {
    for (let index = 0; index < 24; index++) {
      input.data += 'x';
      await Promise.resolve(); // Deliver each mutation separately, before a rendering opportunity.
    }
    counts.edit_bounds = counts.root_bounds;
    counts.stable = canvas.toDataURL() === pixels;
    await settle(before);
    counts.commits = commits() - before;
    counts.changed = canvas.toDataURL() !== pixels;
  } finally {
    Element.prototype.getBoundingClientRect = bounds;
    window.getComputedStyle = style;
    Range.prototype.getClientRects = rects;
  }
  const edited = canvas.toDataURL(), after_edit = commits();
  fence.querySelector('.CodeMirror-cursors').replaceChildren(document.createElement('div'));
  fence.querySelector('.CodeMirror-measure').textContent = 'temporary line measurement';
  await Promise.resolve();
  counts.decoration_update = rail.dataset.updating === 'true';
  fence.scrollTop = 150;
  await settle(after_edit);
  counts.inner_scroll_changed = canvas.toDataURL() !== edited;
  return counts;
}

async function check_link_minimap(bundle) {
  const win=new BrowserWindow({show:false,width:720,height:640,webPreferences:{offscreen:true,contextIsolation:false,nodeIntegration:true,backgroundThrottling:false}});
  const exec=code=>win.webContents.executeJavaScript(code);
  const until=async check=>{for(let i=0;i<100;i++){if(await check())return;await delay(30);}throw Error('Linked image minimap timed out');};
  const swatches={first:[230,4,184],next:[235,118,19],second:[11,206,56],brand:[25,166,211]};
  try{
    const filename=path.join(root,'links.html');
    fs.writeFileSync(filename,'<!doctype html><style>body{margin:0;font:16px/24px sans-serif}content{display:block;position:absolute;left:16px;top:18px;width:620px;height:460px;overflow:auto}#write{box-sizing:border-box;height:1800px;padding:12px 16px}li{margin-left:12px}.md-link:not(.md-expand)>:is(.md-meta,.md-url){display:none}.md-url{overflow-wrap:anywhere}</style><content class="typ-workspace-binding"><div id="write" contenteditable></div></content>');
    await win.loadFile(filename);await exec(bundle);await exec('('+prepare_linked_images+')('+JSON.stringify(root)+')');
    await until(()=>exec('!!document.querySelector(".linux-note-reading-minimap[data-ready=true]")'));
    const initial=await exec('geometry()');
    await exec('window.stop_links=start_links();void 0');
    await until(()=>exec('geometry().commits>'+initial.commits+' && minimap_reads.length===2'));
    async function compare(name){
      const geometry=await exec('geometry()'), map=await exec('map_pixels()');
      const shot=await win.webContents.capturePage(geometry.crop),size=shot.getSize(),pixels=shot.toBitmap();
      const actual=color_bounds(map.pixels,map.width,swatches[name]);
      const displayed=color_bounds(pixels,size.width,swatches[name],true);
      assert.ok(actual&&displayed,'minimap and document must both contain '+name);
      const expected={};
      for(const key of ['left','right','top','bottom']){
        const horizontal=key==='left'||key==='right';
        expected[key]=horizontal?displayed[key]*geometry.crop.width/size.width*geometry.scale_x
          :(displayed[key]*geometry.crop.height/size.height+geometry.scroll)*geometry.scale_y;
        assert.ok(Math.abs(actual[key]-expected[key])<=2,name+' '+key+' expected '+expected[key]+' got '+actual[key]);
      }
      return {actual,expected};
    }
    const first=await compare('first'),second=await compare('second'),brand=await compare('brand');
    assert(second.actual.top>=first.actual.bottom,'each link keeps its own document coordinates');
    const frame=await exec(`(()=>{const owner=document.querySelector('.md-link'),css=getComputedStyle(owner,'::after');return {padding:css.paddingTop,border:css.outlineWidth,frame:parseFloat(css.width),column:owner.closest('li').clientWidth};})()`);
    assert.equal(frame.padding,'8px');assert(parseFloat(frame.border)>0);assert(Math.abs(frame.frame-frame.column)<1,'default frame fills the column');
    async function change_display(code){
      const before=await exec('geometry().commits');await exec(code);
      await until(()=>exec('geometry().commits>'+before));
    }
    await change_display("document.querySelector('.md-link').classList.add('md-expand')");
    const expanded=await compare('first');assert(expanded.actual.top>first.actual.top+2,'exposed native link path moves the image and thumbnail together');
    await change_display("document.querySelector('.md-link').classList.remove('md-expand')");
    await exec("document.querySelector('a').setAttribute('href','same-height.png')");
    await until(async()=>{const map=await exec('map_pixels()');return !!color_bounds(map.pixels,map.width,swatches.next);});
    const next=await compare('next');assert.deepEqual(next.actual,first.actual);
    assert.equal((await exec('geometry()')).height,initial.height,'same-height decode must refresh without a layout resize');
    const replacements=await exec('map_pixels()');assert.equal(color_bounds(replacements.pixels,replacements.width,swatches.first),null);
    await change_display("minimap_qa.write_reading_image_setting('alignment','right');minimap_qa.write_reading_image_setting('scale',150)");
    const scaled=await compare('next');
    assert(scaled.actual.right>next.actual.right && scaled.actual.right-scaled.actual.left>next.actual.right-next.actual.left,'right alignment and user scale move the actual image');
    const stable=await exec('geometry().commits');await exec("document.querySelector('content').scrollTop=80");await delay(400);
    assert.equal(await exec('geometry().commits'),stable,'pure scrolling must not repaint decoded links');
    assert.deepEqual((await exec('minimap_reads')).sort(),['first.png','same-height.png','second.png'],'minimap must reuse the document reads');
    await exec('clear_file()');
    await until(async()=>{const map=await exec('map_pixels()');return !color_bounds(map.pixels,map.width,swatches.next)&&!color_bounds(map.pixels,map.width,swatches.second);});
    await exec('stop_links();dispose_map()');
    return {first,second,brand,expanded,replacement:next,scaled,frame,reads:3,pure_scroll_commits:0};
  }finally{win.destroy();}
}
app.whenReady().then(async () => {
  test_window = new BrowserWindow({ show: false, width: 1200, height: 800, webPreferences: { contextIsolation: false, backgroundThrottling: false, offscreen: true } });
  const html = '<!doctype html><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden}body{font:16px/1.8 monospace}#sidebar{position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden}content{display:block;position:absolute;left:0;top:32px;bottom:25px;width:50%;overflow:auto}#write{padding:20px;box-sizing:border-box}.typ-workspace-leaf{position:absolute;left:50%;width:50%;top:32px;bottom:25px;overflow:auto;display:flex;align-items:flex-start}.typ-markdown-preview{padding:20px;box-sizing:border-box;width:100%}h2{color:#005cc5}p{margin:12px 0}#source{position:absolute;inset:0;display:none}.CodeMirror{position:absolute;inset:0}.CodeMirror-scroll{height:100%;overflow:auto}.CodeMirror-lines{height:9000px}.CodeMirror-line{font:16px/30px monospace}</style><aside id="sidebar"><div>资源管理器</div></aside><content><div id="write"></div></content><section class="typ-workspace-leaf mod-active"><div class="typ-markdown-preview"></div></section><div id="source"><div class="CodeMirror"><div class="CodeMirror-scroll"><div class="CodeMirror-lines"><pre class="CodeMirror-line">visible source row</pre></div></div></div></div>';
  const filename = path.join(root, 'test.html'); fs.writeFileSync(filename, html); await test_window.loadFile(filename);
  await evaluate(`(() => {
    const source = Array.from({length:800}, (_,index) => '<h2>Section ' + index + ' 标题</h2><p>' + 'Document content ' + index + ': Linux kernel, RCU and memory. '.repeat(4) + '</p>').join('');
    document.querySelector('#write').innerHTML=source; document.querySelector('.typ-markdown-preview').innerHTML=source.replaceAll('Document content','Independent preview');
    window.original=document.querySelector('#write').innerHTML; window.original_preview=document.querySelector('.typ-markdown-preview').innerHTML;
    const leaf={state:{path:'preview.md'},containerEl:document.querySelector('.typ-workspace-leaf'),view:{containerEl:document.querySelector('.typ-markdown-preview')}};
    window.leaves=[leaf]; window[Symbol.for('typora-code:workspace')]={app:{workspace:{eachLeaves:callback=>window.leaves.forEach(callback)}}};
  })()`);
  const bundle = await build({ plugins:editor_plugins(), stdin: { contents:'export { bind_reading_minimap } from "./src/reading_minimap";export {bind_native_image_links} from "./src/reading_native_image_links";export {write_reading_image_setting} from "./src/reading_image_settings";export {git_diff_editor} from "./src/git_diff_editor";', resolveDir:path.join(__dirname,'..') }, bundle:true, loader:{'.css':'text'}, format:'iife', globalName:'minimap_qa', write:false });
  const linked_images=await check_link_minimap(bundle.outputFiles[0].text);
  console.log(JSON.stringify({linked_images}));
  await evaluate(bundle.outputFiles[0].text); await evaluate('minimap_qa.bind_reading_minimap(); void 0');
  await wait('document.querySelectorAll(".linux-note-reading-minimap[data-ready=true]").length===2');
  assert(await evaluate(`Array.from(document.querySelectorAll('.linux-note-reading-minimap canvas')).every(canvas => {const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;return pixels.some((value,index)=>index%4===3&&value>0);})`));
  const initial_state = await evaluate(`(() => {const rail=document.querySelector('content .linux-note-reading-minimap'),canvas=rail.querySelector('canvas');window.stable_minimap_canvas=canvas;return {pixels:canvas.toDataURL(),commits:Number(rail.dataset.commitCount),ready:rail.dataset.ready};})()`);
  assert.equal(initial_state.commits, 1); assert.equal(initial_state.ready, 'true');
  assert(await evaluate('document.querySelector("content .linux-note-reading-minimap canvas").toDataURL()!==document.querySelector(".typ-workspace-leaf .linux-note-reading-minimap canvas").toDataURL()'));
  const position = await evaluate(`(() => {const bounds=document.querySelector('content .linux-note-reading-minimap').getBoundingClientRect();return {x:Math.round(bounds.x+30),y:Math.round(bounds.y+bounds.height*.6)};})()`);
  for (const type of ['mouseMove','mouseDown','mouseUp']) test_window.webContents.sendInputEvent({type,...position,button:'left',clickCount:1});
  await delay(120);
  assert(await evaluate('document.querySelector("content").scrollTop>2000 && document.querySelector(".typ-workspace-leaf").scrollTop===0'));
  const old_top = await evaluate('document.querySelector("content").scrollTop');
  test_window.webContents.sendInputEvent({type:'mouseDown',...position,button:'left',clickCount:1});
  test_window.webContents.sendInputEvent({type:'mouseMove',x:position.x,y:position.y+70,button:'left'});
  test_window.webContents.sendInputEvent({type:'mouseUp',x:position.x,y:position.y+70,button:'left',clickCount:1});
  await delay(120); assert(await evaluate('document.querySelector("content").scrollTop')>old_top);
  await delay(350);
  assert.deepEqual(await evaluate(`(() => {const rail=document.querySelector('content .linux-note-reading-minimap'),canvas=rail.querySelector('canvas');return {same:canvas===window.stable_minimap_canvas,pixels:canvas.toDataURL(),commits:Number(rail.dataset.commitCount)};})()`), {same:true,pixels:initial_state.pixels,commits:initial_state.commits});
  await evaluate(`(() => {const sidebar=document.querySelector('#sidebar');for(let index=0;index<8;index+=1){sidebar.classList.toggle('open');sidebar.replaceChildren(Object.assign(document.createElement('div'),{textContent:'sidebar view '+index}));}sidebar.className='';})()`);
  await delay(350);
  assert.deepEqual(await evaluate(`(() => {const rail=document.querySelector('content .linux-note-reading-minimap'),canvas=rail.querySelector('canvas');return {same:canvas===window.stable_minimap_canvas,pixels:canvas.toDataURL(),commits:Number(rail.dataset.commitCount)};})()`), {same:true,pixels:initial_state.pixels,commits:initial_state.commits});
  const atomic_update = await evaluate(`new Promise((resolve,reject) => {
    const rail=document.querySelector('content .linux-note-reading-minimap'),canvas=rail.querySelector('canvas'),before=canvas.toDataURL(),commits=Number(rail.dataset.commitCount);let updating_frames=0;const started=Date.now();
    const has_pixels=()=>{const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;return data.some((value,index)=>index%4===3&&value>0);};
    const tick=()=>{if(canvas!==window.stable_minimap_canvas)return reject(new Error('Foreground canvas node changed'));if(rail.dataset.updating==='true'){updating_frames+=1;if(rail.dataset.ready!=='true'||canvas.toDataURL()!==before||!has_pixels())return reject(new Error('Foreground frame changed before atomic commit'));}else if(updating_frames){return resolve({updating_frames,commits:Number(rail.dataset.commitCount)-commits,changed:canvas.toDataURL()!==before,nonempty:has_pixels()});}if(Date.now()-started>6000)return reject(new Error('No completed asynchronous content paint observed'));requestAnimationFrame(tick);};
    document.querySelector('#write p').firstChild.data='Atomic replacement content: scheduler, RCU, memory ordering and a stable foreground canvas.';requestAnimationFrame(tick);
  })`);
  assert(atomic_update.updating_frames > 0); assert.deepEqual({commits:atomic_update.commits,changed:atomic_update.changed,nonempty:atomic_update.nonempty},{commits:1,changed:true,nonempty:true});
  await evaluate('window.expected_after_update=document.querySelector("#write").innerHTML');
  const resize_before = await evaluate(`(() => {const rail=document.querySelector('content .linux-note-reading-minimap');return {pixels:rail.querySelector('canvas').toDataURL(),commits:Number(rail.dataset.commitCount)};})()`);
  for (const width of ['49%','48%','47%','46%']) { await evaluate(`document.querySelector('content').style.width=${JSON.stringify(width)}`); await delay(30); }
  assert.deepEqual(await evaluate(`(() => {const rail=document.querySelector('content .linux-note-reading-minimap'),canvas=rail.querySelector('canvas');return {same:canvas===window.stable_minimap_canvas,pixels:canvas.toDataURL(),commits:Number(rail.dataset.commitCount),updating:rail.dataset.updating};})()`), {same:true,pixels:resize_before.pixels,commits:resize_before.commits,updating:'true'});
  await wait(`(() => {const rail=document.querySelector('content .linux-note-reading-minimap');return rail.dataset.updating==='false'&&Number(rail.dataset.commitCount)===${resize_before.commits + 1};})()`);
  await delay(300); assert.equal(await evaluate('Number(document.querySelector("content .linux-note-reading-minimap").dataset.commitCount)'), resize_before.commits + 1);
  assert(await evaluate('document.querySelector("#write").innerHTML===expected_after_update && document.querySelector(".typ-markdown-preview").innerHTML===original_preview'));
  // The native status bar's z-index is below fixed thumbnail, document container still extends into the status bar; the word count button must remain clickable.
  await evaluate(`(() => {
    window.footer_clicks=0;
    window.mount_overlap_footer=owner=>{
      const bounds=owner.getBoundingClientRect(),footer=document.createElement('footer');footer.className='ty-footer';
      footer.style.cssText='position:fixed;z-index:4;height:30px;background:white;left:'+bounds.left+'px;width:'+owner.clientWidth+'px;top:'+(bounds.bottom-22)+'px';
      const count=document.createElement('button');count.id='footer_word_count';count.textContent='755 词';count.style.cssText='position:absolute;right:4px;top:0;width:88px;height:30px';count.onclick=()=>{window.footer_clicks+=1;};
      footer.append(count);document.body.append(footer);return footer;
    };
    window.overlap_footer=mount_overlap_footer(document.querySelector('content'));
    window.footer_original_scroll=document.querySelector('content').scrollTop;
  })()`);
  const native_footer_clip = `Math.abs(document.querySelector('content .linux-note-reading-minimap').getBoundingClientRect().bottom-overlap_footer.getBoundingClientRect().top)<0.1`;
  const native_full_height = `document.querySelector('content .linux-note-reading-minimap').getBoundingClientRect().height===document.querySelector('content').clientHeight`;
  await wait(native_footer_clip);
  assert(await evaluate(`document.querySelector('.typ-workspace-leaf .linux-note-reading-minimap').getBoundingClientRect().height===document.querySelector('.typ-workspace-leaf').clientHeight`), 'a footer in the native pane does not shorten the independent preview');
  const footer_position = await evaluate(`(() => {const count=document.querySelector('#footer_word_count'),bounds=count.getBoundingClientRect(),x=Math.round(bounds.left+bounds.width/2),y=Math.round(bounds.top+10);return {x,y,hit:count.contains(document.elementFromPoint(x,y)),rail_bottom:document.querySelector('content .linux-note-reading-minimap').getBoundingClientRect().bottom,footer_top:overlap_footer.getBoundingClientRect().top};})()`);
  assert(footer_position.hit, 'the word count owns the hit target inside the former overlapping minimap area');
  for (const type of ['mouseMove','mouseDown','mouseUp']) test_window.webContents.sendInputEvent({type,x:footer_position.x,y:footer_position.y,button:'left',clickCount:1});
  await wait('footer_clicks===1');
  assert(await evaluate('document.querySelector("content").scrollTop===footer_original_scroll'), 'clicking word count cannot scroll the document through the minimap');
  fs.writeFileSync(path.join(root,'footer_word_count.png'),(await test_window.webContents.capturePage()).toPNG());
  for (const [hide,show] of [['overlap_footer.hidden=true','overlap_footer.hidden=false'],['overlap_footer.style.visibility="hidden"','overlap_footer.style.visibility="visible"'],['overlap_footer.style.opacity="0"','overlap_footer.style.opacity="1"']]) {
    await evaluate(hide); await wait(native_full_height);
    await evaluate(show); await wait(native_footer_clip);
  }
  await evaluate('overlap_footer.style.top=(document.querySelector("content").getBoundingClientRect().bottom-80)+"px"');
  await wait(native_footer_clip);
  assert(await evaluate('document.querySelector("content").scrollTop===footer_original_scroll && document.querySelector("#write").innerHTML===expected_after_update'));
  await evaluate(`(() => {const owner=document.querySelector('.typ-workspace-leaf'),bounds=owner.getBoundingClientRect();overlap_footer.style.left=bounds.left+'px';overlap_footer.style.width=owner.clientWidth+'px';overlap_footer.style.top=(bounds.bottom-34)+'px';})()`);
  await wait(native_full_height);
  await wait(`Math.abs(document.querySelector('.typ-workspace-leaf .linux-note-reading-minimap').getBoundingClientRect().bottom-overlap_footer.getBoundingClientRect().top)<0.1`);
  assert(await evaluate('document.querySelector(".typ-markdown-preview").innerHTML===original_preview'), 'footer movement and preview cropping preserve preview content');
  await evaluate('overlap_footer.remove()');
  await wait(`document.querySelector('.typ-workspace-leaf .linux-note-reading-minimap').getBoundingClientRect().height===document.querySelector('.typ-workspace-leaf').clientHeight`);
  await wait(`document.querySelector('content .linux-note-reading-minimap').dataset.updating==='false'`);
  await evaluate('document.querySelector(".typ-workspace-leaf").remove();window.leaves=[];');
  await wait('document.querySelectorAll(".linux-note-reading-minimap").length===1');
  // .md with .txt/.ts real Monaco single-file switching; native content zeroed by core behavior, no Graph substitution.
  await evaluate(`(()=>{
    const style=document.createElement('style');style.textContent='content{transition:width .2s,height .2s,left .2s,top .2s}content.typ-deactive{width:0!important;height:0!important;left:0!important;top:0!important}#non_markdown{position:absolute;left:0;top:32px;width:46%;bottom:25px;display:none}#non_markdown>.git-graph-document{height:100%;width:100%;display:flex;flex-direction:column}#non_markdown .git-monaco-body{flex:1;min-height:0;width:100%;position:relative}';document.head.append(style);window.switch_style=style;
    const host=document.createElement('section');host.id='non_markdown';document.body.append(host);window.source_doc=new minimap_qa.git_diff_editor({title:'reading.txt',file:'reading.txt',left:Array.from({length:900},(_,index)=>'Line '+index+' actual Monaco source preview').join('\\n')});host.append(source_doc.container);
    window.reading_rail=document.querySelector('content .linux-note-reading-minimap');window.reading_canvas=reading_rail.querySelector('canvas');window.reading_commits=Number(reading_rail.dataset.commitCount);window.reading_bounds=reading_rail.style.cssText;
  })()`);
  for(const extension of ['txt','ts','txt']) {
    await evaluate(`source_doc.update({title:'reading.${extension}',file:'reading.${extension}',left:Array.from({length:900},(_,index)=>'Line '+index+' actual Monaco preview').join('\\n')});document.querySelector('content').classList.add('typ-deactive');document.querySelector('#non_markdown').style.display='block';source_doc.editor.layout();`);
    assert.equal(await evaluate('getComputedStyle(reading_rail).display'),'none','deactivation hides fixed reading minimap synchronously');
    await delay(260);
    assert(await evaluate('reading_rail.hidden&&reading_rail.style.cssText===reading_bounds&&reading_rail.querySelector("canvas")===reading_canvas&&Number(reading_rail.dataset.commitCount)===reading_commits'),'inactive zero-size Markdown never commits a shrunk canvas or top-left rail');
    await wait('source_doc.editor.getLayoutInfo().height>300&&source_doc.container.querySelector(".minimap canvas")?.getBoundingClientRect().height>100');
    assert(await evaluate('(()=>{const root=source_doc.body.getBoundingClientRect(),map=source_doc.container.querySelector(".minimap").getBoundingClientRect();return map.left>=root.left&&map.right<=root.right+1&&map.top>=root.top&&map.bottom<=root.bottom+1&&!source_doc.container.querySelector(".linux-note-reading-minimap")})()'));
    if(extension==='ts')fs.writeFileSync(path.join(root,'source_minimap_active.png'),(await test_window.webContents.capturePage()).toPNG());
    await evaluate('document.querySelector("#non_markdown").style.display="none";document.querySelector("content").classList.remove("typ-deactive")');
    await wait('!reading_rail.hidden&&reading_rail.getBoundingClientRect().height===document.querySelector("content").clientHeight');
    assert(await evaluate('reading_rail.style.cssText===reading_bounds&&reading_rail.querySelector("canvas")===reading_canvas'));
  }
  fs.writeFileSync(path.join(root,'markdown_source_switch.png'),(await test_window.webContents.capturePage()).toPNG());
  await evaluate('source_doc.dispose();document.querySelector("#non_markdown").remove();switch_style.remove()');
  const clip_commit = await evaluate('Number(document.querySelector("content .linux-note-reading-minimap").dataset.commitCount)');
  await evaluate(`(() => {
    document.querySelector('#write').innerHTML='<div id="clip_box" style="height:100px;overflow:auto;color:rgb(255,0,0);line-height:20px">'+Array.from({length:100},(_,index)=>'<div>Buffered code line '+index+'</div>').join('')+'</div><p style="color:rgb(0,0,255)">Body after the collapsed code block</p><div style="height:1700px"></div>';
    document.querySelector('content').scrollTop=0;
  })()`);
  await wait(`(() => {const rail=document.querySelector('content .linux-note-reading-minimap');return rail.dataset.updating==='false'&&Number(rail.dataset.commitCount)===${clip_commit + 1};})()`);
  const clip_evidence = await evaluate(`(() => {
    const canvas=document.querySelector('content .linux-note-reading-minimap canvas'),content=document.querySelector('content'),write=document.querySelector('#write'),clip_box=document.querySelector('#clip_box');
    const scale_y=Math.min(88/write.clientWidth,content.clientHeight/content.scrollHeight)*canvas.height/content.clientHeight;
    const clip_end=Math.ceil((clip_box.getBoundingClientRect().top-content.getBoundingClientRect().top+content.scrollTop+clip_box.clientHeight)*scale_y)+1;
    const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;let clipped_red=0,visible_red=0,body_blue=0;
    for(let index=0;index<data.length;index+=4){if(data[index+3]<10)continue;const below=Math.floor(index/4/canvas.width)>=clip_end;if(data[index]>data[index+1]*2&&data[index]>data[index+2]*2){if(below)clipped_red+=1;else visible_red+=1;}if(below&&data[index+2]>data[index]*2&&data[index+2]>data[index+1]*2)body_blue+=1;}
    return {clip_end,clipped_red,visible_red,body_blue,hidden_line_bottom:clip_box.lastElementChild.getBoundingClientRect().bottom,clip_bottom:clip_box.getBoundingClientRect().bottom};
  })()`);
  assert(clip_evidence.hidden_line_bottom > clip_evidence.clip_bottom + 1000);
  assert.equal(clip_evidence.clipped_red, 0); assert(clip_evidence.visible_red > 0 && clip_evidence.body_blue > 0);
  fs.writeFileSync(path.join(root,'clipped_minimap.png'),(await test_window.webContents.capturePage()).toPNG());
  const fence_work = await evaluate('(' + measure_fence_work + ')()');
  console.log(JSON.stringify({fence_work}));
  assert.equal(fence_work.edit_bounds, 0, 'typing cannot synchronously measure the document for a deferred paint');
  assert.equal(fence_work.commits, 1);
  assert(fence_work.stable && fence_work.changed, 'one complete frame replaces the prior thumbnail');
  assert.equal(fence_work.decoration_update, false, 'cursor and temporary measurement nodes cannot invalidate text');
  assert(fence_work.inner_scroll_changed, 'scrolling the code box must repaint its newly visible lines');
  assert.equal(fence_work.ranges, fence_work.tokens, 'measure each highlighted token exactly once');
  for (const field of ['root_bounds', 'fence_bounds', 'fence_styles']) {
    assert(fence_work[field] > 0 && fence_work[field] < fence_work.tokens / 8, field + ' must be shared within each paint slice');
  }
  await evaluate(`(() => {
    const owner=document.querySelector('.CodeMirror'), scroller=document.querySelector('.CodeMirror-scroll');const handlers=new Map();
    window.File={editor:{sourceView:{inSourceMode:true,cm:{getWrapperElement:()=>owner,getScrollerElement:()=>scroller,getScrollInfo:()=>({top:scroller.scrollTop,height:9000,clientHeight:scroller.clientHeight}),lineCount:()=>300,getLine:line=>'# Source line '+line,heightAtLine:line=>line*30,defaultTextHeight:()=>30,scrollTo:(_left,top)=>{scroller.scrollTop=top;},refresh(){},on:(name,callback)=>handlers.set(name,callback),off:name=>handlers.delete(name)}}}};
    document.querySelector('content').style.display='none';document.querySelector('#source').style.display='block';window.source_handlers=handlers;
    const preview=document.createElement('section');preview.className='typ-workspace-leaf mod-active';preview.innerHTML='<div class="typ-markdown-preview"><h2>Independent source-mode preview</h2><p>Keep this document open while using source mode.</p></div>';document.body.append(preview);
    window.leaves=[{state:{path:'source_preview.md'},containerEl:preview,view:{containerEl:preview.firstElementChild}}];
  })()`);
  await wait('!!document.querySelector(".CodeMirror .linux-note-reading-minimap[data-ready=true]")');
  await wait('!!document.querySelector(".typ-workspace-leaf .linux-note-reading-minimap[data-ready=true]")');
  assert(await evaluate('document.querySelectorAll(".linux-note-reading-minimap").length===2 && !document.querySelector("content .linux-note-reading-minimap")'));
  const source_state = await evaluate(`(() => {const rail=document.querySelector('.CodeMirror .linux-note-reading-minimap'),canvas=rail.querySelector('canvas');window.stable_source_canvas=canvas;return {pixels:canvas.toDataURL(),commits:Number(rail.dataset.commitCount)};})()`);
  await evaluate(`document.querySelector('.CodeMirror .linux-note-reading-minimap').dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true,cancelable:true}))`);
  assert(await evaluate('document.querySelector(".CodeMirror-scroll").scrollTop>8000'));
  await evaluate(`(() => {const lines=document.querySelector('.CodeMirror-lines'),row=document.createElement('pre');row.className='CodeMirror-line';row.textContent='virtual row after source scroll';lines.replaceChildren(row);document.querySelector('.CodeMirror-scroll').dispatchEvent(new Event('scroll'));})()`);
  await delay(350);
  assert.deepEqual(await evaluate(`(() => {const rail=document.querySelector('.CodeMirror .linux-note-reading-minimap'),canvas=rail.querySelector('canvas');return {same:canvas===window.stable_source_canvas,pixels:canvas.toDataURL(),commits:Number(rail.dataset.commitCount)};})()`), {same:true,pixels:source_state.pixels,commits:source_state.commits});
  await evaluate('window.source_footer_scroll=document.querySelector(".CodeMirror-scroll").scrollTop;overlap_footer=mount_overlap_footer(document.querySelector(".CodeMirror"))');
  await wait(`Math.abs(document.querySelector('.CodeMirror .linux-note-reading-minimap').getBoundingClientRect().bottom-overlap_footer.getBoundingClientRect().top)<0.1`);
  assert(await evaluate(`(() => {const count=document.querySelector('#footer_word_count'),bounds=count.getBoundingClientRect();return count.contains(document.elementFromPoint(bounds.left+bounds.width/2,bounds.top+10))&&document.querySelector('.CodeMirror-scroll').scrollTop===source_footer_scroll;})()`), 'source mode reserves the visible footer without changing CodeMirror position');
  await evaluate('overlap_footer.hidden=true');
  await wait(`document.querySelector('.CodeMirror .linux-note-reading-minimap').getBoundingClientRect().height===document.querySelector('.CodeMirror').clientHeight`);
  await evaluate('overlap_footer.remove()');
  await evaluate(`File.editor.sourceView.inSourceMode=false;document.querySelector('#source').style.display='none';document.querySelector('content').style.display='block';`);
  await wait('!!document.querySelector("content .linux-note-reading-minimap")');
  const initial_scroll = await evaluate(`(async () => {
    const content = document.querySelector('content'), rail = content.querySelector('.linux-note-reading-minimap');
    const measure = content.querySelector('.CodeMirror-measure'), start = performance.now();
    let frames = 0;
    while (rail.dataset.ready !== 'true') {
      if (performance.now() - start > 6000) throw new Error('Scrolling starved the first thumbnail');
      content.scrollTop = ++frames % 2 ? 60 : 150;
      measure.textContent = 'measuring ' + frames;
      await new Promise(requestAnimationFrame);
    }
    return Number(rail.dataset.commitCount);
  })()`);
  assert.equal(initial_scroll, 1, 'outer scrolling must allow the first complete frame to appear');
  assert(await evaluate('source_handlers.size===0 && !document.querySelector(".CodeMirror .linux-note-reading-minimap")'));
  // Colored image and SVG pixels must occupy their actual document coordinates.
  await evaluate(`(() => {
    document.querySelector('content').scrollTop=0;
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#ff0000"/></svg>';
    document.querySelector('#write').innerHTML='<p>Media test</p><img width="300" height="300" src="data:image/svg+xml,'+encodeURIComponent(svg)+'"><div style="height:300px"></div>'+svg.replace('#ff0000','#0000ff')+'<div style="height:800px"></div>';
    window.media_pixels=()=>{const c=document.querySelector('content .linux-note-reading-minimap canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let red=0,blue=0,green=0;for(let i=0;i<d.length;i+=4){if(d[i]>200&&d[i+1]<40&&d[i+2]<40)red++;if(d[i+2]>200&&d[i]<40&&d[i+1]<40)blue++;if(d[i+1]>200&&d[i]<40&&d[i+2]<40)green++;}return {red,blue,green};};
  })()`);
  await wait('media_pixels().red>50&&media_pixels().blue>50');
  const media_point=await evaluate(`(() => {const root=document.querySelector('#write'),scroller=document.querySelector('content'),rail=scroller.querySelector('.linux-note-reading-minimap'),svg=root.querySelector('svg'),b=svg.getBoundingClientRect(),r=rail.getBoundingClientRect(),scale=Math.min(88/root.clientWidth,r.height/scroller.scrollHeight);return {x:Math.round(r.left+30),y:Math.round(r.top+(b.top-scroller.getBoundingClientRect().top+scroller.scrollTop+b.height/2)*scale)};})()`);
  for(const type of ['mouseMove','mouseDown','mouseUp'])test_window.webContents.sendInputEvent({type,...media_point,button:'left',clickCount:1});
  await delay(150);
  assert(await evaluate(`(() => {const b=document.querySelector('#write svg').getBoundingClientRect(),s=document.querySelector('content').getBoundingClientRect();return b.bottom>s.top&&b.top<s.bottom;})()`),'media click reveals matching SVG');
  await evaluate(`document.querySelector('#write svg rect').setAttribute('fill','#00ff00')`);
  await wait('media_pixels().blue===0&&media_pixels().red>50&&media_pixels().green>50');
  fs.writeFileSync(path.join(root,'media_minimap.png'),(await test_window.webContents.capturePage()).toPNG());
  await evaluate('window.dispatchEvent(new Event("pagehide"))');
  assert(await evaluate('document.querySelectorAll(".linux-note-reading-minimap").length===0 && !document.querySelector("[data-linux-note-minimap-owner]")'));
  console.log(JSON.stringify({status:'PASS',checks:['Markdown and real Monaco txt/ts switches hide inactive minimaps synchronously, retain full-size reading canvas and restore bounded source minimaps','actual rendered text pixels in both panes','different documents produce different thumbnails','real click and drag scroll only targeted pane','pure rendered-document scrolling updates only the viewport','sidebar class and DOM churn with stable geometry commits zero frames','content mutation keeps one nonempty foreground canvas until one atomic commit','continuous resize events merge into one final commit','visible overlapping footer owns word-count hit target and mouse click without document scrolling','hidden and transparent footers restore the full reading viewport','footer position and horizontal intersection control native and preview bounds independently','CodeMirror source minimap also reserves the visible footer','minimap rendering does not mutate document content','closed pane removes minimap','inner scroll buffer lines do not paint over following text','source mode uses complete CodeMirror lines and scroll API','CodeMirror virtual DOM churn during pure scroll commits zero frames','source mode retains independent preview minimaps','mode switch releases source listeners','pagehide disposes maps and ownership'],atomic_update,clip_evidence,footer_position,screenshot:path.join(root,'clipped_minimap.png')},null,2));
  test_window.destroy(); app.exit(0);
}).catch(error=>{console.error(error);test_window?.destroy();app.exit(1);});
