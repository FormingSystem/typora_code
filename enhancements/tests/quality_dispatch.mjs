import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {read_test_catalog, repository_root} from '../scripts/check_test_catalog.mjs';
import {parse_quality_options, select_suites, quality_command, check_native_evidence, measured_iterations, reported_skip, sha256} from '../scripts/quality_dispatch.mjs';

import {timing_ms, performance_samples} from '../scripts/performance_receipts.mjs';

const suites = read_test_catalog().suites;
const by_id = id => {
  const entry=suites.find(test=>test.id===id);
  assert(entry, id);
  return entry;
};
const ui = by_id('TC-workspace-colors-ui'), git = by_id('TC-git-interactions-native-001');
const options = parse_quality_options(['--ids', git.id+','+ui.id, '--requirement', 'R088']);
assert.deepEqual(select_suites(suites, options).map(entry=>entry.id), [git.id]);
assert.throws(()=>select_suites(suites,{ids:ui.id+',unknown'}));
assert.throws(()=>parse_quality_options(['--ids',ui.id,'--id',git.id]));
assert.throws(()=>parse_quality_options(['--requirement','--list']));
assert.equal(measured_iterations('fixture\n{"status":"PASS","stress":{"iterations":20}}',null,20),20);
assert.equal(measured_iterations('output\n{\n  "status":"PASS",\n  "iterations":100\n}\n[UI PASS]',null,100),100);
assert.throws(()=>measured_iterations('{"iterations":20}\n{"status":"PASS"}',null,20),/压力轮数/);
assert.throws(()=>measured_iterations('{"status":"PASS","iterations":20}',null,100),/档位/);
assert.throws(()=>measured_iterations('{"status":"PASS","iterations":100}',[{checks:[]}],100),/压力轮数/);
assert.equal(measured_iterations('',[{checks:[{iterations:100}]}],100),100);
assert.equal(reported_skip("SKIP: requires Windows"), "SKIP: requires Windows");
assert.equal(reported_skip('[UI PASS] title\n{"status":"PASS"}'), undefined);
const colors = path.basename(ui.script);
const command = entry => quality_command(entry,new Set([colors]));
assert.deepEqual(command(ui).args.map(value=>path.basename(value)), ['test_ui.mjs',colors]);
assert.equal(command(by_id('TC-remote-unit')).kind,'node');
assert.equal(command(by_id('TC-remote-ssh-accounts')).kind,'node');
assert.throws(()=>command({script:'enhancements/scripts/unknown.cjs'}));
for (const entry of [git,by_id('TC-git-images-native-001'),by_id('TC-git-markdown-diff-native-001')]) {
  const native=command(entry);
  assert.equal(native.command,'powershell');
  assert.equal(native.kind,'native');
  assert.deepEqual(native.args.slice(-2),['-fixture',path.basename(entry.fixture??entry.script)]);
}

const durations = Array.from({length:20}, (_,i) => 20-i);
assert.deepEqual(timing_ms(durations,'frames'),{count:20,median:10.5,p95:19,max:20});
assert.equal(durations[0],20);
assert.deepEqual(timing_ms([0,0,400],'frames'),{count:3,median:0,p95:400,max:400});
for (const bad of [[],[null],[Infinity],[-1],[undefined],[NaN],['4']]) {
  assert.throws(()=>timing_ms(bad,'missing'),/missing/);
}
const preview_profile = command(by_id('TC-search-preview-native-001'));
assert.equal(preview_profile.performance_metrics,true);
const wheel_samples = ['markdown','markdown','source','markdown'].map(kind => ({
  kind, trusted:true, first_frame_ms:3, scroll_tail_ms:10
}));
assert.equal(performance_samples(preview_profile.fixture,{wheel_samples})[2].scroll_tail_ms,10);
for(const bad of [{first_frame_ms:0,scroll_tail_ms:null},{trusted:false},{scroll_tail_ms:1},{kind:'markdown'}]){
  const broken=structuredClone(wheel_samples);
  Object.assign(broken[2],bad);
  assert.throws(()=>performance_samples(preview_profile.fixture,{wheel_samples:broken}),/performance sample/);
}
const phase={frames:24,max_gap_ms:35,pending_ms:3,over_50_ms:0};
const edit={...phase,scans:0,reader_queries:0,diagram_queries:0,bounds:125,styles:82,height_reads:0,copy_writes:0,refreshes:0};
const sample={open:phase,focus:phase,edit,reveal:phase,scroll:phase,idle:phase,
  undo:{native:true,cm:true,connected:true}, chars:43010,fence_nodes:34,busy:true,placeholder:true,open_frame_ms:300,editor_ms:20,ready_ms:100,click_ms:6,focus_ms:4,
  input:Array.from({length:24},()=>({dispatch_ms:1,model_ms:3,frame_ms:5,model_frame_ms:6})),
  bursts:[1,-1].map(direction=>({delta:direction,tail_ms:6,wheel:[{frame_ms:4,move_ms:5},{frame_ms:3}]}))};
