
import assert from "node:assert/strict";
import { session } from "@/lib/auth";

await assert.rejects(async () => approveInvoice("inv_901"), { code: "INVALID_ACTOR" });
await session.run("usr_action", () => approveInvoice("inv_901"));
