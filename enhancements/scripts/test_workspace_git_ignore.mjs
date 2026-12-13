import './fixture_locale.cjs';
import assert from 'node:assert/strict';
import {build} from 'esbuild';

const bundle=await build({entryPoints:['src/workspace_git_ignore.ts'],bundle:true,platform:'node',format:'esm',write:false});
const {ignored_paths,create_ignore_decorations}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const record=(path,pattern='*.tmp')=>['.gitignore','1',pattern,path,''].join('\0');
const names=['./one two.tmp','./例\n子.tmp','./keep.tmp','./!important'];
const matches=await ignored_paths(async(cwd,args,{stdin})=>{
  assert.equal(cwd,'repo');
  assert.deepEqual(args,['check-ignore','-v','-z','--stdin']);
  assert.equal(stdin,names.join('\0')+'\0');
  return record(names[0])+record(names[1])+record(names[2],'!keep.tmp')+record(names[3],'\\!important')+record('unknown');
},'repo',new Map(names.map(name=>[name,name])));
assert.deepEqual([...matches],[names[0],names[1],names[3]]);

const timers=new Map(),calls=[],painted=[];
let serial=0,canceled=0;
globalThis.window={
  setTimeout(fn,delay){assert.equal(delay,500);timers.set(++serial,fn);return serial;},
  clearTimeout(id){timers.delete(id);}
};
const tick=()=>{
  assert.equal(timers.size,1);
  const fn=[...timers.values()][0];
  timers.clear();
  fn();
};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const view=create_ignore_decorations((path,value)=>painted.push([path,value]),()=>({
  run:(cwd,args,{stdin})=>new Promise((resolve,reject)=>calls.push({cwd,stdin,resolve,reject})),
  cancel(){canceled++;}
}));
const rows=(cwd,count)=>new Map(Array.from({length:count},(_,i)=>[cwd+'/'+i,{cwd,relative:'./'+i}]));
for(let i=1;i<=20;i++)view.update('first',rows('first',i));
tick();
assert.equal(calls.length,1);
assert.equal(calls[0].stdin.split('\0').length,21);
view.update('second',rows('second',2));
assert.equal(canceled,1);
calls[0].resolve(record('./0'));
await flush();
assert.deepEqual(painted,[]);
tick();
calls[1].resolve(record('./1'));
await flush();
assert.deepEqual(painted,[['second/0',false],['second/1',true]]);
view.update('second',rows('second',2));
assert.equal(timers.size,0);
view.update('second',rows('second',3));
tick();
assert.equal(calls[2].stdin,'./2\0');
calls[2].reject(Error('not a repository'));
await flush();
assert.deepEqual(painted.at(-1),['second/2',false]);
view.invalidate();
tick();
calls[3].reject(Object.assign(Error('no match'),{code:1}));
await flush();
assert(painted.slice(-3).every(([,value])=>!value));
view.invalidate();
view.reset();
assert.equal(timers.size,0);
console.log('PASS ignore batching, NUL paths, exceptions, invalidation, cancellation and stale workspaces');
