/** Provider-event screening and isolated public demo handlers. */
export function createPaymentIntegrityHandlers({ pool: getPool, sendJson, readRequestBody, screenEvent, verifySignature, config }) {
  const {
    providerSecrets, enabledPublicDemo, demoOrigin, reviewThreshold,
    maxTrackedClients, maxDemoEvents, demoEventTtlMs
  } = config;
  const demoRequests = new Map();
  const demoEvents = new Map();

  function pruneExpiredEntries(map, now, ttl, timestampOf) {
    for (const [key, value] of map) {
      if (now - timestampOf(value) >= ttl) map.delete(key);
    }
  }

  async function persistEvent(event) {
    const pool = getPool();
    if (!pool) return { unavailable: true };
    const result = screenEvent(event, { reviewThreshold });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const inserted = await client.query(
        "INSERT INTO screened_events (provider_id,event_id,amount,currency,event_status,decision,reason,payload) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb) ON CONFLICT (provider_id,event_id) DO NOTHING RETURNING id",
        [event.provider_id, event.event_id, event.amount, event.currency, event.status, result.decision, result.reason, JSON.stringify(event)]
      );
      const duplicate = inserted.rowCount === 0;
      const decision = duplicate ? "REJECT" : result.decision;
      const reason = duplicate ? "Duplicate provider + event identifier" : result.reason;
      await client.query(
        "INSERT INTO screening_audit (provider_id,event_id,decision,reason,is_duplicate,request_payload) VALUES ($1,$2,$3,$4,$5,$6::jsonb)",
        [event.provider_id, event.event_id, decision, reason, duplicate, JSON.stringify(event)]
      );
      await client.query("COMMIT");
      return { decision, reason, duplicate, reference: { provider_id: event.provider_id, event_id: event.event_id } };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async function handleEvent(req, res) {
    if (!getPool()) return sendJson(res, 503, { error: "Provider webhook endpoint requires DATABASE_URL; public demo remains available" });
    const rawBody = await readRequestBody(req);
    let event;
    try { event = JSON.parse(rawBody.toString("utf8")); }
    catch { return sendJson(res, 400, { error: "Invalid JSON" }); }
    if (!event || typeof event !== "object" || Array.isArray(event)) return sendJson(res, 422, { error: "Event must be a JSON object" });
    const providerId = typeof event.provider_id === "string" ? event.provider_id.trim() : "";
    const eventId = typeof event.event_id === "string" ? event.event_id.trim() : "";
    const amount = Number(event.amount);
    const currency = typeof event.currency === "string" ? event.currency.trim().toUpperCase() : "";
    const status = typeof event.status === "string" ? event.status.trim().toUpperCase() : "";
    const secret = providerSecrets[providerId];
    if (!secret) return sendJson(res, 401, { error: "Unknown provider" });
    if (!verifySignature({ rawBody, timestamp: req.headers["x-nexora-timestamp"], signature: req.headers["x-nexora-signature"], secret })) {
      return sendJson(res, 401, { error: "Invalid or expired webhook signature" });
    }
    if (!eventId || eventId.length > 256 || providerId.length > 128 ||
        !Number.isFinite(amount) || amount <= 0 || !/^[A-Z]{3}$/.test(currency) || !status || status.length > 32) {
      return sendJson(res, 422, { error: "provider_id (max 128 chars), event_id (max 256 chars), positive amount, ISO currency code and status (max 32 chars) are required" });
    }
    const normalizedEvent = { provider_id: providerId, event_id: eventId, amount, currency, status };
    return sendJson(res, 200, await persistEvent(normalizedEvent));
  }

  async function handleDemoEvent(req, res) {
    if (!enabledPublicDemo) return sendJson(res, 404, { error: "Demo endpoint disabled" });
    if (req.headers.origin !== demoOrigin) return sendJson(res, 403, { error: "Origin not allowed" });
    const ip = String(req.headers["cf-connecting-ip"] || req.socket.remoteAddress || "unknown").trim().slice(0, 128);
    const now = Date.now();
    const bucket = demoRequests.get(ip);
    if (!bucket && demoRequests.size >= maxTrackedClients) {
      pruneExpiredEntries(demoRequests, now, 60000, (entry) => entry.startedAt);
      if (demoRequests.size >= maxTrackedClients) return sendJson(res, 429, { error: "Demo is temporarily rate-limited; try again shortly" });
    }
    if (bucket && now - bucket.startedAt < 60000 && bucket.count >= 20) return sendJson(res, 429, { error: "Demo rate limit exceeded; try again in one minute" });
    if (!bucket || now - bucket.startedAt >= 60000) demoRequests.set(ip, { startedAt: now, count: 1 });
    else bucket.count++;
    const rawBody = await readRequestBody(req);
    let input;
    try { input = JSON.parse(rawBody.toString("utf8")); }
    catch { return sendJson(res, 400, { error: "Invalid JSON" }); }
    if (!input || typeof input !== "object" || Array.isArray(input)) return sendJson(res, 422, { error: "Event must be a JSON object" });
    const eventId = typeof input.event_id === "string" ? input.event_id.trim() : "";
    const amount = Number(input.amount);
    const currency = typeof input.currency === "string" ? input.currency.trim().toUpperCase() : "";
    const statusMap = { SUCCEEDED: "SUCCESS", SUCCESS: "SUCCESS", PENDING: "PENDING", FAILED: "FAILED" };
    const status = statusMap[String(input.status || "").trim().toUpperCase()];
    if (!eventId || eventId.length > 256 || !Number.isFinite(amount) || amount <= 0 ||
        !/^[A-Z]{3}$/.test(currency) || !status) {
      return sendJson(res, 422, { error: "event_id, positive amount, ISO currency and supported status are required" });
    }
    const event = { provider_id: "demo-provider", event_id: eventId, amount, currency, status };
    const key = JSON.stringify([event.provider_id, event.event_id]);
    const previous = demoEvents.get(key);
    if (previous && now - previous.createdAt < demoEventTtlMs) {
      return sendJson(res, 200, { decision: "REJECT", reason: "Duplicate provider + event identifier", duplicate: true,
        reference: { provider_id: event.provider_id, event_id: event.event_id }, storage: "temporary-demo-memory" });
    }
    if (previous) demoEvents.delete(key);
    if (demoEvents.size >= maxDemoEvents) {
      pruneExpiredEntries(demoEvents, now, demoEventTtlMs, (entry) => entry.createdAt);
      if (demoEvents.size >= maxDemoEvents) return sendJson(res, 503, { error: "Public demo capacity is temporarily full; try again later" });
    }
    const result = screenEvent(event, { reviewThreshold });
    demoEvents.set(key, { result, createdAt: now });
    return sendJson(res, 200, { ...result, duplicate: false,
      reference: { provider_id: event.provider_id, event_id: event.event_id }, storage: "temporary-demo-memory" });
  }

  return { handleEvent, handleDemoEvent };
}
