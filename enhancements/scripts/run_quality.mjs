import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {execFileSync, spawn, spawnSync} from 'node:child_process';
import {read_test_catalog, package_root, repository_root} from './check_test_catalog.mjs';
import {parse_quality_options, select_suites, quality_command, check_native_evidence, measured_iterations, reported_skip, sha256} from './quality_dispatch.mjs';

const options = parse_quality_options(process.argv.slice(2));
const selected = select_suites(read_test_catalog().suites, options);
if (options.list) {
  console.log(selected.map(entry => `${entry.id}\t${entry.level}/${entry.purpose}\t${entry.domain}\t${entry.script}`).join('\n'));
  process.exit(0);
}

const run_id = new Date().toISOString().replace(/[:.]/g,'-') + '_' + crypto.randomBytes(4).toString('hex');
const cache = path.join(repository_root,'.cache');
const output = options['report-dir'] ? path.resolve(repository_root,options['report-dir']) : path.join(cache,'issue_tracking','runs',run_id);
const relative = path.relative(cache,output);
if (!relative || path.isAbsolute(relative) || relative === '..' || relative.startsWith('..'+path.sep)) throw Error('--report-dir 必须位于仓库 .cache/ 下');
for (const directory of [cache, ...relative.split(path.sep).slice(0,-1).map((_,i,parts)=>path.join(cache,...parts.slice(0,i+1)))]) {
  if (!fs.existsSync(directory)) fs.mkdirSync(directory);
  if (fs.realpathSync(directory) !== directory || !fs.statSync(directory).isDirectory()) throw Error('报告目录不能经由重定向路径：'+directory);
}
fs.mkdirSync(output);
const git = (...args) => execFileSync('git',['-c','core.safecrlf=false','-C',repository_root,...args],{maxBuffer:128*1024*1024,windowsHide:true,stdio:['ignore','pipe','pipe']});
const file_hash = file => sha256(fs.readFileSync(path.join(repository_root,file)));
const paths = new Set(git('ls-files','-z','--cached','--others','--exclude-standard','enhancements/src','enhancements/vendor/workspace_core','enhancements/scripts','enhancements/fixtures','enhancements/tests','enhancements/package.json','docs','AGENTS.md').toString('utf8').split('\0').filter(Boolean));
const source_hashes = Object.fromEntries([...paths].filter(file=>fs.existsSync(path.join(repository_root,file))).map(file=>[file,file_hash(file)]));
const manifest = 'enhancements/dist/SHA256SUMS';
const report = {schema:1, run_id, started_at:new Date().toISOString(), status:'running', revision:git('rev-parse','HEAD').toString().trim(),
  diff_sha256:sha256(git('diff','--no-ext-diff','--no-textconv','HEAD','--')),source_hashes,catalog_sha256:file_hash('enhancements/tests/test_catalog.json'),asset_manifest_sha256:file_hash(manifest),
  environment:{platform:process.platform,arch:process.arch,os_release:os.release(),node:process.version,electron:JSON.parse(fs.readFileSync(path.join(package_root,'node_modules/electron/package.json'),'utf8')).version},tier:options.tier,results:[]};
