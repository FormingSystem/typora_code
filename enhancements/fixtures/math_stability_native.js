// R071.8: native math beside copyable source on a private desktop.
(async () => {
  const fs = reqnode('fs'), path = reqnode('path'), base = __CASE_ROOT__;
  const directory = path.join(base, 'workspace');
  const app = window[Symbol.for('typora-code:workspace')].app;
  const files = app[Symbol.for('linux-note.workspace-files@v1')].host;
  const checks = [], samples = [], transitions = [], failures = [], wheel = [], edits = [];
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const check = (value, label) => (value ? checks : failures).push(label);
  const wait = async (predicate, label) => {
    for (let i = 0; i < 300; i++) {
      if (predicate()) return;
      await pause(30);
    }
    throw Error(label);
  };
  let input_id = 0, clicks = 0, mounts = 0, phase = 'startup';
  const body = document.querySelector('#write'), owner = document.querySelector('content');
  const send = async (kind, node, detail = {}) => {
    const r = node.getBoundingClientRect(), id = ++input_id;
    const x = r.left + (kind === 'wheel' ? 12 : Math.min(80, r.width / 2));
    fs.writeFileSync(path.join(base, 'native_input_request.json'), JSON.stringify({
      id, kind, width:innerWidth, height:innerHeight, x, y:r.top + r.height / 2, ...detail
    }));
    await wait(() => {
      try {
        const receipt = JSON.parse(fs.readFileSync(path.join(base, 'native_input_result.json'), 'utf8').replace(/^\uFEFF/, ''));
        return receipt.id === id && receipt.delivered;
      } catch { return false; }
    }, 'native ' + kind);
    await pause(110);
  };
  const on_wheel = event => {
    if (!event.isTrusted) return;
    const point = {top:owner.scrollTop, delta:event.deltaY};
    wheel.push(point);
    requestAnimationFrame(() => {point.frame_ms = performance.now() - event.timeStamp; point.next = owner.scrollTop;});
  };
  const on_input = event => {
    if (event.isTrusted) requestAnimationFrame(() => edits.push(performance.now() - event.timeStamp));
  };
  const on_click = event => { if (event.isTrusted) { clicks++; samples.push({click:event.target.className, row:event.target.closest('[data-path]')?.dataset.path}); } };
  const observer = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) if (node.matches?.('iframe.visual-code-frame')) mounts++;
      if (record.target === body && record.attributeName === 'contenteditable')
        transitions.push({phase, busy:!!File.inBusyMode, old:record.oldValue, top:owner.scrollTop});
    }
  });
  const sample = label => {
    const sources = Array.from(body.querySelectorAll('pre[lang="latex"],pre[lang="tex"]'));
    const value = {label, html:body.innerHTML.length, busy:!!File.inBusyMode, top:owner.scrollTop,
      sources:sources.length, visible:sources.filter(n => n.querySelector('.CodeMirror')?.offsetHeight > 0).length,
      native:body.querySelectorAll('.md-math-block mjx-container').length,
      blocks:body.querySelectorAll('.md-math-block').length,
      math_fences:body.querySelectorAll('.md-fences-math mjx-container').length,
      frames:body.querySelectorAll('iframe.visual-code-frame').length, mounts};
    samples.push(value);
    return value;
  };
  const original_active = File.isActiveWindow;
  try {
    await wait(() => fs.existsSync(path.join(base, 'window_bounds_ready.json')), 'window ready');
    reqnode(path.join(_options.userDataPath, 'typora_code/assets/update/workspace_update_service.cjs')).check_update = async () => undefined;
    const mixed = path.join(directory, 'mixed.md');
    fs.writeFileSync(mixed, '# Mixed\n\n~~~plantuml\n@startuml\nA -> B: test\n@enduml\n~~~\n\n$$\nx^2\n$$\n', 'utf8');
    const file = path.join(directory, 'equations.md');
    const source = '# Equations\n\nInline $x^2$ and display math.\n\n' + Array.from({length:12}, (_, i) => {
      const expression = '\\frac{a_' + i + '}{b}+\\sqrt{x}';
      return '### Example ' + i + '\n\n~~~' + (i % 2 ? 'tex' : 'latex') + '\n' + expression +
        '\n~~~\n\n$$\n' + expression + '\n$$\n\n';
    }).join('') + '~~~math\nE=mc^2\n~~~\n\nEnd.\n';
    fs.writeFileSync(file, source, 'utf8');
    const loaded = target => File.bundle.filePath === target && !File.isFileLoading();
    await pause(1300);
    const explorer_visible = () => document.querySelector('.workspace-explorer-tree')?.getBoundingClientRect().left > 0;
    for (let attempt = 0; attempt < 2 && !explorer_visible(); attempt++) {
      await send('click', document.querySelector('[data-id="core.file-explorer"]'));
      for (let i = 0; i < 40 && !explorer_visible(); i++) await pause(50);
    }
    const row = name => Array.from(document.querySelectorAll('.workspace-explorer-tree .workspace-explorer-row')).find(n => n.dataset.path === path.join(directory, name));
    await wait(explorer_visible, 'Explorer');
    await pause(450);
    await send('click', document.querySelector('.workspace-explorer-root [data-git-icon="refresh"]').closest('button'));
    await wait(() => row('equations.md')?.getBoundingClientRect().width > 0, 'example row');
    await pause(350);
    document.addEventListener('click', on_click, true);
    document.addEventListener('wheel', on_wheel, true);
    document.addEventListener('input', on_input, true);
    observer.observe(body, {childList:true, subtree:true, attributeFilter:['contenteditable'], attributeOldValue:true});
    phase = 'open';
    await send('click', row('equations.md'));
    await wait(() => loaded(file) && body.querySelector('.md-math-block mjx-container'), 'native equation');
    await pause(1000);
    const start = sample('initial');
    check(clicks > 0 && start.sources === 12, 'Explorer opens paired examples');
    check(start.visible > 0 && start.frames === 0, 'source examples stay visible without diagram frames');
    check(body.querySelector('.md-inline-math mjx-container')?.getBoundingClientRect().width > 0, 'inline math painted');
    phase = 'scroll';
    for (let i = 0; i < 20; i++) await send('wheel', owner, {delta:i < 15 ? -240 : 120});
    const end = sample('scroll');
    check(wheel.length >= 20 && end.top > start.top, 'trusted wheel moves document');
    await pause(500);
    const settled = owner.scrollTop;
    await pause(1200);
    end.idle_drift = owner.scrollTop - settled;
    check(Math.abs(end.idle_drift) < 1, 'idle reading position stable');
    body.lastElementChild.scrollIntoView({block:'end'});
    await pause(650);
    const bottom = sample('bottom');
    check(bottom.math_fences === 1 && !body.querySelector('.md-fences-math .visual-code-view'), 'math fence has one native owner');
    check(!mounts && !transitions.some(t => t.busy) && !bottom.busy, 'no duplicate frames or busy transitions');
    check(bottom.native === 12 && bottom.visible === 12, 'all display equations and source editors rendered after scrolling');
    for (const name of fs.readdirSync(directory).filter(n => /^sample-.*\.md$/i.test(n))) {
      phase = name;
      const target = path.join(directory, name), original = fs.readFileSync(target);
      await files.open_file(target);
      await wait(() => loaded(target), 'chapter loaded');
      const started = performance.now();
      for (const fence of body.querySelectorAll('pre[lang="latex"],pre[lang="tex"]')) {
        fence.scrollIntoView({block:'center'});
        await wait(() => fence.querySelector('.CodeMirror')?.CodeMirror, 'native example editor');
        await pause(45);
      }
      body.lastElementChild.scrollIntoView({block:'end'});
      for (let i=0; i<100 && body.querySelector('.md-math-block:not(:has(mjx-container))'); i++) await pause(50);
      await pause(350);
      const summary = sample(name);
      summary.elapsed_ms = performance.now() - started;
      summary.errors = body.querySelectorAll('mjx-container [data-mml-node="merror"]').length;
      fs.writeFileSync(path.join(base,'chapters.json'),JSON.stringify(samples,null,2));
      check(!summary.errors && !summary.frames && !summary.busy && summary.sources === summary.visible && summary.native === summary.blocks &&
        fs.readFileSync(target).equals(original), 'chapter ' + name);
    }
    if (failures.length) throw Error(failures.join(', '));
    phase = 'edit';
    await files.open_file(path.join(directory, 'front.md'));
    await files.open_file(file);
    await wait(() => loaded(file) && body.querySelector('pre[lang="latex"] .CodeMirror') &&
      body.querySelector('.md-math-block mjx-container'), 'reopen source and equation');
    const label = body.querySelector('pre[lang="latex"] .CodeMirror'), editor = label.CodeMirror;
    label.scrollIntoView({block:'center'});
    await pause(350);
    const before = editor.getValue(), baseline = File.editor.getMarkdown();
    const equation = body.querySelector('.md-math-block mjx-container');
    await send('click', equation);
    await wait(() => body.querySelector('.md-math-block .CodeMirror')?.CodeMirror?.hasFocus(), 'click opens native equation');
    await pause(500);
    const math_editor = body.querySelector('.md-math-block .CodeMirror').CodeMirror;
    const original_tex = math_editor.getValue();
    check(math_editor.hasFocus(), 'equation editor retains focus');
    await send('text', equation, {text:'z'});
    await wait(() => math_editor.getValue() !== original_tex, 'type in equation');
    await pause(250);
    await send('key', equation, {key:8});
    await wait(() => math_editor.getValue() === original_tex, 'restore equation');
    check(math_editor.hasFocus(), 'live equation rendering preserves editor');
    label.scrollIntoView({block:'center'});
    await pause(300);
    await send('click', label.querySelector('.CodeMirror-line'));
    await wait(() => editor.hasFocus(), 'click focuses native code');
    File.isActiveWindow = () => true;
    const previous_inputs = edits.length;
    await send('text', label, {text:'z'});
    await wait(() => editor.getValue() !== before && edits.length > previous_inputs, 'trusted edit in source');
    const changed = File.editor.getMarkdown();
    await send('save_key', label);
    await wait(() => fs.readFileSync(file, 'utf8') === changed, 'save edited source');
    check(changed.includes(editor.getValue()) && !changed.includes('visual-code'), 'saved source contains native edit only');
    await send('key', label, {key:8});
    await wait(() => editor.getValue() === before, 'remove edit');
    await files.save_active();
    check(fs.readFileSync(file, 'utf8') === baseline, 'saved complete Markdown restored');
    sample('saved');
    phase = 'mixed';
    await files.open_file(mixed);
    await wait(() => loaded(mixed) && body.querySelector('.md-math-block mjx-container') &&
      body.querySelector('[data-visual-format="plantuml"][data-visual-state="ready"] iframe'), 'mixed diagram and math');
    await pause(450);
    const frame = body.querySelector('iframe.visual-code-frame');
    const mixed_start = sample('mixed');
    check(mixed_start.native === 1 && mixed_start.frames === 1 && mixed_start.html < 200000 &&
      !mixed_start.busy, 'diagram library stays outside editable HTML');
    document.body.classList.add('qa-unrelated-state');
    await pause(250);
    document.body.classList.remove('qa-unrelated-state');
    await pause(250);
    check(frame?.isConnected && mounts === mixed_start.mounts && !File.inBusyMode, 'unchanged colors preserve adjacent diagram');
  } catch (error) {
    sample('failure');
    failures.push(String(error.stack || error));
  } finally {
    observer.disconnect();
    document.body.classList.remove('qa-unrelated-state');
    File.isActiveWindow = original_active;
    document.removeEventListener('click', on_click, true);
    document.removeEventListener('wheel', on_wheel, true);
    document.removeEventListener('input', on_input, true);
    fs.writeFileSync(path.join(base, 'checks.json'), JSON.stringify({
      status:failures.length ? 'ERROR' : 'PASS', failures, checks, samples, transitions, mounts, wheel, edits, clicks, phase
    }, null, 2));
  }
})();
