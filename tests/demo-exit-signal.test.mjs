import assert from 'node:assert/strict';
import test from 'node:test';
import { restoreDemoSession, prepareDemoAuth, cancelDemoExitPending, clearDemoExitPending, DEMO_EXIT_CANCELLED_EVENT, DEMO_EXIT_EVENT, DEMO_EXIT_PENDING_KEY, DEMO_EXIT_RETRY_REQUIRED_KEY, markDemoExitPending, requireDemoExitRetry } from '../src/lib/client-auth.ts';

test('marking demo exit persists the guard and synchronously signals live readers', () => {
  const writes = [];
  const target = new EventTarget();
  let signaled = 0;
  target.addEventListener(DEMO_EXIT_EVENT, () => { signaled += 1; });
  globalThis.localStorage = {
    setItem: (key, value) => writes.push([key, value]),
    removeItem: key => writes.push([key, null]),
  };
  globalThis.window = target;

  try {
    markDemoExitPending();
    assert.deepEqual(writes, [[DEMO_EXIT_PENDING_KEY, 'true']]);
    requireDemoExitRetry();
    assert.deepEqual(writes, [[DEMO_EXIT_PENDING_KEY, 'true'], [DEMO_EXIT_RETRY_REQUIRED_KEY, 'true']]);
    assert.equal(signaled, 1);
    let resumed = 0;
    target.addEventListener(DEMO_EXIT_CANCELLED_EVENT, () => { resumed += 1; });
    clearDemoExitPending();
    assert.deepEqual(writes.slice(-2), [[DEMO_EXIT_PENDING_KEY, null], [DEMO_EXIT_RETRY_REQUIRED_KEY, null]]);
    assert.equal(resumed, 0);
    cancelDemoExitPending();
    assert.deepEqual(writes.slice(-2), [[DEMO_EXIT_PENDING_KEY, null], [DEMO_EXIT_RETRY_REQUIRED_KEY, null]]);
    assert.equal(resumed, 1);
  } finally {
    delete globalThis.localStorage;
    delete globalThis.window;
  }
});

test('a fresh demo waits for auth restoration and clears the cookie without waiting on device notification APIs', async t => {
  const calls = [];
  const storage = { getItem: () => null, removeItem: key => calls.push(key) };
  t.mock.method(globalThis, 'fetch', async (path, request) => {
    calls.push([path, request.method]);
    return new Response(null, { status: 204 });
  });
  globalThis.localStorage = globalThis.sessionStorage = storage;
  try {
    await prepareDemoAuth({ currentUser: null, authStateReady: async () => { calls.push('restored'); } });
    assert.deepEqual(calls.slice(0, 2), ['restored', ['/api/auth/session', 'DELETE']]);
    assert.ok(calls.includes(DEMO_EXIT_PENDING_KEY));
  } finally {
    delete globalThis.localStorage;
    delete globalThis.sessionStorage;
  }
});

test('a failed previous demo exit keeps the retry marker and stops a replacement launch', async t => {
  globalThis.localStorage = { getItem: () => 'true', removeItem: () => assert.fail('exit marker cleared') };
  t.mock.method(globalThis, 'fetch', async path => {
    assert.equal(path, '/api/demo/exit');
    return new Response(null, { status: 503 });
  });
  try {
    await assert.rejects(prepareDemoAuth({ authStateReady: async () => {} }), /previous demo/);
  } finally {
    delete globalThis.localStorage;
  }
});

test('restoration that finishes after timeout cannot clear a session', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 204 }));
  let restore;
  const pending = new Promise(resolve => { restore = resolve; });
  const result = prepareDemoAuth({ authStateReady: () => pending });
  const rejected = assert.rejects(result, /restoration timed out/);
  t.mock.timers.tick(30_000);
  await rejected;
  restore();
  await pending;
  assert.equal(fetch.mock.callCount(), 0);
});

test('a retry keeps its own unfinished anonymous sign-in and never replaces a real account', async t => {
  const user = { uid: 'demo-user', isAnonymous: true };
  globalThis.sessionStorage = { getItem: key => key === 'demo-launch:league_demo' ? user.uid : null };
  globalThis.localStorage = { getItem: () => null };
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected session reset'));
  try {
    assert.equal(await prepareDemoAuth({ currentUser: user, authStateReady: async () => {} }, 'league_demo'), user);
    await assert.rejects(prepareDemoAuth({ currentUser: { ...user, isAnonymous: false }, authStateReady: async () => {} }, 'parent_demo'), { code: 'demo/signed-in' });
    assert.equal(network.mock.callCount(), 0);
  } finally { delete globalThis.sessionStorage; delete globalThis.localStorage; }
});

test('one launch continues when chooser restoration finishes after 18 seconds', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let finish;
  const user = { uid: 'unfinished', isAnonymous: true };
  const auth = { currentUser: user, authStateReady: t.mock.fn(() => new Promise(resolve => { finish = resolve; })) };
  globalThis.localStorage = { getItem: () => null };
  globalThis.sessionStorage = { getItem: () => user.uid };
  try {
    const chooser = restoreDemoSession(auth);
    const launch = prepareDemoAuth(auth, 'squad_pro');
    t.mock.timers.tick(18_000);
    finish();
    await chooser;
    assert.equal(await launch, user);
    assert.equal(auth.authStateReady.mock.callCount(), 1);
  } finally { delete globalThis.localStorage; delete globalThis.sessionStorage; }
});
