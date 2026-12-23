// Run on the real core model and Chromium DOM; host editing API is provided by the drag-and-drop fixture.
(async () => {
  const report = {failures: [], idle: {}, tiers: [], layout: {}};
  const verify = (condition, message) => { if (!condition) report.failures.push(message); };
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const workspace = runtime.app.workspace;
  const root = workspace.rootSplit;
  const original_raf = window.requestAnimationFrame;
  let frames = 0;
  window.requestAnimationFrame = callback => original_raf.call(window, time => { frames++; callback(time); });
  try {
    begin(group.tabHeader.getTabById('two.c'));
    for (const position of ['body', 'center', 'limit']) {
      const header = group.tabHeader.containerEl;
      if (position === 'limit') header.scrollLeft = header.scrollWidth;
      const box = header.getBoundingClientRect();
      fire('dragover', position === 'body' ? group.tabContentEl : header,
        position === 'body' ? {} : {clientX: position === 'limit' ? box.right - 2 : box.left + box.width / 2});
      await wait(80);
      const before = frames;
      await wait(240);
      report.idle[position] = frames - before;
      verify(frames === before, 'idle animation remains active: ' + position);
    }
    document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
  } finally { window.requestAnimationFrame = original_raf; }

  // Before deleting the three-column view with unequal widths, validate the first two columns separately; the DOM ratio must correspond to the still alive node.
  const Split = Object.getPrototypeOf(Object.getPrototypeOf(root)).constructor;
  for (const removed_index of [0, 1]) {
    const split = new Split('vertical');
    const nodes = [new group.constructor(), new group.constructor(), new group.constructor()];
    nodes.forEach(node => split.appendChild(node));
    split.sizes = [.5, .3, .2]; split.updatePaneSizes();
    split.removeChild(nodes[removed_index]);
    const expected = [.5, .3, .2].filter((_, i) => i !== removed_index).map(value => value + [.5, .3][removed_index] / 2);
    const actual = split.children.map(node => parseFloat(node.containerEl.style.flexBasis) / 100);
    report.layout['remove_' + removed_index] = actual;
    verify(actual.every((value, i) => Math.abs(value - expected[i]) < 1e-8), 'removed pane redistributes another pane size: ' + removed_index);
    const before = [...split.children];
    split.removeChild(nodes[removed_index]);
    verify(split.children.length === before.length && split.children.every((node, i) => node === before[i]), 'repeated pane removal mutates survivors');
  }

  for (const direction of ['vertical', 'horizontal']) {
    const split = new Split(direction);
    const nodes = [new group.constructor(), new group.constructor(), new group.constructor(), new group.constructor()];
    split.containerEl.style.cssText = 'position:fixed;left:0;top:0;width:1000px;height:1000px;display:flex;z-index:500000;flex-direction:' + (direction === 'vertical' ? 'row' : 'column');
    document.body.append(split.containerEl);
    nodes.forEach(node => {
      node.containerEl.style.setProperty('width','auto','important');
      node.containerEl.style.boxSizing = 'border-box';
      split.appendChild(node);
    });
    split.sizes = [.4,.3,.2,.1]; split.updatePaneSizes();
    const initial = [...split.sizes];
    const handle = nodes[1].resizeHandleEl;
    const next_frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const input = (type, delta = 0, pointerId = 21) => {
      const target = type === 'pointerdown' || type === 'lostpointercapture' ? handle : document;
      const held = type === 'pointerdown' || type === 'pointermove';
      const position = direction === 'vertical' ? {clientX:400+delta,clientY:50} : {clientX:50,clientY:400+delta};
      target.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId,isPrimary:true,button:0,buttons:held?1:0,...position}));
    };
    const measure = () => nodes.map(node => node.containerEl.getBoundingClientRect()[direction === 'vertical' ? 'width' : 'height']);
    const verify_pair = expected => {
      const pixels = measure();
      verify(Math.abs(pixels[0] - expected) < 1 && Math.abs(pixels[1] - (700 - expected)) < 1,
        'resize did not apply the expected adjacent geometry: ' + direction + ' ' + pixels + ' expected ' + expected);
      verify(split.sizes[2] === initial[2] && split.sizes[3] === initial[3], 'resize changed non-adjacent panes: ' + direction);
      verify(split.sizes.every(value => value > 0) && Math.abs(split.sizes.reduce((a,b) => a+b,0)-1) < 1e-8, 'resize produces invalid weights: ' + direction);
    };
    const mutations = [];
    const watch = new MutationObserver(records => mutations.push(...records));
    for (const node of nodes) watch.observe(node.containerEl,{attributes:true,attributeFilter:['style']});
    input('pointerdown');
    for (let i = 1; i <= 1000; i++) input('pointermove',i / 10);
    input('pointermove',-2000,22);
    verify_pair(400);
    await next_frame();
    verify_pair(500);
    mutations.push(...watch.takeRecords());
    report.layout['frame_writes_' + direction] = mutations.map(record => nodes.findIndex(node => node.containerEl === record.target));
    verify(mutations.length === 2 && mutations.every((record, index) => record.target === nodes[index].containerEl),
      'one burst must write only the adjacent pair once: ' + direction);
    input('pointermove',100);
    await next_frame();
    mutations.push(...watch.takeRecords());
    verify(mutations.length === 2, 'unchanged split weights wrote layout again: ' + direction);
    watch.disconnect();
    for (const delta of [-2000, 100, 2000]) {
      input('pointermove',delta);
      await next_frame();
      verify_pair(Math.max(120,Math.min(580,400+delta)));
    }
    input('pointermove',40);
    input('pointerup',60);
    verify_pair(460);
    for (const interrupt of ['pointercancel','lostpointercapture']) {
      input('pointerdown');
      input('pointermove',80);
      input(interrupt);
      input('pointermove',120);
      await next_frame();
      verify_pair(460);
    }
    input('pointerdown');
    input('pointermove',-60);
    window.dispatchEvent(new Event('blur'));
    verify_pair(400);
    input('pointermove',80);
    await next_frame();
    verify_pair(400);
    input('pointerdown');
    input('pointermove',100);
    const replacement = new group.constructor(); split.replaceChild(nodes[0], replacement);
    input('pointerup',140);
    await next_frame();
    verify(Math.abs(split.sizes[0] - initial[0]) < 1e-5, 'pending resize outlived the replaced pane: ' + direction);
    report.layout['replacement_' + direction] = {basis: replacement.containerEl.style.flexBasis, weight: split.sizes[0]};
    verify(Math.abs(parseFloat(replacement.containerEl.style.flexBasis)/100-split.sizes[0]) < 1e-5, 'nested replacement lost parent allocation');
    replacement.containerEl.style.boxSizing = 'border-box';
    split.containerEl.style[direction === 'vertical' ? 'width' : 'height'] = '300px';
    input('pointerdown');
    input('pointerup',100);
    verify(Math.abs(split.sizes[0] - .35) < 1e-5 && Math.abs(split.sizes[1] - .35) < 1e-5,
      'a pair below the minimum total must divide its available space evenly: ' + direction);
    split.containerEl.remove();
  }

  const leaf = second, editor = leaf.view, content = leaf.containerEl, draft = editor.draft;
  let open_count = 0, close_count = 0;
  const original_open = editor.open, original_close = editor.close;
  editor.open = function (...args) { open_count++; return original_open.apply(this, args); };
  editor.close = function (...args) { close_count++; return original_close.apply(this, args); };
  group.toggleTab(leaf.state.path); workspace.activeLeaf = leaf;
  open_count = close_count = 0;
  const initial_nodes = root.containerEl.querySelectorAll('*').length;
  try {
    for (const rounds of [20, 100, 1000]) {
      const times = [], start = performance.now(), open_before = open_count, close_before = close_count;
      for (let i = 0; i < rounds; i++) {
        const tick = performance.now();
        // Split in four directions and merge back; keep one stable original group, do not create 1000 concurrent windows.
        const target = runtime.split_workspace_group(leaf, ['right', 'down', 'left', 'up'][i % 4]);
        runtime.move_workspace_leaf(leaf, target, 0, workspace);
        runtime.move_workspace_leaf(leaf, group, i % 2 ? 0 : group.children.length, workspace);
        if (leaf.parent !== group || leaf.view !== editor || leaf.containerEl !== content || editor.draft !== draft)
          throw Error('Split/merge changed leaf, editor or draft');
        const ids = group.children.map(node => node.state.path).join();
        if ([...group.tabHeader.container.children].map(node => node.dataset.id).join() !== ids ||
            group.children.some((node, index) => group.tabContentEl.children[index] !== node.containerEl))
          throw Error('Model/header/content order diverged');
        times.push(performance.now() - tick);
        // After each transaction, let the event loop handle the observer, drawing, and cancellation; do not squeeze 1000 times into the same long task.
        await wait(0);
      }
      times.sort((a, b) => a - b);
      report.tiers.push({rounds, elapsed_ms: performance.now() - start, max_round_ms: times.at(-1), p95_round_ms: times[Math.floor(rounds * .95)],
        opens: open_count - open_before, closes: close_count - close_before, dom_nodes: root.containerEl.querySelectorAll('*').length});
      verify(root.containerEl.querySelectorAll('*').length === initial_nodes, 'split/merge leaks DOM at tier ' + rounds);
      verify(root.children.length === 2 && root.children.includes(group) && root.children.includes(other), 'split/merge leaks groups at tier ' + rounds);
    }
    // Only rearrange active tabs should not close/open the editor, much less reload the document content.
    open_count = close_count = 0;
    for (let i = 0; i < 1000; i++) runtime.move_workspace_leaf(leaf, group, i % 2 ? 0 : group.children.length, workspace);
    report.reorder = {rounds: 1000, opens: open_count, closes: close_count};
    verify(!open_count && !close_count, 'active reorder reopens the editor');
  } finally { editor.open = original_open; editor.close = original_close; }
  return report;
})()
