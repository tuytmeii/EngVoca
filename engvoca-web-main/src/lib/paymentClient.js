import { auth } from "./firebase";

async function authorizedRequest(path, options = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error("unauthorized");
  const token = await user.getIdToken();
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok !== true) {
    const error = new Error(data.reason || `http_${response.status}`);
    error.reason = data.reason;
    error.data = data;
    throw error;
  }
  return data;
}

export function createPaymentOrder(planId, months) {
  return authorizedRequest("/api/payments/create", {
    method: "POST",
    body: JSON.stringify({ planId, months, platform: "web" }),
  });
}

export function getPaymentStatus(orderId) {
  return authorizedRequest(`/api/payments/status/${encodeURIComponent(orderId)}`);
}

export async function waitForPayment(orderId, { attempts = 20, intervalMs = 3000 } = {}) {
  let latest = { status: "pending", orderId };
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    latest = await getPaymentStatus(orderId);
    if (latest.status !== "pending") return latest;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  return latest;
}
