
import assert from "node:assert/strict";
import { session } from "@/lib/auth";

const request = () =>
  new Request("http://localhost/api/invoices", {
    method: "POST",
    body: JSON.stringify({ invoiceId: "inv_901" }),
  });
await assert.rejects(async () => POST(request()), { code: "INVALID_ACTOR" });
const response = await session.run("usr_next", () => POST(request()));
assert.equal(response.status, 200);
