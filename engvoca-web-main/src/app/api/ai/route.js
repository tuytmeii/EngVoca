/**
 * API Route: POST /api/ai
 * Proxy toi Ollama local cho app Flutter. Luon tra HTTP 200 voi {ok:false, reason}
 * khi Ollama loi, de app tu fallback Gemini -> OpenAI. Chi 401/400/429 la loi that.
 *
 * Body: { feature, messages:[{role,content}], temperature?, maxTokens?, cacheKey?, requiredWord? }
 */
import { adminAuth, adminDb } from "@/lib/firebaseAdmin";
import {
  CACHEABLE_FEATURES,
  cacheGet,
  cacheSet,
  callOllama,
  checkRateLimit,
  validateOutput,
} from "@/lib/aiProxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_FEATURES = new Set(["examples", "synonyms", "usage", "evaluate", "story", "chat"]);
const MAX_MESSAGES = 20;
const MAX_CONTENT_CHARS = 6000;

function json(body, status = 200) {
  return Response.json(body, { status });
}

// Ghi log, khong luu noi dung prompt. Loi ghi log khong duoc lam hong request.
async function writeLog(entry) {
  try {
    await adminDb().collection("ai_logs").add({
      ...entry,
      createdAt: new Date(),
    });
  } catch (err) {
    console.error("ai_logs write failed:", err?.message);
  }
}

async function isOllamaEnabled() {
  try {
    const snap = await adminDb().doc("config/featureFlags").get();
    return snap.exists && snap.data()?.flags?.ollama_enabled?.enabled === true;
  } catch (err) {
    console.error("flag read failed:", err?.message);
    return false;
  }
}

export async function POST(request) {
  const started = Date.now();

  // 1) Xac thuc Firebase ID token
  const authHeader = request.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return json({ ok: false, reason: "unauthorized" }, 401);

  let uid;
  try {
    const decoded = await adminAuth().verifyIdToken(match[1]);
    uid = decoded.uid;
  } catch {
    return json({ ok: false, reason: "unauthorized" }, 401);
  }

  // 2) Parse + validate body
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, reason: "bad_request" }, 400);
  }
  const { feature, messages, temperature, maxTokens, cacheKey, requiredWord } = body || {};

  if (!ALLOWED_FEATURES.has(feature) || !Array.isArray(messages) || messages.length === 0) {
    return json({ ok: false, reason: "bad_request" }, 400);
  }
  if (messages.length > MAX_MESSAGES) {
    return json({ ok: false, reason: "bad_request" }, 400);
  }
  for (const m of messages) {
    const okRole = m && ["system", "user", "assistant"].includes(m.role);
    const okContent = typeof m?.content === "string" && m.content.length <= MAX_CONTENT_CHARS;
    if (!okRole || !okContent) return json({ ok: false, reason: "bad_request" }, 400);
  }

  const log = (ok, source, reason) =>
    writeLog({ uid, feature, source, ok, reason: reason || null, latencyMs: Date.now() - started });

  // 3) Rate limit theo uid
  if (!checkRateLimit(uid)) {
    await log(false, "none", "rate_limited");
    return json({ ok: false, reason: "rate_limited" }, 429);
  }

  // 4) Feature flag
  if (!(await isOllamaEnabled())) {
    await log(false, "none", "disabled");
    return json({ ok: false, reason: "disabled" });
  }

  // 5) Cache server (chi cac tinh nang theo tu)
  const useCache = CACHEABLE_FEATURES.has(feature) && typeof cacheKey === "string" && cacheKey;
  const fullCacheKey = useCache ? `${feature}:${cacheKey}` : null;
  if (fullCacheKey) {
    const hit = cacheGet(fullCacheKey);
    if (hit) {
      await log(true, "cache", null);
      return json({
        ok: true,
        content: hit.content,
        source: "cache",
        model: hit.model,
        latencyMs: Date.now() - started,
      });
    }
  }

  // 6) Goi Ollama
  const result = await callOllama({
    messages,
    temperature: typeof temperature === "number" ? Math.min(Math.max(temperature, 0), 1.5) : 0.7,
    maxTokens: typeof maxTokens === "number" ? Math.min(Math.max(maxTokens, 50), 800) : 600,
  });

  if (!result.ok) {
    await log(false, "ollama", result.reason);
    return json({ ok: false, reason: result.reason });
  }

  // 7) Validate output
  if (!validateOutput(result.content, { feature, requiredWord })) {
    await log(false, "ollama", "bad_output");
    return json({ ok: false, reason: "bad_output" });
  }

  if (fullCacheKey) cacheSet(fullCacheKey, result.content, result.model);

  const latencyMs = Date.now() - started;
  await log(true, "ollama", null);
  return json({
    ok: true,
    content: result.content,
    source: "ollama",
    model: result.model,
    latencyMs,
  });
}
