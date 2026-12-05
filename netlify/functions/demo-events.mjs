import { screenEvent } from "../../payment-integrity-api/src/screening.js";

const requests = new Map();
const events = new Map();
const threshold = 10000;
const MAX_TRACKED_CLIENTS = 10000;
const MAX_DEMO_EVENTS = 5000;
const DEMO_EVENT_TTL_MS = 60 * 60 * 1000;
let lastCleanup = 0;

export default async (request) => {
  const origin = request.headers.get("origin") || "";
  const allowedOrigins = new Set([
    "https://bnexora7-eng.github.io",
    "https://nexora-business-2026.netlify.app",
    "https://splendid-lokum-02523e.netlify.app",
    ...(process.env.DEMO_ORIGINS || "").split(",").map(value => value.trim()).filter(Boolean)
  ]);
  const isProjectDeployPreview = /^https:\/\/deploy-preview-\d+--nexora-business-2026\.netlify\.app$/.test(origin);
  const originAllowed = allowedOrigins.has(origin) || isProjectDeployPreview;
  const responseOrigin = originAllowed ? origin : "https://bnexora7-eng.github.io";
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-origin": responseOrigin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "vary": "Origin"
  };
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers });

  // A browser-openable health check confirms the deployed function is running.
  if (request.method === "GET") {
    return reply(200, {
      status: "ok",
      service: "ALPINOSS Payment Integrity Demo API",
      version: "0.1.2",
      storage: "temporary-demo-memory",
      supported_methods: ["GET", "POST", "OPTIONS"]
    });
  }

  if (origin && !originAllowed) return reply(403, { error: "Origin not allowed" });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return reply(405, { error: "Method not allowed" });

  const ip = request.headers.get("x-nf-client-connection-ip") || "unknown";
  const now = Date.now();
  if (now - lastCleanup >= 60000) {
    for (const [client, entry] of requests) {
      if (now - entry.startedAt >= 60000) requests.delete(client);
    }
    for (const [eventKey, entry] of events) {
      if (now - entry.createdAt >= DEMO_EVENT_TTL_MS) events.delete(eventKey);
    }
    lastCleanup = now;
  }
  let bucket = requests.get(ip);
  if (bucket && now - bucket.startedAt < 60000 && bucket.count >= 20) {
    return reply(429, { error: "Demo rate limit exceeded; try again in one minute" });
  }
  if (!bucket) {
    if (requests.size >= MAX_TRACKED_CLIENTS) {
      return reply(503, { error: "Demo request capacity is temporarily full" });
    }
    requests.set(ip, { startedAt: now, count: 1 });
  } else if (now - bucket.startedAt >= 60000) {
    requests.set(ip, { startedAt: now, count: 1 });
  } else {
    bucket.count++;
  }

  const raw = await request.text();
  if (raw.length > 65536) return reply(413, { error: "Payload too large" });
  let input;
  try { input = JSON.parse(raw); } catch { return reply(400, { error: "Invalid JSON" }); }
  if (!input || typeof input !== "object" || Array.isArray(input)) return reply(422, { error: "Event must be a JSON object" });

  const providerId = typeof input.provider_id === "string" ? input.provider_id.trim() : "demo-provider";
  const eventId = typeof input.event_id === "string" ? input.event_id.trim() : "";
  const amount = Number(input.amount);
  const currency = typeof input.currency === "string" ? input.currency.trim().toUpperCase() : "";
  const statusMap = { SUCCEEDED: "SUCCESS", SUCCESS: "SUCCESS", PENDING: "PENDING", FAILED: "FAILED" };
  const status = statusMap[String(input.status || "").trim().toUpperCase()];
  if (!providerId || providerId.length > 80 || !eventId || eventId.length > 256 || !Number.isFinite(amount) || amount <= 0 ||
      !/^[A-Z]{3}$/.test(currency) || !status) {
    return reply(422, { error: "event_id, positive amount, ISO currency and supported status are required" });
  }

  const event = { provider_id: providerId, event_id: eventId, amount, currency, status };
  const key = JSON.stringify([event.provider_id, event.event_id]);
  if (events.has(key)) {
    return reply(200, { decision: "REJECT", reason: "Duplicate provider + event identifier", duplicate: true,
      reference: { provider_id: event.provider_id, event_id: event.event_id }, storage: "temporary-demo-memory" });
  }
  if (events.size >= MAX_DEMO_EVENTS) {
    return reply(503, { error: "Demo event capacity is temporarily full" });
  }
  const result = screenEvent(event, { reviewThreshold: threshold });
  events.set(key, { createdAt: now, result });
  return reply(200, { ...result, duplicate: false,
    reference: { provider_id: event.provider_id, event_id: event.event_id }, storage: "temporary-demo-memory" });
};
