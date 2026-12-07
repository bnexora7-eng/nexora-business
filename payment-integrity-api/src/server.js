import { createPlatformServer } from "./platform/http/create-server.js";
import { resolveApiRoute, normalizeRequestPath } from "./platform/http/routes.js";
import { sendJson, applyCors, readRequestBody, getBearerToken } from "./platform/http/request.js";
import { createProductDomainHandlers } from "./domains/product/handlers.js";
import { createQuotationHandlers } from "./domains/quotations/handlers.js";
import { createBusinessAIHandlers } from "./domains/business/ai-plan.js";
import { createPaymentIntegrityHandlers } from "./domains/payment-integrity/handlers.js";
import { createAuthSessionHandlers } from "./domains/auth/sessions.js";
import { createAuthHandlers } from "./domains/auth/handlers.js";
import { createAccountDeletionHandlers } from "./domains/auth/account-deletion.js";
import { createPaymentHandlers } from "./domains/payments/handlers.js";
import { createBackupHandlers } from "./domains/operations/backup.js";
import crypto from "node:crypto";
import pg from "pg";
import { readFile } from "node:fs/promises";
import { screenEvent, verifySignature } from "./screening.js";
import { createSessionToken, hashPassword, hashSessionToken, verifyPassword } from "./auth.js";
import { createActionToken, hashActionToken, sendPasswordResetEmail, sendVerificationEmail } from "./email.js";
const { Pool } = pg;
const PORT = Number(process.env.PORT || 8080);
const DATABASE_URL = process.env.DATABASE_URL;
const PGSSL = process.env.PGSSL;
let PROVIDER_SECRETS = {};
try {
  PROVIDER_SECRETS = JSON.parse(process.env.PROVIDER_SECRETS || "{}");
  if (!PROVIDER_SECRETS || typeof PROVIDER_SECRETS !== "object" || Array.isArray(PROVIDER_SECRETS)) {
    throw new Error("PROVIDER_SECRETS must be a JSON object");
  }
} catch (error) {
  console.error("Invalid PROVIDER_SECRETS configuration:", error.message);
  process.exit(1);
}
const databaseSsl = PGSSL === "true" ? {} : PGSSL === "false" ? false : undefined;
const ENABLE_PUBLIC_DEMO = process.env.ENABLE_PUBLIC_DEMO === "true";
const REVIEW_THRESHOLD = Number(process.env.REVIEW_THRESHOLD || 10000);
const DEMO_ORIGIN = process.env.DEMO_ORIGIN || "https://bnexora7-eng.github.io";
let authRateLimitCleanupCounter = 0;
const MOLLIE_API_BASE = process.env.NODE_ENV === "test" && process.env.MOLLIE_API_BASE
  ? process.env.MOLLIE_API_BASE.replace(/\/$/, "")
  : "https://api.mollie.com/v2";
const PUBLIC_API_URL = (process.env.PUBLIC_API_URL || "https://nexora-payment-integrity-api.onrender.com").replace(/\/$/, "");
const PAYMENT_RETURN_URL = process.env.NEXORA_PAYMENT_RETURN_URL || "https://bnexora7-eng.github.io/nexora-business/account/";
const AI_API_KEY = process.env.OPENAI_API_KEY || "";
const AI_MODEL = process.env.OPENAI_MODEL || "gpt-4.1-mini";
const AI_API_URL = process.env.OPENAI_API_URL || "https://api.openai.com/v1/chat/completions";
const AI_MONTHLY_TOKEN_LIMIT = Number.parseInt(process.env.AI_MONTHLY_TOKEN_LIMIT || "0", 10);
if (!Number.isSafeInteger(AI_MONTHLY_TOKEN_LIMIT) || AI_MONTHLY_TOKEN_LIMIT < 0) throw new Error("AI_MONTHLY_TOKEN_LIMIT must be a non-negative integer");
let pool = null;

