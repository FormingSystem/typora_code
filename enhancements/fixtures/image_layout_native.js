// R031.2: original-host image sizing and global presentation settings.
(async()=>{
 const fs=reqnode('fs'),path=reqnode('path'),base=__CASE_ROOT__,checks=[],samples=[];
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const wait=async(test,label)=>{for(let i=0;i<400;i++){if(await test())return;await pause(25);}throw Error(label);};
 const assert=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
 try{
  await wait(()=>fs.existsSync(path.join(base,'window_bounds_ready.json')),'window ready');
  const core=window[Symbol.for('typora-code:workspace')],files=core.app[Symbol.for('linux-note.workspace-files@v1')].host;
  core.app.settings.set_and_save('reading_images',{frame_width:'content',padding_x:0,padding_y:0});
  reqnode(path.join(_options.userDataPath,'typora_code/assets/update/workspace_update_service.cjs')).check_update=async()=>undefined;
  for(const [name,width,height]of [['small',64,40],['large',4800,1800]]){
   const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const context=canvas.getContext('2d');context.fillStyle='#369';context.fillRect(0,0,width,height);
   fs.writeFileSync(path.join(base,'workspace',name+'.png'),Buffer.from(canvas.toDataURL('image/png').split(',')[1],'base64'));
  }
  const source='# Image layout\n\n![Small](small.png)\n\n![Large](large.png)\n\n<img src="small.png" style="width:100%" />\n\nTail text.\n';
  const file=path.join(base,'workspace/images.md');fs.writeFileSync(file,source,'utf8');await files.open_file(file);
  await wait(()=>document.querySelectorAll('#write img').length===3&&[...document.querySelectorAll('#write img')].every(image=>image.complete&&image.naturalWidth),'loaded images');
  const snapshot=()=>[...document.querySelectorAll('#write img')].map(image=>({outer:image.outerHTML,parent:image.parentElement.outerHTML,natural:[image.naturalWidth,image.naturalHeight],rect:image.getBoundingClientRect().toJSON(),width:getComputedStyle(image).width,display:getComputedStyle(image).display,margin:getComputedStyle(image).margin,zoom:getComputedStyle(image).zoom,rules:[...document.styleSheets].flatMap(sheet=>{try{return [...sheet.cssRules].filter(rule=>rule.selectorText&&image.matches(rule.selectorText)).map(rule=>rule.cssText);}catch{return [];}})}));
  for(const theme of ['vscode_default_light.css','vscode_default_dark.css']){ClientCommand.setTheme(theme,theme);await pause(400);samples.push({theme,images:snapshot()});}
  const images=()=>[...document.querySelectorAll('#write img')];
  const border_width=image=>{const style=getComputedStyle(image);return parseFloat(style.borderLeftWidth)+parseFloat(style.borderRightWidth);};
  const pixel_width=image=>(image.getBoundingClientRect().width-border_width(image))*devicePixelRatio;
  assert(Math.abs(pixel_width(images()[0])-64)<2,'small bitmap stays pixel-for-pixel');
  assert(images()[2].getBoundingClientRect().width<80,'authored full width follows natural default');
  assert(images()[1].getBoundingClientRect().width<1800,'large image fits editor');
  const choose=async(scope,label)=>{
   const image=images()[0];image.scrollIntoView({block:'center'});await pause(80);
   File.editor.contextMenu.show(new MouseEvent('contextmenu',{clientX:200,clientY:300}),image);
   const item=document.querySelector('[data-key="typora-code-image-alignment"]');assert(item&&!item.classList.contains('hide'),'native image layout entry');item.querySelector('a').click();
   const find=(level,text)=>[...document.querySelectorAll('[data-menu-level="'+level+'"] button')].find(node=>node.textContent.trim()===text);
   assert(!!find(0,scope),'scope exists: '+scope);find(0,scope).click();assert(!!find(1,label),'choice exists: '+label);find(1,label).click();await pause(180);
  };
  await choose('全局图片对齐','靠右');
  assert(core.app.settings.get('reading_images').alignment==='right','global alignment persists');
  assert(!images()[0].style.margin,'global alignment does not add document style');
  await files.save_active();assert(fs.readFileSync(file,'utf8')===source,'global preferences do not modify source');
  const slider=document.querySelector('.reading-image-scale input');
  const disclosure=slider.closest('.reading-media-entry'),panel=disclosure.querySelector('.reading-image-panel'),more=disclosure.querySelector('.reading-image-more');
  assert(panel.hidden&&Math.abs(disclosure.getBoundingClientRect().width-56)<1,'native default compact collapsed image controls '+JSON.stringify({hidden:panel.hidden,width:disclosure.getBoundingClientRect().width}));
  more.click();await pause(80);assert(!panel.hidden&&panel.getBoundingClientRect().width<=340,'native More reveals bounded image panel');
  assert(slider.type==='number'&&!document.querySelector('.reading-image-scale input[type=range]'),'numeric image scale replaces slider');
  let native_input_id=0,trusted_numeric_inputs=0;
  slider.addEventListener('input',event=>{if(event.isTrusted)trusted_numeric_inputs++;});
  const send_numeric=async(kind,value)=>{const id=++native_input_id;fs.writeFileSync(path.join(base,'native_input_request.json'),JSON.stringify({id,kind,width:innerWidth,height:innerHeight,x:100,y:200,...value}));await wait(()=>{try{const receipt=JSON.parse(fs.readFileSync(path.join(base,'native_input_result.json'),'utf8').replace(/^\uFEFF/,''));return receipt.id===id&&receipt.delivered}catch{return false}},'numeric input delivered');await pause(80);};
  document.querySelector('[data-image-align-scope=global][data-image-align=center]').click();
  images()[0].scrollIntoView({block:'center'});await pause(100);if(panel.hidden)more.click();await pause(80);slider.focus();slider.select();const numeric_anchor=slider.getBoundingClientRect();await send_numeric('text',{text:'125'});await send_numeric('key',{key:13});
  assert(Math.abs(slider.getBoundingClientRect().left-numeric_anchor.left)<1&&Math.abs(slider.getBoundingClientRect().top-numeric_anchor.top)<1,'native focused numeric input retains toolbar position');
  assert(trusted_numeric_inputs>0&&core.app.settings.get('reading_images').scale===125,'trusted numeric typing and Enter commit');
  fs.writeFileSync(path.join(base,'capture_request.json'),JSON.stringify({stage:'numeric_scale'}));await wait(()=>{try{return JSON.parse(fs.readFileSync(path.join(base,'capture_done.json'),'utf8').replace(/^\uFEFF/,'')).stage==='numeric_scale'}catch{return false}},'numeric controls captured');
  slider.value='150';slider.dispatchEvent(new Event('input',{bubbles:true}));await pause(80);
  assert(core.app.settings.get('reading_images').scale!==150,'slider preview is not persisted');
  assert(Math.abs(pixel_width(images()[0])-96)<2,'slider changes rendered bitmap size');
  slider.dispatchEvent(new Event('change',{bubbles:true}));assert(core.app.settings.get('reading_images').scale===150,'slider commits');
  slider.value='200';slider.dispatchEvent(new Event('input'));slider.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));slider.dispatchEvent(new KeyboardEvent('keyup',{key:'Escape',bubbles:true}));await pause(80);
  assert(Math.abs(pixel_width(images()[0])-96)<2,'Escape rolls back uncommitted slider');
  slider.value='50';slider.dispatchEvent(new Event('input'));slider.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await pause(150);
  const large_image=images()[1],block=large_image.closest('p'),block_style=getComputedStyle(block);
  const half=large_image.getBoundingClientRect().width,available=block.clientWidth-parseFloat(block_style.paddingLeft)-parseFloat(block_style.paddingRight);
  assert(Math.abs(half-available/2)<2,'large image uses half of live editor width');samples.push({stage:'numeric50',images:snapshot(),settings:core.app.settings.get('reading_images')});
  slider.value='100';slider.dispatchEvent(new Event('input'));slider.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await pause(150);
  samples.push({stage:'numeric100',images:snapshot(),settings:core.app.settings.get('reading_images')});
  const fitted=images()[1].getBoundingClientRect().width;
  slider.value='150';slider.dispatchEvent(new Event('input'));slider.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));await pause(150);
  assert(Math.abs(images()[1].getBoundingClientRect().width-fitted)<2,'large image enlargement remains capped');
  document.querySelector('[data-image-scale-action=decrease]').click();assert(core.app.settings.get('reading_images').scale===145,'decrease button steps five');
  document.querySelector('[data-image-scale-action=increase]').click();assert(core.app.settings.get('reading_images').scale===150,'increase button steps five');
  const image_toolbar=()=>[...document.querySelectorAll('.reading-image-open')].find(button=>button.title.includes('Small')).closest('.reading-media-entry');
  const large_toolbar=()=>[...document.querySelectorAll('.reading-image-open')].find(button=>button.title.includes('Large')).closest('.reading-media-entry');
  const big_field=large_toolbar().querySelector('input'),big_plus=large_toolbar().querySelector('[data-image-scale-action=increase]');
  assert(big_field.value==='100'&&big_field.max==='100'&&big_plus.disabled,'native large image percentage and plus stop at fitted width');
  large_toolbar().querySelector('.reading-image-more').click();await pause(80);big_field.focus();big_field.blur();assert(core.app.settings.get('reading_images').scale===150,'native focusing capped field preserves shared scale');
  big_field.value='200';big_field.dispatchEvent(new Event('input'));big_field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));await pause(100);
  assert(big_field.value==='100'&&core.app.settings.get('reading_images').scale===100,'native excessive numeric input clamps to fitted width');
  for(const theme of ['vscode_default_light.css','vscode_default_dark.css']){ClientCommand.setTheme(theme,theme);await pause(400);images()[0].scrollIntoView({block:'center'});await pause(100);if(image_toolbar().querySelector('.reading-image-panel').hidden)image_toolbar().querySelector('.reading-image-more').click();await pause(80);image_toolbar().querySelector('input').focus();await pause(80);const toolbar_style=getComputedStyle(image_toolbar().querySelector('.reading-image-panel')),field_style=getComputedStyle(image_toolbar().querySelector('input'));assert(!toolbar_style.backgroundColor.startsWith('rgba')&&!field_style.backgroundColor.startsWith('rgba')&&toolbar_style.borderTopStyle==='solid','native opaque toolbar and numeric field '+theme);samples.push({stage:'opaque_'+theme,background:toolbar_style.backgroundColor,border:toolbar_style.borderTopColor,foreground:toolbar_style.color,input:field_style.backgroundColor});}
  image_toolbar().querySelector('[data-image-align-scope="global"][data-image-align="center"]').click();
  document.activeElement?.blur();images()[1].scrollIntoView({block:'center'});await pause(150);
  const stationary_minus=large_toolbar().querySelector('[data-image-scale-action=decrease]');
  if(large_toolbar().querySelector('.reading-image-panel').hidden)large_toolbar().querySelector('.reading-image-more').click();await pause(80);large_toolbar().querySelector('input').focus();await pause(100);
  const stationary_rect=stationary_minus.getBoundingClientRect(),stationary_point={x:stationary_rect.left+stationary_rect.width/2,y:stationary_rect.top+stationary_rect.height/2};
  for(let step=1;step<=10;step++){
   await send_numeric('click',stationary_point);const rect=stationary_minus.getBoundingClientRect();
   samples.push({stage:'stationary_step',step,rect:rect.toJSON(),initial:stationary_rect.toJSON(),scale:core.app.settings.get('reading_images').scale,scroll:document.querySelector('content').scrollTop,image:images()[1].getBoundingClientRect().toJSON(),hover:large_toolbar().matches(':hover'),focused:large_toolbar().contains(document.activeElement)});
   assert(Math.abs(rect.left-stationary_rect.left)<1&&Math.abs(rect.top-stationary_rect.top)<1&&core.app.settings.get('reading_images').scale===100-step*5,'native fixed-coordinate scale click '+step);
  }
  samples.push({stage:'stationary_toolbar',point:stationary_point,rect:stationary_minus.getBoundingClientRect().toJSON(),scale:core.app.settings.get('reading_images').scale});
  document.activeElement?.blur();
  const shortcut=(scope,value)=>image_toolbar().querySelector('[data-image-align-scope="'+scope+'"][data-image-align="'+value+'"]');
  assert(document.querySelectorAll('[data-image-align-scope]').length===images().length*7,'every image has inline alignment shortcuts');
  const clicks=[];document.addEventListener('click',event=>clicks.push({trusted:event.isTrusted,target:event.target.outerHTML?.slice(0,250),x:event.clientX,y:event.clientY}),true);
  slider.focus();await pause(100);
  for(const value of ['center','right']){images()[0].scrollIntoView({block:'center'});await pause(150);document.querySelector('.reading-image-scale input').focus();await pause(80);const button=shortcut('global',value),rect=button.getBoundingClientRect();samples.push({stage:'before_shortcut_'+value,rect:rect.toJSON(),active:document.activeElement?.outerHTML?.slice(0,250),hit:document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)?.outerHTML?.slice(0,250),style:{opacity:getComputedStyle(button).opacity,pointer:getComputedStyle(button).pointerEvents},disabled:button.disabled});await send_numeric('click',{x:rect.left+rect.width/2,y:rect.top+rect.height/2});samples.push({stage:'after_shortcut_'+value,settings:core.app.settings.get('reading_images'),clicks:[...clicks]});assert(core.app.settings.get('reading_images').alignment===value&&button.getAttribute('aria-pressed')==='true','trusted global alignment click '+value);}
  shortcut('single','left').click();await pause(180);samples.push({stage:'single_left',images:snapshot(),buttons:[...document.querySelectorAll('[data-image-align-scope]')].map(b=>({html:b.outerHTML,disabled:b.disabled})),locked:File.isLocked,loading:File.isFileLoading?.()});
  assert(shortcut('single','left').getAttribute('aria-pressed')==='true'&&shortcut('global','right').getAttribute('aria-pressed')==='true','global and single shortcut selections remain distinct');

  assert(images()[0].style.marginLeft==='0px'&&images()[0].style.marginRight==='auto','single image uses native style editing');
  assert(!images()[1].style.margin&&core.app.settings.get('reading_images').alignment==='right','single override leaves other images and global setting');
  const edited=File.editor.getMarkdown();assert(edited.includes('margin:')&&edited.includes('small.png'),'document contains portable image alignment');
  ClientCommand.undo();await pause(200);assert(!images()[0].style.margin,'single native undo removes alignment');assert(shortcut('single','follow').getAttribute('aria-pressed')==='true','native undo refreshes follow selection');
  ClientCommand.redo();await pause(200);assert(images()[0].style.marginRight==='auto','single native redo restores alignment');
  await files.save_active();assert(fs.readFileSync(file,'utf8').includes('margin:'),'single alignment saves');
  const other=path.join(base,'workspace/other.md');fs.writeFileSync(other,'Other document','utf8');await files.open_file(other);await files.open_file(file);
  await wait(()=>images().length===3&&images()[0].complete,'reopened image');await pause(200);
  assert(images()[0].style.marginRight==='auto','single alignment survives reopen');
  shortcut('single','follow').click();await pause(180);assert(!images()[0].style.margin,'follow global removes individual override');
  await files.save_active();assert(!fs.readFileSync(file,'utf8').includes('margin:'),'follow global saves removal');
  File.editor.imgEdit.zoomAction($(images()[0].closest('.md-image')),'50%');await pause(200);
  assert(parseFloat(getComputedStyle(images()[0]).zoom)===0.5,'native image zoom retained');
  samples.push({stage:'final',images:snapshot()});
  await files.save_active();
  const reported=path.join(base,'workspace/reported_sample.png');
  if(!fs.existsSync(reported)){const canvas=document.createElement('canvas');canvas.width=894;canvas.height=1341;fs.writeFileSync(reported,Buffer.from(canvas.toDataURL('image/png').split(',')[1],'base64'));}
  const reported_file=path.join(base,'workspace/reported.md'),reported_source='# Bitmap density\n\n![Reported](reported_sample.png)\n';
  const original_bytes=fs.readFileSync(reported);fs.writeFileSync(reported_file,reported_source);await files.open_file(reported_file);
  await wait(()=>images().length===1&&images()[0].naturalWidth===894,'reported image loaded');
  const reset_button=()=>[...document.querySelectorAll('.reading-media-entry button')].find(button=>button.textContent==='100%');
  reset_button().click();await pause(100);
  const original_zoom=reqnode('electron').webFrame.getZoomFactor();
  for(const zoom of [1,1.2,1.5]){
   ClientCommand.setZoomLevel(Math.log(zoom)/Math.log(1.2));await pause(250);
   const image=images()[0],parent=image.closest('p'),style=getComputedStyle(parent),available=parent.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
   const actual=image.getBoundingClientRect().width,expected=Math.min(894/devicePixelRatio+border_width(image),available);
   samples.push({stage:'reported_density',zoom,dpr:devicePixelRatio,available,css:actual,pixels:pixel_width(image),border:border_width(image),natural:image.naturalWidth,screen:{width:screen.width,height:screen.height}});
   assert(Math.abs(actual-expected)<1,'reported bitmap uses natural pixels and content width '+zoom);
   if(zoom===1.2){image.scrollIntoView({block:'center'});await pause(100);fs.writeFileSync(path.join(base,'capture_request.json'),JSON.stringify({stage:'reported_density'}));await wait(()=>{try{return JSON.parse(fs.readFileSync(path.join(base,'capture_done.json'),'utf8').replace(/^\uFEFF/,'')).stage==='reported_density'}catch{return false}},'reported image captured');}
  }
  ClientCommand.setZoomLevel(Math.log(original_zoom)/Math.log(1.2));await pause(150);
  assert(fs.readFileSync(reported).equals(original_bytes),'reported PNG bytes unchanged');
  assert(File.editor.getMarkdown()===reported_source&&fs.readFileSync(reported_file,'utf8')===reported_source,'reported Markdown unchanged');
  const toggle_border=async()=>{
   const image=images()[0];File.editor.contextMenu.show(new MouseEvent('contextmenu',{clientX:200,clientY:300}),image);
   document.querySelector('[data-key="typora-code-image-alignment"] a').click();
   const button=[...document.querySelectorAll('[data-menu-level="0"] button')].find(node=>node.textContent.trim()==='显示图片边框');
   assert(!!button,'native border setting available');button.click();await pause(100);
  };
  for(const theme of ['vscode_default_light.css','vscode_default_dark.css']){
   ClientCommand.setTheme(theme,theme);await pause(400);
   const image=images()[0];image.scrollIntoView({block:'center'});await pause(80);
   assert(getComputedStyle(image).outlineStyle==='solid','ordinary native image border '+theme);
   const before=image.getBoundingClientRect(),color=getComputedStyle(image).outlineColor;
   const expected_border=theme.endsWith('_dark.css')?'rgb(157, 157, 157)':'rgb(59, 59, 59)';assert(color===expected_border,'native border follows reading theme '+theme);
   await toggle_border();assert(core.app.settings.get('reading_images').border===false,'native border off persisted');
   assert(getComputedStyle(image).outlineStyle==='none'&&Math.abs(image.getBoundingClientRect().width-before.width)<.1,'native border off preserves size');
   await toggle_border();assert(core.app.settings.get('reading_images').border===true,'native border on persisted');
   const r=image.getBoundingClientRect();await send_numeric('click',{x:r.left+r.width/2,y:Math.max(150,r.top+30)});await pause(120);
   const selected=images()[0],computed=getComputedStyle(selected);
   assert(parseFloat(computed.outlineWidth)>1&&computed.outlineStyle==='solid','trusted native image click highlights '+theme);
   samples.push({stage:'image_border',theme,normal_color:color,selected_color:computed.outlineColor,selected_width:computed.outlineWidth});
   const stage='image_border_'+theme.replace(/[^a-z0-9_]/g,'_');fs.writeFileSync(path.join(base,'capture_request.json'),JSON.stringify({stage}));await wait(()=>{try{return JSON.parse(fs.readFileSync(path.join(base,'capture_done.json'),'utf8').replace(/^\uFEFF/,'')).stage===stage}catch{return false}},'selected image capture');
   await send_numeric('key',{key:27});assert(parseFloat(getComputedStyle(images()[0]).outlineWidth)<=2.1,'native Escape clears selection');
  }
  const target=images()[0],size_before=target.getBoundingClientRect();
  File.editor.contextMenu.show(new MouseEvent('contextmenu',{clientX:200,clientY:300}),target);document.querySelector('[data-key="typora-code-image-alignment"] a').click();
  const appearance=[...document.querySelectorAll('[data-menu-level="0"] button')].find(node=>node.textContent.trim()==='图片边框与阴影设置…');assert(!!appearance,'image menu opens full decoration settings');appearance.click();
  await wait(()=>document.querySelector('[data-setting="images.border_width"]'),'image appearance settings');
  const field=key=>document.querySelector('[data-setting="images.'+key+'"]');
  const set_field=(key,value)=>{const input=field(key);input.focus();input.value=value;input.dispatchEvent(new Event('change'));};
  assert(field('border_width').value==='2'&&field('border_color_light').value===''&&field('border_color_dark').value===''&&field('shadow').value==='off','native adaptive decoration defaults');
  set_field('border_width','4');set_field('border_color_light','#b45309');set_field('border_color_dark','#fbbf24');set_field('shadow','medium');
  assert(core.app.settings.get('reading_images').border_width===4&&core.app.settings.get('reading_images').shadow==='medium','native appearance settings persisted');
  assert(document.querySelector('[data-setting-color="images.border_color_light"]').type==='color','native color picker available');
  const picker_rect=document.querySelector('[data-setting-color="images.border_color_light"]').getBoundingClientRect();assert(picker_rect.width<40&&picker_rect.height<36,'native color picker retains compact geometry');
  fs.writeFileSync(path.join(base,'capture_request.json'),JSON.stringify({stage:'image_settings_dark'}));await wait(()=>{try{return JSON.parse(fs.readFileSync(path.join(base,'capture_done.json'),'utf8').replace(/^\uFEFF/,'')).stage==='image_settings_dark'}catch{return false}},'image settings capture');

  document.querySelector('.workspace-settings-modal .workspace-dialog-close').click();await pause(150);
  for(const theme of ['vscode_default_light.css','vscode_2026_default_light.css','vscode_default_dark.css','vscode_2026_default_dark.css']){
   ClientCommand.setTheme(theme,theme);await pause(400);target.scrollIntoView({block:'center'});await pause(100);
   const dark=theme.endsWith('_dark.css'),style=getComputedStyle(target),box=target.getBoundingClientRect();
   assert(style.outlineColor===(dark?'rgb(251, 191, 36)':'rgb(180, 83, 9)'),'native custom color follows theme '+theme);
   assert(Math.abs(parseFloat(style.outlineWidth)-4)<.6&&style.boxShadow.includes(dark?'0.5':'0.2'),'native configured width/shadow '+theme);
   assert(Math.abs(box.width-size_before.width)<.1&&Math.abs(box.height-size_before.height)<.1,'native decorations preserve content box '+theme);
   samples.push({stage:'image_decoration',theme,color:style.outlineColor,width:style.outlineWidth,shadow:style.boxShadow,rect:box.toJSON()});
   const stage='decoration_'+theme.replace(/[^a-z0-9_]/g,'_');fs.writeFileSync(path.join(base,'capture_request.json'),JSON.stringify({stage}));await wait(()=>{try{return JSON.parse(fs.readFileSync(path.join(base,'capture_done.json'),'utf8').replace(/^\uFEFF/,'')).stage===stage}catch{return false}},'native decorated image screenshot');
   await send_numeric('click',{x:box.left+box.width/2,y:Math.max(150,box.top+30)});assert(parseFloat(getComputedStyle(target).outlineWidth)>4,'native selection stronger than configured border');await send_numeric('key',{key:27});
  }
  core.app.commands.run('typora_code:image_settings');await wait(()=>field('border_width'),'reopen image settings');
  for(const key of ['border_width','border_color_light','border_color_dark','shadow'])field(key).closest('.workspace-setting-row').querySelector('button').click();
  assert(field('border_width').value==='2'&&field('border_color_light').value===''&&field('border_color_dark').value===''&&field('shadow').value==='off','native decoration defaults restored');
  document.querySelector('.workspace-settings-modal .workspace-dialog-close').click();await pause(100);
  assert(getComputedStyle(target).outlineColor==='rgb(140, 140, 140)'&&getComputedStyle(target).boxShadow==='none','native reset follows current 2026 dark theme');
  await files.save_active();assert(fs.readFileSync(reported_file,'utf8')===reported_source,'native selection and borders do not alter saved Markdown');
  const appearance_source='# Appearance\n\n![Small](small.png)\n\nTail.\n',appearance_file=path.join(base,'workspace/appearance.md');fs.writeFileSync(appearance_file,appearance_source,'utf8');await files.open_file(appearance_file);await wait(()=>images().length===1&&images().every(image=>image.complete&&image.naturalWidth),'appearance fixtures');
  const appearance_target=images()[0];appearance_target.scrollIntoView({block:'center'});await pause(150);
  const appearance_entry=[...document.querySelectorAll('.reading-image-more')].find(button=>!button.hidden&&!button.closest('.reading-media-entry').classList.contains('is-offscreen'));appearance_entry.click();await pause(100);
  const appearance_panel=appearance_entry.closest('.reading-media-entry').querySelector('.reading-image-panel');
  const control=key=>appearance_panel.querySelector('[data-image-appearance="'+key+'"]');
  const change_control=(key,value)=>{const node=control(key);node.value=String(value);node.dispatchEvent(new Event('input'));node.dispatchEvent(new Event('change'));};
  appearance_panel.querySelector('[data-image-align-scope=global][data-image-align=center]').click();change_control('frame_width','column');change_control('padding_x',8);change_control('padding_y',8);change_control('border_radius',12);change_control('shadow','soft');await pause(120);
  assert(core.app.settings.get('reading_images').border_radius===12&&getComputedStyle(appearance_target).borderRadius==='12px','native floating radius updates owner and drawing');
  assert(appearance_target.getBoundingClientRect().width>500&&appearance_target.getBoundingClientRect().height<100,'native column frame preserves small image content height '+JSON.stringify({rect:appearance_target.getBoundingClientRect().toJSON(),settings:core.app.settings.get('reading_images'),parent:appearance_target.parentElement.outerHTML,style:getComputedStyle(appearance_target).cssText}));
  const range=control('padding_y_range');range.focus();range.value='20';range.dispatchEvent(new Event('input'));assert(core.app.settings.get('reading_images').padding_y===8,'native padding drag is transient');range.dispatchEvent(new Event('change'));assert(core.app.settings.get('reading_images').padding_y===20,'native padding drag commits');
  for(const theme of ['vscode_default_light.css','vscode_default_dark.css']){ClientCommand.setTheme(theme,theme);await pause(300);appearance_target.scrollIntoView({block:'center'});await pause(80);if(appearance_panel.hidden)appearance_entry.click();await pause(80);const stage='appearance_panel_'+(theme.includes('_dark')?'dark':'light');fs.writeFileSync(path.join(base,'capture_request.json'),JSON.stringify({stage}));await wait(()=>{try{return JSON.parse(fs.readFileSync(path.join(base,'capture_done.json'),'utf8').replace(/^\uFEFF/,'')).stage===stage}catch{return false}},'appearance panel screenshot');assert(appearance_panel.scrollWidth<=appearance_panel.clientWidth+1,'native appearance panel has no horizontal overflow '+theme);}
  change_control('border_opacity',0);assert(getComputedStyle(appearance_target).opacity==='1','native border opacity does not fade image');change_control('border_opacity',100);
  await files.save_active();assert(fs.readFileSync(appearance_file,'utf8')===appearance_source,'native floating appearance leaves Markdown unchanged');
  fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'PASS',checks,samples},null,2));
 }catch(error){fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({status:'ERROR',error:String(error.stack||error),checks,samples},null,2));}
})();
