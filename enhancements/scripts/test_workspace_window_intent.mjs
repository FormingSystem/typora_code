import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {build} from 'esbuild';

const compiled = await build({entryPoints:['src/workspace_window_intent.ts'], bundle:true, write:false, format:'esm'});
const {image_window_token, window_transfer_token} = await import(
  'data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].contents).toString('base64')
);
const token = randomUUID();
const image = '#typora-code-image-' + token;
const transfer = '#typora-code-window-' + token;
assert.equal(image_window_token(undefined, image), token);
assert.equal(window_transfer_token('', transfer), token);
assert.equal(image_window_token('document.md', image), '');
assert.equal(image_window_token('', transfer), '');
assert.equal(window_transfer_token('', image), '');
for (const anchor of ['', '#section', '#typora-code-image-', '#typora-code-image-not-a-uuid', image + '/extra']) {
  assert.equal(image_window_token('', anchor), '', anchor);
}
console.log('Image-viewer intent is exclusive to an empty native window with its complete image transfer token.');
