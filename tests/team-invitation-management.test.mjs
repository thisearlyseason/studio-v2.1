import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

async function fixture(t) {
  const docs = new Map();
  const sent = [];
  const state = {
    staff: true,
    fail: false,
    uid: "coach",
    email: "coach@example.test",
    sent,
  };
  const doc = (path) => ({
    id: path.split("/").at(-1),
    async get() {
      return { data: () => docs.get(path) };
    },
    async update(fields) {
      docs.set(path, { ...docs.get(path), ...fields });
    },
    path,
  });
  const db = {
    collection: (name) => ({ doc: (id) => doc(name + "/" + id) }),
    runTransaction: async (work) =>
      work({
        get: (ref) => ref.get(),
        create: (ref, data) => docs.set(ref.path, data),
        set: (ref, data) => docs.set(ref.path, data),
        update: (ref, data) => ref.update(data),
      }),
  };
  const key = "inviteFixture" + Math.random().toString(36).slice(2);
  globalThis[key] = { db, state };
  t.after(() => {
    delete globalThis[key];
  });
  const ctx = `const {db,state}=globalThis[${JSON.stringify(key)}];`;
  const mocks = {
    "next/server":
      "export class NextResponse extends Response {static json(value,init){return new NextResponse(JSON.stringify(value),init)}}",
    "@/lib/firebase-admin": ctx + "export const adminDb=db;",
    "@/lib/api-auth":
      ctx +
      "export async function verifyFirebaseToken(){return {uid:state.uid,email:state.email,emailVerified:true}}",
    "@/lib/server-team-access":
      ctx +
      'export async function getTeamAuthority(){return {isStaff:state.staff,teamData:{name:"Test Team",code:"TEST1234"},season:{seasonId:"original",original:true,isCurrent:async()=>true,collection:n=>db.collection("teams").doc("t").collection(n)}}}',
    "@/lib/server-request-guards":
      "export class RequestBodyError extends Error{}; export async function enforceUserRateLimit(){return null;} export async function readJsonBodyWithLimit(req){return req.json()}",
    "@/lib/server-resend-client":
      ctx +
      'export function getResend(){return {emails:{send:async m=>{state.sent.push(m);return state.fail?{error:{}}:{data:{id:"provider"}}}}}}',
  };
  const result = await build({
    entryPoints: ["src/app/api/teams/invitations/route.ts"],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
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
  const { POST } = await import(
    "data:text/javascript;base64," +
      Buffer.from(result.outputFiles[0].text).toString("base64")
  );
  const post = (body) =>
    POST(
      new Request("http://localhost/api/teams/invitations", {
        method: "POST",
        body: JSON.stringify({
          teamId: "team-a",
          email: "family@example.test",
          action: "invite",
          ...body,
        }),
      }),
    );
  const invites = () =>
    [...docs.entries()].filter(([k]) => k.startsWith("team_invitations/"));
  return { state, sent, post, invites };
}
test("invitation mail is staff-only, deduplicated, revocable and excludes the shared code", async (t) => {
  const { state, post, invites, sent } = await fixture(t);
  state.staff = false;
  assert.equal((await post({})).status, 403);
  assert.equal(sent.length, 0);
  state.staff = true;
  assert.equal((await post({ reminderDays: 2 })).status, 200);
  const [[key, row]] = invites();
  assert.ok(row.remindAt > row.invitedAt);
  assert.equal(row.delivery, "submitted");
  assert.match(sent[0].text, /\/invitation\/[0-9a-f]{48}/);
  assert.doesNotMatch(sent[0].text, /\?code=/);
  assert.equal((await post({})).status, 409);
  assert.equal(sent.length, 1);
  assert.equal(
    (await post({ action: "revoke", id: key.split("/")[1] })).status,
    200,
  );
  assert.equal(invites()[0][1].remindAt, null);
  assert.equal(invites()[0][1].state, "revoked");
});
test("provider failure stays unconfirmed and preview goes only to the authenticated coach", async (t) => {
  const { post, state, sent, invites } = await fixture(t);
  state.fail = true;
  assert.equal((await post({})).status, 502);
  assert.equal(invites()[0][1].delivery, "submission unconfirmed");
  state.fail = false;
  assert.equal((await post({ action: "test" })).status, 200);
  assert.match(sent.at(-1).html, /href="[^"]*\/join-team\/team-a#code=TEST1234"[^>]*>Accept Your Team Invitation/);
  assert.match(sent.at(-1).text, /\/join-team\/team-a#code=TEST1234/);
  assert.equal(sent.at(-1).to, "coach@example.test");
  assert.equal(invites().length, 1);
});
