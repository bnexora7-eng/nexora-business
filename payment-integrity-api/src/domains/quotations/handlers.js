import crypto from "node:crypto";

/** Quote lifecycle endpoints. Authentication, storage and transport are injected. */
export function createQuotationHandlers({ pool: getPool, getAuthenticatedUser, quoteAdminAuthorized, readRequestBody, sendJson }) {
  async function handleGetQuotes(req, res) {
    const pool = getPool();
    if (!pool) return sendJson(res, 503, { error: "Quote service requires the database" });
    const user = await getAuthenticatedUser(req);
    if (!user) return sendJson(res, 401, { error: "Authentication required" });
    const result = await pool.query(
      "SELECT id,amount,currency,description,company_size_tier,status,expires_at,created_at,approved_at FROM project_quotes WHERE user_id=$1 AND status <> 'draft' ORDER BY created_at DESC LIMIT 20",
      [user.id]
    );
    return sendJson(res, 200, { quotes: result.rows });
  }

  async function handleListOperatorQuotes(req, res) {
    const pool = getPool();
    if (!pool) return sendJson(res, 503, { error: "Quote service requires the database" });
    if (!quoteAdminAuthorized(req)) return sendJson(res, 401, { error: "Operator authentication required" });
    const result = await pool.query(
      "SELECT q.id,q.user_id,u.email,q.amount,q.currency,q.description,q.company_size_tier,q.status,q.expires_at,q.created_at,q.approved_at FROM project_quotes q JOIN app_users u ON u.id=q.user_id ORDER BY q.created_at DESC LIMIT 100"
    );
    return sendJson(res, 200, { quotes: result.rows });
  }

  async function handleCreateQuote(req, res) {
    const pool = getPool();
    if (!pool) return sendJson(res, 503, { error: "Quote service requires the database" });
    if (!quoteAdminAuthorized(req)) return sendJson(res, 401, { error: "Operator authentication required" });
    const rawBody = await readRequestBody(req);
    let input;
    try { input = JSON.parse(rawBody.toString("utf8")); } catch { return sendJson(res, 400, { error: "Invalid JSON" }); }
    const userId = input?.user_id === undefined || input?.user_id === null || input?.user_id === "" ? null : Number(input.user_id);
    const customerEmail = typeof input?.customer_email === "string" ? input.customer_email.trim().toLowerCase() : null;
    const amountText = String(input?.amount ?? "").trim().replace(",", ".");
    const description = typeof input?.description === "string" ? input.description.trim().replace(/[<>]/g, "") : "";
    const tier = input?.company_size_tier;
    const expiryDays = input?.expiry_days === undefined ? 30 : Number(input.expiry_days);
    const validUserId = userId !== null && Number.isSafeInteger(userId) && userId > 0;
    const validCustomerEmail = customerEmail !== null && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) && customerEmail.length <= 254;
    if (!validUserId && !validCustomerEmail) return sendJson(res, 422, { error: "A valid customer_email or user_id is required" });
    if (!/^\d{1,5}(?:\.\d{1,2})?$/.test(amountText) || !Number.isFinite(Number(amountText)) || Number(amountText) < 1 || Number(amountText) > 5000) return sendJson(res, 422, { error: "Quote amount must be between €1.00 and €5,000.00" });
    if (description.length < 3 || description.length > 100) return sendJson(res, 422, { error: "Description must contain 3 to 100 characters" });
    if (tier !== "small_company" && tier !== "large_company") return sendJson(res, 422, { error: "company_size_tier must be small_company or large_company" });
    if (!Number.isInteger(expiryDays) || expiryDays < 1 || expiryDays > 90) return sendJson(res, 422, { error: "expiry_days must be between 1 and 90" });
    const quoteId = crypto.randomUUID();
    const result = await pool.query(
      "INSERT INTO project_quotes (id,user_id,amount,currency,description,company_size_tier,status,expires_at) SELECT $1,id,$4,'EUR',$5,$6,'draft',NOW()+($7 * INTERVAL '1 day') FROM app_users WHERE ($2::bigint IS NOT NULL AND id=$2::bigint) OR ($3::text IS NOT NULL AND lower(email)=lower($3)) LIMIT 1 RETURNING id,user_id,amount,currency,description,company_size_tier,status,expires_at",
      [quoteId, validUserId ? userId : null, validCustomerEmail ? customerEmail : null, Number(amountText).toFixed(2), description, tier, expiryDays]
    );
    if (!result.rowCount) return sendJson(res, 404, { error: "Customer account not found" });
    return sendJson(res, 201, { quote: result.rows[0] });
  }

  async function handleApproveQuote(req, res, quoteId) {
    const pool = getPool();
    if (!pool) return sendJson(res, 503, { error: "Quote service requires the database" });
    if (!quoteAdminAuthorized(req)) return sendJson(res, 401, { error: "Operator authentication required" });
    const result = await pool.query(
      "UPDATE project_quotes SET status='approved',approved_at=NOW(),updated_at=NOW() WHERE id=$1 AND status='draft' AND expires_at>NOW() RETURNING id,user_id,amount,currency,description,company_size_tier,status,expires_at,approved_at",
      [quoteId]
    );
    if (!result.rowCount) return sendJson(res, 409, { error: "Quote is missing, expired or no longer in draft status" });
    return sendJson(res, 200, { quote: result.rows[0] });
  }

  return { handleGetQuotes, handleListOperatorQuotes, handleCreateQuote, handleApproveQuote };
}