const report_file = path.join(output,'report.json');
function persist() {
  const temporary = report_file+'.tmp';
  fs.writeFileSync(temporary,JSON.stringify(report,null,2),'utf8');
  fs.renameSync(temporary,report_file);
}
persist();
const ui_runner = path.join(package_root,'scripts','test_ui.mjs');
const ui_suites = new Set(JSON.parse(execFileSync(process.execPath,[ui_runner,'--list-json'],{cwd:package_root,encoding:'utf8',windowsHide:true})));
const manager = path.join(package_root,'scripts','manage_test_artifacts.py');
function artifact(...args) {
  return execFileSync('python',['-X','utf8',manager,...args],{cwd:package_root,encoding:'utf8',windowsHide:true}).trim();
}
function missing_executable(name) {
  const extensions = process.platform === 'win32' && !path.extname(name) ? (process.env.PATHEXT||'.EXE;.CMD;.BAT').split(';') : [''];
  return !(process.env.PATH||'').split(path.delimiter).some(directory => extensions.some(ext => {
    try { const file=path.join(directory,name+ext); fs.accessSync(file,fs.constants.X_OK); return fs.statSync(file).isFile(); }
    catch { return false; }
  }));
}
function unmet_condition(entry, route) {
  if (entry.manual_reason) return entry.manual_reason;
  if ([entry.platform,route.platform].some(value=>value && value!==process.platform)) return '平台不匹配';
  const required = new Set(entry.requires_environment||[]);
  if (route.kind === 'native') required.delete('TYPORA_NATIVE_TEST_ROOT');
  const missing = [...required].filter(name=>!process.env[name]);
  if (missing.length) return '缺少环境变量：'+missing.join(', ');
  if (entry.requires_any_environment?.length && !entry.requires_any_environment.some(name=>process.env[name]))
    return '缺少其中一个环境变量：'+entry.requires_any_environment.join(', ');
  const executables = entry.required_executables?.filter(missing_executable);
  if (executables?.length) return '缺少程序：'+executables.join(', ');
}
function child_environment(entry, work, route) {
  const env = {...process.env,TEMP:work,TMP:work,TMPDIR:work,TYPORA_STRESS_ITERATIONS:String(options.tier),TYPORA_TEST_PURPOSE:entry.purpose,TYPORA_QUALITY_ARTIFACT:path.basename(path.dirname(work))};
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.TYPORA_KEEP_TEST_WORK;
  env.GIT_CEILING_DIRECTORIES = [env.GIT_CEILING_DIRECTORIES,path.dirname(work)].filter(Boolean).join(path.delimiter);
  if (process.platform==='win32' && ['native','powershell'].includes(route.kind)) env.PSModuleAnalysisCachePath='NUL';
  for (const key of Object.keys(env)) {
    if (['GIT_DIR','GIT_INDEX_FILE','GIT_WORK_TREE','GIT_COMMON_DIR','GIT_OBJECT_DIRECTORY','GIT_ALTERNATE_OBJECT_DIRECTORIES'].includes(key.toUpperCase())) delete env[key];
    if (['native','powershell'].includes(route.kind) && key.toLowerCase()==='psmodulepath') delete env[key];
  }
  return env;
}
const cancellation = new AbortController();
for (const name of ['SIGINT','SIGTERM']) process.on(name,()=>cancellation.abort());
function run_child(route, env, log, timeout_ms, owned) {
  return new Promise((resolve,reject) => {
    const child = spawn(route.command,route.args,{cwd:package_root,env,detached:process.platform!=='win32',windowsHide:true,stdio:['ignore',log,log]});
    let timed_out = false, claim_error;
    const terminate = () => {
      if (!child.pid) return;
      if (process.platform==='win32') spawnSync('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});
      else { try { process.kill(-child.pid,'SIGKILL'); } catch(error){if(error.code!=='ESRCH')throw error;} }
    };
    cancellation.signal.addEventListener('abort',terminate,{once:true});
    if (cancellation.signal.aborted) terminate();
    const timer = setTimeout(()=>{timed_out=true;terminate();},timeout_ms);
    child.once('error',error=>{clearTimeout(timer);reject(error);});
    child.once('close',(code,signal)=>{clearTimeout(timer);cancellation.signal.removeEventListener('abort',terminate);if (claim_error) reject(claim_error);else resolve({code,signal,timed_out});});
    if (child.pid) {
      try { artifact('claim',owned,'--pid',String(child.pid),'--child'); }
      catch(error){claim_error=error;terminate();}
    }
  });
}
async function execute(entry, route, result) {
  const start = Date.now();
  const source_files = new Set([entry.script,...entry.implementation,entry.fixture,entry.runner,route.fixture,route.early_fixture,
    'enhancements/scripts/run_quality.mjs','enhancements/scripts/quality_dispatch.mjs','enhancements/scripts/performance_receipts.mjs','enhancements/scripts/manage_test_artifacts.py'].filter(Boolean));
  if (route.kind==='native') for (const name of ['prepare_stability_native.py','native_host_prerequisites.py','run_private_desktop.ps1']) source_files.add('enhancements/scripts/'+name);
  for (const arg of route.args) if (path.isAbsolute(arg) && arg.startsWith(repository_root+path.sep) && fs.statSync(arg).isFile()) source_files.add(path.relative(repository_root,arg).split(path.sep).join('/'));
  result.source_hashes = Object.fromEntries([...source_files].map(file=>[file,file_hash(file)]));
  let owned,log;
  const log_file = path.join(output,entry.id+'.log');
  try {
    owned = artifact('create','--pid',String(process.pid));
    result.artifact_id = path.basename(owned);
    const work = path.join(owned,'work');
    log = fs.openSync(log_file,'wx');
    const {code,signal,timed_out} = await run_child(route,child_environment(entry,work,route),log,entry.timeout_ms,owned);
    result.exit_code = code;
    result.signal = signal;
    result.status = cancellation.signal.aborted?'cancelled':timed_out?'timeout':code===0?'passed':'failed';
    fs.closeSync(log); log=undefined;
    if (result.status==='passed') {
      const text = fs.readFileSync(log_file,'utf8');
      const skipped = reported_skip(text);
      if (skipped) {
        result.status='not_run'; result.reason=skipped;
      } else if (route.kind==='native') result.native_cases=check_native_evidence(text,route,report.asset_manifest_sha256,start);
      else if (route.kind==='electron') {
        if (!text.includes('[UI PASS] '+path.basename(entry.script)+' (')) throw Error('缺少所选 Electron 用例的通过回执');
        const evidence = [...text.matchAll(/^Evidence:\s*(.+)$/gm)].at(-1)?.[1].trim();
        if (!evidence) throw Error('Electron 未报告隔离证据目录');
        result.ui_evidence=path.relative(repository_root,evidence);
      }
      if (entry.workload_mode==='tiered') {
        result.iterations = measured_iterations(text, result.native_cases, options.tier);
      }
    }
  } catch(error) {
    result.status = error.code==='ENOENT'?'blocked':'failed';
    result.error = error.message;
  } finally {
    if (log!==undefined) fs.closeSync(log);
    if (fs.existsSync(log_file)) {result.log=path.basename(log_file);result.log_sha256=sha256(fs.readFileSync(log_file));}
    if (owned) {
      if (result.status==='timeout'||result.status==='cancelled') {
        try { artifact('finish-children',owned,'--pid',String(process.pid),'--status',result.status); }
        catch(error){ result.child_cleanup_error=error.message; }
      }
      try {
        const cleanup=JSON.parse(artifact('finish',owned,'--pid',String(process.pid),'--status',result.status));
        if(cleanup.state!=='cleaned')throw Error(cleanup.state);
        result.cleanup=cleanup.state;
      } catch(error){result.cleanup_error=error.message;result.status='failed';}
    }
    result.sources_unchanged = [...source_files].every(file=>fs.existsSync(path.join(repository_root,file))&&file_hash(file)===result.source_hashes[file]);
    if (!result.sources_unchanged) result.status='invalidated';
    result.elapsed_ms=Date.now()-start;
  }
}
for (const entry of selected) {
  const result={id:entry.id,requirements:entry.requirements,design:entry.design,implementation:entry.implementation,level:entry.level,purpose:entry.purpose,status:'running',iterations:null,
    requested_iterations:entry.workload_mode==='tiered'?options.tier:null};
  report.results.push(result); persist();
  console.log('[quality]',entry.id,entry.script);
  try {
    if (cancellation.signal.aborted) {result.status='not_run';result.reason='已取消本次运行';}
    else if (entry.manual_reason) { result.status='not_run'; result.reason=entry.manual_reason; }
    else {
      const route=quality_command(entry,ui_suites);
      result.execution={kind:route.kind,command:route.command,args:route.args};
      const reason=unmet_condition(entry,route);
      if(reason){result.status='not_run';result.reason=reason;}
      else {
        if (route.kind==='native') {
          const host=JSON.parse(execFileSync('python',['-X','utf8',path.join(package_root,'scripts','native_host_prerequisites.py'),path.basename(route.fixture)],{encoding:'utf8',windowsHide:true}));
          if (host.reason) {result.status='not_run';result.reason=host.reason;}
          else {result.host=host;route.early_fixture=host.early_fixture;route.args.push('-typora_root',host.root);}
        }
        if (result.status==='running') await execute(entry,route,result);
      }
    }
  } catch(error){result.status='blocked';result.error=error.message;}
  persist();console.log('[quality]',result.status);
}
// Keep failed and skipped cases visible alongside the measurements.
const performance_cases = report.results.filter((row,index) => selected[index].performance_metrics);

report.finished_at=new Date().toISOString();
report.asset_manifest_unchanged=report.asset_manifest_sha256===file_hash(manifest);
report.status=report.asset_manifest_unchanged&&report.results.every(result=>result.status==='passed')?'passed':'incomplete';
persist();
if (performance_cases.length) {
  const cases = performance_cases.map(row => ({
    id:row.id, status:row.status, reason:row.reason ?? row.error,
    observations:row.status === 'passed' && report.asset_manifest_unchanged
      ? (row.native_cases ?? []).flatMap(test => test.checks.filter(check => check.performance).map(check => ({
        case_id:test.id, host:test.host_version, fixture_sha256:test.fixture_sha256, checks_sha256:check.sha256, metrics:check.performance
      }))) : []
  }));
  fs.writeFileSync(path.join(output,'performance.json'), JSON.stringify({
    schema:1, run_id, revision:report.revision, environment:report.environment,
    asset_manifest_sha256:report.asset_manifest_sha256, asset_manifest_unchanged:report.asset_manifest_unchanged, cases
  }, null, 2) + '\n', {encoding:'utf8', flag:'wx'});
}
console.log(JSON.stringify({status:report.status,report:report_file,counts:report.results.reduce((counts,result)=>(counts[result.status]=(counts[result.status]||0)+1,counts),{})}));
process.exitCode=report.status==='passed'?0:1;
