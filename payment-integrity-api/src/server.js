import { createPlatformServer } from "./platform/http/create-server.js";
import { resolveApiRoute, normalizeRequestPath } from "./platform/http/routes.js";
import { sendJson, applyCors, readRequestBody, getBearerToken } from "./platform/http/request.js";
import { createProductDomainHandlers } from "./domains/product/handlers.js";
import { createQuotationHandlers } from "./domains/quotations/handlers.js";
import { createBusinessAIHandlers } from "./domains/business/ai-plan.js";
import { createPaymentIntegrityHandlers } from "./domains/payment-integrity/handlers.js";
import { createAuthSessionHandlers } from "./domains/auth/sessions.js";
import { createAuthHandlers } from "./domains/auth/handlers.js";
import { createPaymentHandlers } from "./domains/payments/handlers.js";
import crypto from "node:crypto";
import pg from "pg";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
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

// Backup jobs are persisted in PostgreSQL. A session advisory lock prevents
// concurrent dumps across API instances; PostgreSQL releases it automatically
// if Render restarts or terminates the process.
const BACKUP_SCRIPT = "/backup/run.sh";
const BACKUP_TOKEN = process.env.BACKUP_TRIGGER_TOKEN || "";
let activeBackupChild = null;
let activeBackupDone = null;
const BACKUP_LOCK_KEY_1 = 1313162578;
const BACKUP_LOCK_KEY_2 = 1111577682;

function backupAuthorized(req) {
  const supplied = getBearerToken(req);
  if (BACKUP_TOKEN.length < 40 || !supplied) return false;
  const expected = Buffer.from(BACKUP_TOKEN, "utf8");
  const actual = Buffer.from(supplied, "utf8");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}
function backupJobView(job) {
  return { id: job.id, status: job.status, started_at: job.started_at, finished_at: job.finished_at || null };
}
async function handleBackupStatus(req, res, id) {
  if (!backupAuthorized(req)) return sendJson(res, 401, { error: "Authentication required" });
  if (!pool) return sendJson(res, 503, { error: "Database is not configured" });
  const result = await pool.query(
    "SELECT id, status, started_at, finished_at FROM backup_jobs WHERE id = $1",
    [id]
  );
  if (!result.rowCount) return sendJson(res, 404, { error: "Backup job not found" });
  return sendJson(res, 200, backupJobView(result.rows[0]));
}
const GITHUB_ACTIONS_SECRETS_REPOSITORY = "bnexora7-eng/nexora-business";
const GITHUB_ACTIONS_SECRETS_API = "https://api.github.com/repos/" + GITHUB_ACTIONS_SECRETS_REPOSITORY + "/actions/secrets";

function githubHttpStatus(status) {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden_or_rate_limited";
  if (status === 404) return "repository_not_found_or_not_accessible";
  if (status === 422) return "validation_rejected";
  return "http_" + status;
}

async function checkGitHubActionsSecretsReadAccess() {
  const token = String(process.env.GITHUB_TOKEN || "").trim();
  if (!token) return { status: "not_configured" };
  try {
    const response = await fetch(
      GITHUB_ACTIONS_SECRETS_API + "/public-key",
      {
        headers: {
          Authorization: "Bearer " + token,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": "ALPINOSS-backup-preflight"
        },
        signal: AbortSignal.timeout(8000)
      }
    );
    if (response.status === 200) return { status: "available", permission: "secrets_read" };
    return { status: githubHttpStatus(response.status) };
  } catch {
    return { status: "request_failed" };
  }
}

