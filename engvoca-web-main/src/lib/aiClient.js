import { auth } from "./firebase";

export class AiQuotaError extends Error {
  constructor(data) {
    super("quota_exceeded");
    this.name = "AiQuotaError";
    this.plan = data?.plan || "free";
    this.limit = Number(data?.limit ?? 0);
    this.used = Number(data?.used ?? 0);
    this.resetAt = data?.resetAt || null;
  }
}

export async function callAi({ feature, messages, cacheKey, requiredWord, temperature, maxTokens }) {
  const user = auth.currentUser;
  if (!user) throw new Error("unauthorized");
  const token = await user.getIdToken();
  const response = await fetch("/api/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ feature, messages, cacheKey, requiredWord, temperature, maxTokens }),
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    const freshToken = await user.getIdToken(true);
    const retry = await fetch("/api/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${freshToken}` },
      body: JSON.stringify({ feature, messages, cacheKey, requiredWord, temperature, maxTokens }),
    });
    const retryData = await retry.json().catch(() => ({}));
    if (!retry.ok || retryData.ok !== true) throw normalizeAiError(retryData, retry.status);
    return retryData;
  }
  if (!response.ok || data.ok !== true) throw normalizeAiError(data, response.status);
  return data;
}

export class AiFeaturePlanError extends Error {
  constructor(data) {
    super("feature_plan_required");
    this.name = "AiFeaturePlanError";
    this.plan = data?.plan || "free";
    this.requiredPlan = data?.requiredPlan || "plus";
    this.feature = data?.feature || "";
  }
}

export async function getAiQuota() {
  const user = auth.currentUser;
  if (!user) return null;
  let token = await user.getIdToken();
  let response = await fetch("/api/ai", {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) {
    token = await user.getIdToken(true);
    response = await fetch("/api/ai", {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok !== true) return null;
  return data;
}

function normalizeAiError(data, status) {
  if (data?.reason === "quota_exceeded") return new AiQuotaError(data);
  if (data?.reason === "feature_plan_required") return new AiFeaturePlanError(data);
  const error = new Error(data?.reason || `ai_http_${status}`);
  error.reason = data?.reason || "unknown";
  error.status = status;
  return error;
}
