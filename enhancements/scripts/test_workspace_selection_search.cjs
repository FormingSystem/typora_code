// Real Chromium input, real search and Markdown/Monaco preview; workspace, user data are all isolated.
const {app,BrowserWindow}=require('electron');
const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const os=require('node:os');const {execFileSync}=require('node:child_process');
const {build}=require('esbuild');const {editor_plugins}=require('./editor_bundle.cjs');
// Optional real CodeMirror 5 material directory; only for testing reading, not installed to Typora or added to running dependencies.
const codemirror_directory=process.env.TYPORA_LOOKUP_CODEMIRROR_DIR;
const native_css_sources=process.env.TYPORA_RESOURCES_DIR?['base-control.css','window.css'].map(name=>path.join(process.env.TYPORA_RESOURCES_DIR,'style',name)):[];
const native_css=native_css_sources.map(file=>fs.readFileSync(file,'utf8')).join('\n');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'typora_lookup_'));const workspace=path.join(root,'workspace');fs.mkdirSync(workspace);execFileSync('git',['init','--quiet',workspace]);
const documents={'source.md':'# Source\nneedle reference source\n[needle link](#source)\n','target.md':'# Target\n\nneedle **bold text**\n\nsecond needle\n','target.c':'int needle = 1;\nint other_needle = 2;\n','unique.c':'int unique_lookup_value = 0;\n','ignored.log':'needle ignored\n','.gitignore':'*.log\n'};
for(const [name,text]of Object.entries(documents))fs.writeFileSync(path.join(workspace,name),text);
app.setPath('userData',path.join(root,'user_data'));app.disableHardwareAcceleration();let test_window;const checks=[];
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));const evaluate=source=>test_window.webContents.executeJavaScript(source).catch(error=>{console.error(source.slice(0,600));throw error});
const wait=async source=>{for(let index=0;index<240;index++){if(await evaluate(source))return;await delay(25)}throw new Error('Timed out: '+source)};
const click_point=async(point,modifiers=[],count=1)=>{for(const type of ['mouseMove','mouseDown','mouseUp']){test_window.webContents.sendInputEvent({type,...point,button:'left',clickCount:count,modifiers});await delay(30)}};
const click=async(selector,modifiers=[])=>{await evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'nearest'})`);const point=await evaluate(`(()=>{const box=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return{x:Math.round(box.x+box.width/2),y:Math.round(box.y+box.height/2)}})()`);await click_point(point,modifiers);await delay(80);return point};
const preview_in_sidebar=async selector=>{
  await evaluate(`document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:120,clientY:80}));[...document.querySelectorAll('.git-graph-menu button')].find(item=>item.textContent.includes('在侧栏预览匹配项')).click()`);
};
const double_click=async selector=>{const point=await click(selector);await click_point(point,[],2);await delay(100)};
const key=async(key_code,modifiers=[])=>{for(const type of ['keyDown','keyUp'])test_window.webContents.sendInputEvent({type,keyCode:key_code,modifiers});await delay(80)};
app.whenReady().then(async()=>{
  test_window=new BrowserWindow({show:false,width:1300,height:900,webPreferences:{contextIsolation:false,nodeIntegration:true,backgroundThrottling:false,offscreen:true}});
  const filename=path.join(root,'test.html');fs.writeFileSync(filename,'<!doctype html><meta charset="utf-8"><style>html,body{height:100%;margin:0;overflow:hidden;color:#24292f;background:white;font-family:Arial}#ribbon{position:absolute;left:0;top:0;bottom:0;width:36px}#sidebar-content{position:absolute;left:36px;top:0;bottom:0;width:370px}#editor-group{position:absolute;left:406px;right:0;top:0;bottom:0}.native-document{height:100%;overflow:auto}#write{padding:20px}#write p{margin:20px 0}.typ-ribbon-item{width:34px;height:34px}</style><div id="ribbon"><button class="typ-ribbon-item" data-id="core.search">搜索</button></div><div id="typora-sidebar"><div id="sidebar-content"></div></div><div id="editor-group"></div>');await test_window.loadFile(filename);
  if(native_css)await evaluate(`(()=>{const style=document.createElement('style');style.textContent=${JSON.stringify(native_css)};document.head.prepend(style);document.body.classList.add('pin-outline');document.querySelector('#typora-sidebar').style.width='406px';})()`);
  const bundle=await build({plugins:editor_plugins(),stdin:{contents:'export {bind_reading_selection_highlight} from "./src/reading_selection_highlight";export {bind_workspace_files} from "./src/workspace_files";export {bind_workspace_search} from "./src/workspace_search";export {bind_workspace_link_dock} from "./src/workspace_link_dock";export * as monaco from "monaco-editor/editor/editor.api";',resolveDir:path.join(__dirname,'..')},bundle:true,loader:{'.css':'text'},format:'iife',globalName:'lookup_qa',write:false});await evaluate(bundle.outputFiles[0].text);
  await evaluate(String.raw`(()=>{
    const style=document.createElement('style');style.textContent=${JSON.stringify(fs.readFileSync(path.join(__dirname,'../src/git_graph.css'),'utf8'))};document.head.append(style);
    window.workspace_path=${JSON.stringify(workspace)};window.native_opens=[];window.open_calls=[];window.leaves=[];window.factories=new Map();window.commands=new Map();window.listeners=new Map();window.link_clicks=0;
    window.reqnode=name=>name==='electron'?{shell:{openPath(){},showItemInFolder(){}},clipboard:{writeText(){}}}:require(name);
    window.File={getMountFolder:()=>workspace_path,bundle:{filePath:workspace_path+'/source.md'},changeCounter:{isDocumentEdited:()=>false},editor:{getMarkdown:()=>require('fs').readFileSync(File.bundle.filePath,'utf8'),library:{openFile:file=>native_opens.push(file)}}};
    window.sidebar={panels:[],activePanel:undefined,isShown:false,addPanel(panel){this.panels.push(panel)},switch(kind){if(this.activePanel instanceof kind)this.toggle();else{this.hide();this.activePanel=this.panels.find(panel=>panel instanceof kind);this.show()}},show(){this.isShown=true;this.activePanel?.show()},hide(){this.isShown=false;this.activePanel?.hide()},toggle(){this.isShown?this.hide():this.show()}};
    class panel{addRibbonButton(descriptor){this.ribbonButton=descriptor;const entry=document.createElement('button');entry.className='typ-ribbon-item';entry.dataset.id=descriptor.id;entry.title=descriptor.title;entry.append(descriptor.icon);entry.onclick=()=>sidebar.switch(this.constructor);document.querySelector('#ribbon').append(entry)}show(){document.querySelector('#sidebar-content').append(this.containerEl);this.onshow()}hide(){this.containerEl.remove();this.onhide()}}
    class view{constructor(leaf){this.leaf=leaf;this.containerEl=document.createElement('div')}onOpen(){}onClose(){}}
    window.parent_group={appendChild(leaf){leaves.push(leaf)},toggleTab(uri){return leaves.find(leaf=>leaf.state.path===uri)}};
    const document_view=document.createElement('div');document_view.className='native-document';const write=document.createElement('article');write.id='write';write.innerHTML='<h1>Source</h1>'+Array.from({length:60},(_,index)=>'<p>Reader position line '+index+'</p>').join('')+'<p><span id="chosen">needle</span> reference source</p><p id="outside">outside current selection</p><a id="native-link" href="#source">needle link</a>';document_view.append(write);write.querySelector('a').onclick=event=>{link_clicks++;event.preventDefault()};
    window.native_leaf={state:{path:workspace_path+'/source.md'},parent:parent_group,view:{containerEl:document_view,onOpen(){},onClose(){}},containerEl:document_view};leaves.push(native_leaf);let active=native_leaf;document.querySelector('#editor-group').append(document_view);
    const workspace_api={sidebar,activeFile:workspace_path+'/source.md',get activeLeaf(){return active},set activeLeaf(leaf){active?.view.onClose?.();active=leaf;document.querySelector('#editor-group').replaceChildren(leaf.view.containerEl);leaf.view.onOpen();listeners.get('active-leaf:change')?.forEach(callback=>callback(leaf))},eachLeaves(callback){leaves.forEach(callback)},createLeaf(descriptor){const leaf={...descriptor,parent:parent_group,containerEl:document.createElement('div')};leaf.view=factories.get(descriptor.type)(leaf);return leaf},on(event,callback){if(!listeners.has(event))listeners.set(event,[]);listeners.get(event).push(callback);return()=>{}}};
    window.core={SidebarPanel:panel,WorkspaceView:view,app:{openFile:file=>native_opens.push(file),workspace:workspace_api,viewManager:{registerView:(name,factory)=>factories.set(name,factory)},commands:{register:command=>commands.set(command.id,command),run:id=>commands.get(id)?.callback()}}};
    window.highlights=lookup_qa.bind_reading_selection_highlight();
    window.files=lookup_qa.bind_workspace_files(core);const open=files.open_file;files.open_file=async(...args)=>{open_calls.push(args);if(args[0].endsWith(".md"))return;return open(...args)};window.search_panel=lookup_qa.bind_workspace_search(core,files);
    window.active_editor=()=>core.app.workspace.activeLeaf.view.editor?.focused_editor();
    window.select_dom=id=>{const node=document.querySelector(id);node.scrollIntoView({block:'center'});const range=document.createRange();range.selectNodeContents(node);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);const box=range.getBoundingClientRect();return{x:Math.round(box.x+box.width*.4),y:Math.round(box.y+box.height/2)}};
  })()`);
  const selected=await evaluate('select_dom("#chosen")');const reading_top=await evaluate('native_leaf.view.containerEl.scrollTop');
  await wait('CSS.highlights.get("typora-selection-match")?.size===1');
  assert(await evaluate('document.querySelector("#native-link").contains([...CSS.highlights.get("typora-selection-match")][0].startContainer) && getSelection().toString()==="needle"'));
  checks.push('R089 highlights the second occurrence without altering the original selection or launching a search');
  await click_point(selected,['control']);await wait('search_panel.container.dataset.state==="ready" && document.querySelectorAll(".workspace-search-match").length===6');
  assert.equal(await evaluate('open_calls.length'),0);assert.equal(await evaluate('core.app.workspace.activeLeaf===native_leaf'),true);assert.equal(await evaluate('native_leaf.view.containerEl.scrollTop'),reading_top);
  assert(await evaluate('[...document.querySelectorAll("[data-path]")].some(node=>node.dataset.path.endsWith("source.md"))'));
  checks.push('real Ctrl-click inside a rendered selection searches all occurrences including its source without moving the central document');
  assert(await evaluate('document.querySelector(".workspace-search-preview-section").hidden'));
  await preview_in_sidebar(".workspace-search-match");
  checks.push('an explicit sidebar preview preserves the central document');
  await wait('!!document.querySelector(".workspace-lookup-preview-body").dataset.previewPath');
  const before_disclosure=await evaluate('({calls:open_calls.length,path:document.querySelector(".workspace-lookup-preview-body").dataset.previewPath,selected:getSelection().toString(),reading_top:native_leaf.view.containerEl.scrollTop})');
  const file_group='.workspace-search-file[data-path$="target.md"]',file_arrow=file_group+'>summary .workspace-search-file-toggle';
  await click('[aria-label="全部折叠／展开"]');assert(await evaluate('[...document.querySelectorAll(".workspace-search-file")].every(node=>!node.open)'));
  await click(file_arrow);assert(await evaluate(`document.querySelector('${file_group}').open`),'after bulk collapse a real click inside one arrow must open only that file');
  assert(await evaluate(`[...document.querySelectorAll('.workspace-search-file')].filter(node=>node!==document.querySelector('${file_group}')).every(node=>!node.open)`));
  await click(file_arrow);assert(!await evaluate(`document.querySelector('${file_group}').open`));
  await click('[aria-label="全部折叠／展开"]');assert(await evaluate('[...document.querySelectorAll(".workspace-search-file")].every(node=>node.open)'));
  await click(file_arrow);assert(!await evaluate(`document.querySelector('${file_group}').open`),'after bulk expansion the individual arrow must still collapse its file');
  assert(await evaluate(`[...document.querySelectorAll('.workspace-search-file')].filter(node=>node!==document.querySelector('${file_group}')).every(node=>node.open)`));
  assert.equal(await evaluate('open_calls.length'),before_disclosure.calls);assert.equal(await evaluate('document.querySelector(".workspace-lookup-preview-body").dataset.previewPath'),before_disclosure.path);assert(await evaluate('core.app.workspace.activeLeaf===native_leaf'));
  checks.push('bulk collapse and expansion are one-shot actions; real arrow clicks independently toggle one file without previewing or opening documents');
  await evaluate('document.querySelector(".workspace-search-heading").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:120,clientY:60}))');await click('.git-graph-menu button:nth-child(4)');
  assert(!await evaluate(`document.querySelector('${file_group}').open`),'sorting must preserve the individually collapsed file');
  await click('.workspace-search-file[data-path$="source.md"] .workspace-search-remove');
  assert(!await evaluate(`document.querySelector('${file_group}').open`),'removing another file must preserve the existing collapsed state');
  await evaluate(`document.querySelector('${file_group}>summary>.workspace-search-file-toggle').focus()`);await key('Enter');assert(await evaluate(`document.querySelector('${file_group}').open`));await key('Space');assert(!await evaluate(`document.querySelector('${file_group}').open`));
  await click('[aria-label="全部折叠／展开"]');assert(await evaluate('[...document.querySelectorAll(".workspace-search-file-toggle")].every(node=>node.getAttribute("aria-expanded")==="true")'));
  await double_click(file_arrow);assert.equal(await evaluate('open_calls.length'),before_disclosure.calls);assert.equal(await evaluate('document.querySelector(".workspace-lookup-preview-body").dataset.previewPath'),before_disclosure.path);
  checks.push('sorting and removing other results preserve each file state; arrow Enter, Space and double-click never navigate documents');
  for(const [theme,zoom,width]of [['light',1,370],['dark',1.25,220]]){
    test_window.webContents.setZoomFactor(zoom);await evaluate(`document.documentElement.dataset.workspaceFileIconTheme='${theme}';document.documentElement.style.cssText='--text-color:${theme==='dark'?'#ddd':'#333'};--side-bar-bg-color:${theme==='dark'?'#252526':'#f8f8f8'}';document.querySelector('#sidebar-content').style.width='${width}px'`);await delay(80);
    for(let step=0;step<2;step++){
      const target=await evaluate(`(()=>{const row=document.querySelector('${file_group}>summary'),b=row.getBoundingClientRect();return{x:b.right-3,y:b.top+b.height/2,open:row.parentElement.open,hit:row.contains(document.elementFromPoint(b.right-3,b.top+b.height/2))&&!document.elementFromPoint(b.right-3,b.top+b.height/2).closest('button')}})()`);
      assert(target.hit,theme+' scaled search row is reachable');
      await click_point({x:Math.round(target.x*zoom),y:Math.round(target.y*zoom)});await delay(80);
      assert.equal(await evaluate(`document.querySelector('${file_group}').open`),!target.open);
    }
    fs.writeFileSync(path.join(root,'search_hit_'+theme+'.png'),(await test_window.webContents.capturePage()).toPNG());
  }
  test_window.webContents.setZoomFactor(1);await evaluate("document.documentElement.removeAttribute('style');document.documentElement.dataset.workspaceFileIconTheme='light';document.querySelector('#sidebar-content').style.width='370px'");await delay(80);
  checks.push('light and dark 220/370px file groups toggle at 100/125% page zoom');

  // The name, icon, and blank of file groups are all controlled by the same switch; action buttons still have independent entries.
  for(const target of [file_group+'>summary .workspace-search-file-name',file_group+'>summary>.workspace-file-theme-icon']){
    for(let index=0;index<2;index++){
      const before=await evaluate(`document.querySelector('${file_group}').open`);await click(target);
      assert.equal(await evaluate(`document.querySelector('${file_group}').open`),!before);
      assert.equal(await evaluate(`document.querySelector('${file_group}>summary').getAttribute('aria-expanded')`),String(!before));
    }
  }
  const summary_blank=await evaluate(`(()=>{const b=document.querySelector('${file_group}>summary').getBoundingClientRect();return{x:Math.round(b.right-3),y:Math.round(b.top+b.height/2)}})()`);
  const before_blank=await evaluate(`document.querySelector('${file_group}').open`);await click_point(summary_blank);await delay(40);assert.equal(await evaluate(`document.querySelector('${file_group}').open`),!before_blank);
  await evaluate(`document.querySelector('${file_group}>summary').focus()`);await key('Right');assert(await evaluate(`document.querySelector('${file_group}').open`));await key('Left');assert(!await evaluate(`document.querySelector('${file_group}').open`));await key('Space');assert(await evaluate(`document.querySelector('${file_group}').open`));
  assert.equal(await evaluate('open_calls.length'),0);assert.equal(await evaluate('document.querySelector(".workspace-explorer-rename")'),null);
  checks.push('file label, file icon and right whitespace toggle immediately; Space and arrows use the same expanded state without renaming or opening a tab');
  await evaluate('search_panel.search({query:"unique_lookup_value"})');await wait('search_panel.container.dataset.state==="ready" && document.querySelectorAll(".workspace-search-match").length===1');
  assert.equal(await evaluate('open_calls.length'),0);assert(await evaluate('core.app.workspace.activeLeaf===native_leaf'));
  checks.push('a unique result remains a visible list entry and never auto-opens');
  await preview_in_sidebar('.workspace-search-match');
  await wait('document.querySelector(".workspace-lookup-preview-body").dataset.previewPath?.endsWith("unique.c")');
  const preview_geometry=await evaluate(`(()=>{const rect=selector=>document.querySelector(selector).getBoundingClientRect().toJSON();return{heading:rect('.workspace-search-heading'),form:rect('.workspace-search-form'),query:rect('[aria-label="搜索内容"]'),split:rect('.workspace-search-split'),preview:rect('.workspace-search-preview-heading'),actions:rect('.workspace-preview-scale-controls'),section:rect('.workspace-search-preview-section'),main_tag:document.querySelector('.workspace-search-heading').tagName,preview_tag:document.querySelector('.workspace-search-preview-heading').tagName}})()`);
  assert.equal(preview_geometry.main_tag,'DIV');assert.equal(preview_geometry.preview_tag,'DIV');
  assert(preview_geometry.query.height>=20&&preview_geometry.query.top>=preview_geometry.heading.bottom-1);
  assert(preview_geometry.preview.top>=preview_geometry.split.bottom-1&&preview_geometry.preview.top>=preview_geometry.form.bottom);
  assert(preview_geometry.actions.left>preview_geometry.preview.left&&preview_geometry.actions.right<=preview_geometry.preview.right+1);
  assert(preview_geometry.actions.top>=preview_geometry.preview.top&&preview_geometry.actions.bottom<=preview_geometry.preview.bottom+1);
  if(native_css)assert(await evaluate('(()=>{const header=document.createElement("header");document.body.append(header);const fixed=getComputedStyle(header).position==="fixed";header.remove();return fixed})()'),'real Typora header rule must be present during the geometry regression');
  checks.push('search input stays below its own title and the preview toolbar stays below the divider with right-aligned inline zoom');
  const scale_before=await evaluate('Number(document.querySelector(".workspace-lookup-preview").dataset.previewScale)');
  await click('[aria-label="放大预览"]');await wait(`document.querySelector('.workspace-preview-scale-value').value===${JSON.stringify((scale_before+5)+'%')}`);
  await click('[aria-label="缩小预览"]');await wait(`document.querySelector('.workspace-preview-scale-value').value===${JSON.stringify(scale_before+'%')}`);
  await evaluate('document.querySelector(".workspace-lookup-preview-body").dispatchEvent(new WheelEvent("wheel",{deltaY:-120,ctrlKey:true,bubbles:true,cancelable:true}))');await wait(`document.querySelector('.workspace-preview-scale-value').value===${JSON.stringify((scale_before+5)+'%')}`);
  const slider_selector='.workspace-preview-scale-slider';
  const slider_point=await evaluate(`(()=>{const box=document.querySelector('${slider_selector}').getBoundingClientRect();return{x:Math.round(box.left+box.width*.6),y:Math.round(box.top+box.height/2)}})()`);await click_point(slider_point);
  assert(await evaluate('Number(document.querySelector(".workspace-lookup-preview").dataset.previewScale)===Number(document.querySelector(".workspace-preview-scale-slider").value)'));
  for(const [scale,disabled]of [[150,'放大预览'],[50,'缩小预览']]){await evaluate(`(()=>{const slider=document.querySelector('${slider_selector}');slider.value=${JSON.stringify(String(scale))};slider.dispatchEvent(new Event('input',{bubbles:true}))})()`);await wait(`document.querySelector('.workspace-preview-scale-value').value===${JSON.stringify(scale+'%')}`);assert(await evaluate(`document.querySelector('[aria-label=${JSON.stringify(disabled)}]').disabled`));}
  await evaluate(`(()=>{const slider=document.querySelector('${slider_selector}');slider.value=${JSON.stringify(String(scale_before))};slider.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  assert.equal(await evaluate('open_calls.length'),0);assert(await evaluate('core.app.workspace.activeLeaf===native_leaf'));
  checks.push('inline slider, plus/minus and wheel share one scale with five-percent buttons and 50–150 percent limits without opening a dialog or document');
  await evaluate('document.querySelector("#sidebar-content").style.width="170px"');await delay(80);
  const narrow_geometry=await evaluate(`(()=>{const heading=document.querySelector('.workspace-search-preview-heading').getBoundingClientRect(),slider=document.querySelector('${slider_selector}').getBoundingClientRect(),output=document.querySelector('.workspace-preview-scale-value').getBoundingClientRect();return{heading:heading.toJSON(),slider:slider.toJSON(),output:output.toJSON(),buttons_hidden:getComputedStyle(document.querySelector('[aria-label="放大预览"]')).display==='none'}})()`);
  assert(narrow_geometry.slider.width>=48&&narrow_geometry.slider.left>=narrow_geometry.heading.left&&narrow_geometry.output.right<=narrow_geometry.heading.right+1&&narrow_geometry.buttons_hidden);
  await evaluate('document.querySelector(".workspace-preview-scale-slider").focus()');await key('End');await wait('document.querySelector(".workspace-preview-scale-value").value==="150%"');await key('Home');await wait('document.querySelector(".workspace-preview-scale-value").value==="50%"');
  await evaluate(`document.querySelector('#sidebar-content').style.width='370px';const slider=document.querySelector('${slider_selector}');slider.value=${JSON.stringify(String(scale_before))};slider.dispatchEvent(new Event('input',{bubbles:true}));`);await delay(50);
  checks.push('170px sidebar keeps a visible, keyboard-operable inline slider and percentage by hiding only redundant plus/minus buttons');
  assert.equal(await evaluate('sidebar.panels.length'),1);assert.equal(await evaluate('document.querySelectorAll(".typ-ribbon-item").length'),1);
  await click('[aria-label="收起预览"]');assert(await evaluate('document.querySelector(".workspace-search-preview-section").classList.contains("is-collapsed")'));
  await preview_in_sidebar('.workspace-search-match');assert(!await evaluate('document.querySelector(".workspace-search-preview-section").classList.contains("is-collapsed")'));assert.equal(await evaluate('open_calls.length'),0);
  checks.push('only one Search panel exists and explicit sidebar preview reopens its collapsed lower preview without opening a tab');
  // Same hit repeated selection must be explicitly localized; it cannot be for this reason re-read or rebuild the preview.
  for(const extension of ['md','c']){
    const name='revisit.'+extension;
    documents[name]=Array.from({length:260},(_,i)=>i===184?'revisit_target exact location':extension==='md'?'Paragraph '+i+' ordinary text.\n':'int filler_'+i+' = 0;').join('\n');
    fs.writeFileSync(path.join(workspace,name),documents[name]);
    await evaluate(`search_panel.search({query:'revisit_target'})`);
    await wait(`search_panel.container.dataset.state==='ready'&&[...document.querySelectorAll('.workspace-search-match')].some(n=>n.closest('[data-path]').dataset.path.endsWith('${name}'))`);
    const hit='.workspace-search-file[data-path$="'+name+'"] .workspace-search-match';
    await preview_in_sidebar(hit);await wait(`document.querySelector('.workspace-lookup-preview-body').dataset.previewPath?.endsWith('${name}')`);await delay(100);
    await evaluate(`window.preview_body=document.querySelector('.workspace-lookup-preview-body');window.preview_node=preview_body.firstElementChild;window.preview_editor=lookup_qa.monaco.editor.getEditors().find(e=>preview_body.contains(e.getDomNode()));window.preview_model=preview_editor?.getModel();window.preview_reads=0;window.original_read=files.fs.promises.readFile;files.fs.promises.readFile=async(...args)=>{preview_reads++;return original_read(...args)};void 0`);
    for(const control of [hit,'.workspace-search-file[data-path$="'+name+'"]>summary',hit]){
      await evaluate(`if(preview_editor){preview_editor.setSelection({startLineNumber:1,startColumn:1,endLineNumber:1,endColumn:1});preview_editor.setScrollTop(0)}else preview_body.scrollTop=0;void 0`);await delay(70);
      if(control===hit&&await evaluate('preview_reads===0')){await click('[aria-label="收起预览"]')}
      if(control===hit&&!await evaluate(`document.querySelector(${JSON.stringify(hit)}).closest('.workspace-search-file').open`))await click('.workspace-search-file[data-path$="'+name+'"] .workspace-search-file-toggle');
      if(control===hit)await preview_in_sidebar(hit);else await click(control);await delay(100);
      assert(await evaluate(`(()=>{if(preview_editor)return preview_editor.getSelection().startLineNumber===185&&preview_editor.getScrollTop()>0;const mark=preview_body.querySelector('.workspace-lookup-markdown').shadowRoot.querySelector('mark'),r=mark.getBoundingClientRect(),b=preview_body.getBoundingClientRect();return r.top>=b.top&&r.bottom<=b.bottom})()`),'same '+extension+' hit reselect returns to original match');
      assert(await evaluate('preview_body.firstElementChild===preview_node&&(!preview_editor||preview_editor.getModel()===preview_model)'));assert.equal(await evaluate('preview_reads'),0);
    }
    await evaluate('files.fs.promises.readFile=original_read;void 0');assert.equal(await evaluate('open_calls.length'),0);assert(await evaluate('core.app.workspace.activeLeaf===native_leaf'));assert.equal(await evaluate('native_leaf.view.containerEl.scrollTop'),reading_top);
    checks.push(extension+' repeated result/file clicks reuse preview and return to match after scrolling, selection and collapse');
  }
  await evaluate('search_panel.search({query:"needle"})');await wait('search_panel.container.dataset.state==="ready"');
  const target_selector='.workspace-search-file[data-path$="target.md"]>summary';await click(target_selector);await wait('!!document.querySelector(".workspace-lookup-markdown")');
  assert.equal(await evaluate('open_calls.length'),0);assert(await evaluate('document.querySelector(".workspace-lookup-markdown").shadowRoot.querySelector("strong")?.textContent==="bold text"'));
  const target_matches=await evaluate('(()=>{const row=document.querySelector("'+target_selector.replaceAll('"','\\"')+'");return [...row.parentElement.querySelectorAll("[data-match-id]")].map(node=>node.dataset.matchId)})()');
  assert(!await evaluate(`document.querySelector(${JSON.stringify(target_selector)}).parentElement.open`),'single-click file row collapses its results while keeping lower preview');
  await click('.workspace-search-file[data-path$="target.md"] .workspace-search-file-toggle');
  await click('[data-match-id="'+target_matches[1]+'"]');await wait('open_calls.length===1');
  assert(await evaluate('open_calls.at(-1)[1].preview && document.querySelector(".workspace-search-preview-section").hidden'));
  await double_click(target_selector);await wait('open_calls.length===2');
  assert.deepEqual(await evaluate('(({line,column,end_line,end_column,source,expected_text})=>({line,column,end_line,end_column,source,expected_text}))(open_calls.at(-1)[1])'),{source:false,line:5,column:8,end_line:5,end_column:14,expected_text:'needle'});
  checks.push('click previews the exact match in the editor; double-clicking its file group keeps the remembered location open');
  await evaluate('void(core.app.workspace.activeLeaf=native_leaf)');await double_click('[data-match-id="'+target_matches[0]+'"]');await wait('open_calls.at(-1)[1].line===3');
  assert.equal(await evaluate('open_calls.at(-1)[1].expected_text'),'needle');
  await evaluate('void(core.app.workspace.activeLeaf=native_leaf)');await click('[data-match-id="'+target_matches[1]+'"]');const before_enter=await evaluate('open_calls.length');await key('Enter');await wait('open_calls.length>'+before_enter);assert.equal(await evaluate('open_calls.at(-1)[1].line'),5);
  checks.push('double-click match and Enter open the precise selected line and column through the normal file host');
  await evaluate('void(core.app.workspace.activeLeaf=native_leaf)');const calls=await evaluate('open_calls.length');
  await evaluate('search_panel.search({query:"needle"})');await wait('search_panel.container.dataset.state==="ready"');await click('[data-search-option="whole_word"]');await wait('search_panel.container.dataset.state==="ready" && document.querySelectorAll(".workspace-search-match").length===5');
  await evaluate('(()=>{const input=document.querySelectorAll(".workspace-search-pattern-box input")[0];input.value="*.md";input.dispatchEvent(new Event("input",{bubbles:true}))})()');await wait('search_panel.container.dataset.state==="ready" && document.querySelectorAll(".workspace-search-match").length===4');
  await evaluate('(()=>{const input=document.querySelectorAll(".workspace-search-pattern-box input")[1];input.value="source.md";input.dispatchEvent(new Event("input",{bubbles:true}))})()');await wait('search_panel.container.dataset.state==="ready" && document.querySelectorAll(".workspace-search-match").length===2');assert.equal(await evaluate('open_calls.length'),calls);
  checks.push('whole-word and include/exclude filters narrow only the lookup list without opening files');
  await preview_in_sidebar('.workspace-search-match');const split=await click('.workspace-search-split');const split_before=await evaluate('document.querySelector(".workspace-search-split").getAttribute("aria-valuenow")');await key('Down');assert(Number(await evaluate('document.querySelector(".workspace-search-split").getAttribute("aria-valuenow")'))>Number(split_before));
  await click('[data-id="core.search"]');assert(!await evaluate('sidebar.isShown'));await key('f',['control','shift']);assert(await evaluate('sidebar.isShown'));
  checks.push('one existing Search activity entry toggles the sidebar, Ctrl+Shift+F restores it, and the list/preview divider is adjustable');
  await evaluate('document.querySelector("#typora-sidebar").classList.add("active-tab-files","ty-show-search");void 0');await wait('!document.querySelector("#typora-sidebar").classList.contains("active-tab-files")');await evaluate('new Promise(resolve=>requestAnimationFrame(()=>resolve(true)))');
  checks.push('late native sidebar class changes are cleared without an observer feedback loop or hiding the lookup panel');
  await evaluate('void(core.app.workspace.activeLeaf=native_leaf)');await evaluate('select_dom("#chosen")');await click('#outside',['control']);assert.equal(await evaluate('open_calls.length'),calls);
  const previous_query=await evaluate('document.querySelector(".workspace-search-query-box>textarea").value');await evaluate('select_dom("#native-link")');await click('#native-link',['control']);assert.equal(await evaluate('link_clicks'),1);assert.equal(await evaluate('document.querySelector(".workspace-search-query-box>textarea").value'),previous_query);
  await evaluate('document.querySelector("#chosen").dispatchEvent(new PointerEvent("pointerdown",{ctrlKey:true,button:0,bubbles:true}));document.querySelector("#chosen").dispatchEvent(new MouseEvent("click",{ctrlKey:true,button:0,bubbles:true}))');assert.equal(await evaluate('open_calls.length'),calls);
  checks.push('Ctrl-click outside the selection, native links and untrusted synthetic clicks do not invoke keyword navigation');
  await evaluate('document.querySelectorAll(".workspace-search-pattern-box input").forEach(input=>input.value="")');
  await evaluate(`files.open_file(${JSON.stringify(path.join(workspace,'target.c'))})`);await wait('!!active_editor() && active_editor().getModel().getValue().startsWith("int needle")');
  await evaluate('active_editor().setSelection({startLineNumber:1,startColumn:5,endLineNumber:1,endColumn:11});active_editor().focus()');
  const monaco_before=await evaluate('({calls:open_calls.length,path:core.app.workspace.activeLeaf.state.path,top:active_editor().getScrollTop()})');
  const monaco_point=await evaluate('(()=>{const editor=active_editor(),position=editor.getScrolledVisiblePosition({lineNumber:1,column:7}),box=editor.getDomNode().getBoundingClientRect();return{x:Math.round(box.left+position.left+2),y:Math.round(box.top+position.top+position.height/2)}})()');
  await click_point(monaco_point,['control']);await wait('search_panel.container.dataset.state==="ready" && document.querySelector(".workspace-search-query-box>textarea").value==="needle"');
  assert.equal(await evaluate('open_calls.length'),monaco_before.calls);assert.equal(await evaluate('core.app.workspace.activeLeaf.state.path'),monaco_before.path);assert.equal(await evaluate('active_editor().getModel().getValueInRange(active_editor().getSelection())'),'needle');assert.equal(await evaluate('active_editor().getScrollTop()'),monaco_before.top);
  checks.push('real Monaco selected Ctrl-click reaches the shared lookup bridge without opening another central document or collapsing selection');
  const same_names=['one/shared.c','two/shared.c'];for(const [index,name]of same_names.entries()){const text='int prefix_'+index+' = 0;\nint shared_lookup = '+index+';\n';documents[name]=text;fs.mkdirSync(path.dirname(path.join(workspace,name)),{recursive:true});fs.writeFileSync(path.join(workspace,name),text)}
  await evaluate('search_panel.search({query:"shared_lookup"})');await wait('search_panel.container.dataset.state==="ready" && document.querySelectorAll(".workspace-search-file>summary").length===2');
  const before_tree_disclosure=await evaluate('({calls:open_calls.length,path:core.app.workspace.activeLeaf.state.path})');
  await evaluate('document.querySelector(".workspace-search-heading").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:120,clientY:60}))');await click('.git-graph-menu button:nth-child(2)');
  assert.equal(await evaluate('document.querySelectorAll(".workspace-search-directory").length'),2);await click('[aria-label="全部折叠／展开"]');
  await click('.workspace-search-directory>summary .git-disclosure-icon');assert(await evaluate('document.querySelector(".workspace-search-directory").open'));
  await click('.workspace-search-directory .workspace-search-file-toggle .git-disclosure-icon');assert(await evaluate('document.querySelector(".workspace-search-directory .workspace-search-file").open'));
  assert(await evaluate('!document.querySelectorAll(".workspace-search-directory")[1].open'));assert.equal(await evaluate('open_calls.length'),before_tree_disclosure.calls);assert.equal(await evaluate('core.app.workspace.activeLeaf.state.path'),before_tree_disclosure.path);
  await click('[aria-label="全部折叠／展开"]');await click('.workspace-search-directory>summary .git-disclosure-icon');
  await evaluate('document.querySelector(".workspace-search-heading").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:120,clientY:60}))');await click('.git-graph-menu button:nth-child(4)');assert(!await evaluate('document.querySelector(".workspace-search-directory").open'));
  await evaluate('document.querySelector(".workspace-search-heading").dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:120,clientY:60}))');await click('.git-graph-menu button:nth-child(1)');
  checks.push('tree directories and child file arrows remain independently usable after bulk operations and preserve directory state across sorting');
  const same_paths=await evaluate('[...document.querySelectorAll(".workspace-search-file>summary")].map(row=>({path:row.parentElement.dataset.path,directory:row.dataset.lookupTest=row.querySelector(".workspace-search-file-path").textContent}))');assert.deepEqual(same_paths.map(item=>item.directory),['one','two']);
  await double_click('.workspace-search-file>summary[data-lookup-test="two"]');await wait('!!active_editor() && active_editor().getModel().getValue().includes("prefix_1")');assert.equal(await evaluate('active_editor().getModel().getValueInRange(active_editor().getSelection())'),'shared_lookup');assert.equal(await evaluate('active_editor().getSelection().startLineNumber'),2);assert.equal(path.normalize(await evaluate('files.current_file()')),path.join(workspace,'two/shared.c'));
  checks.push('identical filenames retain their directory identities and open the exact file and occurrence');
  const calls_before_stale=await evaluate('open_calls.length');fs.writeFileSync(path.join(workspace,'one/shared.c'),'// changed prefix\n'+documents['one/shared.c']);
  await double_click('.workspace-search-file>summary[data-lookup-test="one"]');await wait('document.querySelector(".workspace-search-status").textContent.includes("文件已变化")');assert.equal(await evaluate('open_calls.length'),calls_before_stale);fs.writeFileSync(path.join(workspace,'one/shared.c'),documents['one/shared.c']);
  checks.push('a changed disk file is rejected before opening a stale search position');
  await evaluate('(()=>{const api=require("fs").promises;window.original_lookup_read=api.readFile;window.lookup_read_waiting=false;window.lookup_read_gate=new Promise(resolve=>window.release_lookup_read=resolve);api.readFile=async(file,...args)=>{if(require("path").dirname(file).endsWith("one")){lookup_read_waiting=true;await lookup_read_gate;}return original_lookup_read(file,...args)}})()');
  const race_calls=await evaluate('open_calls.length');await double_click('.workspace-search-file>summary[data-lookup-test="one"]');await wait('lookup_read_waiting');await double_click('.workspace-search-file>summary[data-lookup-test="two"]');await wait('open_calls.length>'+race_calls);await evaluate('release_lookup_read();void 0');await delay(100);await evaluate('require("fs").promises.readFile=original_lookup_read;void 0');assert.equal(await evaluate('open_calls.length'),race_calls+1);assert.equal(path.normalize(await evaluate('files.current_file()')),path.join(workspace,'two/shared.c'));
  checks.push('a delayed earlier double-click cannot replace a newer requested document after its disk read completes');
  await evaluate(`window.other_open_gate=new Promise(resolve=>window.release_other_open=resolve);
    window.blocked_match=false;
    files.fs.promises.readFile=async(file,...args)=>{
      if(require('path').dirname(file).endsWith('one')){blocked_match=true;await other_open_gate;}
      return original_lookup_read(file,...args);
    };void 0`);
  await evaluate(`document.querySelector('.workspace-search-file>summary[data-lookup-test="one"]').parentElement.querySelector('.workspace-search-match').click()`);
  await wait('blocked_match');
  await evaluate(`files.open_file(${JSON.stringify(path.join(workspace,'target.c'))})`);
  const newer_open_count=await evaluate('open_calls.length');
  await evaluate('release_other_open();void 0');await delay(250);
  await evaluate('files.fs.promises.readFile=original_lookup_read;void 0');
  assert.equal(await evaluate('open_calls.length'),newer_open_count,'a delayed match must yield to a newer file-open action outside search');
  assert.equal(path.normalize(await evaluate('files.current_file()')),path.join(workspace,'target.c'));
  checks.push('an explicit file open from another surface wins over an earlier search click still validating its match');
  await preview_in_sidebar('.workspace-search-match');const drag_point=await click('.workspace-search-split');const drag_before=Number(await evaluate('document.querySelector(".workspace-search-split").getAttribute("aria-valuenow")'));
  test_window.webContents.sendInputEvent({type:'mouseDown',...drag_point,button:'left',clickCount:1});await delay(50);test_window.webContents.sendInputEvent({type:'mouseMove',x:drag_point.x,y:drag_point.y+70,button:'left',modifiers:['leftButtonDown']});await delay(60);test_window.webContents.sendInputEvent({type:'mouseUp',x:drag_point.x,y:drag_point.y+70,button:'left',clickCount:1});await delay(100);assert(Number(await evaluate('document.querySelector(".workspace-search-split").getAttribute("aria-valuenow")'))>drag_before+3);
  checks.push('real pointer dragging redistributes list and preview height without moving the central editor');
  const calls_before_cancel=await evaluate('open_calls.length');await evaluate('window.cancelled_lookup=search_panel.search({query:"needle"});search_panel.container.querySelector(".workspace-search-status button").click();void 0');await wait('search_panel.container.dataset.state==="stopped"');assert.equal(await evaluate('open_calls.length'),calls_before_cancel);
  checks.push('cancelled searches preserve the central document and show their stopped state');
  await evaluate('(()=>{const query=document.querySelector(".workspace-search-query-box>textarea");query.value="unique_lookup_value";query.dispatchEvent(new Event("input",{bubbles:true}));query.focus()})()');await key('Escape');await delay(350);assert.equal(await evaluate('search_panel.container.dataset.state'),'stopped');assert.equal(await evaluate('document.querySelectorAll(".workspace-search-match").length'),0);
  await evaluate('document.querySelector(".workspace-search-query-box>textarea").dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",isComposing:true,bubbles:true}))');await delay(80);assert.equal(await evaluate('search_panel.container.dataset.state'),'stopped');await key('Enter');await wait('search_panel.container.dataset.state==="ready" && document.querySelectorAll(".workspace-search-match").length===1');assert.equal(await evaluate('open_calls.length'),calls_before_cancel);
  checks.push('Escape cancels a debounced query and IME confirmation Enter does not submit before composition finishes');
  await evaluate('search_panel.search({query:"shared_lookup"})');await wait('search_panel.container.dataset.state==="ready"');
  fs.renameSync(path.join(workspace,'one/shared.c'),path.join(workspace,'one/renamed.c'));
  await evaluate('window.dispatchEvent(new CustomEvent("linux-note-workspace-renamed"))');await wait('search_panel.container.dataset.state==="ready"&&[...document.querySelectorAll(".workspace-search-file")].some(n=>n.dataset.path.endsWith("renamed.c"))');
  assert.equal(await evaluate('[...document.querySelectorAll(".workspace-search-file")].some(n=>n.dataset.path.replaceAll("\\\\","/").endsWith("one/shared.c"))'),false);
  fs.renameSync(path.join(workspace,'one/renamed.c'),path.join(workspace,'one/shared.c'));
  await evaluate('window.dispatchEvent(new CustomEvent("linux-note-workspace-renamed"))');await wait('search_panel.container.dataset.state==="ready"&&![...document.querySelectorAll(".workspace-search-file")].some(n=>n.dataset.path.endsWith("renamed.c"))');
  checks.push('workspace renames refresh search paths and remove stale results without opening an editor');
  if(codemirror_directory){
    documents['cm.md']='first line\nlookup_cm_token second line\n';fs.writeFileSync(path.join(workspace,'cm.md'),documents['cm.md']);
    await evaluate('(function(module,exports,define){'+fs.readFileSync(path.join(codemirror_directory,'codemirror.js'),'utf8')+'\n}).call(window,undefined,undefined,undefined)');
    await evaluate(`(()=>{const css=document.createElement('style');css.textContent=${JSON.stringify(fs.readFileSync(path.join(codemirror_directory,'codemirror.css'),'utf8'))};document.head.append(css);core.app.workspace.activeLeaf=native_leaf;document.querySelector('#write').hidden=true;const host=document.createElement('div');host.id='cm-fixture';native_leaf.view.containerEl.append(host);window.cm=CodeMirror(host,{value:${JSON.stringify(documents['cm.md'])},lineNumbers:true});File.editor.sourceView={inSourceMode:true,cm};cm.setSize('100%','100%');cm.focus();cm.setSelection({line:1,ch:0},{line:1,ch:15});native_leaf.view.containerEl.scrollTop=0;cm.refresh()})()`);
    await delay(80);const cm_calls=await evaluate('open_calls.length');const cm_point=await evaluate('(()=>{const box=cm.getWrapperElement().querySelector(".CodeMirror-selected").getBoundingClientRect();return{x:Math.round(box.left+box.width*.4),y:Math.round(box.top+box.height/2)}})()');
    await click_point(cm_point,['control']);await wait('search_panel.container.dataset.state==="ready" && document.querySelector(".workspace-search-query-box>textarea").value==="lookup_cm_token"');assert.equal(await evaluate('open_calls.length'),cm_calls);assert.equal(await evaluate('cm.getSelection()'),'lookup_cm_token');assert.equal(await evaluate('document.querySelectorAll(".workspace-search-match").length'),1);
    checks.push('real CodeMirror 5 selected Ctrl-click searches through its public selection API and preserves the native selection without opening a document');
  }
  // Independent link preview and search coexist: the search lifecycle does not close the link, and closing the link does not affect the search.
  await evaluate("window.link_dock=lookup_qa.bind_workspace_link_dock(core,files);void 0");
  await evaluate(`core.app.workspace.activeLeaf=native_leaf;document.querySelector('#write').hidden=false;if(File.editor.sourceView)File.editor.sourceView.inSourceMode=false;search_panel.show();document.querySelectorAll('.workspace-search-pattern-box input').forEach(input=>input.value='');document.querySelector('#native-link').setAttribute('href','target.md#target');void 0`);
  const link_visible=`!document.querySelector('.workspace-link-dock').hidden&&document.querySelector('.workspace-link-preview .workspace-lookup-preview-body')?.dataset.previewPath?.endsWith('target.md')`;
  await evaluate(`(()=>{const input=document.querySelector('.workspace-search-query-box>textarea');input.value='needle';input.dispatchEvent(new Event('input',{bubbles:true}));select_dom('#native-link')})()`);
  await wait(link_visible);await wait(`search_panel.container.dataset.state==='ready'`);assert(await evaluate(link_visible));
  checks.push('a link selected while search is queued stays visible after search starts and auto-results finish');
  await evaluate(`window.old_readdir=files.fs.promises.readdir;window.scan_gate=new Promise(resolve=>window.release_scan=resolve);window.scan_started=false;files.fs.promises.readdir=async(...args)=>{scan_started=true;await scan_gate;return old_readdir(...args)};void search_panel.search({query:'needle'});void 0`);
  await wait('scan_started');await evaluate(`select_dom('#native-link');void 0`);await wait(link_visible);
  await evaluate('files.fs.promises.readdir=old_readdir;release_scan();void 0');await wait(`search_panel.container.dataset.state==='ready'`);assert(await evaluate(link_visible));
  checks.push('running search completes without replacing a newer selected-link preview');
  await evaluate(`window.panel_instance=sidebar.activePanel;window.old_git_status=panel_instance.read_git_status;window.failure_gate=new Promise(resolve=>window.release_failure=resolve);panel_instance.only_changed=true;panel_instance.read_git_status=async()=>{await failure_gate;return{statuses:new Map()}};void search_panel.search({query:'needle'});void 0`);
  await evaluate(`select_dom('#native-link');void 0`);await wait(link_visible);await evaluate('release_failure();void 0');await wait(`search_panel.container.dataset.state==='error'`);assert(await evaluate(link_visible));
  await evaluate('panel_instance.read_git_status=old_git_status;panel_instance.only_changed=false;void search_panel.search({query:"needle"});void 0');await wait(`search_panel.container.dataset.state==='ready'`);assert(await evaluate(link_visible));
  await evaluate(`document.querySelector('[aria-label="关闭链接预览"]').click()`);assert(await evaluate(`document.querySelector('.workspace-link-dock').hidden`));assert.equal(await evaluate(`search_panel.container.dataset.state`),'ready');
  await evaluate('link_dock.dispose();void 0');
  checks.push('search failure and explicit new search preserve independent link preview; closing it preserves ready search results');
  documents['outline.md']=Array.from({length:100},(_,index)=>`Section ${index} outline_probe, with enough text for a preview paragraph.\n\n`).join('');
  fs.writeFileSync(path.join(workspace,'outline.md'),documents['outline.md']);
  await evaluate('search_panel.search({query:"outline_probe"})');await wait('search_panel.container.dataset.state==="ready"');
  await preview_in_sidebar('.workspace-search-file[data-path$="outline.md"] .workspace-search-match');
  await wait('document.querySelector(".workspace-lookup-markdown")?.shadowRoot.querySelectorAll("mark[data-lookup-match]").length===100');
  const anchored=await evaluate('document.querySelector(".workspace-search-match.is-selected").dataset.matchId');
  // Mark creation can precede the first scrollable preview frame. Check the actual wheel target.
  await wait(`document.querySelector('.workspace-lookup-preview-body')?.dataset.previewPath?.endsWith('outline.md') &&
    document.querySelector('.workspace-search-match[aria-current=location]')?.dataset.matchId===${JSON.stringify(anchored)}`);
  const preview_point=await evaluate(`(async()=>{
    const body=document.querySelector('.workspace-lookup-preview-body');
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    await frame();await frame();
    const r=body.getBoundingClientRect(),x=Math.round(r.left+r.width/2),y=Math.round(r.top+r.height/2);
    if(!body.contains(document.elementFromPoint(x,y))||body.scrollHeight<=body.clientHeight)throw Error('No visible, scrollable preview at the wheel target');
    window.preview_wheel_received=false;
    body.addEventListener('wheel',event=>{window.preview_wheel_received=event.isTrusted;},{passive:true,once:true});
    return {x,y};
  })()`);
  test_window.webContents.sendInputEvent({type:'mouseMove',...preview_point});test_window.webContents.sendInputEvent({type:'mouseWheel',...preview_point,deltaY:-1600,deltaX:0,wheelTicksY:-13,wheelTicksX:0});await delay(180);
  assert(await evaluate('preview_wheel_received'), 'Native wheel event reaches the ready preview');
  assert(await evaluate('document.querySelector(".workspace-lookup-preview-body").scrollTop>0'), 'Preview content moved after the wheel input');
  const reading=await evaluate('document.querySelector(".workspace-search-match[aria-current=location]")?.dataset.matchId');assert(reading&&reading!==anchored);
  assert.equal(await evaluate('document.querySelector(".workspace-search-match.is-selected").dataset.matchId'),anchored);
  assert(await evaluate('(()=>{const row=document.querySelector(".workspace-search-match[aria-current=location]").getBoundingClientRect(),list=document.querySelector(".workspace-search-results").getBoundingClientRect();return row.top>=list.top-1&&row.bottom<=list.bottom+1})()'));
  await click('.workspace-search-return-anchor');await delay(100);
  assert.equal(await evaluate('document.querySelector(".workspace-search-match[aria-current=location]").dataset.matchId'),anchored);
  assert.equal(await evaluate('document.querySelector(".workspace-search-match.is-selected").dataset.matchId'),anchored);
  assert(await evaluate('document.activeElement.classList.contains("workspace-search-return-anchor")'));
  checks.push('100 same-file matches: trusted preview wheel follows the outline without changing selection, and toolbar return restores the anchor without stealing focus');
  fs.writeFileSync(path.join(root,'lookup.png'),(await test_window.webContents.capturePage()).toPNG());
  assert.deepEqual(Object.fromEntries(Object.keys(documents).map(name=>[name,fs.readFileSync(path.join(workspace,name),'utf8')])),documents);
  console.log(JSON.stringify({status:'PASS',checks,native_css_sources,preview_geometry,narrow_geometry,evidence:root},null,2));await evaluate('highlights.dispose();search_panel.dispose()');
}).catch(async error=>{console.error(error);if(test_window){console.error(await evaluate('document.body.innerText'));fs.writeFileSync(path.join(root,'failure.png'),(await test_window.webContents.capturePage()).toPNG());}process.exitCode=1}).finally(()=>{test_window?.destroy();app.exit(process.exitCode||0)});
