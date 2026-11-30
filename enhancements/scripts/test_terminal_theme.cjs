// Isolated hidden Electron uses real xterm, only injects existing outputs, does not create PTY or execute Shell.
const {app, BrowserWindow} = require('electron');
const fs = require('node:fs'); const path = require('node:path'); const os = require('node:os'); const assert = require('node:assert/strict');
const {build} = require('esbuild');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'typora_terminal_theme_'));
const evidence = process.argv.slice(1).filter(value=>!value.startsWith('--'))[1] || root; fs.mkdirSync(evidence, {recursive: true});
app.setPath('userData', path.join(root, 'isolated_data')); app.disableHardwareAcceleration();
let test_window; const checks = []; const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const evaluate = async source => {const result=await test_window.webContents.executeJavaScript('(async()=>{try{return {value:await (0,eval)('+JSON.stringify(source)+')}}catch(error){return {error:error.stack}}})()');if(result.error)throw new Error(result.error);return result.value;};
const wait = async source => { for (let index = 0; index < 120; index++) { if (await evaluate(source)) return; await delay(50); } throw new Error('Timed out: ' + source); };
const light = 'html{background:#fff}body{background:#fff;color:#333}';
const dark = 'html{background:#1e1e1e}body{background:#1e1e1e;color:#d4d4d4}';
const assert_palette = async (background, foreground, red, selection) => {
  await wait(`view.term.options.theme.background === ${JSON.stringify(background)}`);
  const actual = await evaluate('({theme:view.term.options.theme, ansi:view.term._core._themeService.colors.ansi.slice(0,16).map(color=>color.css), cursor:view.term._core._themeService.colors.cursor.css, selection:view.term._core._themeService.colors.selectionBackgroundOpaque.css})');
  assert.equal(actual.theme.foreground, foreground); assert.equal(actual.theme.cursor, foreground); assert.equal(actual.theme.cursorAccent, background); assert.equal(actual.theme.red, red); assert.equal(actual.theme.selectionBackground, selection);
  assert.equal(actual.ansi[1].toLowerCase(), red); assert.equal(actual.ansi.length, 16);
  const ansi_keys = ['black','red','green','yellow','blue','magenta','cyan','white','brightBlack','brightRed','brightGreen','brightYellow','brightBlue','brightMagenta','brightCyan','brightWhite'];
  assert.deepEqual(actual.ansi.map(color=>color.toLowerCase().replace(/^(#[0-9a-f]{6})ff$/, '$1')), ansi_keys.map(key=>actual.theme[key].toLowerCase()));
  assert.equal(actual.selection.toLowerCase().replace(/^(#[0-9a-f]{6})ff$/, '$1'), selection);
  assert.equal(actual.cursor.toLowerCase().replace(/^(#[0-9a-f]{6})ff$/, '$1'), /^rgb/.test(foreground) ? '#'+foreground.match(/\d+/g).map(value=>Number(value).toString(16).padStart(2,'0')).join('') : foreground);
  await delay(100);
};
app.whenReady().then(async () => {
  test_window = new BrowserWindow({show: false, width: 1100, height: 700, webPreferences: {nodeIntegration: true, contextIsolation: false, offscreen: true, backgroundThrottling: false}});
  test_window.webContents.on('console-message', event => {if(event.level >= 2) console.error(event.message);});
  const html = path.join(root, 'fixture.html'); fs.writeFileSync(html, '<!doctype html><meta charset="utf-8"><style>html,body{height:100%;margin:0;overflow:hidden}#host{position:absolute;left:0;right:0;top:0;bottom:22px}footer{position:absolute;bottom:0;height:22px}</style><style id="fixture-theme">'+light+'</style><main id="host" class="typ-workspace-root"></main><footer>状态栏</footer>'); await test_window.loadFile(html);
  // Theme regression only controls discovered configuration directories; it cannot call native detection or start real Shell.
  const profile_fixture = `export function create_terminal_profile_service(){const values=[{id:'cmd',title:'Command Prompt',executable:'cmd.exe',args:[]}];return {warnings:()=>[],profiles:()=>structuredClone(values),ready:async()=>structuredClone(values),refresh:async()=>structuredClone(values),dispose(){}};}`;
  const bundle = (await build({plugins:[...require('./editor_bundle.cjs').editor_plugins(),{name:'theme-profile-fixture',setup(build){build.onLoad({filter:/terminal_profile_detection\.ts$/},()=>({contents:profile_fixture,loader:'js'}));}}],stdin: {contents: 'export { bind_terminal_workspace } from "./src/terminal_workspace"; export { terminal_theme, observe_terminal_theme } from "./src/terminal_theme";', resolveDir: path.join(__dirname, '..')}, bundle: true, loader: {'.css':'text'}, format: 'iife', globalName: 'terminal_qa', write: false})).outputFiles[0].text;
  await evaluate(bundle);
  await evaluate(`(async () => {
    window.reqnode=name=>{if(name==='child_process')return {};if(name==='os')return require('node:os');throw new Error('No PTY or node launch allowed');}; window._options={userDataPath:${JSON.stringify(root)}};
    const factories=window.terminal_factories=new Map();window.terminal_commands=new Map(); const leaves=window.terminal_leaves=[]; window.terminal_registrations=0; const registered=()=>{terminal_registrations++;return()=>terminal_registrations--;};
    const core={WorkspaceView:class{constructor(leaf){this.leaf=leaf;}},app:{viewManager:{registerView:(type,factory)=>{factories.set(type,factory);return()=>factories.delete(type);}},commands:{run(id,args){window.split_call={id,args};},register(command){const off=registered();terminal_commands.set(command.id,command);return()=>{off();terminal_commands.delete(command.id);};}},workspace:{activeLeaf:null,eachLeaves:callback=>leaves.forEach(callback),on:registered,ribbon:{addButton:registered}}}};
    const parent={toggleTab(path){const leaf=leaves.find(item=>item.state.path===path);leaf.view.onOpen();return leaf;},removeTab(path){const index=leaves.findIndex(leaf=>leaf.state.path===path);if(index>=0){const leaf=leaves.splice(index,1)[0];leaf.view.onClose();if(core.app.workspace.activeLeaf===leaf)core.app.workspace.activeLeaf={parent};}},appendChild(leaf){leaves.push(leaf);document.querySelector('#host').append(leaf.view.containerEl);leaf.view.start=()=>{leaf.view.status.textContent='现有终端输出';};leaf.view.onOpen();}};
    core.app.workspace.activeLeaf={parent};core.app.workspace.createLeaf=({type,state})=>{const leaf={state,parent};leaf.view=factories.get(type)(leaf);leaf.view.start=()=>{leaf.view.status.textContent="fixture output";};window.view=leaf.view;return leaf;};
    const host={core,fs:require('node:fs'),path_api:require('node:path'),process_api:process,context_path:()=>${JSON.stringify(root)},workspace_path:()=>${JSON.stringify(root)},runner:()=>({run:()=>new Promise(resolve=>window.resolve_terminal_root=resolve)})};
    localStorage.setItem('linux-note-terminal:v1:',JSON.stringify({profile:'cmd',location:'panel'}));window.terminal_host=host;window.terminal_binding=terminal_qa.bind_terminal_workspace(host);window.initial_terminal_registrations=terminal_registrations;window.initial_terminal_commands=[...terminal_commands.keys()].sort();window.entry=await terminal_binding.open(${JSON.stringify(root)},'cmd');window.view=entry.surface;
    window.output_text=()=>Array.from({length:view.term.buffer.active.length},(_,index)=>view.term.buffer.active.getLine(index)?.translateToString()).join('\\n');
    view.term.write('PRESERVED_OUTPUT\\r\\n\\x1b[31mANSI_RED\\x1b[0m \\x1b[92mANSI_BRIGHT_GREEN\\x1b[0m\\r\\nREADING_POSITION',()=>{window.output_ready=true;});
  })()`);
  await wait('window.output_ready === true'); await assert_palette('rgb(255, 255, 255)', 'rgb(51, 51, 51)', '#cd3131', '#add6ff');
  for(const action of ['terminal','terminal_log_save','terminal_log_start','terminal_log_stop'])assert(await evaluate(`terminal_commands.has('linux_note:'+${JSON.stringify(action)})`));
  const baseline = await evaluate('output_text()'); const rows = await evaluate('view.term.rows');
  assert(baseline.includes('ANSI_RED') && baseline.includes('READING_POSITION'));
  await evaluate('view.term.select(0,0,16);view.term.focus()'); await delay(100);
  assert.equal(await evaluate('view.term.getSelection()'), 'PRESERVED_OUTPUT');
  checks.push('light theme initializes real xterm foreground, ANSI palette, cursor and selection without a PTY');

  await evaluate(`document.querySelector('#fixture-theme').textContent=${JSON.stringify(dark)}`);
  await assert_palette('rgb(30, 30, 30)', 'rgb(212, 212, 212)', '#cd3131', '#264f78');
  assert.equal(await evaluate('output_text()'), baseline); assert.equal(await evaluate('view.term.getSelection()'), 'PRESERVED_OUTPUT'); assert.equal(await evaluate('view.term.rows'), rows);
  const dark_surface = await evaluate('({container:getComputedStyle(view.container).backgroundColor,toolbar:getComputedStyle(document.querySelector(".terminal-panel-header")).backgroundColor,text:getComputedStyle(view.container).color})');
  assert(!['rgb(255, 255, 255)', 'rgb(51, 51, 51)'].includes(dark_surface.container), 'terminal container remains light on a dark body: '+JSON.stringify(dark_surface));
  assert.notEqual(dark_surface.toolbar, 'rgb(255, 255, 255)', 'toolbar remains white on a dark body');
  checks.push('stylesheet content changes recolor existing output and preserve buffer, selection and dimensions');

  await evaluate(`document.querySelector('#fixture-theme').textContent='html{background:#fff}body{background:#fff;color:#333}body.night{background:#202020;color:#eeeeee}html.night body{background:#202020;color:#eeeeee}';document.body.classList.add('night')`);
  await assert_palette('rgb(32, 32, 32)', 'rgb(238, 238, 238)', '#cd3131', '#264f78');
  await evaluate("document.body.classList.remove('night')"); await assert_palette('rgb(255, 255, 255)', 'rgb(51, 51, 51)', '#cd3131', '#add6ff');
  await evaluate("document.documentElement.classList.add('night')"); await assert_palette('rgb(32, 32, 32)', 'rgb(238, 238, 238)', '#cd3131', '#264f78');
  await evaluate("document.documentElement.classList.remove('night')"); await assert_palette('rgb(255, 255, 255)', 'rgb(51, 51, 51)', '#cd3131', '#add6ff');
  checks.push('body and root class changes switch themes in both directions');

  await evaluate(`window.theme_link=document.createElement('link');theme_link.rel='stylesheet';theme_link.href='data:text/css,'+encodeURIComponent(${JSON.stringify(dark)});document.head.append(theme_link)`);
  await assert_palette('rgb(30, 30, 30)', 'rgb(212, 212, 212)', '#cd3131', '#264f78');
  await evaluate(`theme_link.href='data:text/css,'+encodeURIComponent(${JSON.stringify(light)})`); await assert_palette('rgb(255, 255, 255)', 'rgb(51, 51, 51)', '#cd3131', '#add6ff');
  await evaluate(`theme_link.href='data:text/css,'+encodeURIComponent(${JSON.stringify(dark)})`); await assert_palette('rgb(30, 30, 30)', 'rgb(212, 212, 212)', '#cd3131', '#264f78');
  await evaluate('theme_link.remove()'); await assert_palette('rgb(255, 255, 255)', 'rgb(51, 51, 51)', '#cd3131', '#add6ff');
  checks.push('new and replaced external stylesheets update after their actual load event');

  await evaluate("document.querySelector('#fixture-theme').textContent='html{background:#101010}body{background:rgba(255,255,255,0);color:#eeeeee}'");
  await assert_palette('rgb(16, 16, 16)', 'rgb(238, 238, 238)', '#cd3131', '#264f78');
  await evaluate("document.body.style.backgroundColor='rgba(255,255,255,0.5)'");
  await assert_palette('rgb(136, 136, 136)', 'rgb(238, 238, 238)', '#cd3131', '#add6ff');
  await evaluate("document.body.style.backgroundColor='rgba(255,255,255,0)'");
  await assert_palette('rgb(16, 16, 16)', 'rgb(238, 238, 238)', '#cd3131', '#264f78');
  checks.push('transparent and translucent backgrounds use the actual root/body composite rather than the hidden RGB channels');
  assert.equal(await evaluate('output_text()'), baseline);
  const resolved=JSON.parse(fs.readFileSync(path.join(__dirname,'../vendor/vscode_themes/resolved.json'),'utf8'));
  await evaluate(`{const style=document.createElement('style');style.textContent=${JSON.stringify(fs.readFileSync(path.join(__dirname,'../src/workspace_colors.css'),'utf8'))};document.head.append(style);}`);
  for(const identity of ['light','light_2026','dark','dark_2026','light']){
    const mode=identity.startsWith('dark')?'dark':'light',colors=resolved[identity].colors;
    await evaluate(`document.querySelector('#fixture-theme').textContent=${JSON.stringify(mode==='dark'?dark:light)};document.documentElement.setAttribute('data-workspace-colors','${mode}');document.documentElement.setAttribute('data-workspace-palette','${identity}')`);
    await wait(`view.term.options.theme.foreground.toLowerCase()===${JSON.stringify(colors['terminal.foreground'].toLowerCase())}&&view.term.options.theme.background.toLowerCase()===${JSON.stringify(colors['panel.background'].toLowerCase())}`);
    const actual=await evaluate('view.term.options.theme');
    for(const [key,role] of [['foreground','terminal.foreground'],['background','panel.background'],['selectionBackground','terminal.selectionBackground'],['selectionInactiveBackground','terminal.inactiveSelectionBackground'],['cursor','terminalCursor.foreground'],['cursorAccent','terminalCursor.background']]){const expected=colors[role];if(expected)assert.equal(actual[key].toLowerCase(),expected.toLowerCase(),identity+' '+role);else assert(actual[key],identity+' inherited '+role);}
    assert.equal(await evaluate('output_text()'),baseline);assert.equal(await evaluate('view.term.getSelection()'),'PRESERVED_OUTPUT');
  }
  checks.push('four palettes including same-mode transitions: terminal-specific foreground background cursor and both selections follow official tokens and preserve existing output');
  fs.writeFileSync(path.join(evidence,'terminal_theme_dark.png'),(await test_window.webContents.capturePage()).toPNG());
  await evaluate('window.dispatchEvent(new CustomEvent("linux-note-open-terminal",{detail:{path:terminal_host.context_path()}}))');
  await wait('typeof resolve_terminal_root === "function"');
  await evaluate('terminal_binding.dispose();terminal_binding.dispose();resolve_terminal_root(terminal_host.context_path());void 0'); await delay(100);
  assert(await evaluate('terminal_leaves.length===0&&terminal_factories.size===0&&terminal_registrations===0&&!document.querySelector(".linux-note-terminal")&&!document.querySelector("[data-workspace-terminal-style]")&&!document.documentElement.hasAttribute("data-linux-note-terminal")'));
  checks.push('workspace dispose closes terminal leaves, destroys xterm, unregisters views commands ribbon events and removes owned styles');
  await evaluate('(async()=>{await terminal_binding.open(terminal_host.context_path(),"cmd","editor");window.dispatchEvent(new CustomEvent("linux-note-open-terminal",{detail:{path:terminal_host.context_path()}}));})()'); await delay(50);
  assert(await evaluate('terminal_leaves.length===0&&terminal_factories.size===0'));
  checks.push('late repository resolution and commands after disposal cannot recreate terminal sessions');
  await evaluate('window.terminal_binding=terminal_qa.bind_terminal_workspace(terminal_host);void 0');
  assert(await evaluate('terminal_factories.size===1&&terminal_registrations===initial_terminal_registrations&&JSON.stringify([...terminal_commands.keys()].sort())===JSON.stringify(initial_terminal_commands)&&document.querySelectorAll("[data-workspace-terminal-style]").length===1'));
  await evaluate('(async()=>{localStorage.removeItem("linux-note-terminal:v1:");await terminal_binding.open(terminal_host.context_path());})()');await delay(100);
  assert(await evaluate('document.querySelector(".typora-terminal-panel")&&!document.querySelector(".typora-terminal-panel").hidden&&terminal_leaves.length===0'));
  await evaluate('terminal_commands.get("linux_note:terminal_move_editor").callback();void 0');await delay(50);
  assert(await evaluate('terminal_leaves.length===1&&document.querySelector("#host .linux-note-terminal .xterm")'));
  await evaluate('terminal_commands.get("linux_note:terminal_move_panel").callback();void 0');await delay(50);
  assert(await evaluate('terminal_leaves.length===0&&document.querySelector(".typora-terminal-panel .linux-note-terminal .xterm")'));
  await evaluate('terminal_binding.dispose()');
  assert(await evaluate('terminal_leaves.length===0&&terminal_factories.size===0&&terminal_registrations===0'));
  checks.push('default terminal reserves bottom panel space and moves the same session between panel and editor');
  checks.push('terminal workspace reinstalls a single set of registrations after disposal');
  console.log(JSON.stringify({status:'PASS',checks,evidence},null,2));
}).catch(async error => { console.error(error); process.exitCode=1; if(test_window){fs.writeFileSync(path.join(evidence,'terminal_theme_failure.png'),(await test_window.webContents.capturePage()).toPNG());await evaluate('window.terminal_binding?.dispose()');} }).finally(()=>{if(test_window&&!test_window.isDestroyed())test_window.destroy();app.exit(process.exitCode||0);});
