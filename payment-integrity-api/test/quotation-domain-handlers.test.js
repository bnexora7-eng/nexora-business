import test from "node:test";
import assert from "node:assert/strict";
import { createQuotationHandlers } from "../src/domains/quotations/handlers.js";

function response() {
  return { status: 0, body: "", writeHead(status) { this.status = status; }, end(body) { this.body = body; } };
}
function makeHandlers({ pool = null, user = null, admin = false, body = "{}" } = {}) {
  const sendJson = (res, status, value) => { res.writeHead(status); res.end(JSON.stringify(value)); };
  return createQuotationHandlers({
    pool: () => pool,
    getAuthenticatedUser: async () => user,
    quoteAdminAuthorized: () => admin,
    readRequestBody: async () => Buffer.from(body),
    sendJson
  });
}

test("customer quote history requires a signed-in user", async () => {
  const { handleGetQuotes } = makeHandlers({ pool: { query: async () => { throw new Error("query must not run"); } } });
  const res = response();
  await handleGetQuotes({}, res);
  assert.equal(res.status, 401);
});

test("operator quote creation requires operator authorization", async () => {
  const { handleCreateQuote } = makeHandlers({ pool: { query: async () => { throw new Error("query must not run"); } } });
  const res = response();
  await handleCreateQuote({}, res);
  assert.equal(res.status, 401);
});

test("quote creation rejects an invalid amount before writing", async () => {
  const { handleCreateQuote } = makeHandlers({ pool: { query: async () => { throw new Error("query must not run"); } }, admin: true, body: JSON.stringify({ customer_email: "buyer@example.com", amount: "12.3.4", description: "Project scope", company_size_tier: "small_company" }) });
  const res = response();
  await handleCreateQuote({}, res);
  assert.equal(res.status, 422);
});

test("quote approval refuses to approve an expired or non-draft quote", async () => {
  const pool = { query: async () => ({ rowCount: 0, rows: [] }) };
  const { handleApproveQuote } = makeHandlers({ pool, admin: true });
  const res = response();
  await handleApproveQuote({}, res, "123e4567-e89b-12d3-a456-426614174000");
  assert.equal(res.status, 409);
});
