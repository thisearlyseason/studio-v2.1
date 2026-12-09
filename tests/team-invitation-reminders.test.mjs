import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

test("scheduled reminders claim due invitations once and exclude joined, revoked, expired and opted-out recipients", async (t) => {
  const now = Date.now();
  const records = new Map();
  const ids = ["due", "joined", "revoked", "muted", "expired", "later"];
  for (const id of ids)
    records.set("team_invitations/" + id, {
      teamId: "test",
      teamName: "Test squad",
      state: id === "joined" || id === "revoked" ? id : "outstanding",
      email: id + "@example.test",
      expiresAt: id === "expired" ? 0 : now + 600000,
      remindAt: id === "later" ? now + 100000 : now - 1000,
      remindersDisabled: id === "muted",
    });
  records.set("teams/test", { name: "Test squad" });
  const ref = (path) => ({
    id: path.split("/").at(-1),
    path,
    update: async (update) => Object.assign(records.get(path), update),
  });
  const collection = (name) => {
    const query = {
      doc: (id) => ref(name + "/" + id),
      where: () => query,
      orderBy: () => query,
      limit: () => query,
      get: async () => ({
        docs: ids.map((id) => ({ id, ref: ref(name + "/" + id) })),
      }),
    };
    return query;
  };
  const db = {
    collection,
    runTransaction: async (fn) =>
      fn({
        get: async (ref) => ({ data: () => records.get(ref.path) }),
        update: (ref, data) => ref.update(data),
      }),
  };
  const deliveries = [];
  const fixtureKey = "reminderFixture" + Math.random().toString(36).slice(2);
  globalThis[fixtureKey] = { db, deliveries };
  t.after(() => delete globalThis[fixtureKey]);
  const ctx = `const {db,deliveries}=globalThis[${JSON.stringify(fixtureKey)}];`;
  const mocks = {
    "next/server":
      "export class NextResponse extends Response {static json(value,init){return new NextResponse(JSON.stringify(value),init)}}",
    "@/lib/firebase-admin": ctx + "export const adminDb=db;",
    "@/lib/server-resend-client":
      ctx +
      'export function getResend(){return {emails:{send:async(message,options)=>{deliveries.push({message,options});return {data:{id:"test-delivery"}}}}}}',
  };
  const result = await build({
    entryPoints: ["src/app/api/cron/team-invitation-reminders/route.ts"],
    format: "esm",
    bundle: true,
    platform: "node",
    write: false,
    define: { "process.env.CRON_SECRET": '"test-clock"' },
    plugins: [
      {
        name: "mocks",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) =>
            Object.hasOwn(mocks, a.path)
              ? { path: a.path, namespace: "mock" }
              : null,
          );
          b.onLoad({ filter: /.*/, namespace: "mock" }, (a) => ({
            contents: mocks[a.path],
          }));
        },
      },
    ],
  });
  const { GET } = await import(
    "data:text/javascript;base64," +
      Buffer.from(result.outputFiles[0].text).toString("base64")
  );
  const request = () =>
    new Request("http://localhost/cron", {
      headers: { Authorization: "Bearer test-clock" },
    });
  assert.equal((await GET(new Request("http://localhost/cron"))).status, 401);
  assert.deepEqual(await (await GET(request())).json(), { submitted: 1 });
  assert.deepEqual(await (await GET(request())).json(), { submitted: 0 });
  assert.equal(deliveries[0].message.to, "due@example.test");
  assert.equal(
    deliveries[0].options.idempotencyKey,
    "team-invitation-reminder-due",
  );
  for (const id of ids.filter((id) => id !== "later"))
    assert.equal(records.get("team_invitations/" + id).remindAt, null);
});
