import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const package_root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const repository_root = path.dirname(package_root);

function text(value) {
  return typeof value === 'string' && Boolean(value.trim());
}

function text_list(value) {
  return Array.isArray(value) && value.length > 0 && value.every(text) && new Set(value).size === value.length;
}

function catalog_file(relative, id) {
  if (!text(relative) || path.isAbsolute(relative) || relative.includes('\\') || relative.split('/').some(part => !part || part === '.' || part === '..')) {
    throw Error(`${id}: invalid repository path ${relative}`);
  }
  const file = path.resolve(repository_root, relative);
  if (!fs.statSync(file, {throwIfNoEntry: false})?.isFile()) throw Error(`${id}: missing file ${relative}`);
  return file;
}

function markdown_anchors(file) {
  const markdown = fs.readFileSync(file, 'utf8');
  const anchors = new Set(Array.from(markdown.matchAll(/<a\s+(?:name|id)=["']([^"']+)["']/gi), match => match[1]));
  for (const match of markdown.matchAll(/^#{1,6}\s+(.+?)\s*#*$/gm)) {
    anchors.add(match[1].trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-'));
  }
  return anchors;
}

export function validate_test_catalog(catalog) {
  if (catalog?.schema !== 1 || !Array.isArray(catalog.suites) || !catalog.suites.length) throw Error('Invalid test catalog schema or suite list');
  const ids = new Set(), scripts = new Set(), anchor_cache = new Map();
  const index = fs.readFileSync(path.join(repository_root, 'docs/requirements_design.md'), 'utf8');
  const requirements = new Set(Array.from(index.matchAll(/^\|\s*([HR]\d+(?:\.\d+)*)\s*\|/gm), match => match[1]));

  for (const entry of catalog.suites) {
    const id = entry?.id;
    if (!text(id) || !/^TC-[a-z0-9-]+$/.test(id) || ids.has(id)) throw Error(`Invalid or duplicate test ID ${id}`);
    ids.add(id);
    if (!text(entry.domain) || !/^[a-z][a-z0-9_-]*$/.test(entry.domain)) throw Error(`${id}: invalid domain`);
    if (!['unit','functional','system'].includes(entry.level) || !['implementation','stress'].includes(entry.purpose)) throw Error(`${id}: invalid level or purpose`);
    for (const field of ['requirements','implementation','related_modules','steps','expected']) {
      if (!text_list(entry[field])) throw Error(`${id}: invalid ${field}`);
    }
    for (const field of ['environment','preconditions']) {
      if (!text(entry[field]) && !text_list(entry[field])) throw Error(`${id}: invalid ${field}`);
    }
    if (!Number.isSafeInteger(entry.timeout_ms) || entry.timeout_ms <= 0) throw Error(`${id}: invalid timeout_ms`);
    for (const field of ['requires_environment','requires_any_environment','required_executables']) {
      if (entry[field] !== undefined && !text_list(entry[field])) throw Error(`${id}: invalid ${field}`);
    }
    for (const key of entry.requirements) if (!requirements.has(key)) throw Error(`${id}: unregistered requirement ${key}`);
    if (!text(entry.design)) throw Error(`${id}: missing design`);
    const [document, fragment, ...extra_fragments] = entry.design.split('#');
    if (extra_fragments.length) throw Error(`${id}: malformed design reference`);
    const design_file = catalog_file(document, id);
    if (!document.endsWith('.md')) throw Error(`${id}: design is not Markdown`);
    if (fragment !== undefined) {
      if (!anchor_cache.has(document)) anchor_cache.set(document, markdown_anchors(design_file));
      if (!fragment || !anchor_cache.get(document).has(decodeURIComponent(fragment))) throw Error(`${id}: missing design anchor ${entry.design}`);
    }
    for (const file of [entry.script,...entry.implementation]) catalog_file(file,id);
    for (const key of ['fixture','runner']) if (entry[key] !== undefined) catalog_file(entry[key],id);
    if (entry.fixture && (!entry.fixture.startsWith('enhancements/fixtures/') || !entry.fixture.endsWith('.js'))) throw Error(`${id}: invalid native fixture location`);
    const native_script = entry.script.startsWith('enhancements/fixtures/') || entry.script === 'enhancements/scripts/test_stability_native.ps1';
    if (entry.performance_metrics !== undefined && (entry.performance_metrics !== true || !native_script))
      throw Error(`${id}: performance metrics require an instrumented native fixture`);
    if (native_script && (entry.level !== 'system' || entry.platform !== 'win32')) throw Error(`${id}: private Typora fixture requires Windows system level`);
    if (entry.purpose === 'stress' && !entry.workload_mode) throw Error(`${id}: missing workload mode for stress case`);
    if (entry.platform !== undefined && !['win32','linux','darwin'].includes(entry.platform)) throw Error(`${id}: invalid platform`);
    if (entry.manual_reason !== undefined && !text(entry.manual_reason)) throw Error(`${id}: invalid manual_reason`);
    if (entry.workload_mode !== undefined && !['tiered','fixed'].includes(entry.workload_mode)) throw Error(`${id}: invalid workload_mode`);
    scripts.add(entry.script);
  }
  const missing = fs.readdirSync(path.join(package_root,'scripts')).filter(name => /^test_.*\.(mjs|cjs|ps1|py|sh)$/.test(name) && name !== 'test_ui.mjs' && !scripts.has('enhancements/scripts/'+name));
  if (missing.length) throw Error('Unclassified tests: '+missing.join(', '));
  return catalog;
}

export function read_test_catalog() {
  return validate_test_catalog(JSON.parse(fs.readFileSync(path.join(package_root,'tests/test_catalog.json'),'utf8')));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify({status:'PASS',suites:read_test_catalog().suites.length}));
