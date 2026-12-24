import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
const require=createRequire(import.meta.url),{create_language_support_registry}=require('../src/language_support_registry.cjs'),{acquire_update_lock}=require('../src/workspace_update_service.cjs');
const root=await fs.mkdtemp(path.join(os.tmpdir(),'language_registry_')),community=path.join(root,'community'),settings=path.join(root,'settings'),owned=path.join(root,'languages');
await fs.mkdir(community);await fs.mkdir(path.join(settings,'data'),{recursive:true});
const id='typora_code.language_cmake',file=path.join(community,'plugins.json'),preference=path.join(settings,'data',id+'.json');
await fs.writeFile(file,JSON.stringify({schema:1,plugins:{[id]:{enabled:true,revision:'legacy'},'third.party':{enabled:true,revision:'untouched'}}}));
await fs.writeFile(preference,JSON.stringify({version:1,settings:{installation_directory:path.join(root,'custom'),use_environment:false}}));
const registry=create_language_support_registry({root:owned,community_root:community,settings_root:settings,catalog:[{id}],acquire_lock:acquire_update_lock});
try{
 await registry.migrate();assert.deepEqual(registry.list()[id],{installed:true,enabled:true,use_environment:false,installation_directory:path.join(root,'custom')});
 assert.deepEqual(JSON.parse(await fs.readFile(file,'utf8')).plugins,{'third.party':{enabled:true,revision:'untouched'}});assert.equal(JSON.parse(await fs.readFile(preference)).settings.use_environment,false);
 for(let i=0;i<20;i++){await registry.migrate();await registry.update(id,{enabled:i%2===0});}
 assert.equal(registry.list()[id].enabled,false);assert.equal(registry.list()[id].use_environment,false);
 const updates=Array.from({length:100},(_,index)=>registry.update(id,{iteration:index}));await Promise.all(updates);assert.equal(registry.list()[id].iteration,99);
 const release_download=await acquire_update_lock(owned);try{await registry.update(id,{use_environment:false});assert.equal(registry.list()[id].use_environment,false);}finally{await release_download();}
 await registry.update(id,null);assert.deepEqual(registry.list(),{});await registry.migrate();assert.deepEqual(registry.list(),{});
 await registry.update(id,{enabled:true,use_environment:true});
 await fs.writeFile(file,JSON.stringify({schema:1,plugins:{[id]:{enabled:true},'third.party':{enabled:true}}}));
 await registry.migrate();assert.deepEqual(registry.list(),{},'a stale retry or restored legacy manifest cannot undo removal');
 assert.deepEqual(JSON.parse(await fs.readFile(file,'utf8')).plugins,{'third.party':{enabled:true}});
 await assert.rejects(registry.update('third.party',{enabled:true}));
 await verify_restart();
 console.log('PASS independent language registry: precise legacy migration, retained preferences/third-party state, 20 retries, 100 serialized updates and uninstall.');
}finally{await fs.rm(root,{recursive:true,force:true});}

