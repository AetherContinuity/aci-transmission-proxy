import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.js";

const env = { FINGRID_NEW_API_KEY: "k", ALLOWED_ORIGINS: "https://aethercontinuity.org" };
let kutsut = 0;
globalThis.fetch = async () => { kutsut++; return new Response(JSON.stringify({ data: [{ value: 1 }], pagination: { total: 1 } }), { status: 200 }); };
const req = (q, h = {}) => new Request("https://p/" + q, { headers: h });

test("sallittu haku menee läpi", async () => {
  const r = await worker.fetch(req("?ds=60&size=100"), env);
  assert.equal(r.status, 200);
});
test("vieras Origin 403, sallittu saa CORS-otsakkeen", async () => {
  assert.equal((await worker.fetch(req("?ds=60", { Origin: "https://x.example" }), env)).status, 403);
  const r = await worker.fetch(req("?ds=60", { Origin: "https://aethercontinuity.org" }), env);
  assert.equal(r.headers.get("access-control-allow-origin"), "https://aethercontinuity.org");
});
test("size- ja ikkunakatto", async () => {
  const ennen = kutsut;
  assert.equal((await worker.fetch(req("?ds=60&size=5000"), env)).status, 400);
  assert.equal((await worker.fetch(req("?ds=60&start=2026-01-01T00:00:00Z&end=2026-03-01T00:00:00Z"), env)).status, 400);
  assert.equal((await worker.fetch(req("?ds=60&start=2026-01-01T00:00:00Z"), env)).status, 400);
  assert.equal(kutsut, ennen, "hylätyt eivät kutsu Fingridiä");
});
test("IP-raja 429", async () => {
  let n = 0;
  const e = { ...env, READ_LIMIT: { limit: async () => ({ success: ++n <= 1 }) } };
  assert.equal((await worker.fetch(req("?ds=60"), e)).status, 200);
  assert.equal((await worker.fetch(req("?ds=60"), e)).status, 429);
});
test("health ei kuluta rajaa eikä kutsu Fingridiä", async () => {
  const ennen = kutsut;
  const j = await (await worker.fetch(req("health"), env)).json();
  assert.equal(j.rajoitin, false); assert.equal(kutsut, ennen);
});
test("virhevastaus ei paljasta avaintietoja", async () => {
  globalThis.fetch = async () => new Response("nope", { status: 403 });
  const j = await (await worker.fetch(req("?ds=60"), env)).json();
  assert.equal(j.hasKey, undefined); assert.equal(j.keyLength, undefined);
});
