// Compare the production reading surfaces using one document and two distinct media colors.
(async () => {
  const fs = reqnode('fs'), path = reqnode('path');
  const base = __CASE_ROOT__, workspace = path.join(base, 'workspace');
  const checks = [], observations = {};
  const record = (status, error) => fs.writeFileSync(path.join(base, 'checks.json'), JSON.stringify({status, checks, observations, error}, null, 2));
  const wait = async (test, label) => {
    for (let attempt = 0; attempt < 300; attempt++) {
      if (test()) { checks.push(label); return; }
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw Error(label);
  };
  const core = window[Symbol.for('typora-code:workspace')];
  const files = core.app[Symbol.for('linux-note.workspace-files@v1')].host;
  const doc = path.join(workspace,'media.md'), asset = 'green box.svg';
  const markdown = ['# Reading media', '', '[Preview this document](media.md)', '',
    '![Green square](green%20box.svg)', '', '```mermaid', 'flowchart LR',
    '  A[Start] --> B[Finish]', '  style A fill:#ff00ff', '```', ''].join('\n');
  const palette = canvas => {
    if (!canvas || !canvas.width || !canvas.height) return {};
    const data = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    let green = 0, magenta = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i+3] < 100) continue;
      if (data[i] < 65 && data[i+1] > 180 && data[i+2] < 65) green++;
      if (data[i] > 170 && data[i+1] < 90 && data[i+2] > 170) magenta++;
    }
    return {green, magenta};
  };
  try {
    fs.writeFileSync(path.join(workspace,asset), '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="96"><rect width="192" height="96" fill="#00ff00"/></svg>');
    fs.writeFileSync(doc, markdown, 'utf8');
    await wait(() => fs.existsSync(path.join(base,'window_bounds_ready.json')), 'private window is ready');
    await wait(() => document.documentElement.getAttribute('data-linux-note-reading-navigation') === 'ready', 'workspace navigation is ready');
    observations.renderer = document.baseURI;
    observations.navigation = {initial:File.bundle.filePath,dirty:File.changeCounter?.isDocumentEdited?.(),leaf:core.app.workspace.activeLeaf?.state.path};
    const script_url = new URL('./lib.asar/diagram/mermaid.min.js', document.baseURI);
    observations.built_in_library = await fetch(script_url).then(response => [response.status,response.ok], error => String(error));
    await files.open_file(doc);
    const main = document.querySelector('#write');
    const diagram = root => root?.querySelector('.md-diagram-panel-preview svg, .lookup-diagram svg');
    const image = root => root?.querySelector('img[alt="Green square"], .md-image img');
    await wait(() => image(main)?.naturalWidth === 192, 'active editor decodes the relative image');
    await wait(() => diagram(main)?.textContent.includes('Finish'), 'active editor renders the Mermaid labels');
    const current_diagram = diagram(main);
    observations.native_nodes = current_diagram.querySelectorAll('.node').length;
    const canvas = () => document.querySelector('content .linux-note-reading-minimap canvas');
    await wait(() => {
      observations.minimap = palette(canvas());
      return observations.minimap.green > 0 && observations.minimap.magenta > 0;
    }, 'right minimap paints both the actual image and the authored Mermaid node color');
    const link = main.querySelector('a[href="media.md"]');
    link.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true,button:0}));
    const range = document.createRange();
    range.selectNodeContents(link);
    getSelection().removeAllRanges(); getSelection().addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    const reader = () => document.querySelector('.workspace-link-dock .workspace-lookup-markdown')?.shadowRoot;
    await wait(() => image(reader())?.naturalWidth === 192, 'link preview decodes the same image from the document directory');
    await wait(() => diagram(reader())?.textContent.includes('Finish'), 'link preview renders the Mermaid labels');
    observations.preview_nodes = diagram(reader()).querySelectorAll('.node').length;
    await wait(() => observations.native_nodes === 2 && observations.preview_nodes === 2, 'both readers show both flowchart nodes');
    await wait(() => File.bundle.filePath === doc && fs.readFileSync(doc,'utf8') === markdown, 'preview preserves the active file and Markdown');
    const media_leaf = core.app.workspace.activeLeaf;
    const second = path.join(workspace,'second.md');
    fs.writeFileSync(second, '# Other pane\n', 'utf8');
    await files.open_file(second, undefined, 'right');
    const split = () => media_leaf.view.containerEl;
    await wait(() => !media_leaf.view.isEditor() && split().matches('.typ-markdown-preview'), 'previous editor becomes the live read-only split');
    await wait(() => image(split())?.naturalWidth === 192, 'inactive split decodes the relative image');
    split().querySelector('pre')?.scrollIntoView({block:'center'});
    await wait(() => diagram(split())?.textContent.includes('Finish'), 'inactive split renders the same Mermaid flowchart');
    record('PASS');
  } catch (error) { record('ERROR', String(error.stack || error)); }
})();
