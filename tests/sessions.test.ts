import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { storeSession, readSession, removeSession, revokeUserSessions } from "../src/lib/session-store.server";

test("sessions expire, log out individually and revoke together on an account change", () => {
  const [a, b, c] = Array.from({ length: 3 }, () => randomBytes(32).toString("hex")) as [string,string,string];
  storeSession(c, "account", "ADMIN", Date.now() - 1);
  assert.equal(readSession(c), null);
  for (const token of [a, b]) storeSession(token, "account", "ADMIN", Date.now() + 60_000);
  removeSession(a);
  assert.equal(readSession(a), null);
  assert.equal(readSession(b)?.userId, "account");
  revokeUserSessions("account");
  assert.equal(readSession(b), null);
});
