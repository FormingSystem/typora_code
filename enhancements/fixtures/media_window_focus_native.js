// The private desktop runner changes real HWND input focus between two processes.
(async () => {
  const fs = reqnode('fs'), path = reqnode('path'), base = __CASE_ROOT__;
  const workspace = path.join(base, 'workspace');
  const image_path = path.join(workspace, 'focus.png');
  const document_path = path.join(workspace, 'focus.md');
  const markdown = '# Window focus\n\n![Embedded](focus.png)\n\n[Linked PNG](focus.png)\n';
  const results = [], checks = [], errors = [];
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const full = () => document.querySelector('.reading-media-viewer');
  const read = filename => JSON.parse(fs.readFileSync(path.join(base, filename), 'utf8').replace(/^\uFEFF/, ''));
  const wait = async (condition, label) => {
    for (let step = 0; step < 100; step++) {
      if (condition()) return;
      await pause(50);
    }
    throw Error(label);
  };
  const check = (value, label) => { if (!value) throw Error(label); checks.push(label); };
  let request_id = 0;
  async function input(kind, coordinates = {}) {
    const id = ++request_id;
    fs.writeFileSync(path.join(base, 'native_input_request.json'), JSON.stringify({id, kind, width:innerWidth, height:innerHeight, x:0, y:0, ...coordinates}));
    await wait(() => {
      try { return read('native_input_result.json').id === id; } catch { return false; }
    }, kind + ' response');
    if (!read('native_input_result.json').delivered) throw Error('Private desktop rejected ' + kind);
  }
  async function test_view(name, open, escape) {
    const result = {name, events:[]};
    results.push(result);
    const record = event => result.events.push({type:event.type, trusted:event.isTrusted, focused:document.hasFocus(), viewer:!!full()});
    try {
      await open();
      await wait(() => full()?.querySelector('img')?.naturalWidth === 1600, name + ' fullscreen image ready');
      const viewer = full(), image = viewer.querySelector('img'), canvas = viewer.querySelector('.reading-media-canvas');
      const snapshot = () => ({
        scale: Number(viewer.style.getPropertyValue('--reading-media-scale')),
        x: parseFloat(viewer.style.getPropertyValue('--reading-media-pan-x')),
        y: parseFloat(viewer.style.getPropertyValue('--reading-media-pan-y')),
        src: image.currentSrc
      });
      await wait(() => document.hasFocus() && snapshot().scale > 0, name + ' initial window focus and viewport');
      const initial = snapshot();
      viewer.querySelector('[data-action="zoom-in"]').click();
      const rect = canvas.getBoundingClientRect();
      await input('drag', {x:rect.x + rect.width / 2, y:rect.y + rect.height / 2, dx:80, dy:50, steps:5, interval:12});
      await wait(() => snapshot().scale > initial.scale && snapshot().x > 60 && snapshot().y > 30, name + ' zoom and pan applied');
      result.before = snapshot();
      const embedded = name === 'embedded PNG' ? document.querySelector('#write img[alt="Embedded"]') : null;
      if (embedded) {
        result.source_before = embedded.src;
        // Typora's focus refresh uses whole seconds in its lastModify parameter.
        const second = Math.floor(Date.now() / 1000);
        await wait(() => Math.floor(Date.now() / 1000) > second, 'new host refresh timestamp');
      }
      window.addEventListener('blur', record);
      window.addEventListener('focus', record);
      await input('switch_application');
      await wait(() => result.events.some((e, index) => e.type === 'focus' && e.trusted && e.focused &&
        result.events.slice(0, index).some(prev => prev.type === 'blur' && prev.trusted && !prev.focused)), name + ' trusted cross-application blur and focus');
      await pause(400);
      result.after = snapshot();
      if (embedded) {
        result.source_after = embedded.src;
        const previous = new URL(result.source_before), refreshed = new URL(result.source_after);
        check(refreshed.pathname === previous.pathname && refreshed.searchParams.has('lastModify') &&
          refreshed.searchParams.get('lastModify') !== previous.searchParams.get('lastModify'),
          'Typora refreshed the embedded file URL on return');
      }
      check(full() === viewer && viewer.querySelector('img') === image && image.isConnected &&
        JSON.stringify(result.before) === JSON.stringify(result.after), name + ' returns to the same enlarged image and pan coordinates');
      if (escape) {
        await input('key', {key:27});
      } else {
        const bounds = viewer.querySelector('[data-action="close"]').getBoundingClientRect();
        await input('click', {x:bounds.x + bounds.width / 2, y:bounds.y + bounds.height / 2});
      }
      await wait(() => !full(), name + ' explicit exit');
      checks.push(name + (escape ? ' Escape' : ' close button') + ' returns to the document');
    } catch (error) {
      errors.push(name + ': ' + String(error.stack || error));
    } finally {
      window.removeEventListener('blur', record);
      window.removeEventListener('focus', record);
      full()?.querySelector('[data-action="close"]').click();
    }
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1600; canvas.height = 1000;
    canvas.getContext('2d').fillRect(0,0,800,500);
    const bytes = reqnode('buffer').Buffer.from(canvas.toDataURL('image/png').split(',')[1], 'base64');
    fs.writeFileSync(image_path, bytes);
    fs.writeFileSync(document_path, markdown);
    const app = window[Symbol.for('typora-code:workspace')].app;
    const files = app[Symbol.for('linux-note.workspace-files@v1')].host;
    await wait(() => fs.existsSync(path.join(base, 'window_bounds_ready.json')), 'private host bounds');
    await files.open_file(document_path);
    const double_click = element => element.dispatchEvent(new MouseEvent('dblclick', {bubbles:true, button:0}));
    await test_view('embedded PNG', async () => {
      const source = () => document.querySelector('#write img[alt="Embedded"]');
      await wait(() => source()?.naturalWidth === 1600, 'embedded source');
      double_click(source());
    }, true);
    await test_view('linked PNG', async () => {
      const link = document.querySelector('#write a[href="focus.png"]');
      link.scrollIntoView({block:'start'});
      const entry = () => [...document.querySelectorAll('.reading-image-open')].find(node => node.getAttribute('aria-label')?.includes('Linked PNG'));
      await wait(() => entry() && !entry().disabled && !entry().hidden, 'visible linked source');
      entry().click();
    }, false);
    check(!File.changeCounter.isDocumentEdited() && fs.readFileSync(document_path, 'utf8') === markdown, 'the source Markdown stays clean');
    await files.open_file(image_path);
    await test_view('image tab', async () => {
      const image = () => [...document.querySelectorAll('.workspace-preview-image img')].find(node => node.getClientRects().length && node.naturalWidth === 1600);
      await wait(image, 'active image tab');
      double_click(image());
    }, true);
    check(fs.readFileSync(image_path).equals(bytes), 'the original PNG bytes are preserved');
  } catch (error) {
    errors.push(String(error.stack || error));
  } finally {
    fs.writeFileSync(path.join(base, 'checks.json'), JSON.stringify({status: errors.length ? 'ERROR' : 'PASS', checks, errors, results}, null, 2));
  }
})();