function sealGitHubActionsSecret(publicKey, plaintext) {
  return new Promise((resolve, reject) => {
    const child = spawn("python3", ["/backup/github_seal.py"], {
      stdio: ["pipe", "pipe", "ignore"]
    });
    let output = "";
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve(value);
    };
    const timeout = setTimeout(() => {
      child.kill("SIGKILL");
      finish(new Error("Secret encryption helper timed out"));
    }, 5000);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      output += chunk;
      if (output.length > 16384) {
        child.kill("SIGKILL");
        finish(new Error("Secret encryption helper output exceeded limit"));
      }
    });
    child.once("error", () => finish(new Error("Secret encryption helper could not start")));
    child.once("close", (code) => {
      if (code !== 0) return finish(new Error("Secret encryption helper failed"));
      const encrypted = output.trim();
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encrypted)) {
        return finish(new Error("Secret encryption helper returned invalid output"));
      }
      finish(null, encrypted);
    });
    child.stdin.on("error", () => finish(new Error("Secret encryption helper input failed")));
    child.stdin.end(JSON.stringify({ public_key: publicKey, plaintext }));
  });
}

async function handleGitHubActionsSecretPermissionTest(req, res) {
  if (!backupAuthorized(req)) return sendJson(res, 401, { error: "Authentication required" });
  const token = String(process.env.GITHUB_TOKEN || "").trim();
  if (!token) return sendJson(res, 503, { status: "not_configured", stage: "github_token" });

  const headers = {
    Authorization: "Bearer " + token,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "ALPINOSS-secret-permission-test"
  };

  let publicKeyResponse;
  try {
    publicKeyResponse = await fetch(GITHUB_ACTIONS_SECRETS_API + "/public-key", {
      headers,
      signal: AbortSignal.timeout(10000)
    });
  } catch {
    return sendJson(res, 200, { status: "inconclusive", stage: "public_key_request_failed" });
  }
  if (publicKeyResponse.status !== 200) {
    return sendJson(res, 200, {
      status: "read_access_not_available",
      github_result: githubHttpStatus(publicKeyResponse.status)
    });
  }

  let publicKeyData;
  try {
    publicKeyData = await publicKeyResponse.json();
  } catch {
    return sendJson(res, 200, { status: "inconclusive", stage: "invalid_public_key_response" });
  }
  if (typeof publicKeyData?.key !== "string" ||
      typeof publicKeyData?.key_id !== "string" ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(publicKeyData.key) ||
      !publicKeyData.key_id) {
    return sendJson(res, 200, { status: "inconclusive", stage: "invalid_public_key_response" });
  }

  const secretName = "ALPINOSS_PERMISSION_TEST_" + crypto.randomBytes(12).toString("hex").toUpperCase();
  const testValue = crypto.randomBytes(32).toString("base64url");
  let encryptedValue;
  try {
    encryptedValue = await sealGitHubActionsSecret(publicKeyData.key, testValue);
  } catch {
    return sendJson(res, 503, { status: "inconclusive", stage: "secret_encryption_unavailable" });
  }

  let putStatus = null;
  let putFailed = false;
  try {
    const putResponse = await fetch(GITHUB_ACTIONS_SECRETS_API + "/" + secretName, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ encrypted_value: encryptedValue, key_id: publicKeyData.key_id }),
      signal: AbortSignal.timeout(15000)
    });
    putStatus = putResponse.status;
  } catch {
    putFailed = true;
  }

  // Attempt deletion even when PUT times out: GitHub may have accepted the write
  // before the connection failed. A 404 confirms there is nothing left to remove.
  let deleteStatus = null;
  try {
    const deleteResponse = await fetch(GITHUB_ACTIONS_SECRETS_API + "/" + secretName, {
      method: "DELETE",
      headers,
      signal: AbortSignal.timeout(15000)
    });
    deleteStatus = deleteResponse.status;
  } catch {
    // Cleanup could not be confirmed; return the temporary name for manual removal.
  }

  const cleanupConfirmed = deleteStatus === 204 || deleteStatus === 404;
  const writeSucceeded = putStatus === 201 || putStatus === 204;
  if (!cleanupConfirmed) {
    return sendJson(res, 200, {
      status: "cleanup_unconfirmed",
      write_access: writeSucceeded ? true : putFailed ? null : false,
      cleanup: "unconfirmed",
      temporary_secret_name: secretName
    });
  }

  if (writeSucceeded) {
    return sendJson(res, 200, {
      status: "permission_test_passed",
      repository: GITHUB_ACTIONS_SECRETS_REPOSITORY,
      write_access: true,
      cleanup: deleteStatus === 204 ? "deleted" : "not_present"
    });
  }

  return sendJson(res, 200, {
    status: putFailed ? "write_result_unknown" : "write_access_not_confirmed",
    repository: GITHUB_ACTIONS_SECRETS_REPOSITORY,
    write_access: putFailed ? null : false,
    github_result: putFailed ? "request_failed" : githubHttpStatus(putStatus),
    cleanup: deleteStatus === 204 ? "deleted" : "not_present"
  });
}
const RESTORE_OIDC_REPOSITORY = "bnexora7-eng/nexora-private-backups";
const RESTORE_OIDC_AUDIENCE = "https://nexora-payment-integrity-api.onrender.com/alpinoss-restore";
const RESTORE_OIDC_AUTHORIZED_WORKFLOWS = [
  {
    subject: "repo:bnexora7-eng@352822667/nexora-private-backups@1458018467:ref:refs/heads/main",
    ref: "refs/heads/main",
    eventNames: ["workflow_dispatch", "push"],
    workflowRef: "bnexora7-eng/nexora-private-backups/.github/workflows/restore-test.yml@refs/heads/main"
  },
  {
    subject: "repo:bnexora7-eng@352822667/nexora-private-backups@1458018467:ref:refs/heads/recovery/restore-test-20261202",
    ref: "refs/heads/recovery/restore-test-20261202",
    eventNames: ["push"],
    workflowRef: "bnexora7-eng/nexora-private-backups/.github/workflows/restore-test.yml@refs/heads/recovery/restore-test-20261202"
  }
];

