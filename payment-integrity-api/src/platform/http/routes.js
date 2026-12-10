const STATIC_ROUTES = new Map([
  ["GET /", "root"],
  ["GET /health", "health"],
  ["GET /internal/restore/encryption-key", "restoreEncryptionKey"],
  ["GET /internal/backup/preflight", "backupPreflight"],
  ["POST /internal/backup/github-actions-secrets-permission-test", "backupSecretPermissionTest"],
  ["POST /internal/backup", "backupStart"],
  ["GET /ready", "ready"],
  ["POST /v1/auth/register", "register"],
  ["POST /v1/auth/login", "login"],
  ["POST /v1/auth/verify-email", "verifyEmail"],
  ["POST /v1/auth/resend-verification", "resendVerification"],
  ["POST /v1/auth/request-password-reset", "requestPasswordReset"],
  ["POST /v1/auth/reset-password", "resetPassword"],
  ["GET /v1/auth/me", "me"],
  ["POST /v1/auth/logout", "logout"],
  ["DELETE /v1/auth/account", "deleteAccount"],
  ["POST /v1/auth/delete-request", "deleteRequest"],
  ["GET /v1/quotes", "getQuotes"],
  ["GET /internal/quotes", "listOperatorQuotes"],
  ["POST /internal/quotes", "createQuote"],
  ["POST /v1/payments", "createPayment"],
  ["POST /v1/payments/mollie-webhook", "mollieWebhook"],
  ["POST /v1/events", "event"],
  ["POST /v1/demo/events", "demoEvent"]
]);

const METHOD_AGNOSTIC_ROUTES = new Map([
  ["/v1/community/posts", "community"],
  ["/v1/marketplace/listings", "marketplace"],
  ["/v1/business/workspace", "workspace"],
  ["/v1/business/ai-plan", "aiPlan"]
]);

const DISABLED_SUBSCRIPTION_PATHS = new Set([
  "/v1/subscriptions/checkout",
  "/v1/subscriptions/me",
  "/v1/subscriptions/cancel"
]);

export function normalizeRequestPath(url) {
  const pathname = String(url || "/").split("?")[0].replace(/\/+$/, "");
  return pathname || "/";
}

export function resolveApiRoute(method, pathname) {
  const normalizedMethod = String(method || "GET").toUpperCase();
  const key = normalizedMethod + " " + pathname;
  const exact = STATIC_ROUTES.get(key);
  if (exact) return { name: exact, params: {} };

  const backupStatus = /^\/internal\/backup\/([0-9a-f-]{36})$/.exec(pathname);
  if (normalizedMethod === "GET" && backupStatus) return { name: "backupStatus", params: { id: backupStatus[1] } };

  const approveQuote = /^\/internal\/quotes\/([0-9a-f-]{36})\/approve$/.exec(pathname);
  if (normalizedMethod === "POST" && approveQuote) return { name: "approveQuote", params: { id: approveQuote[1] } };

  const paymentStatus = /^\/v1\/payments\/([0-9a-f-]{36})$/.exec(pathname);
  if (normalizedMethod === "GET" && paymentStatus) return { name: "paymentStatus", params: { id: paymentStatus[1] } };

  if (DISABLED_SUBSCRIPTION_PATHS.has(pathname)) return { name: "subscriptionsDisabled", params: {} };
  const methodAgnostic = METHOD_AGNOSTIC_ROUTES.get(pathname);
  if (methodAgnostic) return { name: methodAgnostic, params: {} };
  return { name: "notFound", params: {} };
}
