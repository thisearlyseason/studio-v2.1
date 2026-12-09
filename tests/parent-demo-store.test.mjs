import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import test from 'node:test';
import { initializeApp, deleteApp } from 'firebase/app';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore/lite';
import { createParentDemoStore } from '../src/lib/parent-demo-store.ts';

test('parent demo retries send the same writes and retain merge semantics', async () => {
  const commits = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    commits.push(JSON.parse(body));
    res.setHeader('Content-Type', 'application/json');
    res.statusCode = commits.length === 1 ? 503 : 200;
    res.end(JSON.stringify(commits.length === 1
      ? { error: { status: 'UNAVAILABLE', message: 'Temporary test failure' } }
      : { writeResults: [{}, {}], commitTime: new Date().toISOString() }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const app = initializeApp({ projectId: 'demo-parent-seed' }, 'parent-seed-retry');
  try {
    connectFirestoreEmulator(getFirestore(app), '127.0.0.1', server.address().port);
    const batch = createParentDemoStore(app).createBatch();
    batch.set({ path: 'teams/first' }, { name: 'First' }, { merge: true });
    batch.set({ path: 'teams/first/events/game' }, { title: 'Game' });
    await assert.rejects(batch.commit(), { code: 'unavailable' });
    await batch.commit();
    assert.deepEqual(commits[0], commits[1]);
    const [team, event] = commits[1].writes;
    assert.deepEqual(team.updateMask.fieldPaths, ['name']);
    assert.equal(event.updateMask, undefined);
    assert.ok(event.update.name.endsWith('/teams/first/events/game'));
  } finally {
    await deleteApp(app);
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
