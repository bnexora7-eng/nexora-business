import crypto from "node:crypto";

/** Session lookup and IP-based authentication throttling. */
export function createAuthSessionHandlers({ pool: getPool, getBearerToken, createSessionToken, hashSessionToken }) {
  let cleanupCounter = 0;

  async function authRateLimited(req) {
    const pool = getPool();
    if (!pool) return true;
    const ip = String(req.headers["cf-connecting-ip"] || req.socket.remoteAddress || "unknown").trim().slice(0, 128);
    const ipHash = crypto.createHash("sha256").update(ip).digest("hex");
    const result = await pool.query(
      "INSERT INTO auth_rate_limits (ip_hash, window_started_at, attempt_count) VALUES ($1, NOW(), 1) ON CONFLICT (ip_hash) DO UPDATE SET window_started_at = CASE WHEN auth_rate_limits.window_started_at <= NOW() - INTERVAL '15 minutes' THEN NOW() ELSE auth_rate_limits.window_started_at END, attempt_count = CASE WHEN auth_rate_limits.window_started_at <= NOW() - INTERVAL '15 minutes' THEN 1 ELSE LEAST(auth_rate_limits.attempt_count + 1, 11) END RETURNING attempt_count",
      [ipHash]
    );
    cleanupCounter++;
    if (cleanupCounter % 256 === 0) {
      await pool.query("DELETE FROM auth_rate_limits WHERE window_started_at < NOW() - INTERVAL '1 day'");
    }
    return Number(result.rows[0]?.attempt_count || 0) > 10;
  }

  async function createUserSession(userId) {
    const pool = getPool();
    if (!pool) throw new Error("Database is not configured");
    const token = createSessionToken();
    await pool.query(
      "INSERT INTO app_sessions (user_id, token_hash, expires_at) VALUES ($1,$2,NOW() + INTERVAL '30 days')",
      [userId, hashSessionToken(token)]
    );
    return token;
  }

  async function getAuthenticatedUser(req) {
    const pool = getPool();
    if (!pool) return null;
    const token = getBearerToken(req);
    if (!token) return null;
    const result = await pool.query(
      "SELECT u.id, u.email, u.subscription_status, u.subscription_access_until FROM app_sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.revoked_at IS NULL AND s.expires_at > NOW() AND u.email_verified_at IS NOT NULL",
      [hashSessionToken(token)]
    );
    return result.rows[0] || null;
  }

  return { authRateLimited, createUserSession, getAuthenticatedUser };
}
