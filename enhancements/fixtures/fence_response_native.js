// R071.9: use the native text surface and a paced burst in a private Windows desktop.
(async () => {
  const fs = reqnode('fs'), path = reqnode('path'), base = __CASE_ROOT__;
  const dir = path.join(base, 'workspace');
  const core = window[Symbol.for('typora-code:workspace')];
  const files = core.app[Symbol.for('linux-note.workspace-files@v1')].host;
  const owner = document.querySelector('content'), root = document.querySelector('#write');
  const now = () => performance.now(), pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  const checks = [], samples = [], cleanups = [];
  const assert = (value, label) => { if (!value) throw Error(label); checks.push(label); };
  const report = (status, error) => fs.writeFileSync(path.join(base, 'checks.json'), JSON.stringify({status, error, checks, samples}, null, 2));
  const wait = async (test, label) => {
    for (let i = 0; i < 500; i++) { if (test()) return; await pause(20); }
    throw Error(label);
  };
  const reference = fs.existsSync(path.join(base,'baseline'));
  const percentile = (events, key) => {
    const values = events.map(item => item[key]).filter(Number.isFinite).sort((a,b) => a-b);
    return values[Math.ceil(values.length * .95)-1];
  };
  let seq = 0, active, phase, previous, frame_id;
  const send = async (kind, x, y, options = {}) => {
    const id = ++seq;
    fs.writeFileSync(path.join(base, 'native_input_request.json'), JSON.stringify({id, kind, x, y, width:innerWidth, height:innerHeight, ...options}));
    await wait(() => {
      try {
        const receipt = JSON.parse(fs.readFileSync(path.join(base, 'native_input_result.json'), 'utf8').replace(/^\uFEFF/, ''));
        return receipt.id === id && receipt.delivered;
      } catch { return false; }
    }, kind + ' delivery');
  };
  const tick = () => {
    if (!frame_id) return;
    const time = now();
    if (phase && previous) {
      phase.frames++;
      if (time - previous > 50) phase.over_50_ms++;
      phase.max_gap_ms = Math.max(phase.max_gap_ms, time - previous);
    }
    previous = time;
    frame_id = requestAnimationFrame(tick);
  };
  const start = name => {
    previous = now();
    phase = active[name] = {label:name, start:previous, frames:0, over_50_ms:0, max_gap_ms:0, scans:0, reader_queries:0, diagram_queries:0, bounds:0, fence_bounds:0, height_reads:0, styles:0, copy_writes:0, refreshes:0};
    window.fence_trace?.start();
  };
  const stop = () => {
    const end = now();
    // A long task at the phase boundary may still be blocking the next frame.
    phase.pending_ms = end - previous;
    phase.duration_ms = end - phase.start;
    assert(phase.frames > 0, active.name + ' observed frames in ' + phase.label);
    delete phase.start;
    phase.trace = window.fence_trace?.stop();
    phase = undefined;
  };
  const wrap = (object, key, record) => {
    const original = object[key];
    if (!original) return;
    object[key] = function(...args) { if (phase) record(this, args); return original.apply(this, args); };
    cleanups.push(() => {object[key] = original;});
  };
  const listen = (type, fn) => {
    window.addEventListener(type, fn, true);
    cleanups.push(() => window.removeEventListener(type, fn, true));
  };
  const tall_code = () => {
    const padding = 'Some text for scrolling.\n\n'.repeat(60);
    const lines = Array.from({length:1000},(_,i) => 'constexpr int value_' + String(i).padStart(4,'0') + ' = 123; // sample');
    return '# C++\n\n' + padding + '~~~cpp\n' + lines.join('\n') + '\n~~~\n\n' + padding;
  };
  const generated = count => {
    const code = i => '~~~cpp\nint v' + i + ' = ' + i + ';\n~~~\n\n';
    const filler = '正文测试，阅读时保留代码和段落。';
    const sections = count === 1 ? 100 : count;
    const length = Math.floor(43000 / sections);
    return '# Sample\n\n' + Array.from({length:sections}, (_, i) => {
      const block = count > 1 || i === 49 ? code(i) : '';
      return block + filler.repeat(Math.ceil(length / filler.length)).slice(0, length - block.length - 2) + '\n\n';
    }).join('');
  };
  try {
    reqnode(path.join(_options.userDataPath, 'typora_code/assets/update/workspace_update_service.cjs')).check_update=async()=>undefined;
    await wait(() => fs.existsSync(path.join(base, 'window_bounds_ready.json')) && document.documentElement.dataset.linuxNoteTyporaEnhancements === 'ready', 'ready');
    await pause(900);
    wrap(Element.prototype, 'getBoundingClientRect', node => {
      phase.bounds++;
      if (node.tagName === 'PRE' && node.classList.contains('md-fences')) phase.fence_bounds++;
    });
    wrap(window, 'getComputedStyle', () => phase.styles++);
    wrap(Document.prototype, 'querySelectorAll', (_, [selector]) => {
      if (typeof selector !== 'string') return;
      if (selector.startsWith('.md-fences')) phase.scans++;
      if (selector.includes('.typ-markdown-preview') || selector === '#typora-source .CodeMirror') phase.reader_queries++;
    });
    wrap(Element.prototype, 'querySelectorAll', (node, [selector]) => {
      if (node === root && typeof selector === 'string' && selector.includes('.md-diagram-panel-preview svg')) phase.diagram_queries++;
    });
    wrap(CodeMirror.prototype, 'refresh', () => phase.refreshes++);
    const height = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight');
    Object.defineProperty(Element.prototype, 'scrollHeight', {...height, get() {
      if (phase && (this.className === 'CodeMirror-scroll' || this.className === 'CodeMirror-sizer')) phase.height_reads++;
      return height.get.call(this);
    }});
    cleanups.push(() => Object.defineProperty(Element.prototype, 'scrollHeight', height));
    const observer = new MutationObserver(records => {
      if (phase) for (const item of records) if (item.target.classList.contains('reading-code-copy')) phase.copy_writes++;
    });
    observer.observe(document.body, {subtree:true, attributes:true, attributeFilter:['hidden']});
    cleanups.push(() => observer.disconnect());
    let typing, click, rolling;
    listen('mousedown', event => {
      if (event.isTrusted && click && click.node.contains(event.target)) {
        const record = click;
        record.stamp = event.timeStamp;
        requestAnimationFrame(() => {record.frame_ms = now() - event.timeStamp;});
      }
    });
    listen('focusin', event => {
      if (click?.stamp && click.node.contains(event.target)) click.focus_ms = now() - click.stamp;
    });
    listen('input', event => {
      if (!event.isTrusted || !typing || !typing.node.contains(event.target)) return;
      const item = {dispatch_ms:now() - event.timeStamp, stamp:event.timeStamp};
      typing.events.push(item);
      requestAnimationFrame(() => {item.frame_ms = now() - item.stamp;});
    });
    listen('wheel', event => {
      if (!event.isTrusted || !rolling) return;
      const item = {stamp:event.timeStamp, top:owner.scrollTop};
      rolling.wheel.push(item);
      requestAnimationFrame(() => {item.frame_ms = now() - item.stamp;});
    });
    listen('scroll', event => {
      if (!rolling || event.target !== owner) return;
      rolling.last = now();
      for (const item of rolling.wheel) if (item.move_ms === undefined && item.top !== owner.scrollTop) item.move_ms = rolling.last - item.stamp;
    });
    frame_id = requestAnimationFrame(tick);
    const real = ['chapter1','chapter2'].filter(name => fs.existsSync(path.join(dir, name + '.md')));
    const scenarios = fs.existsSync(path.join(base,'only')) ? real : ['tall',1,20,100,1000,'deep',...real];
    assert(scenarios.length, 'nonempty test matrix');
    let previous_editor;
    for (const name of scenarios) {
      const file = path.join(dir, name + '.md');
      if (name === 'tall') fs.writeFileSync(file,tall_code(),'utf8');
      // Match long documents that trigger the native busy-mode placeholder queue.
      if (name === 'deep') {
        const source = Array.from({length:110}, (_, i) =>
          '## Example ' + i + '\n\n~~~cpp\n' + Array.from({length:10}, (_, j) =>
            'int sample_' + i + '_' + j + ' = ' + j + ';').join('\n') + '\n~~~\n\n' +
          'Read the example before continuing.\n\n'.repeat(16)
        ).join('');
        fs.writeFileSync(file, source, 'utf8');
      }
      if (typeof name === 'number') fs.writeFileSync(file, generated(name), 'utf8');
      active = {name}; samples.push(active);
      const started = now();
      start('open');
      await files.open_file(file);
      await wait(() => !File.isFileLoading() && File.bundle.filePath === file && root.querySelector('.md-fences[lang="cpp"]'), 'open ' + name);
      await frame();
      active.open_frame_ms = now() - started;
      const mode = node => node?.querySelector('.CodeMirror')?.CodeMirror?.getOption('mode');
      const cpp = '.md-fences[lang="cpp"]';
      const blocks = [...root.querySelectorAll(cpp)];
      await pause(950);
      active.initial_highlights = blocks.filter(node => String(mode(node)).includes('textmate')).length;
      stop();
      if (previous_editor) assert(!previous_editor.isConnected, name + ' previous editor released from document');
      if (typeof name === 'number') assert(blocks.length === name, name + ' requested block count');
      const fence = blocks[Math.floor(blocks.length / 2)];
      previous_editor = fence;
      const editor = () => fence.querySelector('.CodeMirror')?.CodeMirror;
      active.initial_editors = root.querySelectorAll('.md-fences .CodeMirror').length;
      active.fences = root.querySelectorAll('.md-fences').length;
      active.cpp = blocks.length;
      active.nodes = root.querySelectorAll('*').length;
      active.chars = File.editor.getMarkdown().length;
      report('RUNNING');
      active.busy = !!File.inBusyMode;
      active.placeholder = !editor() && fence.classList.contains('mock-cm');
      if (name === 'deep') {
        assert(active.busy && active.placeholder, 'exercise a cold busy-mode fence');
      }
      const original = File.editor.getMarkdown();
      start('reveal');
      fence.scrollIntoView({block:'center'});
      await wait(() => editor() && fence.querySelector('.CodeMirror-line')?.getClientRects().length, 'mounted editor ' + name);
      active.editor_ms = now() - phase.start;
      await wait(() => String(mode(fence)).includes('textmate'), 'lazy highlight ' + name);
      active.ready_ms = now() - phase.start;
      // Lazy initialization can replace a placeholder with a much shorter
      // collapsed scroller. Aim the click at the final layout.
      if (name === 'tall') {
        await wait(() => fence.classList.contains('is-code-collapsed'), 'long block collapsed');
        editor().scrollTo(null,0);
        fence.scrollIntoView({block:'center'});
      }
      await pause(710);
      stop();
      const cm = editor(), initial = cm.getValue();
      assert(original === File.editor.getMarkdown(), name + ' mounting does not edit the document');
      if (!reference && name === 'deep') {
        assert(active.editor_ms < 750 && active.ready_ms < 950, 'cold editor avoids the one-second scroll delay');
        assert(!File.editor.fences.scrollEntities.has(fence), 'mounted fence leaves the delayed queue');
      }
      active.editors = root.querySelectorAll('.md-fences .CodeMirror').length;
      report('RUNNING');
      active.live_lines = fence.querySelectorAll('.CodeMirror-line').length;
      active.fence_nodes = fence.querySelectorAll('*').length;
      if (name === 'tall' && !reference) {
        assert(cm.lineCount() === 1000 && active.live_lines < 100, 'bounded line DOM with the complete code model');
      }
      const line = fence.querySelector('.CodeMirror-code .CodeMirror-line').getBoundingClientRect();
      active.line = {x:line.left,y:line.top,height:line.height};
      const x = line.left + 8, y = line.top + line.height / 2;
      assert(fence.contains(document.elementFromPoint(x, y)), name + ' click hits visible code');
      click = {node:fence};
      start('focus');
      await send('click', x, y);
      await wait(() => cm.hasFocus() && click.frame_ms !== undefined, 'focus ' + name);
      active.click_ms = click.frame_ms;
      active.focus_ms = click.focus_ms;
      click = undefined;
      await pause(200);stop();
      assert(Number.isFinite(active.focus_ms) && cm.hasFocus(), name + ' trusted click entered editor');
      const content = File.editor.getMarkdown();
      const text = 'abcdefghijklmnopqrstuvwx', at = cm.indexFromPos(cm.getCursor());
      const expected = initial.slice(0, at) + text + initial.slice(at);
      typing = {node:fence, events:[]};
      const changed = () => {
        const pending = typing.events.filter(item => item.model_ms === undefined);
        for (const item of pending) item.model_ms = now() - item.stamp;
        if (pending.length) requestAnimationFrame(() => {
          for (const item of pending) item.model_frame_ms = now() - item.stamp;
        });
      };
      cm.on('change', changed);
      start('edit');
      await send('text', x, y, {text, spacing_ms:24});
      await wait(() => cm.getValue() === expected, 'model ' + name);
      await pause(550);
      stop();
      cm.off('change', changed);
      active.input = typing.events; typing = undefined;
      assert(active.input.length === text.length && active.input.every(item => item.frame_ms !== undefined && item.model_ms !== undefined && item.model_frame_ms !== undefined), name + ' trusted input count and frames');
      active.input_p95_ms = percentile(active.input, 'model_frame_ms');
      if (!reference) {
        assert(active.edit.scans === 0, name + ' no document fence scan on typing');
        assert(active.edit.reader_queries === 0 && active.edit.diagram_queries === 0, name + ' no document reader or SVG scans on typing');
        assert(Math.max(active.edit.max_gap_ms, active.edit.pending_ms, active.focus.pending_ms) < 200, name + ' no late editing stall');
        assert(active.edit.copy_writes <= 2, name + ' no repeated copy visibility changes');
        assert(active.edit.refreshes === 0, name + ' no editor refresh on typing');
        assert(active.input_p95_ms < 100 && active.focus.max_gap_ms < 200, name + ' input and click frame budgets');
      }
      assert(fence.querySelector('.CodeMirror-code').textContent.includes(text), name + ' visible characters');
      assert(File.editor.getMarkdown().includes(text), name + ' native model contains edit');
      for (let i=0;i<text.length && cm.getValue()!==initial;i++) {
        ClientCommand.undo();
        await pause(90);
      }
      await pause(450);
      active.undo = {cm:cm.getValue()===initial, native:File.editor.getMarkdown()===content, connected:fence.isConnected};
      assert(active.undo.cm && active.undo.native, name + ' undo restores complete document');
      report('RUNNING');
      const bounds = owner.getBoundingClientRect();
      const wheel_x = bounds.left+12, wheel_y = bounds.top+bounds.height/2;
      assert(owner.contains(document.elementFromPoint(wheel_x,wheel_y)), name + ' wheel targets document');
      start('scroll');
      active.bursts = [];
      for (const delta of [-120,120]) {
        const top = owner.scrollTop;
        rolling = {wheel:[]};
        await send('wheel',wheel_x,wheel_y,{delta,pulses:12,spacing_ms:32});
        await pause(500);
        rolling.delta = owner.scrollTop - top;
        assert(rolling.wheel.length >= 2 && rolling.wheel.every(item => Number.isFinite(item.frame_ms)) &&
          rolling.wheel.some(item => Number.isFinite(item.move_ms)) && rolling.delta*delta<0, name + ' scroll moved ' + delta);
        rolling.tail_ms = Math.max(0,rolling.last - rolling.wheel.at(-1).stamp);
        active.bursts.push(rolling);rolling=undefined;
      }
      stop();
      active.wheel_p95_ms = percentile(active.bursts.flatMap(burst=>burst.wheel), 'frame_ms');
      start('idle');await pause(800);stop();
      if (!reference) {
        assert(active.wheel_p95_ms < 100 && active.bursts.every(burst => burst.tail_ms < 250), name + ' wheel and tail budgets');
        assert(!active.idle.scans && !active.idle.refreshes, name + ' no idle scans or refreshes');
      }
      if (name === 'tall') {
        const lines = () => fence.querySelectorAll('.CodeMirror-line').length;
        const all_lines = text => (text.match(/value_[0-9]{4}/gu) || []).join() === initial.match(/value_[0-9]{4}/gu).join();
        const exporter = File.editor.export;
        for (const for_print of [false,true]) {
          const html = await exporter.exportToHTML({forPrint:for_print});
          const doc = new DOMParser().parseFromString(html,'text/html');
          assert(all_lines(doc.querySelector('#write').textContent), 'all 1000 lines exported in order, print=' + for_print);
        }
        window.dispatchEvent(new Event('beforeprint'));
        assert(lines() === 1000, 'all lines mounted for printing');
        window.dispatchEvent(new Event('afterprint'));
        if (!reference) assert(lines() < 100, 'print releases offscreen lines');
        const search = File.editor.searchPanel;
        search.showPanel();await pause(160);search.doSearch('value_0999');
        await wait(() => search.searchStatus?.hits?.length, 'native search finds last line');
        if (cm.getSelection() !== 'value_0999') search.highlightNext();
        await wait(() => cm.getSelection() === 'value_0999' && cm.getViewport().to === 1000, 'native search reveals last line');
        assert(cm.getCursor().line === 999 && cm.getScrollInfo().top > 0, 'last line selected and visible');
        search.closePanel();await pause(120);
        const toggle = fence.querySelector('.linux-note-code-toggle');
        toggle.click();await frame();
        assert(lines() === 1000 && cm.getScrollInfo().top === 0, 'expanding restores the full block at line one');
        toggle.click();await frame();
        if (!reference) assert(lines() < 100, 'collapsing releases offscreen lines');
        assert(cm.getValue() === initial && File.editor.getMarkdown() === content, 'search and export preserve complete source');
      }
      report('RUNNING');
    }
    report('PASS');
  } catch(error) {report('ERROR', String(error.stack || error));}
  finally {cancelAnimationFrame(frame_id);frame_id=0;for(const fn of cleanups.reverse())fn();}
})();
