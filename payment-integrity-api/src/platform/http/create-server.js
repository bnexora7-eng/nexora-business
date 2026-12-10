import { createServer } from "node:http";

/**
 * Creates the ALPINOSS HTTP server with the platform-wide transport limits.
 * Route composition and domain handlers are injected by the application entrypoint.
 */
export function createPlatformServer(requestHandler) {
  if (typeof requestHandler !== "function") {
    throw new TypeError("A request handler is required");
  }

  const server = createServer(requestHandler);
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  return server;
}