// The public demo is deliberately self-contained and can run without PostgreSQL.
// Authenticated provider webhooks still require DATABASE_URL and persistent storage.
if (DATABASE_URL) {
  // Set PGSSL=false for Render's private internal PostgreSQL URL.
  // Set PGSSL=true for an external PostgreSQL provider that requires TLS.
  // When PGSSL is unset, node-postgres follows the connection URL's SSL settings.
  pool = new Pool({
    connectionString: DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
    ...(databaseSsl === undefined ? {} : { ssl: databaseSsl })
  });
  await pool.query(await readFile(new URL("./schema.sql", import.meta.url), "utf8"));
  console.log("ALPINOSS database schema is ready");
} else {
  console.log("ALPINOSS running in demo-only mode; DATABASE_URL is not configured");
}
if (!Object.keys(PROVIDER_SECRETS).length && !ENABLE_PUBLIC_DEMO) {
  throw new Error("Set PROVIDER_SECRETS or enable the public demo");
}

const {
  handleBackupStatus, handleGitHubActionsSecretPermissionTest,
  handleRestoreEncryptionKey, handleBackupPreflight, startBackup, shutdownBackup
} = createBackupHandlers({ pool: () => pool, sendJson, getBearerToken });

const { handleEvent, handleDemoEvent } = createPaymentIntegrityHandlers({
  pool: () => pool,
  sendJson,
  readRequestBody,
  screenEvent,
  verifySignature,
  config: { providerSecrets: PROVIDER_SECRETS, enabledPublicDemo: ENABLE_PUBLIC_DEMO, demoOrigin: DEMO_ORIGIN, reviewThreshold: REVIEW_THRESHOLD, maxTrackedClients: 10000, maxDemoEvents: 5000, demoEventTtlMs: 60 * 60 * 1000 }
});

const { authRateLimited, createUserSession, getAuthenticatedUser } = createAuthSessionHandlers({
  pool: () => pool,
  getBearerToken,
  createSessionToken,
  hashSessionToken
});

