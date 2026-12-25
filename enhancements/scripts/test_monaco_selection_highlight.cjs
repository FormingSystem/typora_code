// Exercise the same Monaco contribution bundle used by source files and historical revisions.
const {app, BrowserWindow, Menu} = require('electron');
const {build} = require('esbuild');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {editor_plugins} = require('./editor_bundle.cjs');
const themes = require('../vendor/vscode_themes/resolved.json');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'typora_selection_'));
app.setPath('userData', path.join(root, 'profile'));
app.disableHardwareAcceleration();
let view;
const checks = [];
const evaluate = code => view.webContents.executeJavaScript(code);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function check(code, label) {
  assert(await evaluate(code), label);
  checks.push(label);
}
async function wait(code) {
  for (let retry = 0; retry < 200; retry++) {
    if (await evaluate(code)) return;
    await delay(25);
  }
  const diagnostic = await evaluate(`({
    last_target:window.last_target, presses:window.presses,
    selection:editor.getSelection(), disposed:model.isDisposed(),
    matches:model.isDisposed() ? null : matches().length, marker_width:model.isDisposed() ? null : marker()?.offsetWidth,
    input_to_frame_ms:window.input_to_frame_ms
  })`);
  throw Error('Timeout: ' + code + ' ' + JSON.stringify(diagnostic));
}
async function point(column) {
  // Monaco counts a double-click only if both presses hit the same model position.
  // Visible ranges may exist before the first text layout and font metrics settle.
  await evaluate(`document.fonts.ready.then(() => {window.last_target = null;})`);
  await wait(`new Promise(resolve => requestAnimationFrame(() => {
    const box = editor.getDomNode().getBoundingClientRect();
    const pos = editor.getScrolledVisiblePosition({lineNumber:1, column:${column}});
    if (!pos) {window.last_target = null; resolve(false); return;}
    const x = Math.round(box.x + pos.left), y = Math.round(box.y + pos.top + pos.height / 2);
    const hit = editor.getTargetAtClientPoint(x,y);
    const valid = editor.hasTextFocus() && hit?.type === qa.monaco.editor.MouseTargetType.CONTENT_TEXT
      && hit.position.lineNumber === 1 && hit.position.column === ${column};
    const previous = window.last_target;
    window.last_target = {x,y,valid,position:hit?.position,type:hit?.type};
    resolve(valid && previous?.valid && previous.x === x && previous.y === y);
  }))`);
  return evaluate('({x:last_target.x,y:last_target.y})');
}
async function mouse(type, position, click_count = 1) {
  await view.webContents.debugger.sendCommand('Input.dispatchMouseEvent', {
    type, ...position, button:'left', buttons:type === 'mouseReleased' ? 0 : 1, clickCount:click_count,
  });
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  view = new BrowserWindow({show:false, width:1280, height:720, webPreferences:{offscreen:true, backgroundThrottling:false}});
  const page = path.join(root, 'test.html');
  fs.writeFileSync(page, '<!doctype html><meta charset="utf-8"><style>html,body{height:100%;margin:0;overflow:hidden;background:white}body{display:flex}</style>');
  await view.loadFile(page);
  view.webContents.debugger.attach();
  await view.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', {enabled:true});
  await view.webContents.insertCSS(fs.readFileSync(path.join(__dirname,'../src/git_graph.css'), 'utf8'));
  const bundle = await build({
    plugins:editor_plugins(), bundle:true, write:false, loader:{'.css':'text'}, format:'iife', globalName:'qa',
    stdin:{resolveDir:path.join(__dirname,'..'), contents:`
      export {git_diff_editor} from './src/git_diff_editor';
      export {initialize_monaco_code_theme} from './src/monaco_code_theme';
      export * as monaco from 'monaco-editor/editor/editor.api';`},
  });
  await evaluate(bundle.outputFiles[0].text);
  await evaluate(String.raw`
    window.source = 'int alpha = 1;\nint alpha2 = alpha + ALPHA;\n' + '// placeholder\n'.repeat(1000) + 'return alpha;';
    window.open_view = (left, right) => {
      const owner = new qa.git_diff_editor({title:'selection.cpp', file:'selection.cpp', left, right});
      owner.container.style.width = '100%';
      document.body.append(owner.container);
      return owner;
    };
    window.matches = (side = editor) => side.getModel().getAllDecorations().filter(d => d.options.className === 'selectionHighlight');
    window.selected = () => model.getValueInRange(editor.getSelection());
    window.marker = () => editor.getDomNode().querySelector('.selectionHighlight');
    window.open_source = () => {
      window.single?.dispose();
      const begin = performance.now();
      window.single = open_view(source);
      window.open_ms = performance.now() - begin;
      window.editor = single.focused_editor();
      window.model = editor.getModel();
      editor.focus();
    };
    window.measure_first_selection = () => new Promise((resolve, reject) => {
      open_source();
      const start = performance.now();
      editor.setSelection(new qa.monaco.Selection(1,5,1,10));
      const immediate_matches = matches().length;
      const sample = () => {
        const selection_to_frame_ms = performance.now() - start;
        if (marker()) resolve({open_ms, immediate_matches, selection_to_frame_ms});
        else if (selection_to_frame_ms >= 2000) reject(Error('Missing first selection highlight'));
        else requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    open_source();
    qa.initialize_monaco_code_theme();
  `);
  await wait('editor.hasTextFocus() && editor.getVisibleRanges().length > 0');
  await evaluate(`window.presses = []; editor.getDomNode().addEventListener('mousedown', event => {
    const hit = editor.getTargetAtClientPoint(event.clientX,event.clientY);
    presses.push({detail:event.detail, trusted:event.isTrusted, position:hit?.position, type:hit?.type, time:event.timeStamp});
    if (!event.isTrusted || event.detail !== 2) return;
    const start = event.timeStamp;
    const sample = () => {
      if (marker()) window.input_to_frame_ms = performance.now() - start;
      else if (performance.now() - start < 2000) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  }, true);`);
  const middle = await point(7);
  for (const count of [1,2]) {
    await mouse('mousePressed', middle, count);
    await mouse('mouseReleased', middle, count);
  }
  await wait("selected() === 'alpha' && window.input_to_frame_ms >= 0 && marker()?.offsetWidth > 0");
  await check('presses.length === 2 && presses.every((p,i) => p.trusted && p.detail === i+1 && p.position?.lineNumber === 1 && p.position.column === 7)', 'Both clicks land on the same letter of the C++ identifier');
  await check('matches().length === 4 && matches().every(d => d.range.startLineNumber !== 1)', 'Double-click highlights other matches in a read-only C++ revision');
  await check('matches().every(d => d.options.minimap && d.options.overviewRuler)', 'Offscreen results participate in Monaco overview and minimap');
  await check("editor.getScrollTop() === 0 && !editor.getContribution('editor.contrib.findController').getState().isRevealed && editor.hasTextFocus()", 'No scrolling, focus transfer or Find popup');
  const samples = [];
  for (let index = 0; index < 20; index++) {
    samples.push(await evaluate('measure_first_selection()'));
  }
  const p95 = key => samples.map(sample => sample[key]).sort((a,b) => a-b)[Math.ceil(samples.length * .95)-1];
  assert(samples.every(sample => sample.immediate_matches === 4), 'New editors must not wait for the idle timer');
  checks.push('All 20 fresh editors decorate their first selection synchronously');
  await evaluate("window.find_state = editor.getContribution('editor.contrib.findController').getState();void 0;");
  for (const mode of ['light','dark','light_2026','dark_2026']) {
    const color = themes[mode].colors['editor.selectionBackground'] || (mode === 'dark' ? '#264F78' : '#ADD6FF');
    await evaluate(`document.documentElement.style.setProperty('--workspace-code-theme', '${mode}'); single.sync_theme();`);
    // Monaco serializes selection alpha with two decimal places.
    const [red,green,blue,alpha] = color.slice(1).match(/../g).map(value => Number.parseInt(value,16));
    const expected = alpha === undefined ? `rgb(${red}, ${green}, ${blue})` : `rgba(${red}, ${green}, ${blue}, ${Number((alpha/255).toFixed(2))})`;
    await wait(`marker() && getComputedStyle(marker()).backgroundColor === '${expected}'`);
    await check(`getComputedStyle(editor.getDomNode().querySelector('.selected-text')).backgroundColor === '${expected}'`,
      mode + ' matches use the active selection background and opacity');
    await check("selected() === 'alpha' && matches().length === 4", mode + ' preserves selection and paints the matching theme color');
    fs.writeFileSync(path.join(root, mode + '.png'), (await view.webContents.capturePage()).toPNG());
  }
  await evaluate('find_state.change({matchCase:true,wholeWord:true},false);');
  await check('matches().length === 2', 'Find flags control case and whole-word matching');
  await evaluate('find_state.change({matchCase:false,wholeWord:false},false);editor.updateOptions({readOnly:false});editor.setPosition({lineNumber:1,column:5});');
  await wait('!marker() && matches().length === 0');
  for (const type of ['keyDown','keyUp']) view.webContents.sendInputEvent({type,keyCode:'Right',modifiers:['shift']});
  await wait("selected() === 'a' && !!marker()");
  await check('matches().length === 998', 'The 999-match model limit includes the original selection');
  await check('editor.getSelection().startColumn === 5 && editor.getSelection().endColumn === 6', 'Shift+Right highlights a single character in editable source');
  const start = await point(9), end = await point(6);
  await mouse('mousePressed', start);
  await mouse('mouseMoved', end);
  await mouse('mouseReleased', end);
  await wait("selected() === 'lph' && editor.getSelection().positionColumn === 6");
  await check('matches().length === 4 && matches().every(d => d.range.endColumn - d.range.startColumn === 3)', 'Reverse drag highlights a literal substring');
  await check('editor.getValue() === source && !model.canUndo() && editor.getScrollTop() === 0', 'Selections leave the model, undo history and viewport untouched');
  await evaluate(`window.write_area = document.createElement('div');
    write_area.contentEditable = 'true';
    write_area.id = 'write';
    document.body.append(write_area);
    write_area.focus();
    window.addEventListener('keydown', event => {
      if (event.isTrusted && event.ctrlKey && event.code === 'KeyD') window.unclaimed = !event.defaultPrevented;
    }, {once:true});`);
  for (const type of ['keyDown','keyUp']) view.webContents.sendInputEvent({type,keyCode:'d',modifiers:['control']});
  await wait('window.unclaimed !== undefined');
  await check('unclaimed && document.activeElement === write_area && editor.getSelections().length === 1', 'Monaco shortcuts do not capture Markdown input');
  await evaluate('write_area.remove();editor.focus();');
  await evaluate('editor.setSelection(new qa.monaco.Selection(1,4,1,5));');
  await check('!matches().length', 'Whitespace is ignored');
  await evaluate('editor.setSelection(new qa.monaco.Selection(1,5,2,10));');
  await check('!matches().length', 'Multiline selection is ignored');
  await evaluate(String.raw`editor.setValue('x'.repeat(201) + '\n' + 'x'.repeat(201));editor.setSelection(new qa.monaco.Selection(1,1,1,201));`);
  await check('matches().length === 1', '200 code units are eligible');
  await evaluate('editor.setSelection(new qa.monaco.Selection(1,1,1,202));');
  await check('!matches().length', '201 code units are ignored');
  await evaluate(String.raw`single.dispose(); window.diff = open_view('int alpha;\nreturn alpha;', 'int alpha = 1;\nreturn alpha;');
    window.left = diff.editor.getOriginalEditor(); window.right = diff.editor.getModifiedEditor(); void 0;`);
  await wait("model.isDisposed() && diff.container.dataset.diffReady === 'true'");
  for (const [side,other] of [['left','right'],['right','left']]) {
    await evaluate(`${side}.focus();${side}.setSelection(new qa.monaco.Selection(1,5,1,10));`);
    await wait(`${side}.getDomNode().querySelector('.selectionHighlight')?.offsetWidth > 0`);
    await check(`matches(${side}).length === 1 && !matches(${other}).length`, side + ' diff side owns its matches independently');
    await evaluate(`${side}.setPosition({lineNumber:1,column:1});`);
  }
  await evaluate('diff.dispose();');
  await check('!qa.monaco.editor.getModels().length && !document.querySelector(".selectionHighlight")', 'Closing editors releases markers and models');
  const result = {status:'PASS', checks, open_p95_ms:p95('open_ms'), selection_to_frame_p95_ms:p95('selection_to_frame_ms'), input_to_frame_ms:await evaluate('input_to_frame_ms')};
  fs.writeFileSync(path.join(root, 'checks.json'), JSON.stringify({...result,samples,presses:await evaluate('presses')},null,2));
  console.log(JSON.stringify({...result, checks:checks.length, evidence:root}));
  view.destroy();
  app.exit(0);
}).catch(error => { console.error(error); view?.destroy(); app.exit(1); });
