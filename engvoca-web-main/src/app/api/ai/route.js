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

const ALLOWED_FEATURES = new Set(["examples", "synonyms", "usage", "dictionary_explain", "evaluate", "story", "chat"]);
const FEATURE_REQUIREMENTS = {
  examples: "free",
  synonyms: "free",
  usage: "free",
  dictionary_explain: "plus",
  evaluate: "free",
  story: "plus",
  chat: "plus",
};
const PLAN_TIERS = { free: 0, plus: 1, premium: 2 };
const MAX_MESSAGES = 20;
const MAX_CONTENT_CHARS = 6000;

function json(body, status = 200) {
  return Response.json(body, { status });
}

// Ghi log, khong luu noi dung prompt. Loi ghi log khong duoc lam hong request.
let firestoreQuotaBackoffUntil = 0;
let lastQuotaLogAt = 0;

function isQuotaExhaustedError(err) {
  if (!err) return false;
  if (err.code === 8) return true;
  const msg = String(err.message || err);
  return /RESOURCE_EXHAUSTED|Quota exceeded/i.test(msg);
}

function markFirestoreQuotaBackoff(err, context) {
  if (!isQuotaExhaustedError(err)) return false;
  const now = Date.now();
  firestoreQuotaBackoffUntil = now + 5 * 60_000;
  if (now - lastQuotaLogAt > 60_000) {
    lastQuotaLogAt = now;
    console.warn(`[ai] Firestore quota exhausted (${context}); using cached/local fallback for 5m.`);
  }
  return true;
}

async function writeLog(entry) {
  if (Date.now() < firestoreQuotaBackoffUntil) return;
  try {
    await adminDb().collection("ai_logs").add({
      ...entry,
      createdAt: new Date(),
    });
  } catch (err) {
    if (!markFirestoreQuotaBackoff(err, "ai_logs")) {
      console.error("ai_logs write failed:", err?.message);
    }
  }
}

let flagsCache = null; // { value: boolean, expiresAt: number }
async function isOllamaEnabled() {
  if (process.env.VERCEL === "1") return false;
  const now = Date.now();
  if (flagsCache && flagsCache.expiresAt > now) return flagsCache.value;
  if (now < firestoreQuotaBackoffUntil) {
    return flagsCache ? flagsCache.value : process.env.OLLAMA_ENABLED !== "false";
  }
  try {
    const snap = await adminDb().doc("config/featureFlags").get();
    const enabled = snap.exists && snap.data()?.flags?.ollama_enabled?.enabled === true;
    flagsCache = { value: enabled, expiresAt: now + 5_000 };
    return enabled;
  } catch (err) {
    if (markFirestoreQuotaBackoff(err, "featureFlags")) {
      return flagsCache ? flagsCache.value : process.env.OLLAMA_ENABLED !== "false";
    }
    console.error("flag read failed:", err?.message);
    return flagsCache ? flagsCache.value : false;
  }
}

async function callCloudProvider(provider, messages, temperature, maxTokens) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Number(process.env.AI_CLOUD_TIMEOUT_MS || 30000));
  try {
    if (provider === "gemini") {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) return { ok: false, reason: "not_configured" };
      const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
      const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
      const contents = messages.filter((m) => m.role !== "system").map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
            contents,
            generationConfig: {
              temperature: Math.min(Math.max(temperature, 0), 1.5),
              maxOutputTokens: maxTokens,
            },
          }),
        }
      );
      if (!response.ok) {
        return {
          ok: false,
          reason: response.status === 429 ? "gemini_rate_limited" : `gemini_http_${response.status}`,
        };
      }
      const data = await response.json();
      const content = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("").trim();
      return content ? { ok: true, content, model, source: "gemini" } : { ok: false, reason: "bad_output" };
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return { ok: false, reason: "not_configured" };
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
    const response = await fetch(process.env.OPENAI_BASE_URL || "https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
      body: JSON.stringify({ model, messages, temperature: Math.min(Math.max(temperature, 0), 1.5), max_tokens: maxTokens }),
    });
    if (!response.ok) return { ok: false, reason: response.status === 429 ? "openai_rate_limited" : `openai_http_${response.status}` };
    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content?.trim();
    return content ? { ok: true, content, model, source: "openai" } : { ok: false, reason: "bad_output" };
  } catch (err) {
    return { ok: false, reason: err?.name === "AbortError" ? "cloud_timeout" : "cloud_down" };
  } finally {
    clearTimeout(timer);
  }
}

