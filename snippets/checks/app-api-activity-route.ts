
import assert from "node:assert/strict";
import { audit } from "@auditstream/node";

const feed = async (search = "") => {
  const response = await GET(new Request(`http://localhost/api/activity${search}`));
  return { status: response.status, body: await response.json() };
};
await audit.as({ type: "user", id: "usr_feed", tenant: "org_acme" }, () =>
  db.invoice.update({ where: { id: "inv_901" }, data: { status: "paid" } }),
);
await audit.as({ type: "user", id: "usr_other", tenant: "org_other" }, () =>
  db.invoice.update({ where: { id: "inv_901" }, data: { status: "draft" } }),
);
const { status, body } = await feed("?source=db&limit=1");
assert.equal(status, 200);
assert.equal(body.items[0].actor.displayName, "Name of usr_feed");
assert.deepEqual(body.items[0].changedFields, ["status"]);
assert.equal((await feed("?source=other")).status, 400);
assert.equal((await feed("?limit=x")).status, 400);
assert.equal((await feed("?cursor=x")).status, 400);
await audit.as({ type: "user", id: "usr_feed" }, () =>
  db.invoice.update({ where: { id: "inv_901" }, data: { status: "paid" } }),
);
