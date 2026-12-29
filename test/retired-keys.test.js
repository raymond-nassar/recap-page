import test from 'node:test';
import assert from 'node:assert/strict';
import { removeRetiredDeviceKeys } from '../src/js/lib/retiredKeys.js';

const NOTICE_KEY = 'mrt.readerClosure.dismissed.v1';

// Reading data and the device settings 6.0.0 still reads, each holding a value a start must keep.
const KEPT = [
  ['mrt.state.v2', '{"schemaVersion":5}'],
  ['mrt.settings', '{"theme":"dark"}'],
  ['mrt.homeUpdates.seen.v1', '7'],
  ['mrt.appWindowInvitation.dismissed.v1', 'dismissed'],
  ['sidebar.collapsed', 'true'],
];

function storage(entries) {
  const map = new Map(entries);
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    removeItem: (key) => { map.delete(key); },
  };
}

test('a start deletes the Home notice dismissal 5.4.0 saved, whatever it holds, and nothing else', (t) => {
  const warnings = [];
  t.mock.method(console, 'warn', (...args) => { warnings.push(args); });
  // 5.4.0 saved marvel-comics-app-viewer and earlier builds saved other identities. An empty value is
  // still a saved one.
  for (const value of ['marvel-comics-app-viewer', 'marvel-unlimited-closure-v2', '']) {
    const local = storage([...KEPT, [NOTICE_KEY, value]]);
    assert.deepEqual(removeRetiredDeviceKeys(local), [], value);
    assert.deepEqual([...local.map], KEPT, value);
    // The next start finds nothing to remove and says nothing.
    assert.deepEqual(removeRetiredDeviceKeys(local), [], value);
    assert.deepEqual([...local.map], KEPT, value);
  }
  assert.deepEqual(warnings, []);
});

test('a refused or unconfirmed removal is returned and logged, never thrown', (t) => {
  const warnings = [];
  t.mock.method(console, 'warn', (...args) => { warnings.push(args); });
  const refusals = {
    'removal refused': (local) => { local.removeItem = () => { throw new Error('refused'); }; },
    'removal ignored': (local) => { local.removeItem = () => {}; },
    'reading refused': (local) => { local.getItem = () => { throw new Error('refused'); }; },
  };
  for (const [name, refuse] of Object.entries(refusals)) {
    const local = storage([...KEPT, [NOTICE_KEY, 'marvel-comics-app-viewer']]);
    refuse(local);
    warnings.length = 0;
    assert.deepEqual(removeRetiredDeviceKeys(local), [NOTICE_KEY], name);
    assert.equal(warnings.length, 1, name);
    assert.deepEqual([...local.map], [...KEPT, [NOTICE_KEY, 'marvel-comics-app-viewer']], name);
  }
});
