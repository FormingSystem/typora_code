import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {package_root, repository_root} from './check_test_catalog.mjs';

import {performance_samples} from './performance_receipts.mjs';

const scripts = path.join(package_root, 'scripts');
const stability = path.join(scripts, 'test_stability_native.ps1');
const node_suites = new Set(['test_remote_ssh_service.cjs', 'test_remote_ssh_accounts.cjs', 'test_remote_ssh_live.cjs']);

export function parse_quality_options(args) {
  const options = {};
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (key === '--list') { options.list = true; continue; }
    if (!['--domain','--level','--purpose','--tier','--id','--ids','--requirement','--report-dir'].includes(key) ||
        !args[i + 1] || args[i + 1].startsWith('--')) throw Error('未知参数或缺少参数值：' + key);
    options[key.slice(2)] = args[++i];
  }
  if (options.id && options.ids) throw Error('--id 与 --ids 只能使用一个');
  options.tier = Number(options.tier ?? 20);
  if (![20,100,1000].includes(options.tier)) throw Error('tier必须是20/100/1000');
  return options;
}

export function select_suites(entries, options) {
  const ids = options.ids?.split(',') ?? (options.id ? [options.id] : undefined);
  if (ids?.some(id => !entries.some(entry => entry.id === id))) throw Error('未知用例编号：' + ids.join(','));
  const selected = entries.filter(entry =>
    (!ids || ids.includes(entry.id)) && (!options.requirement || entry.requirements.includes(options.requirement)) &&
    ['domain','level','purpose'].every(key => !options[key] || options[key] === entry[key]));
  if (!selected.length) throw Error('没有匹配用例');
  return selected;
}

export function quality_command(entry, ui_suites) {
  const file = path.resolve(repository_root, entry.script);
  const name = path.basename(file);
  const runner = entry.runner && path.resolve(repository_root, entry.runner);
  const executable = (kind, command, args, extra = {}) => ({kind, command, args, ...extra});
  const powershell = (kind, file, args, extra) => executable(kind,'powershell',['-NoProfile','-ExecutionPolicy','Bypass','-File',file,...args],{platform:'win32',...extra});
  const raw_fixture = path.dirname(file) === path.join(package_root,'fixtures') && file.endsWith('.js');
  if (raw_fixture || file === stability) {
    if (runner && ![stability, path.join(scripts,'run_private_desktop.ps1'), path.join(scripts,'prepare_stability_native.py')].includes(runner))
      throw Error('未知原生启动器：' + entry.runner);
    const fixture = entry.fixture ?? (raw_fixture ? entry.script : 'enhancements/fixtures/stability_native.js');
    if (path.dirname(path.resolve(repository_root,fixture)) !== path.join(package_root,'fixtures') ||
        !/^[a-z0-9_]+\.js$/.test(path.basename(fixture)) || (raw_fixture && fixture !== entry.script)) throw Error('原生夹具不一致：' + fixture);
    return powershell('native', stability, ['-fixture',path.basename(fixture)], {fixture,performance_metrics:entry.performance_metrics});
  }
  if (file.endsWith('.ps1') && !runner) {
    if (name.endsWith('_native.ps1')) return powershell('native',file,[],{fixture:entry.fixture??'enhancements/fixtures/'+name.slice(5,-4)+'.js'});
    return powershell('powershell',file,[]);
  }
  if (runner && runner !== file && runner !== path.join(scripts,'test_ui.mjs')) {
    if (name === 'test_file_clipboard_windows.mjs' && runner === path.join(scripts,'run_file_clipboard_windows.ps1'))
      return powershell('powershell',runner,['-ReportUnavailable']);
    if (runner === path.join(scripts,'run_clangd_ui.mjs') && name === 'test_workspace_clangd_outline.cjs')
      return executable('electron-clangd',process.execPath,[runner]);
    throw Error('未识别的用例启动器：' + entry.runner);
  }
  if (file.endsWith('.cjs')) {
    if (ui_suites.has(name)) return executable('electron',process.execPath,[path.join(scripts,'test_ui.mjs'),name]);
    if (node_suites.has(name)) return executable('node',process.execPath,[file]);
    throw Error('未登记 CommonJS 的运行环境：' + name);
  }
  if (runner && runner !== file) throw Error('启动器与脚本类型不匹配：' + name);
  if (file.endsWith('.mjs')) return executable('node',process.execPath,[file]);
  if (file.endsWith('.py')) return executable('python','python',['-X','utf8',file]);
  if (file.endsWith('.sh')) return executable('bash','bash',[file]);
  throw Error('未知用例类型：' + name);
}