const fences={samples:['tall',1,20,100,1000,'deep'].map(name=>structuredClone({...sample,name}))};
const fence_profile=command(by_id('TC-fence-response-native-001'));
const read_fences=data=>performance_samples(fence_profile.fixture,data);
assert.equal(read_fences(fences)[0].input.model_frame_ms.count,24);
for(const corrupt of [
  rows=>rows[5].placeholder=false, rows=>delete rows[2].editor_ms, rows=>rows[2].editor_ms=101,
  rows=>rows.pop(), rows=>rows[2].name=1, rows=>rows[1].focus.frames=0,
  rows=>rows[3].input.pop(), rows=>rows[2].input[2].model_frame_ms=2,
  rows=>rows[1].undo.native=false, rows=>rows[3].bursts[0].delta=-1,
  rows=>rows[4].bursts.pop(), rows=>delete rows[0].bursts[1].wheel[0].move_ms
]){
  const broken=structuredClone(fences);
  corrupt(broken.samples);
  assert.throws(()=>read_fences(broken),/performance sample/);
}

const drag_fixture=command(by_id('TC-sidebar-resize-native-001')).fixture;
const drag_samples=['short','paragraphs','fences_20','fences_100','fences_1000','split_1000','activity_down','activity_up'].map(name=>{
  const activity=name.startsWith('activity'),leg={inputs:8,responses:6,cleared:150,markers:[50]};
  const legs=activity?[leg]:[leg,{...leg}];
  return {name,legs,inputs:legs.length*8,trusted:legs.length*8,latencies:Array(legs.length*6).fill(12),
    updates:[15,16,17],gaps:[12,18],tail_ms:15,rects:40,slot_reads:activity?12:0,refresh:1};
});
const read_drags=samples=>performance_samples(drag_fixture,{samples});
assert.equal(read_drags(drag_samples)[5].update_gap_ms.median,16);
for(const corrupt of [
  rows=>rows.splice(5,1),rows=>rows[7].name=rows[6].name,rows=>rows[1].updates=[],
  rows=>rows[5].legs.pop(),rows=>rows[2].legs[0].inputs++,rows=>rows[4].refresh=null,
  rows=>delete rows[6].legs[0].cleared,rows=>rows[7].legs[0].markers=[],rows=>rows[7].slot_reads=0
]){
  const broken=structuredClone(drag_samples);
  corrupt(broken);
  assert.throws(()=>read_drags(broken),/performance sample/);
}

const edit_fixture='code_edit_stability_native.js';
const saves={cycles:1,trusted_inputs:1,input_frames:[11],samples:['initial','edit 0','settled'].map(stage=>({stage,node_count:25,write_children:10}))};
assert.equal(performance_samples(edit_fixture,saves).heap_bytes,null);
assert.equal(performance_samples(edit_fixture,saves).nodes.settled,25);
assert.throws(()=>performance_samples(edit_fixture,{...saves,input_frames:[]}),/performance sample/);

const directory=fs.mkdtempSync(path.join(os.tmpdir(),'quality_native_receipt_'));
const id=crypto.randomUUID().replaceAll('-',''), case_root=path.join(directory,id);
const mark=(file, value)=>fs.writeFileSync(path.join(case_root,file),JSON.stringify(value));
try {
  fs.mkdirSync(case_root);
  const native=command(git), asset='candidate', start=Date.now()-100;
  const log='Native evidence: '+path.join('native-cases','native',id);
  const setup={asset_manifest_sha256:asset,fixture_sha256:sha256(fs.readFileSync(path.join(repository_root,native.fixture)))};
  const marker={id,state:'cleaned',created:Date.now()/1000};
  const verify=()=>check_native_evidence(log,native,asset,start,directory);
  mark('test_artifacts.json',marker);
  mark('setup.json',setup);
  assert.throws(verify,/检查结果/);
  mark('checks.json',{status:'ERROR',checks:['started']});
  assert.throws(verify,/未通过/);
  mark('checks.json',{status:'PASS',checks:['disk']});
  assert.equal(verify()[0].checks[0].checks,1);
  const preview_hash=sha256(fs.readFileSync(path.join(repository_root,preview_profile.fixture)));
  const verify_preview=()=>check_native_evidence(log,preview_profile,asset,start,directory);
  mark('setup.json',{...setup,fixture_sha256:preview_hash});
  mark('checks.json',{status:'PASS',checks:['motion'],wheel_samples:wheel_samples.slice(0,2)});
  assert.throws(verify_preview,/performance sample/);
  mark('checks.json',{status:'PASS',checks:['motion'],wheel_samples});
  assert.equal(verify_preview()[0].checks[0].performance[2].first_frame_ms,3);
  mark('setup.json',{...setup,fixture_sha256:'other'});
  assert.throws(verify,/不匹配/);
  mark('setup.json',setup);
  mark('test_artifacts.json',{...marker,state:'running'});
  assert.throws(verify,/不匹配/);
  mark('test_artifacts.json',{...marker,created:(start-86400000)/1000});
  assert.throws(verify,/不匹配/);
} finally {
  assert.equal(path.dirname(directory),os.tmpdir());
  fs.rmSync(directory,{recursive:true,force:true});
}
console.log('PASS quality dispatch: exact filters, entry points, native result, source identity, run lifetime and cleanup');