async function handleRestoreEncryptionKey(req, res) {
  const token = getBearerToken(req);
  if (!token) return sendJson(res, 401, { error: "GitHub Actions OIDC token required" });
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return sendJson(res, 401, { error: "Invalid OIDC token" });
    const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (header.alg !== "RS256" || typeof header.kid !== "string") {
      return sendJson(res, 401, { error: "Unsupported OIDC token" });
    }

    const jwksResponse = await fetch("https://token.actions.githubusercontent.com/.well-known/jwks", {
      signal: AbortSignal.timeout(10000)
    });
    if (!jwksResponse.ok) return sendJson(res, 503, { error: "GitHub OIDC verification is temporarily unavailable" });
    const jwks = await jwksResponse.json();
    const jwk = Array.isArray(jwks.keys) ? jwks.keys.find((item) => item.kid === header.kid && item.kty === "RSA") : null;
    if (!jwk) return sendJson(res, 401, { error: "Unrecognized OIDC signing key" });

    const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
    const signedContent = Buffer.from(parts[0] + "." + parts[1], "utf8");
    const signature = Buffer.from(parts[2], "base64url");
    const signatureValid = crypto.verify(
      "RSA-SHA256",
      signedContent,
      { key: publicKey, padding: crypto.constants.RSA_PKCS1_PADDING },
      signature
    );
    if (!signatureValid) return sendJson(res, 401, { error: "OIDC signature verification failed" });

    const now = Math.floor(Date.now() / 1000);
    const audienceValid = claims.aud === RESTORE_OIDC_AUDIENCE ||
      (Array.isArray(claims.aud) && claims.aud.includes(RESTORE_OIDC_AUDIENCE));
    const authorizedWorkflow = RESTORE_OIDC_AUTHORIZED_WORKFLOWS.find((item) =>
      item.subject === String(claims.sub || "") &&
      item.ref === claims.ref &&
      item.eventNames.includes(claims.event_name) &&
      item.workflowRef === claims.workflow_ref
    );
    const failedClaims = [];
    if (claims.iss !== "https://token.actions.githubusercontent.com") failedClaims.push("iss");
    if (!audienceValid) failedClaims.push("aud");
    if (!authorizedWorkflow) failedClaims.push("workflow_identity");
    if (claims.repository !== RESTORE_OIDC_REPOSITORY) failedClaims.push("repository");
    if (claims.repository_owner !== "bnexora7-eng") failedClaims.push("repository_owner");
    if (!Number.isFinite(claims.exp) || claims.exp <= now) failedClaims.push("exp");
    if (Number.isFinite(claims.nbf) && claims.nbf > now + 30) failedClaims.push("nbf");
    if (failedClaims.length) {
      // The signed subject is an identity label, not a credential. Log it only
      // when mismatched so the exact GitHub subject format can be corrected.
      console.warn("ALPINOSS restore OIDC claims rejected:", JSON.stringify({
        failed: failedClaims,
        repository: claims.repository === RESTORE_OIDC_REPOSITORY ? "expected" : "mismatch",
        workflow_ref: authorizedWorkflow ? "recognized_subject" : "unrecognized_subject"
      }));
      return sendJson(res, 403, { error: "This GitHub Actions workflow is not authorized" });
    }

    const encryptionKey = String(process.env.BACKUP_ENCRYPTION_KEY || "");
    if (encryptionKey.length < 24) return sendJson(res, 503, { error: "Backup encryption key is not configured" });
    return sendJson(res, 200, { key: encryptionKey });
  } catch (error) {
    console.error("ALPINOSS restore OIDC verification failed:", error.name || "verification error");
    return sendJson(res, 503, { error: "Could not verify GitHub Actions identity" });
  }
}

