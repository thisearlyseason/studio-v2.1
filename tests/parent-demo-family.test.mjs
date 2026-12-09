import test from 'node:test';
import assert from 'node:assert/strict';
import { publishParentDemoFamily, readParentDemoFamily, releaseParentDemoFamily } from '../src/lib/parent-demo-family.ts';

test('committed family handoff belongs only to its account and first visit', () => {
  const first = { uid: 'parent-a', teamIds: ['squad-a'], games: [], events: [] };
  const second = { ...first, uid: 'parent-b' };
  publishParentDemoFamily(first);
  assert.equal(readParentDemoFamily('parent-b'), null);
  assert.equal(readParentDemoFamily(), null);
  assert.equal(readParentDemoFamily('parent-a'), first);
  releaseParentDemoFamily(first);
  releaseParentDemoFamily(first, 'another-squad');
  assert.equal(readParentDemoFamily('parent-a'), first);
  publishParentDemoFamily(second);
  releaseParentDemoFamily(first, 'squad-a');
  assert.equal(readParentDemoFamily('parent-a'), null);
  assert.equal(readParentDemoFamily('parent-b'), second);
  releaseParentDemoFamily(second, 'squad-a');
  assert.equal(readParentDemoFamily('parent-b'), null);
});
