import test from "node:test";
import assert from "node:assert/strict";
import { createAuthSessionHandlers } from "../src/domains/auth/sessions.js";

function makeServices({ pool = null, token = null } = {}) {
  const queries = [];
  const service = createAuthSessionHandlers({
    pool: () => pool,
    getBearerToken: () => token,
    createSessionToken: () => "session-token",
    hashSessionToken: (value) => "hash:" + value
  });
  return { ...service, queries };
}

test("session lookup returns null when no bearer token is supplied", async () => {
  const pool = { query: async () => { throw new Error("query must not run"); } };
  const { getAuthenticatedUser } = makeServices({ pool });
  assert.equal(await getAuthenticatedUser({}), null);
});

test("session creation persists only the hashed token", async () => {
  let captured;
  const pool = { query: async (...args) => { captured = args; return { rowCount: 1 }; } };
  const { createUserSession } = makeServices({ pool });
  assert.equal(await createUserSession(7), "session-token");
  assert.equal(captured[1][0], 7);
  assert.equal(captured[1][1], "hash:session-token");
});

test("authentication rate limiter fails closed without a database", async () => {
  const { authRateLimited } = makeServices();
  assert.equal(await authRateLimited({ headers: {}, socket: {} }), true);
});
