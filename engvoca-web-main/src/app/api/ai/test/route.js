import { adminAuth, adminDb } from "@/lib/firebaseAdmin";
import { callOllama } from "@/lib/aiProxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ADMIN_ROLES = new Set(["superadmin", "admin", "editor"]);

async function testCloud(provider, messages) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Number(process.env.AI_CLOUD_TIMEOUT_MS || 20000));
  try {
    if (provider === "gemini") {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) return { ok: false, reason: "not_configured", latencyMs: 0 };
      const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: messages.map((m) => ({ role: "user", parts: [{ text: m.content }] })),
            generationConfig: { temperature: 0.5, maxOutputTokens: 150 },
          }),
        }
      );
      if (!response.ok) {
        return { ok: false, reason: `http_${response.status}`, model, latencyMs: Date.now() - started };
      }
      const data = await response.json();
      const content = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("").trim();
      return content
        ? { ok: true, source: "gemini", model, content, latencyMs: Date.now() - started }
        : { ok: false, reason: "empty_output", model, latencyMs: Date.now() - started };
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return { ok: false, reason: "not_configured", latencyMs: 0 };
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
    const response = await fetch(process.env.OPENAI_BASE_URL || "https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
      body: JSON.stringify({ model, messages, temperature: 0.5, max_tokens: 150 }),
    });
    if (!response.ok) {
      return { ok: false, reason: `http_${response.status}`, model, latencyMs: Date.now() - started };
    }
    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content?.trim();
    return content
      ? { ok: true, source: "openai", model, content, latencyMs: Date.now() - started }
      : { ok: false, reason: "empty_output", model, latencyMs: Date.now() - started };
  } catch (err) {
    return {
      ok: false,
      reason: err?.name === "AbortError" ? "timeout" : (err?.message || "cloud_down"),
      latencyMs: Date.now() - started,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(request) {
  const authHeader = request.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return Response.json({ ok: false, reason: "unauthorized" }, { status: 401 });

  let uid;
  try {
    const decoded = await adminAuth().verifyIdToken(match[1]);
    uid = decoded.uid;
  } catch {
    return Response.json({ ok: false, reason: "unauthorized" }, { status: 401 });
  }

  const userDoc = await adminDb().doc(`users/${uid}`).get();
  const role = userDoc.exists ? userDoc.data()?.role : null;
  if (!ADMIN_ROLES.has(role)) {
    return Response.json({ ok: false, reason: "forbidden" }, { status: 403 });
  }

  let body = {};
  try {
    body = await request.json();
  } catch {}
  const testWord = String(body?.word || "resilient").trim() || "resilient";
  const messages = [
    {
      role: "user",
      content: `Viết 1 câu ví dụ ngắn bằng tiếng Anh có từ "${testWord}" kèm bản dịch tiếng Việt.`,
    },
  ];

  const flagSnap = await adminDb().doc("config/featureFlags").get();
  const ollamaEnabled = flagSnap.exists && flagSnap.data()?.flags?.ollama_enabled?.enabled === true;

  let ollamaResult = null;
  if (ollamaEnabled) {
    const started = Date.now();
    const res = await callOllama({ messages, temperature: 0.5, maxTokens: 150 });
    ollamaResult = { ...res, source: "ollama", latencyMs: Date.now() - started };
    if (res.ok) {
      return Response.json({
        ok: true,
        ollamaEnabled,
        activeSource: "ollama",
        model: res.model,
        latencyMs: ollamaResult.latencyMs,
        content: res.content,
        trace: { ollama: ollamaResult },
      });
    }
  }

  const geminiResult = await testCloud("gemini", messages);
  if (geminiResult.ok) {
    return Response.json({
      ok: true,
      ollamaEnabled,
      activeSource: "gemini",
      model: geminiResult.model,
      latencyMs: geminiResult.latencyMs,
      content: geminiResult.content,
      trace: { ollama: ollamaResult, gemini: geminiResult },
    });
  }

  const openaiResult = await testCloud("openai", messages);
  if (openaiResult.ok) {
    return Response.json({
      ok: true,
      ollamaEnabled,
      activeSource: "openai",
      model: openaiResult.model,
      latencyMs: openaiResult.latencyMs,
      content: openaiResult.content,
      trace: { ollama: ollamaResult, gemini: geminiResult, openai: openaiResult },
    });
  }

  return Response.json({
    ok: false,
    ollamaEnabled,
    reason: ollamaResult?.reason || geminiResult.reason || openaiResult.reason || "all_sources_failed",
    trace: { ollama: ollamaResult, gemini: geminiResult, openai: openaiResult },
  });
}