async function handleBackupPreflight(req, res) {
  if (!backupAuthorized(req)) return sendJson(res, 401, { error: "Authentication required" });
  if (!pool || !DATABASE_URL) return sendJson(res, 503, { error: "Database is not configured" });

  // Read-only diagnostic: never creates a backup job, acquires a lock, or starts pg_dump.
  const result = await pool.query(
    "SELECT current_database() AS database_name, pg_database_size(current_database())::text AS database_size_bytes"
  );
  const databaseSizeBytes = Number(result.rows[0].database_size_bytes);
  const maxUploadBytes = 90 * 1024 * 1024;
  const repository = process.env.BACKUP_REPOSITORY || "";
  const configuration = {
    github_token_configured: Boolean(process.env.GITHUB_TOKEN),
    repository_configured: repository === "bnexora7-eng/nexora-private-backups",
    encryption_key_configured: Boolean(process.env.BACKUP_ENCRYPTION_KEY)
  };
  const configured = Object.values(configuration).every(Boolean);
  const githubActionsSecretsReadAccess = await checkGitHubActionsSecretsReadAccess();

  // Report configuration presence only. Never include secret values, database URLs,
  // sender addresses, customer data, or provider credentials in diagnostics.
  const resendKeyConfigured = Boolean(process.env.RESEND_API_KEY);
  const brevoKeyConfigured = Boolean(process.env.BREVO_API_KEY);
  const emailProvider = process.env.NODE_ENV === "test" && process.env.SMTP_TEST_MODE === "true"
    ? "test_stream"
    : resendKeyConfigured ? "resend" : brevoKeyConfigured ? "brevo" : "none";
  const resendSender = String(process.env.RESEND_FROM || "").trim();
  const resendUsesTestSender = emailProvider === "resend" &&
    (!resendSender || resendSender === "onboarding@resend.dev");
  const emailSenderConfigured = emailProvider === "resend"
    ? Boolean(resendSender) && !resendUsesTestSender
    : emailProvider === "brevo"
      ? Boolean(String(process.env.BREVO_FROM || "").trim())
      : false;
  const mollieKey = String(process.env.MOLLIE_API_KEY || "");
  const runtimeConfiguration = {
    email: {
      provider: emailProvider,
      api_key_configured: emailProvider === "resend" ? resendKeyConfigured : emailProvider === "brevo" ? brevoKeyConfigured : false,
      sender_configured: emailSenderConfigured,
      uses_resend_test_sender: resendUsesTestSender,
      test_transport_enabled: emailProvider === "test_stream"
    },
    ai: {
      api_key_configured: Boolean(AI_API_KEY),
      monthly_budget_configured: AI_MONTHLY_TOKEN_LIMIT > 0,
      enabled: Boolean(AI_API_KEY) && AI_MONTHLY_TOKEN_LIMIT > 0
    },
    payments: {
      mollie_key_mode: !mollieKey ? "missing" : mollieKey.startsWith("test_") ? "test" : mollieKey.startsWith("live_") ? "live" : "unknown",
      one_off_checkout_enabled: process.env.ENABLE_ONE_OFF_PAYMENTS === "true",
      live_payments_enabled: process.env.ENABLE_LIVE_PAYMENTS === "true"
    }
  };

  return sendJson(res, 200, {
    status: configured && databaseSizeBytes <= maxUploadBytes ? "preflight_passed" : "preflight_attention_required",
    database: {
      name: result.rows[0].database_name,
      size_bytes: databaseSizeBytes,
      size_mib: Number((databaseSizeBytes / (1024 * 1024)).toFixed(2)),
      below_90_mib_database_size_threshold: databaseSizeBytes <= maxUploadBytes
    },
    configuration,
    github_actions_secrets_read_access: githubActionsSecretsReadAccess,
    github_actions_secrets_write_test_endpoint: "available",
    runtime_configuration: runtimeConfiguration
  });
}
async function startBackup(req, res) {
  if (!backupAuthorized(req)) return sendJson(res, 401, { error: "Authentication required" });
  if (!pool || !DATABASE_URL) return sendJson(res, 503, { error: "Database is not configured" });
  const required = ["GITHUB_TOKEN", "BACKUP_REPOSITORY", "BACKUP_ENCRYPTION_KEY"];
  if (required.some((key) => !process.env[key])) {
    return sendJson(res, 503, { error: "Backup destination or encryption is not configured" });
  }

  const client = await pool.connect();
  let lockHeld = false;
  let released = false;
  let jobId = null;
  const releaseLock = async () => {
    if (released) return;
    released = true;
    let releaseError = null;
    try {
      if (lockHeld) await client.query("SELECT pg_advisory_unlock($1, $2)", [BACKUP_LOCK_KEY_1, BACKUP_LOCK_KEY_2]);
    } catch (error) {
      releaseError = error;
      console.error("ALPINOSS backup lock release failed", error.code || error.name || "Error");
    } finally {
      // Destroy a connection if unlocking failed; returning it to the pool
      // could leave the session-level advisory lock held by an idle client.
      client.release(releaseError);
    }
  };

  try {
    const lock = await client.query(
      "SELECT pg_try_advisory_lock($1, $2) AS locked",
      [BACKUP_LOCK_KEY_1, BACKUP_LOCK_KEY_2]
    );
    lockHeld = lock.rows[0].locked === true;
    if (!lockHeld) {
      const active = await pool.query(
        "SELECT id, status, started_at, finished_at FROM backup_jobs WHERE status = 'running' ORDER BY started_at DESC LIMIT 1"
      );
      if (active.rowCount) return sendJson(res, 202, backupJobView(active.rows[0]));
      return sendJson(res, 409, { error: "Another backup operation holds the execution lock" });
    }

    // A running row without the advisory lock belongs to a process that died.
    // Mark it failed before creating a new job; never report it as successful.
    await client.query(
      "UPDATE backup_jobs SET status = 'failed', finished_at = NOW(), failure_reason = 'process_interrupted' WHERE status = 'running'"
    );
    const inserted = await client.query(
      "INSERT INTO backup_jobs (status) VALUES ('running') RETURNING id, status, started_at, finished_at"
    );
    const job = inserted.rows[0];
    jobId = job.id;

    const child = spawn("timeout", ["--signal=TERM", "--kill-after=30s", "3600s", BACKUP_SCRIPT], {
      env: { ...process.env },
      cwd: "/backup",
      stdio: "ignore"
    });
    activeBackupChild = child;
    let resolveBackupDone;
    activeBackupDone = new Promise((resolve) => { resolveBackupDone = resolve; });
    let settled = false;
    const finish = async (status, reason = null) => {
      if (settled) return;
      settled = true;
      try {
        await client.query(
          "UPDATE backup_jobs SET status = $2, finished_at = NOW(), failure_reason = $3 WHERE id = $1",
          [jobId, status, reason]
        );
      } catch (error) {
        console.error("ALPINOSS backup job state update failed", error.code || error.name || "Error");
      } finally {
        await releaseLock();
      }
      console.log("ALPINOSS backup job", jobId, status);
      if (activeBackupChild === child) activeBackupChild = null;
      if (resolveBackupDone) resolveBackupDone();
      activeBackupDone = null;
    };
    child.once("error", () => { void finish("failed", "process_start_failed"); });
    child.once("exit", (code) => { void finish(code === 0 ? "succeeded" : "failed", code === 0 ? null : "backup_process_failed"); });
    return sendJson(res, 202, backupJobView(job));
  } catch (error) {
    if (jobId) {
      try {
        await client.query(
          "UPDATE backup_jobs SET status = 'failed', finished_at = NOW(), failure_reason = 'request_setup_failed' WHERE id = $1 AND status = 'running'",
          [jobId]
        );
      } catch {}
    }
    await releaseLock();
    throw error;
  } finally {
    if (!lockHeld && !released) client.release();
  }
}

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


