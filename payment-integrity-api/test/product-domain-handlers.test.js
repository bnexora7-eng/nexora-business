import test from "node:test";
import assert from "node:assert/strict";
import { createProductDomainHandlers } from "../src/domains/product/handlers.js";

function responseCapture() {
  return {
    status: 0,
    headers: {},
    body: "",
    writeHead(status, headers) { this.status = status; this.headers = headers; },
    end(body) { this.body = body; }
  };
}

function makeHandlers({ pool = null, user = null, body = "{}" } = {}) {
  const queries = [];
  const sendJson = (res, status, value) => { res.writeHead(status, {}); res.end(JSON.stringify(value)); };
  const handlers = createProductDomainHandlers({
    pool: () => pool,
    requireUser: async (_req, res) => { if (!user) sendJson(res, 401, { error: "Sign in to use this feature" }); return user; },
    readRequestBody: async () => Buffer.from(body),
    sendJson
  });
  return { ...handlers, queries };
}

test("Community reports unavailable storage without attempting a query", async () => {
  const { handleCommunity } = makeHandlers();
  const res = responseCapture();
  await handleCommunity({ method: "GET" }, res);
  assert.equal(res.status, 503);
  assert.equal(JSON.parse(res.body).error, "Community database is not configured");
});

test("Marketplace rejects malformed prices before database writes", async () => {
  const pool = { query: async () => { throw new Error("query must not run"); } };
  const { handleMarketplace } = makeHandlers({ pool, user: { id: "user-1" }, body: JSON.stringify({ title: "Listing", description: "Valid description", category: "service", price: "1.2.3" }) });
  const res = responseCapture();
  await handleMarketplace({ method: "POST" }, res);
  assert.equal(res.status, 422);
});

test("Business workspace requires authentication before reading data", async () => {
  const pool = { query: async () => { throw new Error("query must not run"); } };
  const { handleBusinessWorkspace } = makeHandlers({ pool, user: null });
  const res = responseCapture();
  await handleBusinessWorkspace({ method: "GET" }, res);
  assert.equal(res.status, 401);
});
