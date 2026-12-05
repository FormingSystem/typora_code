// Render original GIF frames in the unmodified host; sample actual native screenshots.
(async()=>{
 const fs=reqnode('fs'),path=reqnode('path'),http=reqnode('http'),base=__CASE_ROOT__,checks=[],frames={};
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));let server;const sockets=new Set();
 const wait=async(fn,label,attempts=200)=>{for(let i=0;i<attempts;i++){if(fn())return;await pause(50);}throw Error(label);};
 const assert=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
 try{
  const gif=Buffer.from(JSON.parse(fs.readFileSync(path.join(base,'animated_image.json'),'utf8')).base64,'base64');
  const root=path.join(base,'workspace'),target=path.join(root,'动图 space.gif'),source=path.join(root,'animation.md');fs.writeFileSync(target,gif);
  server=http.createServer((request,response)=>{response.setHeader('Content-Type','image/gif');response.end(gif);});server.on('connection',socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket));});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const remote='http://127.0.0.1:'+server.address().port+'/animation.gif';
  const text='# Animation\n\n![Local](动图%20space.gif)\n\n![Remote]('+remote+')\n\n[Local link](动图%20space.gif)\n\n[Web link]('+remote+')\n';fs.writeFileSync(source,text);
  const core=window[Symbol.for('typora-code:workspace')],files=core.app[Symbol.for('linux-note.workspace-files@v1')].host;
  await wait(()=>fs.existsSync(path.join(base,'window_bounds_ready.json')),'window prepared');await files.open_file(source);await wait(()=>document.querySelectorAll('#write img').length===2&&[...document.querySelectorAll('#write img')].every(image=>image.complete&&image.naturalWidth===32),'native document GIFs');await pause(400);
  const screenshot=async stage=>{
   fs.writeFileSync(path.join(base,'capture_request.json'),JSON.stringify({stage}));await wait(()=>{try{return JSON.parse(fs.readFileSync(path.join(base,'capture_done.json'),'utf8').replace(/^\uFEFF/,'' )).stage===stage;}catch{return false;}},'capture '+stage,600);
   const name=fs.readdirSync(base).find(name=>name.startsWith('stage_'+stage+'_')&&name.endsWith('.png'));if(!name)throw Error('Missing screenshot '+stage);
   const image=reqnode('electron').nativeImage.createFromPath(path.join(base,name));
   return {size:image.getSize(),bitmap:image.toBitmap()};
  };
  const capture=async(stage,element)=>{
   const rect=element.getBoundingClientRect(),x=(rect.left+rect.width/2)/innerWidth,y=(rect.top+rect.height/2)/innerHeight;
   const {size,bitmap}=await screenshot(stage),offset=(Math.floor(y*size.height)*size.width+Math.floor(x*size.width))*4;
   return [...bitmap.subarray(offset,offset+3)];
  };
  function solid_frame(row,shot){
   const box=row.getBoundingClientRect(),{size,bitmap}=shot;
   const scale_x=size.width/innerWidth,scale_y=size.height/innerHeight;
   const x1=Math.max(0,Math.ceil(box.left*scale_x)),x2=Math.min(size.width,Math.floor(box.right*scale_x));
   const y1=Math.max(0,Math.ceil(box.top*scale_y)),y2=Math.min(size.height,Math.floor(box.bottom*scale_y));
   const color=(x,y)=>{const i=(y*size.width+x)*4,b=bitmap[i],g=bitmap[i+1],r=bitmap[i+2];return g<30&&r>220&&b<30?'red':g<30&&b>220&&r<30?'blue':'';};
   // A uniform square excludes isolated colored letter strokes in a normal link.
   for(let y=y1;y+8<y2;y+=3)for(let x=x1;x+8<x2;x+=3){
    const value=color(x,y);
    if(value&&[0,4,8].every(dy=>[0,4,8].every(dx=>color(x+dx,y+dy)===value)))return {value,x,y};
   }
   return null;
  }
  const animated=async(label,element)=>{
   const colors=[];frames[label]=colors;
   for(let i=0;i<12;i++){await pause(85);colors.push(await capture(label+'_'+i,element));if(colors.some(([b,g,r])=>r>220&&b<30&&g<30)&&colors.some(([b,g,r])=>b>220&&r<30&&g<30))break;}
   assert(colors.some(([b,g,r])=>r>220&&b<30&&g<30)&&colors.some(([b,g,r])=>b>220&&r<30&&g<30),label+' renders both original frames');
  };
  const media=path.join(root,'media'),list_file=path.join(root,'gif_list.md'),neighbor_file=path.join(root,'other.md');
  fs.mkdirSync(media);fs.writeFileSync(path.join(media,'demo.gif'),gif);
  fs.writeFileSync(path.join(media,'static.png'),Buffer.from(JSON.parse(fs.readFileSync(path.join(base,'animated_image.json'),'utf8')).png_base64,'base64'));
  const list_text='# Media list\n\n- [Demo](media/demo.gif)\n- [Other](other.md)\n\n![Static](media/static.png)\n\nEdit marker.\n';
  const other_text='# Other\n\n- [Note](gif_list.md)\n';
  fs.writeFileSync(list_file,list_text);fs.writeFileSync(neighbor_file,other_text);await files.open_file(list_file);
  const link_named=name=>[...document.querySelectorAll('#write li a')].find(node=>node.textContent.trim()===name);
  await wait(()=>link_named('Demo')&&link_named('Other')&&document.querySelector('#write img')?.complete,'list links and original embedded image');
  const demo=link_named('Demo'),neighbor=link_named('Other');
  assert(demo.getAttribute('href')==='media/demo.gif'&&neighbor.getAttribute('href')==='other.md','both original list links retain their destinations');
  const demo_row=demo.closest('li'),other_row=neighbor.closest('li'),samples=[];frames.inline_list=samples;
  demo_row.scrollIntoView({block:'center'});await pause(400);
  for(let index=0;index<12;index++){
   const shot=await screenshot('inline_list_'+index),sample=solid_frame(demo_row,shot);
   samples.push({frame:sample,adjacent:solid_frame(other_row,shot)});
   if(samples.some(s=>s.frame?.value==='red')&&samples.some(s=>s.frame?.value==='blue'))break;
   await pause(85);
  }
  assert(samples.some(s=>s.frame?.value==='red')&&samples.some(s=>s.frame?.value==='blue'),'ordinary relative link shows both original GIF frames in its list item without interaction');
  assert(samples.every(s=>!s.adjacent)&&!other_row.querySelector('img'),'neighbor stays an ordinary link');
  assert(document.querySelectorAll('#write .md-image img').length===1&&document.querySelector('#write .md-image img').naturalWidth>0,'original embedded image remains intact');
  assert(!File.changeCounter.isDocumentEdited()&&fs.readFileSync(list_file,'utf8')===list_text,'inline playback preserves clean Markdown on disk');
  const original_markdown=File.editor.getMarkdown();
  const paragraph=[...document.querySelectorAll('#write p')].find(node=>node.textContent.trim()==='Edit marker.');
  const range=document.createRange();range.selectNodeContents(paragraph);getSelection().removeAllRanges();getSelection().addRange(range);
  document.execCommand('insertText',false,'Edited marker.');
  const expected=original_markdown.replace('Edit marker.','Edited marker.');
  await wait(()=>File.changeCounter.isDocumentEdited()&&File.editor.getMarkdown()===expected,'only the native paragraph edit changes the document');
  await files.save_active();await wait(()=>fs.readFileSync(list_file,'utf8')===list_text.replace('Edit marker.','Edited marker.'),'saved Markdown contains only the paragraph edit');
  await files.open_file(neighbor_file);await wait(()=>link_named('Note'),'next document opens');
  const next_shot=await screenshot('inline_next_document');
  assert(!solid_frame(link_named('Note').closest('li'),next_shot)&&!File.changeCounter.isDocumentEdited()&&fs.readFileSync(neighbor_file,'utf8')===other_text,'switch leaves the next document clean without a stale GIF');
  assert(fs.readFileSync(path.join(media,'demo.gif')).equals(gif),'original GIF bytes survive edit, save and switch');
  await files.open_file(source);await wait(()=>document.querySelectorAll('#write img').length===2&&[...document.querySelectorAll('#write img')].every(image=>image.complete&&image.naturalWidth===32),'restore original document GIFs');
  await animated('document_local',document.querySelectorAll('#write img')[0]);await animated('document_http',document.querySelectorAll('#write img')[1]);
  document.querySelector('#write img').dispatchEvent(new MouseEvent('dblclick',{bubbles:true,button:0}));await wait(()=>document.querySelector('.reading-media-content img')?.naturalWidth===32,'full-screen ready');await animated('document_fullscreen',document.querySelector('.reading-media-content img'));document.querySelector('.reading-media-viewer [data-action="close"]').click();
  const pick=index=>{const link=[...document.querySelectorAll('#write a[href]')].filter(link=>!link.querySelector('img'))[index];link.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true,button:0}));const range=document.createRange();range.selectNodeContents(link);getSelection().removeAllRanges();getSelection().addRange(range);document.dispatchEvent(new Event('selectionchange'));};
  const visible_panel=()=>[...document.querySelectorAll('.workspace-link-dock .workspace-link-preview')].find(surface=>surface.getClientRects().length);
  pick(0);await wait(()=>['ready','error'].includes(visible_panel()?.dataset.state),'local preview settles');
  const panel=visible_panel();assert(!!panel.querySelector('.workspace-preview-image img'),'local image link enters image preview: '+panel.textContent);await animated('linked_local',panel.querySelector('.workspace-preview-image img'));
  assert(panel.querySelector('[data-preview-find-open]').disabled,'image search is disabled');panel.querySelector('.workspace-preview-image img').dispatchEvent(new MouseEvent('dblclick',{bubbles:true,button:0}));await wait(()=>document.querySelector('.reading-media-content img')?.naturalWidth===32,'linked full-screen');await animated('linked_fullscreen',document.querySelector('.reading-media-content img'));document.querySelector('.reading-media-viewer [data-action="zoom-in"]').click();await animated('linked_zoom',document.querySelector('.reading-media-content img'));document.querySelector('.reading-media-viewer [data-action="close"]').click();
  pick(1);await wait(()=>visible_panel()?.querySelector('webview')?.dataset.loadState==='loaded','HTTP image guest');const web_panel=visible_panel();await animated('linked_http',web_panel.querySelector('webview'));
  web_panel.querySelector('[aria-label="关闭链接预览"]').click();assert(!File.changeCounter.isDocumentEdited()&&fs.readFileSync(source,'utf8')===text&&fs.readFileSync(target).equals(gif),'document and GIF bytes unchanged');
  const workspace=core.app.workspace;
  const markdown_leaves=()=>{const leaves=[];workspace.eachLeaves(leaf=>{if(leaf.viewType==='core.markdown')leaves.push(leaf);});return leaves;};
  const inline_url=()=>{const link=link_named('Demo');return link&&getComputedStyle(link,'::after').backgroundImage.match(/url\("(blob:[^"]+)"\)/)?.[1];};
  await files.open_file(list_file);
  for(const leaf of markdown_leaves().filter(leaf=>leaf.state.path!==list_file))await files.close_leaf(leaf);
  await wait(()=>markdown_leaves().length===1 && File.bundle.filePath===list_file && inline_url(),'single native Markdown owner');
  const last=markdown_leaves()[0],sibling_path=path.join(root,'sibling.txt'),before_split=inline_url();
  fs.writeFileSync(sibling_path,'Source split\n');await files.open_file(sibling_path,{source:true},'right');
  const sibling=workspace.activeLeaf;
  await wait(()=>sibling.parent!==last.parent && files.editor_state(sibling).file_path===sibling_path && inline_url()===before_split,'GIF still visible across split focus');
  assert(last.view.isEditor()&&link_named('Demo').getBoundingClientRect().width>0,'focusing the source split preserves the native Markdown GIF and its URL');
  await files.close_leaf(sibling);
  await wait(()=>File.bundle.filePath===list_file && inline_url(),'native owner after closing the source split');
  const closed_url=inline_url(),revoked=[],revoke=URL.revokeObjectURL;
  URL.revokeObjectURL=function(url){revoked.push(url);return revoke.call(this,url);};
  try {
   assert(await files.close_leaf(last),'close the last native Markdown tab');
   await wait(()=>!markdown_leaves().length && !inline_url() && revoked.includes(closed_url),'last native tab releases its inline GIF');
   assert(revoked.includes(closed_url),'closed Markdown releases the URL (host retains path: '+(File.bundle.filePath===list_file)+')');
  } finally {URL.revokeObjectURL=revoke;}
  await files.open_file(list_file);
  await wait(()=>inline_url() && inline_url()!==closed_url,'same document reopens with a new resource');
  assert(markdown_leaves().some(leaf=>leaf.state.path===list_file&&leaf.view.isEditor())&&fs.readFileSync(list_file,'utf8')===list_text.replace('Edit marker.','Edited marker.'),'reopening the same Markdown path recreates the GIF and preserves the saved edit');
  async function check_linked_brand_images() {
    const png_href='media/brand.png', svg_href='media/vector.svg';
    const brand_file=path.join(root,'brand.md');
    const canvas=document.createElement('canvas');
    canvas.width=2048;
    canvas.height=2048;
    const context=canvas.getContext('2d');
    context.fillStyle='#168489';
    context.fillRect(0,0,canvas.width,canvas.height);
    const png=Buffer.from(canvas.toDataURL('image/png').split(',')[1],'base64');
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="160" height="80"><rect width="160" height="80" fill="#b42f85"/></svg>';
    fs.writeFileSync(path.join(root,png_href),png);
    fs.writeFileSync(path.join(root,svg_href),svg);
    const html='<img src="'+png_href+'" alt="Brand mark" width="64" height="64">';
    const markdown='# Brand mark\n\n'+html+'\n\n[Download PNG]('+png_href+') · [Download vector]('+svg_href+')\n\nBrand note.\n';
    fs.writeFileSync(brand_file,markdown);
    await files.open_file(brand_file);
    const mark=()=>document.querySelector('#write img[alt="Brand mark"]');
    await wait(()=>mark()?.naturalWidth===2048,'authored 2048px PNG loads');
    const image=mark();
    image.scrollIntoView({block:'center'});
    await pause(250);

    function painted_bounds(shot,area,rgb) {
      const sx=shot.size.width/innerWidth,sy=shot.size.height/innerHeight;
      const left=Math.max(0,Math.floor(area.left*sx)),right=Math.min(shot.size.width,Math.ceil(area.right*sx));
      const top=Math.max(0,Math.floor(area.top*sy)),bottom=Math.min(shot.size.height,Math.ceil(area.bottom*sy));
      let x1=right,y1=bottom,x2=-1,y2=-1,pixels=0;
      for(let y=top;y<bottom;y++) {
        for(let x=left;x<right;x++) {
          const offset=(y*shot.size.width+x)*4;
          if(!rgb.every((v,i)=>Math.abs(shot.bitmap[offset+2-i]-v)<=3))continue;
          x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);pixels++;
        }
      }
      return {pixels,css_width:pixels?(x2-x1+1)/sx:0,css_height:pixels?(y2-y1+1)/sy:0};
    }

    const rect=image.getBoundingClientRect(),style=getComputedStyle(image);
    const content_dimension=(length,edges)=>edges.reduce((value,edge)=>value-(parseFloat(style.getPropertyValue(edge))||0),length);
    const width=content_dimension(rect.width,['padding-left','padding-right','border-left-width','border-right-width']);
    const height=content_dimension(rect.height,['padding-top','padding-bottom','border-top-width','border-bottom-width']);
    const area={left:rect.left-15,right:rect.right+15,top:rect.top-15,bottom:rect.bottom+15};
    const paint=painted_bounds(await screenshot('authored_brand'),area,[22,132,137]);
    frames.brand={content_box:[width,height],paint,linked:[]};
    assert(image.getAttribute('width')==='64'&&image.getAttribute('height')==='64','authored width and height remain on the native image');
    assert(Math.abs(width-64)<2&&Math.abs(height-64)<2,'the native image content box honors the authored 64 by 64 size');
    assert(Math.abs(paint.css_width-64)<2&&Math.abs(paint.css_height-64)<2,'the painted PNG occupies 64 by 64 CSS pixels inside its decoration');

    for(const [href,color,stage] of [[png_href,[22,132,137],'linked_png'],[svg_href,[180,47,133],'linked_svg']]) {
      const anchor=document.querySelector('#write a[href="'+href+'"]');
      anchor.scrollIntoView({block:'start'});
      await wait(()=>getComputedStyle(anchor,'::after').backgroundImage.includes('blob:'),stage+' is decoded in place');
      anchor.scrollIntoView({block:'start'});
      await pause(200);
      const label=document.createRange();
      label.selectNodeContents(anchor.firstChild);
      const row=anchor.closest('p').getBoundingClientRect(), text=label.getBoundingClientRect();
      const body={left:row.left+22,right:row.left+62,top:text.bottom+18,bottom:text.bottom+46};
      const painted=painted_bounds(await screenshot(stage),body,color);
      frames.brand.linked.push({href,painted});
      assert(painted.css_width>=30&&painted.css_height>=16,stage+' paints the original color immediately beneath its link');
    }
    assert(!File.changeCounter.isDocumentEdited()&&fs.readFileSync(brand_file,'utf8')===markdown,'linked previews leave the source clean');
    const note=[...document.querySelectorAll('#write p')].find(p=>p.textContent==='Brand note.');
    const range=document.createRange();
    range.selectNodeContents(note);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    document.execCommand('insertText',false,'Saved brand note.');
    await wait(()=>File.changeCounter.isDocumentEdited(),'native brand edit marks the document dirty');
    await files.save_active();
    const saved=markdown.replace('Brand note.','Saved brand note.');
    await wait(()=>fs.readFileSync(brand_file,'utf8')===saved,'save preserves the author tag and both original links');
    assert(fs.readFileSync(path.join(root,png_href)).equals(png)&&fs.readFileSync(path.join(root,svg_href),'utf8')===svg,'saving retains each linked file byte for byte');
  }

  await check_linked_brand_images();
  fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'PASS',checks,frames,scope:'Original Typora, native PrintWindow screenshots; DOM gestures, not physical OS pointer input'},null,2));
 }catch(error){fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'ERROR',error:String(error.stack),checks,frames,links:[...document.querySelectorAll('#write a[href]')].map(link=>link.outerHTML),preview:document.querySelector('.workspace-link-dock')?.outerHTML,selection:getSelection().toString()},null,2));}
 finally{for(const socket of sockets)socket.destroy();server?.close();}
})();
