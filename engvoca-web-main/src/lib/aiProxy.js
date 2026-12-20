/**
 * AI proxy helpers: rate limit, concurrency queue, server cache, Ollama call, output validation.
 * In-memory state (single Node process, du cho demo/dev).
 */

const OLLAMA_BASE_URL = () => process.env.OLLAMA_BASE_URL || "http://localhost:11434";
const OLLAMA_MODEL = () => process.env.OLLAMA_MODEL || "qwen2.5:3b";
const TIMEOUT_MS = () => Number(process.env.AI_PROXY_TIMEOUT_MS || 15000);

// ---------- Rate limit theo uid: 10 req / 60s ----------
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;
const rateBuckets = new Map(); // uid -> number[] (timestamps)

export function checkRateLimit(uid) {
  const now = Date.now();
  const arr = (rateBuckets.get(uid) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (arr.length >= RATE_LIMIT) {
    rateBuckets.set(uid, arr);
    return false;
  }
  arr.push(now);
  rateBuckets.set(uid, arr);
  return true;
}

// ---------- Hang doi: toi da MAX_CONCURRENT request toi Ollama ----------
const MAX_CONCURRENT = 2;
const MAX_WAITING = 6;
let running = 0;
const waiting = [];

async function acquireSlot() {
  if (running < MAX_CONCURRENT) {
    running++;
    return true;
  }
  if (waiting.length >= MAX_WAITING) return false;
  await new Promise((resolve) => waiting.push(resolve));
  return true; // slot duoc chuyen truc tiep, running khong doi
}

function releaseSlot() {
  const next = waiting.shift();
  if (next) next();
  else running--;
}

// ---------- Cache server (in-memory + TTL) ----------
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX = 500;
const cache = new Map(); // key -> { content, model, expires }

// Chi cache cac tinh nang theo tu. Cham cau, truyen, chat KHONG cache.
export const CACHEABLE_FEATURES = new Set(["examples", "synonyms", "usage", "dictionary_explain"]);

export function cacheGet(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (hit.expires < Date.now()) {
    cache.delete(key);
    return null;
  }
  return hit;
}

export function cacheSet(key, content, model) {
  if (cache.size >= CACHE_MAX) {
    cache.delete(cache.keys().next().value); // bo muc cu nhat
  }
  cache.set(key, { content, model, expires: Date.now() + CACHE_TTL_MS });
}

// ---------- Validate output ----------
export function validateOutput(content, { feature, requiredWord } = {}) {
  const text = (content || "").trim();
  if (text.length < 20) return false;

  // Lap tu: mot dong lap lai qua nhieu lan
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 4) {
    const uniq = new Set(lines);
    if (uniq.size / lines.length < 0.5) return false;
  }

  // Phai chua tu can day (ap dung cho cac tinh nang theo tu)
  if (requiredWord && CACHEABLE_FEATURES.has(feature)) {
    if (!text.toLowerCase().includes(String(requiredWord).toLowerCase())) return false;
  }
  return true;
}

// ---------- Goi Ollama ----------
// Tra ve { ok:true, content, model } hoac { ok:false, reason }
export async function callOllama({ messages, temperature = 0.7, maxTokens = 600 }) {
  const gotSlot = await acquireSlot();
  if (!gotSlot) return { ok: false, reason: "rate_limited" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS());
  try {
    const res = await fetch(`${OLLAMA_BASE_URL()}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model: OLLAMA_MODEL(),
        messages,
        stream: false,
        keep_alive: "30m",
        options: {
          num_ctx: 2048,
          temperature,
          num_predict: maxTokens,
        },
      }),
    });
    if (!res.ok) return { ok: false, reason: "ollama_down" };
    const data = await res.json();
    const content = data?.message?.content || "";
    return { ok: true, content, model: data?.model || OLLAMA_MODEL() };
  } catch (err) {
    if (err?.name === "AbortError") return { ok: false, reason: "timeout" };
    return { ok: false, reason: "ollama_down" };
  } finally {
    clearTimeout(timer);
    releaseSlot();
  }
}