export function reported_skip(log) {
  return log.match(/^\s*(?:\[?SKIP(?:PED)?\]?\s*[:\-]|(?:terminal: )?Windows ConPTY test skipped on this platform).*$/im)?.[0].trim()
    || (/"status"\s*:\s*"SKIPPED"/i.test(log) ? "Suite reported SKIPPED" : undefined);
}

export const sha256 = value => crypto.createHash('sha256').update(value).digest('hex');
const json_at = file => JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/, ''));

export function measured_iterations(log, native_cases, requested) {
  let counts;
  if (native_cases) {
    counts = native_cases.flatMap(test => test.checks.map(check => check.iterations));
  } else {
    counts = [];
    for (const [message] of log.matchAll(/^\{[^\r\n]*\}\r?$|^\{\r?\n[\s\S]*?^\}\r?$/gm)) {
      let result;
      try { result = JSON.parse(message); } catch { continue; }
      if (result.status === 'PASS') counts.push(result.iterations ?? result.stress?.iterations);
    }
  }
  const actual = counts.filter(value => value !== undefined);
  if (!actual.length) throw Error('缺少压力轮数的通过回执');
  if (actual.some(value => value !== requested)) throw Error('实测档位与请求不符：' + actual.join(', '));
  return actual[0];
}

export function check_native_evidence(log, command, asset_hash, started_at, native_root = path.join(repository_root,'.cache','issue_tracking','native')) {
  const ids = new Set(Array.from(log.matchAll(/[\\/]native[\\/]([a-f0-9]{32})(?=[\\/\s"';]|$)/g), match => match[1]));
  if (!ids.size) throw Error('未取得本次隔离原生运行的证据路径');
  const fixture_hash = command.fixture && sha256(fs.readFileSync(path.resolve(repository_root,command.fixture)));
  const early_hash = command.early_fixture && sha256(fs.readFileSync(path.resolve(repository_root,command.early_fixture)));
  const cases = [];
  for (const id of ids) {
    const directory = path.join(native_root,id);
    const setup = json_at(path.join(directory,'setup.json'));
    const marker = json_at(path.join(directory,'test_artifacts.json'));
    if (marker.id !== id || !(marker.created * 1000 >= started_at) || marker.state !== 'cleaned' || setup.asset_manifest_sha256 !== asset_hash ||
        (fixture_hash && setup.fixture_sha256 !== fixture_hash) || (early_hash && setup.early_fixture_sha256 !== early_hash))
      throw Error('原生候选、夹具身份或回收状态不匹配：' + id);
    const checks = fs.readdirSync(directory).filter(name => /^checks(?:_phase_[a-z0-9_-]+)?\.json$/i.test(name));
    if (!checks.length) throw Error('缺少原生检查结果：' + id);
    const verified = checks.map(name => {
      const file = path.join(directory,name), data = json_at(file);
      if (data.status !== 'PASS') throw Error('原生用例未通过：' + id + '/' + name);
      const performance = command.performance_metrics ? performance_samples(command.fixture, data) : undefined;
      if (command.performance_metrics && !performance) throw Error('Missing performance profile: ' + command.fixture);
      return {file:name,sha256:sha256(fs.readFileSync(file)),performance,checks:Array.isArray(data.checks)?data.checks.length:null,iterations:data.samples?.find(sample=>Number.isInteger(sample.stress?.iterations))?.stress.iterations};
    });
    cases.push({id,host_version:setup.host_version,fixture_sha256:setup.fixture_sha256,checks:verified});
  }
  return cases;
}
