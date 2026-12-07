import test from "node:test";
import assert from "node:assert/strict";
import { normalizeRequestPath, resolveApiRoute } from "../src/platform/http/routes.js";

test("normalizes query strings and trailing slashes", () => {
  assert.equal(normalizeRequestPath("/health/?probe=1"), "/health");
  assert.equal(normalizeRequestPath("/"), "/");
  assert.equal(normalizeRequestPath(undefined), "/");
});

test("resolves static routes by method and path", () => {
  assert.deepEqual(resolveApiRoute("GET", "/health"), { name: "health", params: {} });
  assert.deepEqual(resolveApiRoute("POST", "/v1/auth/login"), { name: "login", params: {} });
  assert.equal(resolveApiRoute("DELETE", "/v1/auth/login").name, "notFound");
});

test("extracts validated resource identifiers", () => {
  const id = "123e4567-e89b-12d3-a456-426614174000";
  assert.deepEqual(resolveApiRoute("GET", "/internal/backup/" + id), { name: "backupStatus", params: { id } });
  assert.deepEqual(resolveApiRoute("POST", "/internal/quotes/" + id + "/approve"), { name: "approveQuote", params: { id } });
  assert.deepEqual(resolveApiRoute("GET", "/v1/payments/" + id), { name: "paymentStatus", params: { id } });
  assert.equal(resolveApiRoute("GET", "/v1/payments/not-a-uuid").name, "notFound");
});

test("keeps product endpoints method-agnostic and disables legacy subscriptions", () => {
  assert.equal(resolveApiRoute("PATCH", "/v1/community/posts").name, "community");
  assert.equal(resolveApiRoute("GET", "/v1/subscriptions/me").name, "subscriptionsDisabled");
  assert.equal(resolveApiRoute("GET", "/unknown").name, "notFound");
});
