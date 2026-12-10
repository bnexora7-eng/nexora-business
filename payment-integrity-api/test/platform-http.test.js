import test from "node:test";
import assert from "node:assert/strict";
import { createPlatformServer } from "../src/platform/http/create-server.js";

test("createPlatformServer applies the shared transport timeouts", () => {
  const server = createPlatformServer((_req, res) => res.end());
  assert.equal(server.headersTimeout, 15_000);
  assert.equal(server.requestTimeout, 30_000);
  assert.equal(server.keepAliveTimeout, 5_000);
  server.close();
});

test("createPlatformServer rejects a missing request handler", () => {
  assert.throws(() => createPlatformServer(), {
    name: "TypeError",
    message: "A request handler is required"
  });
});