async function callAiProviders({ messages, temperature, maxTokens, ollamaEnabled }) {
  if (ollamaEnabled) {
    const local = await callOllama({ messages, temperature, maxTokens });
    if (local.ok) return { ...local, source: "ollama" };
    const cloudAfterLocal = local.reason;
    const gemini = await callCloudProvider("gemini", messages, temperature, maxTokens);
    if (gemini.ok) return gemini;
    const openai = await callCloudProvider("openai", messages, temperature, maxTokens);
    if (openai.ok) return openai;
    return { ok: false, reason: cloudAfterLocal || gemini.reason || openai.reason || "all_sources_failed" };
  }

  const gemini = await callCloudProvider("gemini", messages, temperature, maxTokens);
  if (gemini.ok) return gemini;
  const openai = await callCloudProvider("openai", messages, temperature, maxTokens);
  if (openai.ok) return openai;
  return { ok: false, reason: gemini.reason || openai.reason || "all_sources_failed" };
}

const DEFAULT_LIMITS = { free: 5, plus: 200, premium: -1 };
const PREMIUM_SOFT_CAP = process.env.AI_PREMIUM_SOFT_CAP ? Number(process.env.AI_PREMIUM_SOFT_CAP) : -1;
const USER_PLAN_TTL_MS = 5_000;
const PLANS_TTL_MS = 5_000;

const userPlanCache = new Map(); // uid -> { plan, expiresAtMs, expiresAt: number }
let plansCache = null; // { map: Record<string, object|null>, expiresAt: number }
const fallbackUsage = new Map(); // `${uid}:${dayKey}` -> count

function vietnamDayKey(now = new Date()) {
  const vn = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return `${vn.getUTCFullYear()}-${String(vn.getUTCMonth() + 1).padStart(2, "0")}-${String(vn.getUTCDate()).padStart(2, "0")}`;
}

function nextVietnamMidnight(now = new Date()) {
  const vn = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const next = new Date(Date.UTC(vn.getUTCFullYear(), vn.getUTCMonth(), vn.getUTCDate() + 1));
  return new Date(next.getTime() - 7 * 60 * 60 * 1000).toISOString();
}

