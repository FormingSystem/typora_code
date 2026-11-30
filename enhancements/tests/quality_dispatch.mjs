import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {read_test_catalog, repository_root} from '../scripts/check_test_catalog.mjs';
import {parse_quality_options, select_suites, quality_command, check_native_evidence, measured_iterations, reported_skip, sha256} from '../scripts/quality_dispatch.mjs';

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
