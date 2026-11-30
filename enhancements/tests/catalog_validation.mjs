import assert from 'node:assert/strict';
import {read_test_catalog, validate_test_catalog} from '../scripts/check_test_catalog.mjs';

const catalog = read_test_catalog();
function reject(changes, message) {
  const first = {...catalog.suites[0], ...changes};
  assert.throws(() => validate_test_catalog({...catalog,suites:[first]}), message);
}
reject({domain:undefined}, /invalid domain/);
reject({steps:'run the example'}, /invalid steps/);
reject({expected:['']}, /invalid expected/);
reject({requirements:['R99999']}, /unregistered requirement/);
reject({fixture:'enhancements/fixtures/absent.js'}, /missing file/);
reject({implementation:['enhancements/src']}, /missing file/);
reject({script:'enhancements/scripts/../scripts/test_workspace_search.mjs'}, /invalid repository path/);
reject({design:'docs/search_performance.md#not-an-anchor'}, /missing design anchor/);
reject({requires_environment:'TYPORA_TEST_SSH_TARGET'}, /invalid requires_environment/);
reject({requires_any_environment:['']}, /invalid requires_any_environment/);
reject({timeout_ms:0}, /invalid timeout_ms/);
reject({level:'unit',script:'enhancements/fixtures/search_preview_native.js'}, /Windows system level/);
reject({purpose:'stress',workload_mode:undefined}, /missing workload mode/);
reject({platform:'all'}, /invalid platform/);
console.log('Catalog rejects missing routes, invalid metadata and unresolved requirement/design links.');
