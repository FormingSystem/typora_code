// R089. Only send real window messages to the private desktop's disposable Typora.
(async () => {
  const fs = reqnode('fs'), path = reqnode('path'), base = __CASE_ROOT__;
  const core = window[Symbol.for('typora-code:workspace')], workspace = core.app.workspace;
  const files = core.app[Symbol.for('linux-note.workspace-files@v1')].host;
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const at = name => path.join(base, name);
  const checks = [], samples = [], clicks = [];
  const assert = (ok, label) => { if (!ok) throw Error(label); checks.push(label); };
  const wait = async (condition, label) => {
    for (let i = 0; i < 400; i++) { if (condition()) return; await pause(15); }
    throw Error('Timeout: ' + label);
  };
  const read = file => {
    try { return JSON.parse(fs.readFileSync(at(file), 'utf8').replace(/^\uFEFF/, '')); }
    catch { return null; }
  };
  let sequence = 0;
  const send = async (kind, point = {}) => {
    const id = ++sequence;
    fs.writeFileSync(at('native_input_request.json'), JSON.stringify({id, kind, x:0, y:0, width:innerWidth, height:innerHeight, ...point}));
    await wait(() => {
      const receipt = read('native_input_result.json');
      return receipt?.id === id && receipt.delivered;
    }, kind + ' delivered');
  };
  const capture = async stage => {
    fs.writeFileSync(at('capture_request.json'), JSON.stringify({stage}));
    await wait(() => read('capture_done.json')?.stage === stage, stage + ' screenshot');
  };
  const bounds = (root, text) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node; (node = walker.nextNode());) {
      const start = node.data.indexOf(text);
      if (start < 0) continue;
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, start + text.length);
      const box = range.getBoundingClientRect();
      if (box.width && box.height && box.top > 0 && box.bottom < innerHeight) return box;
    }
    throw Error('Missing visible token: ' + text);
  };
  const middle = box => ({x:box.left + box.width / 2, y:box.top + box.height / 2});
  const ranges = () => Array.from(CSS.highlights.get('typora-selection-match') || [], item => {
    if (item instanceof Range) return item;
    const range = document.createRange();
    range.setStart(item.startContainer, item.startOffset);
    range.setEnd(item.endContainer, item.endOffset);
    return range;
  });
  let pending;
  const track_input = event => {
    if (!event.isTrusted) return;
    if (event.type === 'mousedown') clicks.push({detail:event.detail, target:event.target.className, time:event.timeStamp});
    if (!pending || event.type !== pending.event || event.detail !== pending.detail) return;
    const test = pending, {sample} = test;
    pending = undefined;
    sample.input = event.type;
    sample.dispatch_ms = performance.now() - event.timeStamp;
    const measure = () => {
      const elapsed = performance.now() - event.timeStamp;
      sample.next_frame_ms ??= elapsed;
      sample.selected = test.selection();
      sample.matches = test.count();
      if (sample.selected === test.word && sample.matches >= test.expected) sample.match_frame_ms = elapsed;
      else if (elapsed < 2500) requestAnimationFrame(measure);
    };
    requestAnimationFrame(measure);
  };
  const exercise = async (name, target, word, selection, count, expected, drag = false) => {
    const box = bounds(target, word), point = middle(box);
    assert(target.contains(document.elementFromPoint(point.x, point.y)), name + ' token hit in a visible editor');
    const sample = {name, word};
    samples.push(sample);
    const content = document.querySelector('content'), top = content.scrollTop;
    pending = {sample, selection, count, word, expected, event:drag ? 'mouseup' : 'mousedown', detail:drag ? 1 : 2};
    if (drag) {
      await send('drag', {...point, x:box.left + 1, dx:box.width - 2, dy:0, steps:12, interval:8});
    } else {
      await send('click', point);
      await send('click', point);
    }
    await wait(() => sample.input, name + ' trusted gesture');
    await wait(() => Number.isFinite(sample.match_frame_ms), name + ' selection and matching highlights');
    await capture('selection_' + name);
    assert(selection() === word && count() === expected, name + ' preserves the selection and highlights only the other matches');
    const markers = name === 'source' ? Array.from(target.closest('.monaco-editor').querySelectorAll('.selectionHighlight')) : ranges();
    assert(markers.length === expected && markers.every(marker => {
      const rect = marker.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && (point.x < rect.left || point.x > rect.right || point.y < rect.top || point.y > rect.bottom);
    }), name + ' all matches have geometry without painting over the original selection');
    const source = target.closest('.monaco-editor');
    const active = source?.querySelector('.selected-text') || target.closest('.CodeMirror')?.querySelector('.CodeMirror-selected');
    sample.selection_color = active ? getComputedStyle(active).backgroundColor :
      getComputedStyle(getSelection().anchorNode.parentElement, '::selection').backgroundColor;
    sample.match_color = source ? getComputedStyle(markers[0]).backgroundColor :
      getComputedStyle(markers[0].startContainer.parentElement, '::highlight(typora-selection-match)').backgroundColor;
    assert(sample.match_color !== 'rgba(0, 0, 0, 0)' && sample.match_color === sample.selection_color,
      name + ' visible matches use the same background and opacity as the selected text');
    assert(Math.abs(top - content.scrollTop) <= 1, name + ' reading position stays fixed');
    await send('click', middle(bounds(target, 'clearSpot')));
    await wait(() => !selection() && !count(), name + ' clears on click');
    await pause(360);
    assert(!selection() && !count(), name + ' stays clear after delayed updates');
  };
  const write = (status, error) => fs.writeFileSync(at('checks.json'), JSON.stringify({status, checks, samples, clicks, error}, null, 2));
  window.addEventListener('mousedown', track_input, true);
  window.addEventListener('mouseup', track_input, true);
  try {
    reqnode(path.join(_options.userDataPath, 'typora_code/assets/update/workspace_update_service.cjs')).check_update = async () => undefined;
    await wait(() => fs.existsSync(at('window_bounds_ready.json')), 'window bounds');
    const code = 'int trackWord = 1;\nint clearSpot = trackWord + trackWord;\n';
    const cpp = at('workspace/selection.cpp');
    fs.writeFileSync(cpp, code, 'utf8');
    await files.open_file(cpp);
    await wait(() => workspace.activeLeaf.view.file_path === cpp && workspace.activeLeaf.view.editor?.focused_editor()?.getModel(), 'C++ editor');
    const editor = workspace.activeLeaf.view.editor.focused_editor(), model = editor.getModel();
    const source = editor.getDomNode(), version = model.getVersionId(), scroll = editor.getScrollTop();
    await wait(() => source.querySelector('.view-line')?.textContent.includes('trackWord'), 'rendered source lines');
    await pause(350);
    await exercise('source', source.querySelector('.view-lines'), 'trackWord', () => model.getValueInRange(editor.getSelection()),
      () => source.querySelectorAll('.selectionHighlight').length, 2);
    assert(model.getVersionId() === version && editor.getScrollTop() === scroll && fs.readFileSync(cpp, 'utf8') === code,
      'Source version, scroll and disk contents preserved');

    const md = at('workspace/selection.md');
    const text = '# Reading\n\nSeen readWord, readWord, READWORD. clearSpot.\n\n'
      + '~~~cpp\n' + code + '// 测试双向选择，双向选择。\n\tr0 = r0;\n~~~\n\n' + 'Long text for the native reader. '.repeat(425) + '\n';
    fs.writeFileSync(md, text, 'utf8');
    await files.open_file(md);
    await wait(() => File.bundle.filePath === md && !File.isFileLoading() && document.querySelector('#write .md-fences .CodeMirror')?.CodeMirror, 'Markdown and fence');
    await pause(450);
    const before = File.editor.getMarkdown(), root = document.querySelector('#write');
    const prose_selection = () => getSelection().toString();
    const matches = word => () => ranges().filter(range => range.toString().toLowerCase() === word.toLowerCase()).length;
    await exercise('prose', root, 'readWord', prose_selection, matches('readWord'), 2);
    const fence = root.querySelector('.md-fences .CodeMirror'), cm = fence.CodeMirror;
    await exercise('fence', fence.querySelector('.CodeMirror-code'), 'trackWord', () => cm.getSelection(), matches('trackWord'), 2);
    await exercise('drag', fence.querySelector('.CodeMirror-code'), '双向选择', () => cm.getSelection(), matches('双向选择'), 1, true);
    assert(cm.getLine(3).startsWith('\t') && fence.querySelector('.cm-tab'), 'Indented line has a rendered tab');
    await exercise('tab', fence.querySelector('.CodeMirror-code'), 'r0', () => cm.getSelection(), matches('r0'), 1);
    assert(File.editor.getMarkdown() === before && fs.readFileSync(md, 'utf8') === text, 'Markdown and fenced source remain unchanged in memory and on disk');
    write('PASS');
  } catch (error) {
    write('ERROR', String(error.stack || error));
  } finally {
    window.removeEventListener('mousedown', track_input, true);
    window.removeEventListener('mouseup', track_input, true);
  }
})();
