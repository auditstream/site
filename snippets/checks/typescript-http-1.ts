
import assert from "node:assert/strict";
import { sign } from "hono/jwt";

app.post("/api/invoices", async (c) => {
  await db.invoice.update({ where: { id: "inv_901" }, data: { status: "paid" } });
  return c.json({ ok: true });
});
const post = async (claims?: Record<string, unknown>) => {
  const headers = new Headers();
  if (claims) headers.set("authorization", `Bearer ${await sign(claims, process.env.JWT_SECRET!)}`);
  return (await app.request("/api/invoices", { method: "POST", headers })).status;
};
assert.equal(await post(), 401);
assert.equal(await post({ name: "no subject" }), 401);
assert.equal(await post({ sub: "usr_hono" }), 200);
