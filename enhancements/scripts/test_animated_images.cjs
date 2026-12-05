// Compare rendered pixels over time; load completion alone does not prove animation.
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),assert=require('node:assert/strict');
const {build}=require('esbuild'),{editor_plugins}=require('./editor_bundle.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'typora_animated_images_'));
const gif=Buffer.from(require('../fixtures/animated_image.json').base64,'base64'),checks=[],frames={};
let win,server;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function check_linked_image_formats(evaluate, wait, check, animated, workspace, note) {
  const formats = require('../fixtures/linked_image_formats.json');
  const extensions = ['apng', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'avif', 'svg', 'ico'];
  const links = extensions.map(ext => '- [' + ext + '](../media/sample.' + ext + ')');
  const markup = '<img src="../media/sample.png" alt="Brand mark" width="64" height="64">';
  const markdown = links.join('\n') + '\n\n' + markup;
  for (const ext of extensions) {
    const bytes = formats[ext === 'jpeg' ? 'jpg' : ext];
    fs.writeFileSync(path.join(workspace, 'media', 'sample.' + ext), Buffer.from(bytes, 'base64'));
  }
  const document_path = path.join(path.dirname(note), 'formats.md');
  fs.writeFileSync(document_path, markdown);
  await evaluate(`
    window.format_reader=qa.create_link_preview(files);
    document.querySelector('#mount').replaceChildren(format_reader.container);
    await format_reader.show({source:file.file_path,href:'formats.md'});
    window.format_root=format_reader.container.querySelector('.workspace-lookup-markdown').shadowRoot;
  `);
  const image_selector = 'img[data-reading-linked-image]';
  await wait(`format_root.querySelectorAll('${image_selector}').length===${extensions.length} &&
    [...format_root.querySelectorAll('${image_selector}')].every(image=>image.naturalWidth===16 && image.naturalHeight===16)`);
  for (const ext of extensions.filter(ext => ext !== 'apng')) {
    await check('local ' + ext + ' label owns its decoded green image', `(()=>{
      const label=[...format_root.querySelectorAll('li a')].find(a=>a.textContent==='${ext}');
      const image=label.nextElementSibling;
      const context=document.createElement('canvas').getContext('2d');
      context.drawImage(image,0,0);
      const [red,green,blue,alpha]=context.getImageData(8,8,1,1).data;
      return image.matches('${image_selector}') && red<10 && green>185 && blue<10 && alpha===255;
    })()`);
  }
  await wait(`(() => {
    const image=format_root.querySelector('img[alt="Brand mark"]');
    if (image?.naturalWidth!==16) return false;
    const css=getComputedStyle(image), box=image.getBoundingClientRect();
    // The link reader scales its whole page; the HTML attributes use pre-zoom CSS pixels.
    const width=box.width/image.currentCSSZoom-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)-parseFloat(css.borderLeftWidth)-parseFloat(css.borderRightWidth);
    const height=box.height/image.currentCSSZoom-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom)-parseFloat(css.borderTopWidth)-parseFloat(css.borderBottomWidth);
    return Math.abs(width-64)<0.1 && Math.abs(height-64)<0.1;
  })()`);
  checks.push('a linked Markdown page preserves the authored 64 by 64 HTML image box beside an ordinary link to the same PNG');
  const apng = 'img[data-reading-image-path$=".apng"]';
  await evaluate(`format_root.querySelector('${apng}').scrollIntoView({block:'center'})`);
  await animated(apng,'relative APNG plays both frames','format_root');
  await evaluate('format_reader.dispose();format_reader.container.remove()');
  await check('disposing the format list releases all decoded images','urls.size===0');
  assert.equal(fs.readFileSync(document_path,'utf8'),markdown);
}
async function check_inline_links(execute, wait, check, animated) {
  const evaluate = code => execute('(async()=>{' + code + '})()');
  const workspace = path.join(root, 'linked');
  const note = path.join(workspace, 'notes', 'reader.md');
  const media = path.join(workspace, 'media', 'demo space.GIF');
  fs.mkdirSync(path.dirname(note), {recursive:true});
  fs.mkdirSync(path.dirname(media), {recursive:true});
  fs.writeFileSync(media, gif);
  fs.writeFileSync(path.join(workspace, 'bad.gif'), 'invalid');
  const markdown = [
    '- [Recording](../media/demo%20space.GIF)',
    '- [Outside](../../%E5%8A%A8%E5%9B%BE%20space.gif)',
    '- [Missing](absent.gif) and [Corrupt](../bad.gif)',
    '- [Web](https://example.invalid/test.gif) and [Page](guide.md)',
    '- [![Embedded](../media/demo%20space.GIF)](../media/demo%20space.GIF)',
  ].join('\n');
  fs.writeFileSync(note, markdown);
  await check('only supported local image paths qualify for inline rendering', `
    ['dir/a%2EGiF#frame','../a space.gif','名字.gif','Logo.PNG','d/p.JpEg','a.WEBP','art.svg#mark','a.avif','a.ico','a.BMP','a.APNG'].every(qa.local_image_link) &&
    ['', '#a.gif', 'https://host/a.gif', 'file:///x.gif', 'data:image/gif', '//host/a.gif',
     '%2F%2Fhost/a.gif', '/x.gif', 'C:/a.gif','notes.md','archive.zip','site.png?name=a.gif'].every(href=>!qa.local_image_link(href))`);
  await evaluate(`
    window.files.context_root=()=>${JSON.stringify(workspace)};
    window.lookup=qa.create_lookup_preview(files);
    document.querySelector('#mount').replaceChildren(lookup.container);
    window.match={id:'1',start:3,end:12,line:1,column:4,end_line:1,end_column:13,text:'Recording',preview:'Recording',preview_ranges:[]};
    window.file={file_path:${JSON.stringify(note)}, relative_path:'notes/reader.md',matches:[match]};
    await lookup.show(file,match);
    window.read_root=lookup.container.querySelector('.workspace-lookup-markdown').shadowRoot; void 0`);
  const linked = 'img[data-reading-linked-image]';
  await wait(`read_root.querySelectorAll('${linked}').length===1 && read_root.querySelector('${linked}').naturalWidth===32`);
  await check('lookup preserves match highlighting and original embedded GIF and skips unavailable targets',
    `read_root.querySelector('li a mark')?.textContent==='Recording' && read_root.querySelectorAll('img').length===2 &&
      read_root.querySelector('li a').nextElementSibling.matches('${linked}') && [...read_root.querySelectorAll('a')].some(a=>a.textContent==='Missing')`);
  await animated(linked,'search linked GIF in its list item','read_root');
  await evaluate('lookup.dispose();lookup.container.remove()');
  await check('disposing search releases inline and embedded GIF URLs','urls.size===0');
  await evaluate(`
    window.link_session=qa.create_link_preview(files);
    document.querySelector('#mount').replaceChildren(link_session.container);
    await link_session.show({source:file.file_path,href:'reader.md'});
    window.link_root=link_session.container.querySelector('.workspace-lookup-markdown').shadowRoot;
  `);
  await wait(`link_root.querySelector('${linked}')?.naturalWidth===32`);
  await animated(linked,'linked Markdown document GIF','link_root');
  await evaluate("link_root.querySelector('a[data-preview-href]').click()");
  await wait("link_session.container.querySelector('.workspace-preview-image img')?.naturalWidth===32");
  await check('link label opens its GIF in the same link preview',"link_session.container.dataset.state==='ready'");
  await evaluate('link_session.dispose();link_session.container.remove()');
  await check('link preview releases the Markdown and navigated GIF URLs','urls.size===0');
  await check_linked_image_formats(evaluate, wait, check, animated, workspace, note);

  const history = '[Recording](media/old.gif)';
  await evaluate(`
    window.history_gif=Buffer.from(${JSON.stringify(gif.toString('base64'))},'base64');
    window.other_gif=Buffer.concat([history_gif.subarray(0,-1),Buffer.from([33,254,1,88,0,59])]);
    window.version_reader=(bytes)=>async(href)=>{if(href!=='media/old.gif')throw Error(href);return new Blob([bytes],{type:'image/gif'});};
    window.visited_link='';
    window.revision=qa.create_git_revision_reader(${JSON.stringify(history)},'Revision',async href=>{visited_link=href;},version_reader(history_gif));
    document.querySelector('#mount').replaceChildren(revision.container);
    window.version_root=revision.container.querySelector('.git-revision-markdown').shadowRoot;void 0`);
  await wait(`version_root.querySelector('${linked}')?.naturalWidth===32`);
  await evaluate("version_root.querySelector('a').click()");
  await check('history link remains navigable and its image uses version bytes', "visited_link==='media/old.gif' && version_root.querySelector('a').textContent==='Recording'");
  await animated(linked,'history linked GIF in place','version_root');
  await evaluate(`
    revision.dispose();revision.container.remove();
    window.diff=qa.create_git_markdown_diff();document.querySelector('#mount').append(diff.container);
    await diff.render(${JSON.stringify(history)},${JSON.stringify(history)},[],['old','new'],{left:version_reader(history_gif),right:version_reader(other_gif)});void 0`);
  await check('Git comparison reads each side from its own version', `
    (async()=> (await Promise.all(['left','right'].map(async(side,index)=>{
      const image=diff.shadow.querySelector('[data-side="'+side+'"] ${linked}');
      const bytes=Buffer.from(await (await fetch(image.src)).arrayBuffer());
      return bytes.equals(index?other_gif:history_gif);
    }))).every(Boolean))()`);
  await evaluate('diff.dispose()');
  await check('disposing Git readers releases their original image bytes','urls.size===0');

  await evaluate(`
    window.split=qa.bind_workspace_split_markdown(files);
    window.pane=document.createElement('section');pane.className='typ-markdown-preview';
    pane.innerHTML='<ul><li><a data-href="../media/demo%20space.GIF">Split recording</a></li></ul>';
    document.querySelector('#mount').replaceChildren(pane);
    window.generation=new AbortController();
    pane.dispatchEvent(new CustomEvent('typora-code:markdown-pane-rendered',{bubbles:true,detail:{root:pane,file_path:file.file_path,signal:generation.signal}}));
    void 0`);
  await wait(`pane.querySelector('${linked}')?.naturalWidth===32`);
  await animated(linked,'inactive split linked GIF in place','pane');
  await evaluate('generation.abort()');
  await check('split release removes only the generated image and revokes its URL',
    `urls.size===0 && !pane.querySelector('img') && pane.querySelector('a').textContent==='Split recording'`);
  await evaluate(`
    window.split_fs=files.fs;
    window.resume_split_read=null;
    files.fs={promises:{...split_fs.promises,readFile:async(...args)=>{
      const bytes=await split_fs.promises.readFile(...args);
      await new Promise(resolve=>resume_split_read=resolve);return bytes;
    }}};
    generation=new AbortController();
    pane.dispatchEvent(new CustomEvent('typora-code:markdown-pane-rendered',{bubbles:true,detail:{root:pane,file_path:file.file_path,signal:generation.signal}}));
  `);
  await wait('!!resume_split_read');
  await evaluate(`
    generation.abort();files.fs=split_fs;
    pane.innerHTML='<a href="guide.md">Another page</a>';
    pane.dispatchEvent(new CustomEvent('typora-code:markdown-pane-rendered',{bubbles:true,detail:{root:pane,file_path:file.file_path}}));
    resume_split_read();await new Promise(resolve=>setTimeout(resolve,0));
  `);
  await check('late split read cannot restore the previous GIF or URL',
    `urls.size===0 && !pane.querySelector('img') && pane.textContent==='Another page'`);
  await evaluate('split.dispose()');
  assert.equal(fs.readFileSync(note, 'utf8'), markdown);
}
app.whenReady().then(async()=>{
  const filename=path.join(root,'动图 space.gif');fs.writeFileSync(filename,gif);
  fs.writeFileSync(path.join(root,'broken.gif'),'not an image');fs.writeFileSync(path.join(root,'note.md'),'# Unchanged\n');
  fs.writeFileSync(path.join(root,'static.png'),Buffer.from(require('../fixtures/animated_image.json').png_base64,'base64'));
  server=http.createServer((request,response)=>{response.setHeader('Content-Type','image/gif');response.end(gif);});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const remote='http://127.0.0.1:'+server.address().port+'/animation.gif';
  const html=path.join(root,'index.html');fs.writeFileSync(html,'<style>body{margin:0;background:white}#write{position:absolute;left:0;top:0;width:250px;height:400px}#write img{width:128px;height:128px}#mount{position:absolute;left:260px;top:0;width:400px;height:450px}#second{position:absolute;left:670px;top:0;width:300px;height:450px}</style><article id="write"><img id="local"><img id="remote"></article><section id="mount"></section><section id="second"></section>');
  win=new BrowserWindow({show:false,width:1000,height:700,webPreferences:{nodeIntegration:true,contextIsolation:false,backgroundThrottling:false,offscreen:true}});await win.loadFile(html);
  const evaluate=async code=>{try{return await win.webContents.executeJavaScript(code,true);}catch(error){throw new Error(code,{cause:error});}};
  const bundle=await build({plugins:editor_plugins(),stdin:{contents:'export {create_link_preview} from "./src/workspace_link_preview";export {bind_reading_images} from "./src/reading_image_viewer";export {local_image_link} from "./src/reading_image_mime";export {create_lookup_preview} from "./src/workspace_lookup_preview";export {create_git_revision_reader} from "./src/git_revision_reader";export {create_git_markdown_diff} from "./src/git_markdown_diff";export {bind_workspace_split_markdown} from "./src/workspace_split_markdown";export {bind_workspace_link_selection} from "./src/workspace_link_selection";',resolveDir:path.join(__dirname,'..')},bundle:true,write:false,format:'iife',globalName:'qa',loader:{'.css':'text'}});await evaluate(bundle.outputFiles[0].text+';void 0;');
  await evaluate(`window.reqnode=require;window.urls=new Set();const create=URL.createObjectURL.bind(URL),revoke=URL.revokeObjectURL.bind(URL);URL.createObjectURL=value=>{const url=create(value);urls.add(url);return url};URL.revokeObjectURL=url=>{urls.delete(url);revoke(url)};window.files={fs:require('fs'),path_api:require('path'),copy(){},open_file:async()=>{},current_file:()=>${JSON.stringify(path.join(root,'note.md'))}};window.preview=qa.create_link_preview(files);document.querySelector('#mount').append(preview.container);window.show=name=>preview.show({source:files.current_file(),href:name});local.src=${JSON.stringify(require('node:url').pathToFileURL(filename).href)};remote.src=${JSON.stringify(remote)};window.binding=qa.bind_reading_images(document.body,'#write img');void 0;`);
  const wait=async(code)=>{for(let i=0;i<100;i++){if(await evaluate(code))return;await pause(30);}throw Error('Timeout: '+code);};
  const check=async(label,code)=>{assert(await evaluate(code),label);checks.push(label);};
  const animated=async(selector,label,scope='document')=>{
    const rect=await evaluate(`(()=>{const r=${scope}.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:Math.ceil(r.left),y:Math.ceil(r.top),width:Math.max(1,Math.floor(r.width)-1),height:Math.max(1,Math.floor(r.height)-1)}})()`);
    const colors=[];
    for(let i=0;i<12;i++){await pause(75);const shot=await win.webContents.capturePage(rect),pixels=shot.toBitmap();let red=0,blue=0;for(let j=0;j<pixels.length;j+=4){const [b,g,r]=pixels.subarray(j,j+3);if(r>220&&b<30&&g<30)red++;if(b>220&&r<30&&g<30)blue++;}colors.push({red,blue});if(i===0||i===5)fs.writeFileSync(path.join(root,label.replaceAll(' ','_')+'_'+i+'.png'),shot.toPNG());}
    frames[label]=colors;assert(colors.some(({red,blue})=>red>50&&blue===0)&&colors.some(({red,blue})=>blue>50&&red===0),label+': visible red and blue frames');checks.push(label);
  };
  await wait('local.complete&&local.naturalWidth===32&&remote.complete&&remote.naturalWidth===32');
  await animated('#local','document local GIF');await animated('#remote','document HTTP GIF');
  await evaluate(`local.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,button:0}))`);await wait('!!document.querySelector(".reading-media-content img")?.naturalWidth');
  await animated('.reading-media-content img','document full-screen GIF');await evaluate(`document.querySelector('.reading-media-viewer [data-action="close"]').click()`);
  await evaluate(`show(${JSON.stringify(path.basename(filename))})`);
  await check('local link uses image preview',`preview.container.dataset.state==='ready'&&!!preview.container.querySelector(':scope > .workspace-link-preview:not([style*="display: none"])').querySelector('.workspace-preview-image img')`);
  await animated('#mount .workspace-preview-image img','linked GIF');
  await evaluate(`window.selection_binding=qa.bind_workspace_link_selection({WorkspaceView:class{},app:{viewManager:{registerView:()=>()=>{}},workspace:{eachLeaves:()=>{}}}},files,()=>true,()=>{},{root:preview.container,outside:()=>preview.clear()});preview.container.focus();void 0`);
  await check('image does not offer text search or text scale',`preview.container.querySelector(':scope > .workspace-link-preview:not([style*="display: none"])').querySelector('[data-preview-find-open]').disabled&&preview.container.querySelector(':scope > .workspace-link-preview:not([style*="display: none"])').querySelector('.workspace-preview-scale-controls').hidden`);
  await evaluate(`preview.container.querySelector(':scope > .workspace-link-preview:not([style*="display: none"])').querySelector('.workspace-preview-image img').dispatchEvent(new MouseEvent('dblclick',{bubbles:true,button:0}))`);await wait('!!document.querySelector(".reading-media-content img")?.naturalWidth');
  await animated('.reading-media-content img','linked full-screen GIF');
  await check('full-screen focus retains its source preview',`!!preview.container.querySelector(':scope > .workspace-link-preview:not([style*="display: none"])').querySelector('.workspace-preview-image img')&&document.activeElement.closest('.reading-media-viewer')!==null`);
  await evaluate(`document.querySelector('[data-action="zoom-in"]').click()`);await animated('.reading-media-content img','zoomed GIF');
  await evaluate(`document.querySelector('.reading-media-viewer [data-action="close"]').click()`);
  await evaluate('selection_binding.dispose()');
  await evaluate(`window.second=qa.create_link_preview(files);document.querySelector('#second').append(second.container);second.show({source:files.current_file(),href:${JSON.stringify(path.basename(filename))}})`);
  await animated('#second .workspace-preview-image img','second preview GIF');
  await evaluate(`preview.clear()`);await check('closing one preview retains bounded cached image URLs','urls.size===2');await animated('#second .workspace-preview-image img','other preview survives close');await evaluate('second.dispose();preview.reset()');
  await evaluate(`show('broken.gif')`);await check('corrupt image reports failure and releases URL',`preview.container.dataset.state==='error'&&urls.size===0`);
  await evaluate(`show('missing.gif')`);await check('missing image reports failure',`preview.container.dataset.state==='error'`);
  await evaluate(`show('static.png')`);await check('static PNG retains image display',`preview.container.dataset.state==='ready'&&preview.container.querySelector(':scope > .workspace-link-preview:not([style*="display: none"])').querySelector('.workspace-preview-image img').naturalWidth===32`);await evaluate('preview.clear()');
  await evaluate(`preview.reset();window.original_read=files.fs.promises.readFile;window.release_read=null;files.fs={...files.fs,promises:{...files.fs.promises,readFile:async(...args)=>{const bytes=await original_read(...args);await new Promise(resolve=>release_read=resolve);return bytes}}};window.pending=show(${JSON.stringify(path.basename(filename))});void 0`);await wait('!!release_read');await evaluate('preview.clear();release_read();pending');
  await check('late image read cannot recreate a cleared preview',`urls.size===0&&!preview.container.querySelector('.workspace-preview-image')`);await evaluate('files.fs=require("fs");void 0');
  for(let i=0;i<20;i++){await evaluate(`show(${JSON.stringify(path.basename(filename))})`);await check('open cycle '+i,`preview.container.dataset.state==='ready'&&urls.size===1`);await evaluate('preview.clear()');}
  await evaluate(`show(${JSON.stringify(remote)})`);await wait(`preview.container.querySelector(':scope > .workspace-link-preview:not([style*="display: none"])').querySelector('iframe')?.dataset.loadState==='loaded'`);await animated('#mount iframe','HTTP linked image');
  await evaluate('preview.dispose();binding.dispose()');await check('all image URLs released','urls.size===0');
  await check_inline_links(evaluate,wait,check,animated);
  assert.deepEqual(fs.readFileSync(filename),gif);assert.equal(fs.readFileSync(path.join(root,'note.md'),'utf8'),'# Unchanged\n');checks.push('source bytes unchanged');
  fs.writeFileSync(path.join(root,'checks.json'),JSON.stringify({status:'PASS',checks,frames},null,2));console.log(JSON.stringify({status:'PASS',checks:checks.length,evidence:root}));
}).catch(error=>{fs.writeFileSync(path.join(root,'failure.json'),JSON.stringify({error:String(error.stack),checks,frames},null,2));console.error(error);process.exitCode=1;}).finally(()=>{server?.close();win?.destroy();app.exit(process.exitCode||0);});