function asDate(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function planLimit(planData, planId) {
  const raw = planData?.aiCallsPerDay
    ?? planData?.maxAiCallsPerDay
    ?? planData?.limitations?.aiCallsPerDay
    ?? planData?.limitations?.maxAiCallsPerDay;
  const value = Number(raw);
  if (Number.isFinite(value)) return value;
  return DEFAULT_LIMITS[planId] ?? DEFAULT_LIMITS.free;
}

function normalizePlan(value) {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "free";
  return Object.prototype.hasOwnProperty.call(PLAN_TIERS, normalized) ? normalized : "free";
}

function resolveActivePlan(rawPlan, rawExpiresAt) {
  const plan = normalizePlan(rawPlan);
  const expiresAt = asDate(rawExpiresAt);
  const expiresAtMs = expiresAt ? expiresAt.getTime() : null;
  if (plan !== "free" && expiresAtMs && expiresAtMs <= Date.now()) {
    return { plan: "free", expiresAtMs: null };
  }
  return { plan, expiresAtMs };
}

async function getPlanConfigs() {
  const now = Date.now();
  if (plansCache && plansCache.expiresAt > now) return plansCache.map;
  if (now < firestoreQuotaBackoffUntil) {
    return plansCache ? plansCache.map : null;
  }
  try {
    const db = adminDb();
    const refs = ["free", "plus", "premium"].map((id) => db.doc(`plans/${id}`));
    const snaps = await db.getAll(...refs);
    const map = {
      free: snaps[0]?.exists ? snaps[0].data() : null,
      plus: snaps[1]?.exists ? snaps[1].data() : null,
      premium: snaps[2]?.exists ? snaps[2].data() : null,
    };
    plansCache = { map, expiresAt: now + PLANS_TTL_MS };
    return map;
  } catch (err) {
    markFirestoreQuotaBackoff(err, "plans");
    return plansCache ? plansCache.map : null;
  }
}

async function syncPlanClaimIfNeeded(uid, decoded, plan, expiresAtMs) {
  if (!uid || !decoded) return;
  if (decoded.plan === plan && (decoded.planExpiresAt ?? null) === (expiresAtMs ?? null)) return;
  try {
    const userRecord = await adminAuth().getUser(uid);
    const existing = userRecord.customClaims || {};
    if (existing.plan === plan && (existing.planExpiresAt ?? null) === (expiresAtMs ?? null)) return;
    await adminAuth().setCustomUserClaims(uid, {
      ...existing,
      plan,
      planExpiresAt: expiresAtMs ?? null,
    });
  } catch {
    // Non-fatal: claim sync only optimizes future requests.
  }
}

async function getEffectivePlan(uid, decoded) {
  const now = Date.now();
  const cached = userPlanCache.get(uid);
  if (cached && cached.expiresAt > now) {
    const active = resolveActivePlan(cached.plan, cached.expiresAtMs);
    return { plan: active.plan, degradedLocal: false };
  }

  const fromFallback = () => {
    if (cached) {
      const active = resolveActivePlan(cached.plan, cached.expiresAtMs);
      return { plan: active.plan, degradedLocal: false };
    }
    if (decoded?.plan) {
      const active = resolveActivePlan(decoded.plan, decoded.planExpiresAt);
      return { plan: active.plan, degradedLocal: false };
    }
    if (process.env.VERCEL !== "1") {
      return { plan: "free", degradedLocal: true };
    }
    return null;
  };

  if (now < firestoreQuotaBackoffUntil) {
    const fallback = fromFallback();
    if (fallback) return fallback;
    throw new Error("Firestore quota backoff active");
  }

  try {
    const snap = await adminDb().doc(`users/${uid}`).get();
    const data = snap.exists ? snap.data() : {};
    const { plan, expiresAtMs } = resolveActivePlan(
      data.plan,
      data.planExpiresAt ?? data.plan_expires_at
    );
    userPlanCache.set(uid, { plan, expiresAtMs, expiresAt: now + USER_PLAN_TTL_MS });
    void syncPlanClaimIfNeeded(uid, decoded, plan, expiresAtMs);
    return { plan, degradedLocal: false };
  } catch (err) {
    if (markFirestoreQuotaBackoff(err, `users/${uid}`)) {
      const fallback = fromFallback();
      if (fallback) return fallback;
    }
    throw err;
  }
}

function reserveFallbackQuota(uid, planId, limit) {
  const dayKey = vietnamDayKey();
  const key = `${uid}:${dayKey}`;
  const used = fallbackUsage.get(key) || 0;
  if (limit >= 0 && used >= limit) {
    return { allowed: false, plan: planId, limit, used, resetAt: nextVietnamMidnight() };
  }
  fallbackUsage.set(key, used + 1);
  return { allowed: true, plan: planId, limit, used: used + 1, dayKey, fallback: true };
}

/**
 * Atomically reserve one AI call. Admin SDK bypasses client Firestore rules.
 * Uses cached user plan + cached plan configs so each call only needs 1 Firestore
 * transaction on users/{uid}/aiUsage/{dayKey}, falling back to in-memory quota
 * if Firestore Spark quota is exhausted.
 */
async function reserveAiQuota(uid, planId) {
  const planConfigs = await getPlanConfigs();
  const planData = planConfigs?.[planId] ?? null;
    let limit = planLimit(planData, planId);
    if (limit < 0 && PREMIUM_SOFT_CAP >= 0 && planId === "premium") {
      limit = PREMIUM_SOFT_CAP;
    }

  const dayKey = vietnamDayKey();
  if (Date.now() < firestoreQuotaBackoffUntil) {
    return reserveFallbackQuota(uid, planId, limit);
  }

  const db = adminDb();
  const usageRef = db.doc(`users/${uid}/aiUsage/${dayKey}`);
  try {
    return await db.runTransaction(async (tx) => {
      const usageSnap = await tx.get(usageRef);
      const used = Number(usageSnap.exists ? usageSnap.data()?.count : 0) || 0;
      if (limit >= 0 && used >= limit) {
        return { allowed: false, plan: planId, limit, used, resetAt: nextVietnamMidnight() };
      }

      tx.set(usageRef, {
        count: used + 1,
        updatedAt: new Date(),
        source: "ai_proxy",
      }, { merge: true });
      return { allowed: true, plan: planId, limit, used: used + 1, dayKey };
    });
  } catch (err) {
    if (markFirestoreQuotaBackoff(err, `aiUsage/${uid}`)) {
      return reserveFallbackQuota(uid, planId, limit);
    }
    throw err;
  }
}

async function releaseAiQuota(uid, dayKey, isFallback = false) {
  if (!dayKey) return;
  if (isFallback) {
    const key = `${uid}:${dayKey}`;
    const used = fallbackUsage.get(key) || 0;
    fallbackUsage.set(key, Math.max(0, used - 1));
    return;
  }
  if (Date.now() < firestoreQuotaBackoffUntil) return;
  const ref = adminDb().doc(`users/${uid}/aiUsage/${dayKey}`);
  try {
    await adminDb().runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const count = Number(snap.exists ? snap.data()?.count : 0) || 0;
      tx.set(ref, { count: Math.max(0, count - 1), updatedAt: new Date() }, { merge: true });
    });
  } catch (err) {
    if (!markFirestoreQuotaBackoff(err, "aiQuotaRelease")) {
      console.error("ai quota release failed:", err?.message);
    }
  }
}

