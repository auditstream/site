
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";

const routed = express();
routed.use(app);
app.post("/api/invoices", async (_req, res) => {
  await db.invoice.update({ where: { id: "inv_901" }, data: { status: "paid" } });
  res.json({ ok: true });
});
app.use(onError); // the page says: after your routes
const server = routed.listen(0);
const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/invoices`;
const post = async (user: string) =>
  (await fetch(url, { method: "POST", headers: { "x-user": user } })).status;
assert.equal(await post("none"), 401);
assert.equal(await post("usr_express"), 200);
server.close();
