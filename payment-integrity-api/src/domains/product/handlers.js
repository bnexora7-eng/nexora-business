/**
 * Community, Marketplace and Business Workspace HTTP handlers.
 * Infrastructure and authentication are injected so these domains do not own
 * database lifecycle, session policy, or transport concerns.
 */
export function createProductDomainHandlers({ pool: getPool, requireUser, readRequestBody, sendJson }) {
  async function handleCommunity(req, res) {
    const pool = getPool();
    if (req.method === "GET") {
      if (!pool) return sendJson(res, 503, { error: "Community database is not configured" });
      const result = await pool.query(
        "SELECT p.id,p.body,p.created_at FROM community_posts p ORDER BY p.created_at DESC LIMIT 50"
      );
      return sendJson(res, 200, { posts: result.rows });
    }
    if (req.method === "POST") {
      const user = await requireUser(req, res); if (!user) return;
      const raw = await readRequestBody(req); let input;
      try { input = JSON.parse(raw.toString("utf8")); } catch { return sendJson(res, 400, { error: "Invalid JSON" }); }
      const body = typeof input?.body === "string" ? input.body.trim() : "";
      if (!body || body.length > 1000) return sendJson(res, 422, { error: "Post must contain 1 to 1000 characters" });
      const result = await pool.query(
        "INSERT INTO community_posts (user_id,body) VALUES ($1,$2) RETURNING id,body,created_at",
        [user.id, body]
      );
      return sendJson(res, 201, { post: result.rows[0] });
    }
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  async function handleMarketplace(req, res) {
    const pool = getPool();
    if (req.method === "GET") {
      if (!pool) return sendJson(res, 503, { error: "Marketplace database is not configured" });
      const result = await pool.query(
        "SELECT l.id,l.title,l.description,l.category,l.price,l.currency,l.created_at FROM marketplace_listings l WHERE l.status='active' ORDER BY l.created_at DESC LIMIT 100"
      );
      return sendJson(res, 200, { listings: result.rows });
    }
    if (req.method === "POST") {
      const user = await requireUser(req, res); if (!user) return;
      const raw = await readRequestBody(req); let input;
      try { input = JSON.parse(raw.toString("utf8")); } catch { return sendJson(res, 400, { error: "Invalid JSON" }); }
      const title = typeof input?.title === "string" ? input.title.trim() : "";
      const description = typeof input?.description === "string" ? input.description.trim() : "";
      const category = typeof input?.category === "string" ? input.category.trim() : "";
      const priceText = String(input?.price ?? "").trim().replace(",", ".");
      const price = Number(priceText);
      if (!title || title.length > 100 || description.length < 5 || description.length > 1000 || !["service", "product", "digital"].includes(category) || !/^\\d{1,7}(?:\\.\\d{1,2})?$/.test(priceText) || !Number.isFinite(price) || price < 0 || price > 1000000) {
        return sendJson(res, 422, { error: "Check title, description, category and EUR price" });
      }
      const result = await pool.query(
        "INSERT INTO marketplace_listings (user_id,title,description,category,price) VALUES ($1,$2,$3,$4,$5) RETURNING id,title,description,category,price,currency,created_at",
        [user.id, title, description, category, price]
      );
      return sendJson(res, 201, { listing: result.rows[0] });
    }
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  async function handleBusinessWorkspace(req, res) {
    const pool = getPool();
    const user = await requireUser(req, res); if (!user) return;
    if (req.method === "GET") {
      const result = await pool.query(
        "SELECT business_name,tagline,goals,updated_at FROM business_workspaces WHERE user_id=$1",
        [user.id]
      );
      return sendJson(res, 200, { workspace: result.rows[0] || { business_name: "", tagline: "", goals: "" } });
    }
    if (req.method === "PUT") {
      const raw = await readRequestBody(req); let input;
      try { input = JSON.parse(raw.toString("utf8")); } catch { return sendJson(res, 400, { error: "Invalid JSON" }); }
      const businessName = typeof input?.business_name === "string" ? input.business_name.trim() : "";
      const tagline = typeof input?.tagline === "string" ? input.tagline.trim() : "";
      const goals = typeof input?.goals === "string" ? input.goals.trim() : "";
      if (businessName.length > 100 || tagline.length > 180 || goals.length > 4000) return sendJson(res, 422, { error: "Workspace fields exceed allowed length" });
      const result = await pool.query(
        "INSERT INTO business_workspaces (user_id,business_name,tagline,goals) VALUES ($1,$2,$3,$4) ON CONFLICT (user_id) DO UPDATE SET business_name=EXCLUDED.business_name,tagline=EXCLUDED.tagline,goals=EXCLUDED.goals,updated_at=NOW() RETURNING business_name,tagline,goals,updated_at",
        [user.id, businessName, tagline, goals]
      );
      return sendJson(res, 200, { workspace: result.rows[0] });
    }
    return sendJson(res, 405, { error: "Method not allowed" });
  }

  return { handleCommunity, handleMarketplace, handleBusinessWorkspace };
}
