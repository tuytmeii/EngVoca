"use client";

import { useEffect, useState } from "react";
import { Check, Crown, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { createPaymentOrder } from "@/lib/paymentClient";

function money(value) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(Number(value) || 0);
}

export default function SubscriptionPage() {
  const router = useRouter();
  const { user, effectivePlan, planExpiresAt } = useAuth();
  const [plans, setPlans] = useState([]);
  const [months, setMonths] = useState({ plus: 1, premium: 1 });
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const load = () => {
      fetch("/api/plans", { cache: "no-store" })
        .then((res) => res.json())
        .then((data) => {
          if (active) setPlans(Array.isArray(data.plans) ? data.plans : data);
        })
        .catch(() => {
          if (active) setError("Không tải được thông tin gói.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
    };
  }, []);

  async function checkout(plan) {
    if (!user) return router.push("/login");
    setProcessing(plan.id); setError("");
    try {
      const order = await createPaymentOrder(plan.id, months[plan.id] || 1);
      window.location.assign(order.payUrl);
    } catch (err) {
      setError(err.reason === "payment_not_configured" ? "Cổng thanh toán chưa được cấu hình." : "Không tạo được đơn thanh toán. Vui lòng thử lại.");
      setProcessing(null);
    }
  }

  if (loading) return <div className="min-h-[50vh] flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary-500" /></div>;

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div className="rounded-3xl bg-gradient-to-br from-primary-500 via-primary-600 to-secondary-500 p-8 md:p-10 text-white shadow-xl shadow-primary-500/20">
        <p className="text-white/70 text-sm font-semibold">ENG VOCA MEMBERSHIP</p>
        <h1 className="text-3xl font-extrabold mt-2">Mở khóa cách học hiệu quả hơn</h1>
        <p className="text-white/75 mt-2 max-w-xl">Học không giới hạn, AI cá nhân hóa và trải nghiệm không quảng cáo.</p>
        {effectivePlan !== "free" && <p className="mt-5 inline-flex rounded-full bg-white/20 px-4 py-2 text-sm font-bold">Gói hiện tại: {effectivePlan === "premium" ? "Premium" : "Plus"}{planExpiresAt ? ` · hết hạn ${new Date(planExpiresAt?.toDate ? planExpiresAt.toDate() : planExpiresAt).toLocaleDateString("vi-VN")}` : ""}</p>}
      </div>
      {error && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-600">{error}</div>}
      <div className="grid md:grid-cols-3 gap-5">
        {plans.map((plan) => {
          const paid = plan.id !== "free";
          const currentTier = { free: 0, plus: 1, premium: 2 }[effectivePlan] || 0;
          const tier = { free: 0, plus: 1, premium: 2 }[plan.id] || 0;
          const canBuy = paid && (tier > currentTier || tier === currentTier);
          const monthly = Number(plan.price) || 0;
          const yearly = Number(plan.priceYearly) || monthly * 10;
          const selectedMonths = months[plan.id] || 1;
          const aiQuota = plan.aiCallsPerDay ?? plan.maxAiCallsPerDay ?? plan.limitations?.maxAiCallsPerDay ?? 0;
          const aiBadge = Number(aiQuota) === -1 ? "AI không giới hạn" : `${aiQuota} lượt AI/ngày`;
          return <div key={plan.id} className={`glass-panel rounded-3xl overflow-hidden border-2 ${plan.id === "premium" ? "border-amber-300" : "border-border-color"}`}>
            <div className={`p-6 text-white ${plan.id === "premium" ? "bg-gradient-to-br from-amber-400 to-orange-500" : plan.id === "plus" ? "bg-gradient-to-br from-blue-500 to-cyan-500" : "bg-gradient-to-br from-gray-400 to-gray-500"}`}>
              <div className="flex justify-between items-start"><div className="text-3xl">{plan.id === "premium" ? "💎" : plan.id === "plus" ? "⭐" : "○"}</div>{plan.badge && <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold">{plan.badge}</span>}</div>
              <h2 className="text-2xl font-extrabold mt-4">{plan.name || plan.id}</h2><p className="text-3xl font-extrabold mt-2">{money(selectedMonths === 12 ? yearly : monthly)}</p><p className="text-white/75 text-sm">/{selectedMonths === 12 ? "12 tháng" : "tháng"}</p>
              <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-xs font-bold">✨ {aiBadge}</span>
            </div>
            <div className="p-6 space-y-4"><div className="grid grid-cols-2 gap-2">{paid && [1, 12].map((term) => <button key={term} onClick={() => setMonths((old) => ({ ...old, [plan.id]: term }))} className={`rounded-xl border px-2 py-3 text-sm font-semibold ${selectedMonths === term ? "border-primary-500 bg-primary-50 text-primary-700" : "border-border-color text-gray-500"}`}>{term} tháng<br /><span className="text-xs font-normal">{money(term === 12 ? yearly : monthly)}</span></button>)}</div><ul className="space-y-2">{(plan.features || []).map((feature, index) => <li key={index} className="flex gap-2 text-sm text-gray-600"><Check className="w-4 h-4 text-emerald-500 shrink-0" />{feature}</li>)}</ul>{paid ? <button disabled={!canBuy || processing === plan.id} onClick={() => checkout(plan)} className="w-full rounded-xl bg-primary-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-40">{processing === plan.id ? <Loader2 className="mx-auto w-5 h-5 animate-spin" /> : tier === currentTier ? "Gia hạn gói" : "Nâng cấp ngay"}</button> : <div className="text-center text-sm text-gray-400">Gói cơ bản</div>}<div className="flex items-center justify-center gap-1 text-xs text-gray-400"><ShieldCheck className="w-3.5 h-3.5" />Thanh toán an toàn qua VNPay</div></div>
          </div>;
        })}
      </div>
    </div>
  );
}