async function mollieRequest(path, options = {}) {
  const apiKey = process.env.MOLLIE_API_KEY;
  if (!apiKey) throw Object.assign(new Error("Mollie is not configured"), { statusCode: 503 });
  const response = await fetch(MOLLIE_API_BASE + path, {
    ...options,
    signal: options.signal || AbortSignal.timeout(15000),
    headers: {
      Authorization: "Bearer " + apiKey,
      Accept: "application/hal+json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Mollie API error", response.status, data?.title || data?.detail || "unknown");
    throw Object.assign(new Error("Payment provider could not create or retrieve the payment"), { statusCode: 502 });
  }
  return data;
}
function quoteAdminAuthorized(req) {
  const configured = process.env.QUOTE_ADMIN_TOKEN || "";
  const supplied = getBearerToken(req);
  if (configured.length < 40 || !supplied) return false;
  const expected = Buffer.from(configured, "utf8");
  const actual = Buffer.from(supplied, "utf8");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}
const { handleGetQuotes, handleListOperatorQuotes, handleCreateQuote, handleApproveQuote } = createQuotationHandlers({ pool: () => pool, getAuthenticatedUser, quoteAdminAuthorized, readRequestBody, sendJson });

const {
  handleCreatePayment, handleCreateSubscriptionCheckout, handleGetSubscription,
  handleCancelSubscription, handleMollieWebhook, handleGetPayment
} = createPaymentHandlers({
  pool: () => pool,
  getAuthenticatedUser,
  sendJson,
  readRequestBody,
  mollieRequest,
  publicApiUrl: PUBLIC_API_URL,
  paymentReturnUrl: PAYMENT_RETURN_URL
});

const {
  handleRegister, handleLogin, handleVerifyEmail, handleResendVerification,
  handleRequestPasswordReset, handleResetPassword, handleMe, handleLogout
} = createAuthHandlers({
  pool: () => pool,
  authRateLimited,
  createUserSession,
  getBearerToken,
  hashPassword,
  verifyPassword,
  hashSessionToken,
  createActionToken,
  hashActionToken,
  sendVerificationEmail,
  sendPasswordResetEmail,
  readRequestBody,
  sendJson
});


const { handleDeleteAccount, handleWebAccountDeletion } = createAccountDeletionHandlers({
  pool: () => pool,
  mollieRequest,
  getAuthenticatedUser,
  authRateLimited,
  verifyPassword,
  readRequestBody,
  sendJson
});

async function requireUser(req, res) {
  if (!pool) { sendJson(res, 503, { error: "Database is not configured" }); return null; }
  const user = await getAuthenticatedUser(req);
  if (!user) { sendJson(res, 401, { error: "Sign in to use this feature" }); return null; }
  // Temporary launch mode: verified account holders can use the platform
  // without a paid membership. Subscription billing is disabled for now.
  return user;
}
const { handleCommunity, handleMarketplace, handleBusinessWorkspace } = createProductDomainHandlers({ pool: () => pool, requireUser, readRequestBody, sendJson });

const { handleBusinessAIPlan } = createBusinessAIHandlers({
  pool: () => pool,
  requireUser,
  readRequestBody,
  sendJson,
  config: { apiKey: AI_API_KEY, apiUrl: AI_API_URL, model: AI_MODEL, monthlyTokenLimit: AI_MONTHLY_TOKEN_LIMIT }
});

const server = createPlatformServer(async (req, res) => {
  try {
    applyCors(req, res, DEMO_ORIGIN);
    const pathname = normalizeRequestPath(req.url);
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    const route = resolveApiRoute(req.method, pathname);
    switch (route.name) {
      case "root":
        return sendJson(res, 200, { service: "ALPINOSS Platform API", status: "online", endpoints: { health: "/health", readiness: "/ready" }, message: "ALPINOSS API is running. Use the documented /v1 endpoints for account, Business Studio, Community, Marketplace, project quotations, one-time payments and payment-event screening." });
      case "health":
        if (pool) await pool.query("SELECT 1");
        return sendJson(res, 200, { status: "ok", service: "ALPINOSS Platform API", mode: pool ? "database" : "demo-only", ai: { enabled: Boolean(AI_API_KEY) && AI_MONTHLY_TOKEN_LIMIT > 0, model: AI_MODEL } });
      case "restoreEncryptionKey": return await handleRestoreEncryptionKey(req, res);
      case "backupPreflight": return await handleBackupPreflight(req, res);
      case "backupSecretPermissionTest": return await handleGitHubActionsSecretPermissionTest(req, res);
      case "backupStart": return await startBackup(req, res);
      case "backupStatus": return await handleBackupStatus(req, res, route.params.id);
      case "ready":
        if (!pool) return sendJson(res, 503, { status: "not_ready", reason: "DATABASE_URL is not configured" });
        await pool.query("SELECT 1");
        return sendJson(res, 200, { status: "ready", database: "connected" });
      case "register": return await handleRegister(req, res);
      case "login": return await handleLogin(req, res);
      case "verifyEmail": return await handleVerifyEmail(req, res);
      case "resendVerification": return await handleResendVerification(req, res);
      case "requestPasswordReset": return await handleRequestPasswordReset(req, res);
      case "resetPassword": return await handleResetPassword(req, res);
      case "me": return await handleMe(req, res);
      case "logout": return await handleLogout(req, res);
      case "deleteAccount": return await handleDeleteAccount(req, res);
      case "deleteRequest": return await handleWebAccountDeletion(req, res);
      case "community": return await handleCommunity(req, res);
      case "marketplace": return await handleMarketplace(req, res);
      case "workspace": return await handleBusinessWorkspace(req, res);
      case "aiPlan": return await handleBusinessAIPlan(req, res);
      case "getQuotes": return await handleGetQuotes(req, res);
      case "listOperatorQuotes": return await handleListOperatorQuotes(req, res);
      case "createQuote": return await handleCreateQuote(req, res);
      case "approveQuote": return await handleApproveQuote(req, res, route.params.id);
      case "createPayment": return await handleCreatePayment(req, res);
      case "subscriptionsDisabled":
        return sendJson(res, 410, { error: "Subscriptions are not part of ALPINOSS. Payments are one-time project fees.", code: "subscription_disabled" });
      case "mollieWebhook": return await handleMollieWebhook(req, res);
      case "paymentStatus": return await handleGetPayment(req, res, route.params.id);
      case "event": return await handleEvent(req, res);
      case "demoEvent": return await handleDemoEvent(req, res);
      default: return sendJson(res, 404, { error: "Not found" });
    }
  } catch (error) {
    console.error("request failed", error);
    const publicMessage = error.statusCode === 413
      ? "Payload too large"
      : error.statusCode === 409
        ? error.message
        : "Internal server error";
    return sendJson(res, error.statusCode || 500, { error: publicMessage });
  }
});
server.listen(PORT, "0.0.0.0", () => console.log("NEXORA Payment Integrity API listening on port " + PORT));
async function shutdown() {
  server.close(async () => {
    await shutdownBackup();
    if (pool) await pool.end();
    process.exit(0);
  });
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
