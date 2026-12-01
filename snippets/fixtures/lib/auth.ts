import { AsyncLocalStorage } from "node:async_hooks";
import type { Actor } from "@auditstream/node";

export const session = new AsyncLocalStorage<string>();
export async function getVerifiedSessionActor(): Promise<Actor | undefined> {
  const id = session.getStore();
  return id === undefined ? undefined : { type: "user", id };
}
export async function requireVerifiedSession() {
  return { tenantId: "org_acme" };
}
