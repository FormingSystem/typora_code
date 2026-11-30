import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const entry = fileURLToPath(new URL('../src/workspace_search_matcher.ts', import.meta.url));
const bundle = await build({entryPoints:[entry], bundle:true, platform:'node', format:'esm', write:false});
const {collect_search_matches,current_search_target} = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const text = 'intro\r😀 hit\r\nsecond hit\nhit';
const matches = query => collect_search_matches(text, {query}).matches;
const range = match => [match.start, match.end, match.line, match.column, match.end_line, match.end_column];

assert.deepEqual(matches('hit').map(range), [
  [9,12,2,4,2,7],
  [21,24,3,8,3,11],
  [25,28,4,1,4,4],
]);
const [multiline] = matches('hit\nsecond');
assert.deepEqual(range(multiline),[9,20,2,4,3,7]);
assert.equal(text.slice(multiline.start,multiline.end), 'hit\r\nsecond');
const at_line_start = collect_search_matches('😀\na', {query:'^', regex:true}).matches;
assert.deepEqual(at_line_start.map(range), [[0,0,1,1,1,1],[3,3,2,1,2,1]]);
const crlf = '😀\r\na';
const anchored = collect_search_matches(crlf,{query:'^',regex:true}).matches;
assert.deepEqual(anchored.map(range), [[0,0,1,1,1,1],[3,3,1,3,1,3],[4,4,2,1,2,1]]);
assert.deepEqual(current_search_target(crlf,anchored[1]), {line:1,column:3,end_line:1,end_column:3,expected_text:''});
for (const [query,expected_text] of [['\r',''],['\n','\r\n']]) {
  const [part] = collect_search_matches(crlf,{query,regex:true}).matches;
  assert.equal(part.text,query);
  assert.equal(current_search_target(crlf,part).expected_text,expected_text);
}
assert.equal(current_search_target('😀A\na',anchored[1]),undefined);
console.log('Search hit offsets, UTF-16 columns and end-exclusive ranges verified across mixed line endings.');