export async function POST(request) {
  const started = Date.now();

  // 1) Xac thuc Firebase ID token
  const authHeader = request.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return json({ ok: false, reason: "unauthorized" }, 401);

  let uid;
  let decodedToken;
  try {
    decodedToken = await adminAuth().verifyIdToken(match[1]);
    uid = decodedToken.uid;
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

  // 5) Enforce feature entitlement before cache/quota/provider access.
  // Cache hits must not bypass the plan contract.
  let planInfo;
  try {
    planInfo = await getEffectivePlan(uid, decodedToken);
  } catch (err) {
    console.error("AI entitlement lookup failed:", err?.message);
    await log(false, "none", "entitlement_unavailable");
    return json({ ok: false, reason: "entitlement_unavailable" }, 503);
  }
  const effectivePlan = planInfo.plan;
  const degradedLocal = planInfo.degradedLocal === true;
  const requiredPlan = FEATURE_REQUIREMENTS[feature] || "free";
  if (!degradedLocal && (PLAN_TIERS[effectivePlan] ?? 0) < (PLAN_TIERS[requiredPlan] ?? 0)) {
    await log(false, "none", "feature_plan_required");
    return json({
      ok: false,
      reason: "feature_plan_required",
      feature,
      plan: effectivePlan,
      requiredPlan,
    }, 403);
  }

  // 6) Feature flag only controls whether Ollama is attempted. Cloud fallback
  // remains available through server-side keys when local AI is disabled.
  const ollamaEnabled = process.env.VERCEL === "1" ? false : await isOllamaEnabled();

  // 7) Cache server (only after entitlement check)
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

  // 8) Reserve quota server-side. Cache hits above do not consume a call.
  let quota;
  try {
    const quotaPlan = degradedLocal ? "plus" : effectivePlan;
    quota = await reserveAiQuota(uid, quotaPlan);
  } catch (err) {
    console.error("ai quota reserve failed:", err?.message);
    await log(false, "none", "quota_unavailable");
    return json({ ok: false, reason: "quota_unavailable" }, 503);
  }
  if (!quota.allowed) {
    await log(false, "none", "quota_exceeded");
    return json({ ok: false, reason: "quota_exceeded", plan: quota.plan, limit: quota.limit, used: quota.used, resetAt: quota.resetAt }, 429);
  }

  // 9) Try the configured provider chain. Quota is one reservation for the
  // whole chain, so a fallback does not consume an extra call.
  const temperatureValue = typeof temperature === "number" ? Math.min(Math.max(temperature, 0), 1.5) : 0.7;
  const maxTokensValue = typeof maxTokens === "number" ? Math.min(Math.max(maxTokens, 50), 800) : 600;
  let result;
  if (degradedLocal) {
    // When Firestore cannot verify plan on cold start, only allow local Ollama (no paid cloud fallback).
    const local = await callOllama({ messages, temperature: temperatureValue, maxTokens: maxTokensValue });
    result = local.ok ? { ...local, source: "ollama" } : { ok: false, reason: local.reason || "ollama_down" };
  } else {
    result = await callAiProviders({
      messages,
      temperature: temperatureValue,
      maxTokens: maxTokensValue,
      ollamaEnabled,
    });
  }

  if (!result.ok) {
    await releaseAiQuota(uid, quota.dayKey, quota.fallback === true);
    await log(false, ollamaEnabled ? "ollama" : "cloud", result.reason);
    return json({ ok: false, reason: result.reason });
  }

  // 10) Validate output
  if (!validateOutput(result.content, { feature, requiredWord })) {
    await releaseAiQuota(uid, quota.dayKey, quota.fallback === true);
    await log(false, result.source, "bad_output");
    return json({ ok: false, reason: "bad_output" });
  }

  if (fullCacheKey) cacheSet(fullCacheKey, result.content, result.model);

  const latencyMs = Date.now() - started;
  await log(true, result.source, null);
  return json({
    ok: true,
    content: result.content,
    source: result.source,
    model: result.model,
    latencyMs,
    quota: { plan: quota.plan, limit: quota.limit, used: quota.used, remaining: quota.limit < 0 ? -1 : Math.max(0, quota.limit - quota.used) },
  });
}

export async function GET(request) {
  const authHeader = request.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return json({ ok: false, reason: "unauthorized" }, 401);

  let decodedToken;
  try {
    decodedToken = await adminAuth().verifyIdToken(match[1]);
  } catch {
    return json({ ok: false, reason: "unauthorized" }, 401);
  }

  const uid = decodedToken.uid;
  try {
    const planInfo = await getEffectivePlan(uid, decodedToken);
    const plan = planInfo?.plan || "free";
    const planConfigs = await getPlanConfigs();
    const planData = planConfigs?.[plan] ?? null;
    let limit = planLimit(planData, plan);
    if (limit < 0 && PREMIUM_SOFT_CAP >= 0 && plan === "premium") {
      limit = PREMIUM_SOFT_CAP;
    }

    const dayKey = vietnamDayKey();
    let used = 0;
    if (Date.now() < firestoreQuotaBackoffUntil) {
      used = fallbackUsage.get(`${uid}:${dayKey}`) || 0;
    } else {
      try {
        const usageSnap = await adminDb().doc(`users/${uid}/aiUsage/${dayKey}`).get();
        used = Number(usageSnap.exists ? usageSnap.data()?.count : 0) || 0;
      } catch (err) {
        if (markFirestoreQuotaBackoff(err, `aiUsage/${uid}`)) {
          used = fallbackUsage.get(`${uid}:${dayKey}`) || 0;
        } else {
          throw err;
        }
      }
    }

    return json({
      ok: true,
      plan,
      limit,
      used,
      remaining: limit < 0 ? -1 : Math.max(0, limit - used),
      resetAt: nextVietnamMidnight(),
      featureRequirements: FEATURE_REQUIREMENTS,
    });
  } catch (err) {
    console.error("AI quota read failed:", err?.message);
    return json({ ok: false, reason: "quota_unavailable" }, 503);
  }
}
