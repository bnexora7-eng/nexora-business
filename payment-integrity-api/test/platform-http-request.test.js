import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { applyCors, getBearerToken, readRequestBody, sendJson } from "../src/platform/http/request.js";

test("CORS is granted only to the configured origin", () => {
  const headers = {};
  const response = { setHeader: (name, value) => { headers[name] = value; } };
  applyCors({ headers: { origin: "https://allowed.example" } }, response, "https://allowed.example");
  assert.equal(headers["access-control-allow-origin"], "https://allowed.example");
  const deniedHeaders = {};
  applyCors({ headers: { origin: "https://other.example" } }, { setHeader: (name, value) => { deniedHeaders[name] = value; } }, "https://allowed.example");
  assert.deepEqual(deniedHeaders, {});
});

test("request body reader enforces its byte limit", async () => {
  const body = await readRequestBody(Readable.from([Buffer.from("hello")]));
  assert.equal(body.toString(), "hello");
  await assert.rejects(readRequestBody(Readable.from([Buffer.from("12345")]), 4), { statusCode: 413 });
});

test("bearer token parser accepts only sufficiently long bearer credentials", () => {
  const token = "a".repeat(40);
  assert.equal(getBearerToken({ headers: { authorization: "Bearer " + token } }), token);
  assert.equal(getBearerToken({ headers: { authorization: "bearer " + token } }), null);
  assert.equal(getBearerToken({ headers: { authorization: "Bearer short" } }), null);
});

test("JSON response helper sets no-store and security headers", () => {
  const headers = {};
  let status;
  let body;
  sendJson({ writeHead: (code, values) => { status = code; Object.assign(headers, values); }, end: (value) => { body = value; } }, 201, { ok: true });
  assert.equal(status, 201);
  assert.equal(headers["cache-control"], "no-store");
  assert.equal(headers["x-content-type-options"], "nosniff");
  assert.deepEqual(JSON.parse(body), { ok: true });
});