function accountDeletionConflict(message) {
  const error = new Error(message);
  error.statusCode = 409;
  return error;
}

async function deleteUserAccount(userId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Lock the account before checking billing state. Checkout creation uses
    // the same row lock, so deletion cannot race a new first payment.
    const billing = await client.query(
      "SELECT mollie_customer_id,mollie_subscription_id,subscription_status FROM app_users WHERE id=$1 FOR UPDATE",
      [userId]
    );
    const account = billing.rows[0];
    if (!account) {
      await client.query("COMMIT");
      return;
    }

    const pendingPayments = await client.query(
      `SELECT order_id,mollie_payment_id,status FROM own_payments
       WHERE user_id=$1
         AND status IN ('creating','creation_unknown','creation_failed','open','pending','authorized')
       ORDER BY created_at DESC`,
      [userId]
    );
    for (const pending of pendingPayments.rows) {
      if (!pending.mollie_payment_id) {
        throw accountDeletionConflict("An ALPINOSS subscription payment is still being created or its provider result is uncertain. Account deletion is paused until payment reconciliation completes.");
      }
      if (!process.env.MOLLIE_API_KEY) {
        throw accountDeletionConflict("A pending Mollie payment must be verified and canceled before deleting this account.");
      }
      const paymentPath = "/payments/" + encodeURIComponent(pending.mollie_payment_id);
      const providerPayment = await mollieRequest(paymentPath);
      if (providerPayment?.resource !== "payment" || providerPayment.id !== pending.mollie_payment_id) {
        throw accountDeletionConflict("Mollie payment identity could not be verified. Account deletion is paused for reconciliation.");
      }
      if (["paid", "canceled", "expired", "failed"].includes(providerPayment.status)) {
        await client.query(
          "UPDATE own_payments SET status=$1,updated_at=NOW() WHERE order_id=$2",
          [providerPayment.status, pending.order_id]
        );
        continue;
      }
      if (providerPayment.isCancelable !== true) {
        throw accountDeletionConflict("Mollie reports that the pending first payment cannot be canceled safely. Account deletion is paused for reconciliation.");
      }
      const canceledPayment = await mollieRequest(paymentPath, { method: "DELETE" });
      if (canceledPayment?.resource !== "payment" || canceledPayment.id !== pending.mollie_payment_id ||
          canceledPayment.status !== "canceled") {
        throw accountDeletionConflict("Mollie did not confirm cancellation of the pending first payment. Account deletion is paused.");
      }
      await client.query(
        "UPDATE own_payments SET status='canceled',updated_at=NOW() WHERE order_id=$1",
        [pending.order_id]
      );
    }

    const paidFirstPayment = await client.query(
      `SELECT order_id FROM own_payments
       WHERE user_id=$1 AND description='NEXORA All Access monthly subscription' AND status='paid'
       ORDER BY created_at DESC LIMIT 1`,
      [userId]
    );
    if (paidFirstPayment.rowCount && !account.mollie_subscription_id) {
      throw accountDeletionConflict("A first subscription payment has been received but recurring subscription activation is not yet reconciled. Account deletion is paused.");
    }

    const subscriptionMayBeActive = ["active", "activation_pending", "past_due"].includes(account.subscription_status);
    if (subscriptionMayBeActive && !account.mollie_subscription_id) {
      throw accountDeletionConflict("The recurring subscription status cannot be safely verified yet. Retry account deletion after subscription reconciliation.");
    }
    if (account.mollie_subscription_id) {
      if (!account.mollie_customer_id) {
        throw accountDeletionConflict("The recurring subscription is missing its Mollie customer reference. Account deletion is paused for reconciliation.");
      }
      if (!process.env.MOLLIE_API_KEY) {
        throw accountDeletionConflict("The recurring Mollie subscription must be verified and canceled before deleting this account.");
      }
      const subscriptionPath = "/customers/" + encodeURIComponent(account.mollie_customer_id) +
        "/subscriptions/" + encodeURIComponent(account.mollie_subscription_id);
      const current = await mollieRequest(subscriptionPath);
      if (current?.resource !== "subscription" || current.id !== account.mollie_subscription_id ||
          current.customerId !== account.mollie_customer_id ||
          !["pending", "active", "canceled", "suspended", "completed"].includes(current.status)) {
        throw accountDeletionConflict("Mollie subscription identity or state could not be verified. Account deletion is paused for reconciliation.");
      }
      if (["active", "pending"].includes(current.status)) {
        const canceled = await mollieRequest(subscriptionPath, { method: "DELETE" });
        if (canceled?.resource !== "subscription" || canceled.id !== account.mollie_subscription_id ||
            canceled.customerId !== account.mollie_customer_id || canceled.status !== "canceled") {
          throw accountDeletionConflict("Mollie did not confirm recurring subscription cancellation. Account deletion is paused.");
        }
      }
    }

    // Keep only legally required payment ledger fields; permanently detach them from the deleted account.
    await client.query("UPDATE own_payments SET user_id=NULL WHERE user_id=$1", [userId]);
    await client.query("DELETE FROM app_users WHERE id=$1", [userId]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function handleDeleteAccount(req, res) {
  if (!pool) return sendJson(res, 503, { error: "Account service is not configured; database is required" });
  const user = await getAuthenticatedUser(req);
  if (!user) return sendJson(res, 401, { error: "Authentication required" });
  await deleteUserAccount(user.id);
  return sendJson(res, 200, { status: "account_deleted", retained: "Unlinked payment records may be retained where legally required." });
}

async function handleWebAccountDeletion(req, res) {
  if (!pool) return sendJson(res, 503, { error: "Account service is not configured; database is required" });
  if (await authRateLimited(req)) return sendJson(res, 429, { error: "Too many account attempts; try again in 15 minutes" });
  const rawBody = await readRequestBody(req);
  let input;
  try { input = JSON.parse(rawBody.toString("utf8")); } catch { return sendJson(res, 400, { error: "Invalid JSON" }); }
  const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input?.password === "string" ? input.password : "";
  if (!email || email.length > 254 || !password || password.length > 128) return sendJson(res, 401, { error: "Email or password is incorrect" });
  const found = await pool.query("SELECT id,password_hash FROM app_users WHERE email=$1", [email]);
  if (!found.rowCount || !(await verifyPassword(password, found.rows[0].password_hash))) {
    return sendJson(res, 401, { error: "Email or password is incorrect" });
  }
  await deleteUserAccount(found.rows[0].id);
  return sendJson(res, 200, { status: "account_deleted", retained: "Unlinked payment records may be retained where legally required." });
}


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
    const child = activeBackupChild;
    if (child && child.exitCode === null && !child.killed) child.kill("SIGTERM");
    if (activeBackupDone) {
      await Promise.race([
        activeBackupDone,
        new Promise((resolve) => setTimeout(resolve, 35_000))
      ]);
    }
    if (pool) await pool.end();
    process.exit(0);
  });
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
