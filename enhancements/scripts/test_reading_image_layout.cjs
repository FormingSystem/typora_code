const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'typora-image-layout-')));app.disableHardwareAcceleration();
let win;
app.whenReady().then(async()=>{
 win=new BrowserWindow({show:false,width:1600,height:900,webPreferences:{offscreen:true,contextIsolation:false,backgroundThrottling:false}});
 win.webContents.on('console-message',(_e,_l,message)=>console.error(message));
 await win.loadURL('data:text/html,<style>article{width:400px}img{width:100%}</style><article></article>');
 const built=await require('esbuild').build({plugins:require('./editor_bundle.cjs').editor_plugins(),stdin:{contents:`export * from './src/reading_vector_size';export * from './src/reading_image_settings';export * from './src/reading_image_viewer';export * from './src/reading_image_controls';`,resolveDir:path.join(__dirname,'..')},bundle:true,write:false,format:'iife',globalName:'qa',loader:{'.css':'text'}});
 await win.webContents.executeJavaScript(built.outputFiles[0].text);
 const authored_checks=await win.webContents.executeJavaScript(`(async()=>{
  const checks=[],pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const settings={};window[Symbol.for('typora-code:workspace')]={app:{settings:{get:key=>settings[key],set_and_save(key,value){settings[key]=value;}}}};
  const canvas=document.createElement('canvas');canvas.width=2048;canvas.height=1024;
  const source=canvas.toDataURL(),host=document.createElement('div');document.body.append(host);
  for(const shadow of [false,true]){
    const root=shadow?host.attachShadow({mode:'open'}):host;
    const reader=document.createElement('article');reader.style.width='400px';root.append(reader);
    reader.innerHTML='<p style="margin:0"><span class="md-image" style="display:inline-block;width:100%"><img width="64" height="64" alt="brand"></span></p><img width="80"><img height="48"><a>Download original</a><img>';
    const [brand,wide,tall,original]=reader.querySelectorAll('img');
    for(const image of [brand,wide,tall,original]){image.src=source;image.style.border='2px solid';}
    await Promise.all([...reader.querySelectorAll('img')].map(image=>image.decode()));
    const markup=reader.innerHTML,layout=qa.bind_reading_images(reader);
    const content=(image,name,width,height)=>{
      const css=getComputedStyle(image),zoom=Number(css.zoom)||1,rect=image.getBoundingClientRect();
      const box=[rect.width-(parseFloat(css.paddingLeft)+parseFloat(css.paddingRight)+parseFloat(css.borderLeftWidth)+parseFloat(css.borderRightWidth))*zoom,
        rect.height-(parseFloat(css.paddingTop)+parseFloat(css.paddingBottom)+parseFloat(css.borderTopWidth)+parseFloat(css.borderBottomWidth))*zoom];
      const label=(shadow?'shadow ':'body ')+name;
      if(Math.abs(box[0]-width)>1||Math.abs(box[1]-height)>1)throw Error(label+' expected '+[width,height]+' observed '+box);
      checks.push(label);
    };
    await pause(120);
    content(brand,'explicit HTML dimensions override column frame',64,64);
    content(wide,'width alone preserves intrinsic aspect ratio',80,40);
    content(tall,'height alone preserves intrinsic aspect ratio',96,48);
    if(original.getBoundingClientRect().width!==400)throw Error('same source download must use its own column width');
    if(getComputedStyle(brand).objectFit!=='fill')throw Error('two HTML dimensions must render into the authored frame');
    const field=root.querySelector('.reading-image-scale input')||document.querySelector('.reading-image-scale input');
    if(Number(field.max)!==593.75)throw Error('scale limit must use authored CSS pixel width: '+field.max);
    qa.write_reading_image_setting('scale',150);content(brand,'user scale starts at declared dimensions',96,96);
    brand.style.zoom='2';await pause(80);content(brand,'author zoom retains precedence',128,128);
    brand.style.removeProperty('zoom');qa.write_reading_image_setting('size_mode','fit_width');await pause(80);
    content(brand,'intentional fit uses author aspect ratio',380,380);
    qa.write_reading_image_setting('scale',100);reader.style.width='52px';await pause(80);
    content(wide,'narrow column subtracts padding and borders',32,16);
    wide.style.zoom='2';await pause(80);content(wide,'zoomed image fits narrow column including scaled frame',12,6);
    wide.style.removeProperty('zoom');
    reader.style.width='400px';wide.setAttribute('width','56');await pause(80);
    content(wide,'live width edit is remeasured',56,28);
    wide.setAttribute('width','80');qa.write_reading_image_setting('frame_width','content');await pause(80);
    content(brand,'content frame respects both authored dimensions',64,64);
    if(reader.innerHTML!==markup)throw Error('image presentation changed serialized markup');
    layout.dispose();reader.remove();qa.write_reading_image_setting('frame_width','column');
  }
  host.remove();return checks;
 })()`);
 const result=await win.webContents.executeJavaScript(`(async()=>{
  const checks=[],assert=(v,m)=>{if(!v)throw Error(m);checks.push(m)},pause=ms=>new Promise(r=>setTimeout(r,ms));
  const values=new Map();let writes=0,failed=false;window[Symbol.for('typora-code:workspace')]={app:{settings:{get:k=>values.get(k),set_and_save(k,v){if(failed)throw Error('disk');values.set(k,v);writes++;}}}};
  assert(qa.read_reading_image_settings().padding_x===8&&qa.read_reading_image_settings().padding_y===8&&qa.read_reading_image_settings().frame_width==='column'&&qa.read_reading_image_settings().border_radius===4,'frame defaults provide column width, padding and rounded corners');values.set('reading_images',{frame_width:'content',padding_x:0,padding_y:0});
  const article=document.querySelector('article'),image=new Image();image.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="40"/>');article.append(image);await image.decode();
  const html=article.innerHTML,binding=qa.bind_reading_images(article);await pause(120);
  const outline=()=>getComputedStyle(image).outlineStyle==='none'?'0px':getComputedStyle(image).outlineWidth;
  assert(qa.read_reading_image_settings().border&&outline()==='2px','image border defaults on');
  const natural_rect=image.getBoundingClientRect();qa.write_reading_image_setting('border',false);
  assert(outline()==='0px'&&image.getBoundingClientRect().width===natural_rect.width,'border off keeps geometry');
  failed=true;try{qa.write_reading_image_setting('border',true)}catch{}failed=false;
  assert(!qa.read_reading_image_settings().border&&outline()==='0px','failed border save preserves previous state');
  let invalid=false;try{qa.write_reading_image_setting('border','yes')}catch{invalid=true}assert(invalid,'invalid border values rejected');
  qa.write_reading_image_setting('border',undefined);assert(outline()==='2px','reset restores default border');
  article.style.setProperty('--theme-muted','#606060');assert(getComputedStyle(image).outlineColor==='rgb(96, 96, 96)','default border follows reading palette');
  const decoration_html=article.innerHTML;
  for(const width of [.5,2,4,8]){qa.write_reading_image_setting('border_width',width);const probe=document.createElement('div');probe.style.outline=width+'px solid';document.body.append(probe);assert(outline()===getComputedStyle(probe).outlineWidth,'configured border width '+width);probe.remove();assert(image.getBoundingClientRect().width===natural_rect.width,'decoration does not alter content width '+width);}
  image.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true,button:0}));assert(outline()==='9px','selection remains wider than strongest border');document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  qa.write_reading_image_setting('border_color_light','#12345680');assert(getComputedStyle(image).outlineColor==='rgba(18, 52, 86, 0.5)','light color supports alpha');
  qa.write_reading_image_setting('border_color_dark','#abcdef');document.body.style.backgroundColor='#121314';article.style.setProperty('--theme-muted','#8c8c8c');await pause(80);assert(getComputedStyle(image).outlineColor==='rgb(171, 205, 239)','dark custom color selected automatically');
  const variants=[];for(const shadow of ['soft','medium','strong']){qa.write_reading_image_setting('shadow',shadow);variants.push(getComputedStyle(image).boxShadow);assert(!variants.at(-1).includes('none'),'shadow visible '+shadow);}
  assert(new Set(variants).size===3,'shadow strengths differ');document.body.style.backgroundColor='#ffffff';await pause(80);assert(getComputedStyle(image).boxShadow!==variants[2],'shadow opacity follows theme');assert(getComputedStyle(image).outlineColor==='rgba(18, 52, 86, 0.5)','light custom color restored');
  const saved=JSON.stringify(values.get('reading_images'));for(const [key,value] of [['border_width',0],['border_width',9],['border_width',NaN],['border_color_dark','red;outline:0'],['border_color_light','var(--x)'],['shadow','unknown']]){let threw=false;try{qa.write_reading_image_setting(key,value)}catch{threw=true}assert(threw&&JSON.stringify(values.get('reading_images'))===saved,'invalid decoration rejected '+key);}
  failed=true;try{qa.write_reading_image_setting('border_width',3)}catch{}failed=false;assert(JSON.stringify(values.get('reading_images'))===saved,'failed decoration save is atomic');
  for(const key of ['border_width','border_color_light','border_color_dark','shadow'])qa.write_reading_image_setting(key,undefined);
  assert(outline()==='2px'&&getComputedStyle(image).boxShadow==='none'&&getComputedStyle(image).outlineColor==='rgb(140, 140, 140)','reset restores automatic border and no shadow');
  const styles=[...document.querySelectorAll('style[data-reading-image-layout]')];let mutations=0;const watcher=new MutationObserver(()=>mutations++);for(const style of styles)watcher.observe(style,{childList:true});await pause(150);assert(mutations===0,'theme observer does not loop on unchanged decoration');watcher.disconnect();
  assert(article.innerHTML===decoration_html,'decoration does not change image markup');
  const duplicate=image.cloneNode();article.append(duplicate);await duplicate.decode();await pause(60);
  const pristine=article.innerHTML;
  duplicate.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true,button:0}));
  assert(getComputedStyle(duplicate).outlineWidth==='3px'&&outline()==='2px','only clicked duplicate source is selected');
  assert(article.innerHTML===pristine,'selection never changes serialized image markup');
  qa.write_reading_image_setting('border',false);assert(getComputedStyle(duplicate).outlineWidth==='3px','selection remains visible with ordinary borders off');
  document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0}));assert(getComputedStyle(duplicate).outlineStyle==='none','outside pointer clears selection');
  image.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true,button:0}));document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert(outline()==='0px','Escape clears selection without eating host keys');
  duplicate.remove();qa.write_reading_image_setting('border',true);await pause(60);
  const more=document.querySelector('.reading-image-more'),panel=document.querySelector('.reading-image-panel');
  assert(panel.hidden&&more.getAttribute('aria-expanded')==='false','image controls initially collapsed without selection');
  assert(more.closest('.reading-media-entry').getBoundingClientRect().width===56,'collapsed toolbar only 56 CSS pixels');
  more.click();await pause(40);assert(!panel.hidden&&more.getAttribute('aria-expanded')==='true','More expands controls');
  assert(panel.getBoundingClientRect().width<=340&&[...panel.querySelectorAll('.reading-image-control-row')].filter(row=>!row.hidden).length===11,'controls grouped in bounded rows');
  for(const type of ['keydown','keyup'])more.dispatchEvent(new KeyboardEvent(type,{key:'Escape',bubbles:true}));
  assert(panel.hidden&&document.activeElement===more,'Escape closes disclosure and restores trigger focus');
  more.click();await pause(40);
  document.body.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));document.body.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));document.body.dispatchEvent(new MouseEvent('click',{bubbles:true}));
  assert(panel.hidden,'outside click closes disclosure');more.click();await pause(40);
  const draft_field=panel.querySelector('input');draft_field.focus();draft_field.value='125';draft_field.dispatchEvent(new Event('input'));
  document.body.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));document.body.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));document.body.dispatchEvent(new MouseEvent('click',{bubbles:true}));
  assert(panel.hidden,'outside click closes disclosure with active numeric draft');more.click();await pause(40);
  assert(image.getBoundingClientRect().width===64,'natural small image overrides theme stretching');
  qa.write_reading_image_setting('size_mode','fit_width');assert(image.getBoundingClientRect().width===400,'fit width explicit');
  const before=writes,gesture=qa.begin_reading_image_scale();for(let n=0;n<100;n++)gesture.update(150+n);
  assert(writes===before&&image.getBoundingClientRect().width>150,'100 updates remain in memory');gesture.cancel();assert(image.getBoundingClientRect().width===400,'cancel restores fit mode');
  const failure=qa.begin_reading_image_scale();failure.update(200);failed=true;try{failure.commit(200)}catch{}failed=false;
  assert(qa.read_reading_image_settings().size_mode==='fit_width'&&writes===before,'failed save restores persisted presentation');
  qa.write_reading_image_setting('scale',150);assert(image.getBoundingClientRect().width===96,'committed percentage uses natural size');
  for(const value of ['left','center','right']){qa.write_reading_image_setting('alignment',value);const r=image.getBoundingClientRect(),p=article.getBoundingClientRect();assert(Math.abs(r.left-(value==='left'?p.left:value==='center'?p.left+152:p.right-96))<1,'global alignment '+value);}
  const shortcuts=[...document.querySelectorAll('[data-image-align-scope]')],alignment_button=(scope,value)=>document.querySelector('[data-image-align-scope="'+scope+'"][data-image-align="'+value+'"]');
  assert(shortcuts.length===7&&shortcuts.every(button=>!button.hasAttribute('aria-haspopup')),'alignment actions are seven inline shortcuts');
  assert(shortcuts.filter(button=>button.dataset.imageAlignScope==='single').every(button=>button.disabled),'read-only individual shortcuts disabled');
  alignment_button('global','center').click();assert(qa.read_reading_image_settings().alignment==='center'&&alignment_button('global','center').getAttribute('aria-pressed')==='true','global shortcut updates settings and selected state immediately');
  assert(article.innerHTML===html,'global shortcut does not modify document');alignment_button('global','right').click();
  image.style.margin='0 auto 0 0';qa.write_reading_image_setting('alignment','right');assert(image.getBoundingClientRect().left===article.getBoundingClientRect().left,'individual alignment wins');image.removeAttribute('style');
  assert(article.innerHTML===html,'global presentation leaves source DOM unchanged');
  const appearance=key=>panel.querySelector('[data-image-appearance="'+key+'"]');
  const appearance_change=(key,value)=>{const input=appearance(key);input.value=String(value);input.dispatchEvent(new Event('input'));input.dispatchEvent(new Event('change'));};
  qa.write_reading_image_setting('scale',100);appearance_change('frame_width','column');appearance_change('padding_x',8);appearance_change('padding_y',8);
  assert(image.getBoundingClientRect().width===400&&image.getBoundingClientRect().height===56,'column frame keeps complete image height plus padding');
  assert(getComputedStyle(image).objectFit==='contain','column frame never crops image content');
  for(const radius of [0,4,32]){appearance_change('border_radius',radius);assert(getComputedStyle(image).borderRadius===radius+'px','live corner setting '+radius);}
  appearance_change('border_radius',33);assert(qa.read_reading_image_settings().border_radius===32,'invalid radius retains saved setting');
  const count_before_drag=writes,range=appearance('padding_y_range');for(let n=0;n<20;n++){range.value=String(n);range.dispatchEvent(new Event('input'));}
  assert(writes===count_before_drag&&image.getBoundingClientRect().height===78,'padding drag previews without writing');range.dispatchEvent(new Event('change'));assert(writes===count_before_drag+1&&qa.read_reading_image_settings().padding_y===19,'padding release writes once');
  range.value='30';range.dispatchEvent(new Event('input'));for(const type of ['keydown','keyup'])range.dispatchEvent(new KeyboardEvent(type,{key:'Escape',bubbles:true}));assert(qa.read_reading_image_settings().padding_y===19&&writes===count_before_drag+1,'Escape cancels padding drag');
  appearance_change('border_opacity',0);assert(/(?:rgba|color)/.test(getComputedStyle(image).outlineColor)&&getComputedStyle(image).opacity==='1','transparent border preserves opaque image');
  failed=true;appearance_change('border_width',6);failed=false;assert(appearance('border_width').value==='2','failed toolbar save restores persisted value');
  appearance_change('color','#12345680');const saved_light=qa.read_reading_image_settings().border_color_light;appearance('picker').value='#abcdef';appearance('picker').dispatchEvent(new Event('change'));assert(qa.read_reading_image_settings().border_color_light==='#abcdef80','toolbar picker preserves alpha');
  appearance('color').value='#999999';appearance('color').dispatchEvent(new Event('input'));document.body.style.backgroundColor='#121314';await pause(80);appearance_change('color','#fedcba');assert(qa.read_reading_image_settings().border_color_light==='#abcdef80'&&qa.read_reading_image_settings().border_color_dark==='#fedcba','toolbar switches independent color owner');
  appearance('automatic').click();assert(qa.read_reading_image_settings().border_color_dark==='','auto clears only current color override');document.body.style.backgroundColor='#ffffff';await pause(80);
  for(const [key,value]of Object.entries({frame_width:'content',padding_x:0,padding_y:0,border_radius:4,border_opacity:100,border_color_light:'',border_color_dark:''}))qa.write_reading_image_setting(key,value);
  assert(article.innerHTML===html,'appearance controls do not serialize metadata');
  const field=document.querySelector('.reading-image-scale input'),down=document.querySelector('[data-image-scale-action="decrease"]'),up=document.querySelector('[data-image-scale-action="increase"]');
  assert(field.type==='number'&&!document.querySelector('.reading-image-scale input[type="range"]'),'numeric field replaces slider');
  const enter=(value,key='Enter')=>{field.value=value;field.dispatchEvent(new Event('input'));field.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));field.dispatchEvent(new KeyboardEvent('keyup',{key,bubbles:true}));};
  enter('125');assert(qa.read_reading_image_settings().scale===125&&image.getBoundingClientRect().width===80,'numeric Enter commits proportion');
  const stepped=writes;down.click();assert(qa.read_reading_image_settings().scale===120,'minus steps 5');up.click();assert(qa.read_reading_image_settings().scale===125&&writes===stepped+2,'plus steps 5 with one write per click');
  field.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true}));assert(qa.read_reading_image_settings().scale===130,'keyboard steps 5');
  const committed=writes;enter('150','Escape');field.dispatchEvent(new Event('blur'));assert(qa.read_reading_image_settings().scale===130&&writes===committed,'Escape cancels without blur recommitting');
  enter('');assert(qa.read_reading_image_settings().scale===130&&writes===committed,'empty input does not persist zero');enter('700');assert(qa.read_reading_image_settings().scale===600&&up.disabled,'out of range clamps to image limit');
  field.value='135';field.dispatchEvent(new Event('input'));field.dispatchEvent(new Event('blur'));assert(qa.read_reading_image_settings().scale===135,'blur commits valid draft');
  qa.write_reading_image_setting('size_mode','fit_width');enter('150','Escape');field.dispatchEvent(new Event('blur'));assert(qa.read_reading_image_settings().size_mode==='fit_width','Escape preserves prior fit mode');
  qa.write_reading_image_setting('scale',20);assert(down.disabled&&!up.disabled,'lower bound disables decrement');qa.write_reading_image_setting('scale',600);assert(up.disabled&&!down.disabled,'upper bound disables increment');
  const large=new Image();large.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="1000"/>');article.append(large);await large.decode();await pause(100);
  for(const [scale,width]of [[50,200],[100,400],[150,400]]){qa.write_reading_image_setting('scale',scale);assert(Math.abs(large.getBoundingClientRect().width-width)<1,'large image available-width base '+scale);}
  await pause(100);const large_field=[...document.querySelectorAll('.reading-image-scale input')][1],large_up=large_field.parentElement.querySelector('[data-image-scale-action=increase]');
  const saved_writes=writes;assert(large_field.value==='100'&&large_field.max==='100'&&large_up.disabled,'large image displays effective capped scale and disables plus');large_field.focus();large_field.blur();assert(writes===saved_writes&&qa.read_reading_image_settings().scale===150,'viewing or focusing capped percentage does not rewrite global preference');
  large_field.value='180';large_field.dispatchEvent(new Event('input'));large_field.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));assert(large_field.value==='100'&&qa.read_reading_image_settings().scale===100,'over-limit numeric commit clamps to actual image bound');
  large_field.parentElement.querySelector('[data-image-scale-action=decrease]').click();assert(large_field.value==='95'&&qa.read_reading_image_settings().scale===95,'minus moves five percent below fitted limit');
  article.style.width='100px';qa.write_reading_image_setting('scale',200);await pause(100);assert(field.max==='156.25'&&field.value==='156.25'&&up.disabled,'small image limit follows resized container');
  const toolbar=field.closest('.reading-media-entry');toolbar.classList.add('is-revealed');
  for(const theme of ['light','dark']){document.documentElement.dataset.workspaceFileIconTheme=theme;const surface=getComputedStyle(panel),input_style=getComputedStyle(field);assert(!surface.backgroundColor.startsWith('rgba')&&!input_style.backgroundColor.startsWith('rgba')&&surface.borderTopStyle==='solid','opaque toolbar, input and border '+theme);}
  if(!panel.hidden)more.click();document.activeElement.blur();toolbar.classList.remove('is-revealed');assert(getComputedStyle(toolbar).backgroundColor==='rgba(0, 0, 0, 0)','idle toolbar leaves no empty surface');
  qa.write_reading_image_setting('scale',50);article.style.width='300px';assert(Math.abs(large.getBoundingClientRect().width-150)<1,'container resize updates percentage base');article.style.width='400px';large.remove();
  binding.dispose();assert(!document.querySelector('.reading-media-entries'),'dispose removes controls');
  const loads=[];for(const count of [20,100,1000]){article.replaceChildren(...Array.from({length:count},()=>image.cloneNode()));const started=performance.now(),bound=qa.bind_reading_images(article);await pause(250);assert(document.querySelectorAll('.reading-image-open').length===count,'controls created '+count);bound.dispose();assert(!document.querySelector('.reading-media-entries'),'controls disposed '+count);loads.push({count,elapsed_ms:performance.now()-started});}
  assert(!document.querySelector('style[data-reading-image-layout]'),'layout stylesheet ownership cleaned');
  return {status:'PASS',checks,loads};
 })().catch(error=>{console.error(error.stack||String(error));throw error;})`);
 result.checks.push(...authored_checks);
 await win.webContents.executeJavaScript(`(async()=>{const article=document.querySelector('article');article.style.width='1200px';article.replaceChildren();const image=new Image();image.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="400"/>');article.append(image);await image.decode();qa.write_reading_image_setting('alignment','center');qa.write_reading_image_setting('scale',100);window.motion_binding=qa.bind_reading_images(article);})()`);
 const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));await pause(120);
 const point=await win.webContents.executeJavaScript(`(()=>{const r=document.querySelector('article img').getBoundingClientRect();return{x:Math.round(r.left+20),y:Math.round(r.top+20)}})()`);
 win.webContents.sendInputEvent({type:'mouseMove',...point});
 for(const type of ['mouseDown','mouseUp'])win.webContents.sendInputEvent({type,...point,button:'left',clickCount:1});await pause(60);
 if(await win.webContents.executeJavaScript(`getComputedStyle(document.querySelector('article img')).outlineWidth`)!=='3px')throw Error('trusted image click did not select');
 result.checks.push('trusted image click selects without changing geometry');
 for(const type of ['mouseDown','mouseUp'])win.webContents.sendInputEvent({type,x:1500,y:800,button:'left',clickCount:1});await pause(40);
 if(await win.webContents.executeJavaScript(`getComputedStyle(document.querySelector('article img')).outlineWidth`)!=='2px')throw Error('trusted outside click did not clear');
 result.checks.push('trusted outside click restores ordinary border');
 win.webContents.sendInputEvent({type:'mouseMove',...point});await pause(60);
 const more_point=await win.webContents.executeJavaScript(`(()=>{const b=document.querySelector('.reading-image-more'),r=b.getBoundingClientRect();if(getComputedStyle(b).opacity!=='1')throw Error('hover did not reveal unselected image');return{x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()`);
 win.webContents.sendInputEvent({type:'mouseMove',...more_point});
 for(const type of ['mouseDown','mouseUp'])win.webContents.sendInputEvent({type,...more_point,button:'left',clickCount:1});await pause(80);
 const button_point=await win.webContents.executeJavaScript(`(()=>{const r=document.querySelector('[data-image-scale-action=decrease]').getBoundingClientRect();return{x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)}})()`);
 win.webContents.sendInputEvent({type:'mouseMove',...button_point});await pause(40);
 for(let i=1;i<=10;i++){
  for(const type of ['mouseDown','mouseUp'])win.webContents.sendInputEvent({type,...button_point,button:'left',clickCount:1});await pause(60);
  const sample=await win.webContents.executeJavaScript(`(()=>{const r=document.querySelector('[data-image-scale-action=decrease]').getBoundingClientRect();return{x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2),scale:qa.read_reading_image_settings().scale}})()`);
  if(sample.x!==button_point.x||sample.y!==button_point.y||sample.scale!==100-i*5)throw Error('stationary repeated image scale click '+JSON.stringify({i,button_point,sample}));
 }
 result.checks.push('ten trusted clicks at fixed coordinates keep toolbar and change percentage each time');
 await win.webContents.executeJavaScript(`document.activeElement.blur()`);
 win.webContents.sendInputEvent({type:'mouseMove',x:1500,y:800});await pause(100);
 const released=await win.webContents.executeJavaScript(`document.querySelector('[data-image-scale-action=decrease]').getBoundingClientRect().left`);
 if(Math.abs(released-(button_point.x-16))<5)throw Error('toolbar did not re-anchor after leaving');result.checks.push('leaving toolbar reanchors to resized image');
 const range_point=await win.webContents.executeJavaScript(`(()=>{const panel=document.querySelector('.reading-image-panel');if(panel.hidden)document.querySelector('.reading-image-more').click();const range=panel.querySelector('[data-image-appearance=padding_y_range]');range.scrollIntoView({block:'nearest'});window.padding_samples=[];range.addEventListener('input',event=>{if(!event.isTrusted)return;const start=performance.now();requestAnimationFrame(()=>padding_samples.push(performance.now()-start));});const r=range.getBoundingClientRect();return{x:Math.round(r.left+7),y:Math.round(r.top+r.height/2),end:Math.round(r.right-7)}})()`);
 win.webContents.sendInputEvent({type:'mouseMove',x:range_point.x,y:range_point.y});win.webContents.sendInputEvent({type:'mouseDown',x:range_point.x,y:range_point.y,button:'left',clickCount:1});
 for(let i=1;i<=20;i++){win.webContents.sendInputEvent({type:'mouseMove',x:Math.round(range_point.x+(range_point.end-range_point.x)*i/20),y:range_point.y,modifiers:['leftButtonDown']});await pause(12);}
 const previewed=await win.webContents.executeJavaScript(`({saved:window[Symbol.for('typora-code:workspace')].app.settings.get('reading_images').padding_y,preview:qa.read_reading_image_settings().padding_y})`);
 if(previewed.saved!==0||previewed.preview<=0)throw Error('trusted padding drag did not remain transient '+JSON.stringify(previewed));
 win.webContents.sendInputEvent({type:'mouseUp',x:range_point.end,y:range_point.y,button:'left',clickCount:1});await pause(60);
 const drag=await win.webContents.executeJavaScript(`({saved:window[Symbol.for('typora-code:workspace')].app.settings.get('reading_images').padding_y,samples:padding_samples})`);
 if(drag.saved<=0||drag.samples.length<2)throw Error('trusted padding release failed '+JSON.stringify(drag));result.padding_drag={events:drag.samples.length,max_next_frame_ms:Math.max(...drag.samples)};result.checks.push('trusted range drag previews then commits with measured next-frame latency');
 await win.webContents.executeJavaScript(`qa.write_reading_image_setting('padding_y',0);document.activeElement.blur()`);
 const extra=await win.webContents.executeJavaScript(`(async()=>{
  const checks=[],assert=(v,m)=>{if(!v)throw Error(m);checks.push(m)},pause=ms=>new Promise(r=>setTimeout(r,ms));
  const article=document.querySelector('article'),toolbar=document.querySelector('.reading-media-entry'),field=toolbar.querySelector('input'),rect=()=>toolbar.getBoundingClientRect();
  if(toolbar.querySelector('.reading-image-panel').hidden)toolbar.querySelector('.reading-image-more').click();await pause(40);field.focus();field.dispatchEvent(new FocusEvent('focusin',{bubbles:true}));const pinned=rect();qa.write_reading_image_setting('scale',100);await pause(100);
  assert(rect().left===pinned.left&&rect().top===pinned.top,'focus event holds position across scale changes');
  article.style.cssText='width:1200px;height:400px;overflow:auto';article.style.paddingTop='120px';article.append(Object.assign(document.createElement('div'),{style:'height:1000px'}));await pause(100);
  article.dispatchEvent(new WheelEvent('wheel',{bubbles:true,deltaY:40}));article.scrollTop=40;await pause(100);
  assert(rect().left!==pinned.left||rect().top!==pinned.top,'document scrolling releases pinned position');
  const resumed=rect();field.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true}));await pause(100);
  assert(rect().left===resumed.left&&rect().top===resumed.top,'continuing keyboard adjustment after scrolling captures a fresh anchor');
  field.blur();field.focus();field.dispatchEvent(new FocusEvent('focusin',{bubbles:true}));article.style.width='600px';await pause(100);
  assert(rect().left>=article.getBoundingClientRect().left&&rect().right<=article.getBoundingClientRect().right+1,'resized pane keeps controls within visible bounds');
  article.hidden=true;await pause(100);assert(toolbar.classList.contains('is-offscreen'),'hidden source hides pinned controls');
  field.blur();article.hidden=false;await pause(100);assert(!toolbar.classList.contains('is-offscreen'),'shown source restores controls');
  motion_binding.dispose();assert(!document.querySelector('.reading-media-entries'),'disposing pinned controls removes their overlay');
  return checks;
 })().catch(error=>{console.error(error.stack||String(error));throw error;})`);result.checks.push(...extra);
 // Ordinary raster 100% is pixel-for-pixel across real Chromium DPR and zoom.
 await win.webContents.executeJavaScript(`(async()=>{
  const article=document.querySelector('article');article.style.cssText='width:1000px';article.replaceChildren();
  for(const width of [64,894,3840]){const canvas=document.createElement('canvas');canvas.width=width;canvas.height=80;const image=new Image();image.alt='raster '+width;image.src=canvas.toDataURL('image/png');article.append(image);await image.decode();}
  const vector=new Image();vector.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="40"/>');article.append(vector);await vector.decode();
  const authored=article.querySelectorAll('img')[1].cloneNode();authored.width=64;authored.height=48;article.append(authored);await authored.decode();
  window.raster_html=article.innerHTML;qa.write_reading_image_setting('scale',100);window.raster_binding=qa.bind_reading_images(article);
 })().catch(error=>{console.error(error.stack||String(error));throw error;})`);
 win.webContents.debugger.attach('1.3');
 const density_samples=[];
 for(const density of [1,1.25,1.75,2])for(const zoom of [1,1.2,1.5]){
  await win.webContents.debugger.sendCommand('Emulation.setDeviceMetricsOverride',{width:1400,height:900,deviceScaleFactor:density,mobile:false});
  win.webContents.setZoomFactor(zoom);await pause(130);
  const sample=await win.webContents.executeJavaScript(`(()=>{const article=document.querySelector('article'),images=[...article.querySelectorAll('img')];return{dpr:devicePixelRatio,available:article.clientWidth,widths:images.map(image=>({natural:image.naturalWidth,css:image.getBoundingClientRect().width})),authored_height:images[4].getBoundingClientRect().height,unchanged:article.innerHTML===raster_html}})()`);
  density_samples.push({density,zoom,...sample});
  for(const image of sample.widths.slice(0,3))if(Math.abs(image.css-Math.min(image.natural/sample.dpr,sample.available))>1)throw Error('bitmap must not be enlarged by display scaling '+JSON.stringify({density,zoom,sample}));
  if(Math.abs(sample.widths[3].css-64)>1||!sample.unchanged)throw Error('vector or source changed');
  if(Math.abs(sample.widths[4].css-64)>1||Math.abs(sample.authored_height-48)>1)throw Error('authored bitmap size must be in CSS pixels '+JSON.stringify(sample));
 }
 await win.webContents.executeJavaScript(`document.querySelector('article').style.width='200px'`);await pause(100);
 const density_checks=await win.webContents.executeJavaScript(`(async()=>{
  const checks=[],assert=(v,m)=>{if(!v)throw Error(m);checks.push(m)},pause=ms=>new Promise(r=>setTimeout(r,ms));
  const article=document.querySelector('article'),images=[...article.querySelectorAll('img')];
  assert(Math.abs(images[1].getBoundingClientRect().width-200)<1,'894px bitmap shrinks to narrow content width');
  article.style.width='1000px';qa.write_reading_image_setting('scale',150);await pause(100);
  assert(Math.abs(images[0].getBoundingClientRect().width*devicePixelRatio-96)<2,'explicit manual bitmap enlargement remains available');
  const field=[...document.querySelectorAll('.reading-image-scale input')][1],limit=Math.min(600,Math.floor(1000/(894/devicePixelRatio)*10000)/100);
  assert(Math.abs(Number(field.max)-limit)<.01,'numeric limit shares bitmap density baseline');
  qa.write_reading_image_setting('size_mode','fit_width');assert(Math.abs(images[0].getBoundingClientRect().width-1000)<1,'explicit fit-width remains intentional');
  qa.write_reading_image_setting('scale',100);assert(article.innerHTML===raster_html,'density updates leave raster source attributes unchanged');
  const host=document.createElement('div');document.body.append(host);const shadow=host.attachShadow({mode:'open'});shadow.innerHTML='<article style="width:1000px"></article>';const copy=images[1].cloneNode();shadow.querySelector('article').append(copy);await copy.decode();const binding=qa.bind_reading_images(shadow.querySelector('article'));await pause(100);
  assert(Math.abs(copy.getBoundingClientRect().width*devicePixelRatio-894)<2,'Shadow Markdown reader uses the same pixel size');
  const shadow_html=shadow.querySelector('article').innerHTML;
  copy.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true,button:0}));
  assert(getComputedStyle(copy).outlineStyle==='solid'&&parseFloat(getComputedStyle(copy).outlineWidth)>1,'Shadow reader image selection');
  assert(shadow.querySelector('article').innerHTML===shadow_html,'Shadow selection preserves markup');
  binding.dispose();assert(!shadow.querySelector('style[data-reading-image-selection]'),'Shadow selection style disposed');host.remove();
  const responsive=new Image();responsive.srcset=images[0].src+' 2x';article.append(responsive);await responsive.decode();await pause(100);
  assert(Math.abs(responsive.getBoundingClientRect().width-responsive.naturalWidth)<1,'authored srcset density is not compensated twice');
  images[0].src=images[1].src;await images[0].decode();await pause(100);
  assert(Math.abs(images[0].getBoundingClientRect().width*devicePixelRatio-894)<2,'dynamic raster source uses refreshed natural dimensions');
  raster_binding.dispose();assert(!document.querySelector('style[data-reading-image-layout]'),'density listener owner disposes its stylesheet');
  return checks;
 })().catch(error=>{console.error(error.stack||String(error));throw error;})`);
 result.checks.push(...density_checks);result.density_samples=density_samples;
 await win.webContents.debugger.sendCommand('Emulation.clearDeviceMetricsOverride');win.webContents.setZoomFactor(1);
 for(const width of [280,440])for(const locale of ['zh-cn','en']){
  win.setSize(width,540);await pause(80);
  const bounds=await win.webContents.executeJavaScript(`(async()=>{
   window[Symbol.for('typora-code:workspace')].app.i18n={locale:${JSON.stringify(locale)}};
   const article=document.querySelector('article');article.style.cssText='width:100%;padding-top:80px';article.replaceChildren();const image=new Image();image.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="40"/>');article.append(image);await image.decode();const bound=qa.bind_reading_images(article);await new Promise(r=>setTimeout(r,100));
   const toolbar=document.querySelector('.reading-media-entry'),more=toolbar.querySelector('.reading-image-more'),panel=toolbar.querySelector('.reading-image-panel');more.click();await new Promise(r=>setTimeout(r,60));
   const r=panel.getBoundingClientRect(),controls=[...panel.querySelectorAll('button,input')].map(n=>n.getBoundingClientRect());
   const result={width:innerWidth,left:r.left,right:r.right,top:r.top,bottom:r.bottom,scroll:panel.scrollWidth,client:panel.clientWidth,visible:controls.every(c=>c.left>=r.left&&c.right<=r.right),label:more.getAttribute('aria-label')};
   image.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"/>');await image.decode();await new Promise(r=>setTimeout(r,80));result.closed=panel.hidden;bound.dispose();result.cleaned=!document.querySelector('[data-workspace-dismissal-active]');return result;
  })().catch(error=>{console.error(error.stack||String(error));throw error;})`);
  if(bounds.left<0||bounds.right>bounds.width+1||bounds.top<0||bounds.bottom>540||!bounds.visible||!bounds.closed||!bounds.cleaned)throw Error('narrow localized disclosure '+JSON.stringify(bounds));
  result.checks.push('bounded '+locale+' panel, source replacement and dismissal cleanup at '+width);
 }
 win.setSize(1600,900);
 const vector_checks=await win.webContents.executeJavaScript(`(async()=>{
  const checks=[],assert=(v,m)=>{if(!v)throw Error(m);checks.push(m)},pause=ms=>new Promise(r=>setTimeout(r,ms));
  const article=document.querySelector('article');article.style.cssText='width:1400px;font-size:20px';article.replaceChildren();qa.write_reading_image_setting('scale',100);
  const source='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1120 730"><rect width="1120" height="730" fill="white"/><g font-size="19"><text x="40" y="80">中文硬件身份</text><text x="40" y="110">第二行</text></g></svg>';
  const img=new Image();img.src='data:image/svg+xml,'+encodeURIComponent(source);article.append(img);await img.decode();const original=article.innerHTML,bound=qa.bind_reading_images(article);
  await pause(300);assert(Math.abs(img.getBoundingClientRect().width-1120*20/19)<2,'viewBox-only SVG label matches 20px body');
  article.style.fontSize='22px';await pause(80);assert(Math.abs(img.getBoundingClientRect().width-1120*22/19)<2,'linked SVG follows body font without reloading');
  article.style.width='400px';await pause(80);assert(Math.abs(img.getBoundingClientRect().width-400)<2,'narrow column bounds full diagram');
  assert(article.innerHTML===original,'SVG sizing does not modify Markdown image attributes');bound.dispose();article.replaceChildren();article.style.cssText='width:1400px;font-size:20px';
  const preview=document.createElement('div');preview.className='lookup-diagram';preview.innerHTML=source;article.append(preview);const inline=qa.bind_reading_vector_size(article);await pause(80);
  const svg=preview.querySelector('svg');assert(Math.abs(svg.getBoundingClientRect().width-1120*20/19)<2,'inline Mermaid-shaped SVG uses actual label scale');
  article.style.fontSize='22px';inline.update();await pause(80);assert(Math.abs(svg.getBoundingClientRect().width-1120*22/19)<2,'inline diagram follows font changes');
  for(let i=0;i<20;i++){inline.update();await pause(20);}assert(Math.abs(svg.getBoundingClientRect().width-1120*22/19)<2,'20 updates do not compound scaling');
  const caption=document.createElement('p');caption.textContent='正文 22px：中文硬件身份，与下图文字保持比例';article.prepend(caption);
  inline.dispose();const controller=new AbortController();const pending=qa.linked_svg_text_width('data:image/svg+xml,'+encodeURIComponent(source),controller.signal);controller.abort();assert(await pending===undefined,'cancelled vector measure does not survive owner');
  assert(!document.querySelector('iframe'),'temporary vector measurement frames cleaned');return checks;
 })().catch(error=>{console.error(error.stack||String(error));throw error;})`);result.checks.push(...vector_checks);
 fs.writeFileSync(path.join(app.getPath('userData'),'readable_vectors.png'),(await win.webContents.capturePage()).toPNG());
 fs.writeFileSync(path.join(app.getPath('userData'),'image_density_metrics.json'),JSON.stringify({status:'PASS',density_samples},null,2));
 win.webContents.debugger.detach();console.log(JSON.stringify(result));
}).catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{win?.destroy();app.exit(process.exitCode||0)});