// Bind the real support service and registry repeatedly over the same private files.
// Only the network, external extractor and renderer shell are fixtures.
async function verify_restart(){
 const compiled=await build({entryPoints:['src/language_support_service.ts'],bundle:true,platform:'node',format:'esm',write:false,plugins:[{
  name:'language-support-shell',setup(builder){
   const imports={
    './workspace_service_loader':'export const load_workspace_service=(load,file)=>load(file);',
    './workspace_i18n':'export const workspace_text=(key,values)=>values?.error||key;',
    './workspace_bootstrap':'export const get_workspace_app=()=>undefined;',
    './workspace_network_settings':'export const read_plugin_network=()=>({});',
    './source_outline_settings':'export const read_source_outline_settings=()=>({});'
   };
   builder.onResolve({filter:/^\.\//},args=>Object.hasOwn(imports,args.path)?{path:args.path,namespace:'shell'}:undefined);
   builder.onLoad({filter:/.*/,namespace:'shell'},args=>({contents:imports[args.path]}));
  }
 }]});
 const module_url='data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].text).toString('base64');
 const {bind_language_support}=await import(module_url);
 const api=require('../src/language_environment_service.cjs'),entry=api.entry_for(id);
 const contents='verified CMake fixture',asset=entry.asset;
 const location=path.join(root,'session'),base=path.join(location,'typora_code','language_environments');
 const notices=[],requests=[];
 let mode='cancel',service;
 const request=async(_url,{file,signal,on_progress})=>{
  requests.push(signal);
  if(mode==='fail')throw Error('offline');
  if(mode==='success')return fs.writeFile(file,contents);
  await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}));
  on_progress(123,456);
  throw Error('late network rejection');
 };
 const extract_zip=async(_zip,destination)=>{
  await fs.mkdir(destination,{recursive:true});await fs.writeFile(path.join(destination,entry.entry),'fixture');
 };
 const services={
  'workspace_update_service.cjs':{acquire_update_lock,download:request},
  'language_environment_service.cjs':{...api,create_language_environment_service:settings=>api.create_language_environment_service({...settings,platform:'win32',arch:'x64',extract_zip})},
  'language_support_registry.cjs':require('../src/language_support_registry.cjs')
 };
 globalThis.window={_options:{userDataPath:location},reqnode:name=>services[path.basename(name)]||require(name)};
 globalThis.requestAnimationFrame=setImmediate;globalThis.cancelAnimationFrame=clearImmediate;
 const row=()=>service.list().find(item=>item.id===id);
 const wait=async condition=>{
  for(let attempt=0;attempt<250;attempt++){
   if(condition())return;
   await new Promise(resolve=>setTimeout(resolve,10));
  }
  assert.fail('Timed out waiting for language job: '+JSON.stringify(row()));
 };
 const core=()=>({app:{},Notice:class {constructor(message){notices.push(message);}}});
 const restart=async()=>{
  await service?.dispose();
  service=bind_language_support(core());
  await service.ready;
 };
 const clean=()=>{
  assert.equal(row().busy,false);assert.equal(row().error,'');assert.equal(row().message,'');assert.deepEqual(notices,[]);
 };
 try{
  entry.asset={...asset,sha256:createHash('sha256').update(contents).digest('hex')};
  await restart();await service.install(id);await wait(()=>requests.length===1);
  await service.cancel(id);clean();assert.equal(requests[0].aborted,true);
  assert.deepEqual(await fs.readdir(path.join(base,'tools/typora_code_tools/cmake')),[]);
  await restart();clean();assert.equal(row().use_environment,false);assert.equal(requests.length,1);
  mode='fail';
  await assert.rejects(service.retry(id),/offline/);assert.match(row().error,/offline/);
  await restart();await wait(()=>!row().busy);assert.match(row().error,/offline/);
  assert.equal(requests.length,3);assert.deepEqual(notices,[],'background failure stays on the affected extension');
  mode='success';await service.retry(id);assert(row().record);assert.equal(row().error,'');
  await restart();assert(row().record);assert.equal(requests.length,4);
  await service.clear(id);clean();
  mode='cancel';
  const pending=service.retry(id);await wait(()=>requests.length===5);
  await service.uninstall(id);await pending;clean();assert(!row().installed);
  await restart();clean();assert(!row().installed);assert.equal(requests.length,5);
  await service.install(id);await wait(()=>requests.length===6);
  const remote=create_language_support_registry({root:base,community_root:community,settings_root:settings,catalog:[{id}],acquire_lock:acquire_update_lock});
  await remote.update(id,{enabled:false});
  await wait(()=>!row().busy);clean();assert.equal(requests[5].aborted,true);
  await restart();clean();assert(!row().enabled);assert.equal(requests.length,6);
  await service.set_enabled(id,true);await wait(()=>requests.length===7);
  const other=(await import(module_url+'#another-window')).bind_language_support(core());
  try{
   await other.ready;assert(other.list().find(item=>item.id===id).busy);
   await other.cancel(id);await wait(()=>!row().busy);clean();
   assert.equal(requests.length,7,'the queued window must not download again after cancellation');
   assert.equal(requests[6].aborted,true);
  }finally{await other.dispose();}
  await restart();clean();assert.equal(requests.length,7);
  const in_flight=service.retry(id);await wait(()=>requests.length===8);await service.dispose();await in_flight;
  assert.equal(requests[7].aborted,true);assert.deepEqual(notices,[]);
  console.log('PASS language restart: cancelled request, late rejection, visible failure, retry, removal, reinstall, cross-window disablement and queued cancellation, disposal.');
 }finally{
  await service?.dispose();entry.asset=asset;
  delete globalThis.window;delete globalThis.requestAnimationFrame;delete globalThis.cancelAnimationFrame;
 }
}
