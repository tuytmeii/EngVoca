"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/AuthContext";
import { getPlans, updatePlan } from "@/lib/adminService";
import { motion } from "framer-motion";
import {
  Pencil, Loader2, Check, X, ToggleRight, ToggleLeft, Save, ArrowUpCircle, CheckCircle2,
} from "lucide-react";

function formatVND(amount) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(amount);
}

function syncQuotaInFeaturesText(featuresText, nextQuota) {
  const lines = String(featuresText || "").split("\n");
  const nextLabel =
    nextQuota === -1
      ? "AI không giới hạn"
      : `AI hỗ trợ ${nextQuota} lần/ngày`;
  let replaced = false;
  const updated = lines.map((line) => {
    const trimmed = line.trim();
    if (/ai.*(lần\/ngày|lượt\s*ai\/ngày|không giới hạn)/i.test(trimmed)) {
      replaced = true;
      return nextLabel;
    }
    return line;
  });
  return replaced ? updated.join("\n") : featuresText;
}

const PLAN_GRADIENTS = {
  free: "from-gray-400 to-gray-500",
  plus: "from-blue-500 to-cyan-500",
  premium: "from-purple-500 to-pink-500",
};

const PLAN_BORDER = {
  free: "border-gray-200 dark:border-slate-700",
  plus: "border-blue-200 dark:border-blue-800/70",
  premium: "border-purple-200 dark:border-purple-800/70",
};

export default function PlansPage() {
  const { user, userRole } = useAuth();
  const isSuperAdmin = userRole === "superadmin";
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");

  async function loadPlans() {
    setLoading(true);
    try {
      const data = await getPlans();
      setPlans(data);
    } catch (err) {
      console.error("Failed to load plans:", err);
    }
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadPlans();
    });
    return () => {
      active = false;
    };
  }, []);

  function startEdit(plan) {
    const quota =
      plan.aiCallsPerDay ??
      plan.maxAiCallsPerDay ??
      plan.limitations?.maxAiCallsPerDay ??
      plan.limitations?.aiCallsPerDay ??
      0;
    const lim = plan.limitations || {};
    setEditing(plan.id);
    setSavedNotice("");
    setEditForm({
      price: plan.price ?? 0,
      priceYearly: plan.priceYearly ?? "",
      aiCallsPerDay: quota,
      maxTopics: lim.maxTopics ?? -1,
      maxWordsPerDay: lim.maxWordsPerDay ?? -1,
      hasAds: lim.hasAds === true,
      hasRoleplayChat: lim.hasRoleplayChat === true,
      hasStoryGenerator: lim.hasStoryGenerator === true,
      hasOfflineMode: lim.hasOfflineMode === true,
      isActive: plan.isActive !== false,
      features: plan.features?.join("\n") || "",
    });
  }

  function handleQuotaInputChange(rawValue) {
    const parsed = parseInt(rawValue, 10);
    setEditForm((prev) => ({
      ...prev,
      aiCallsPerDay: rawValue,
      features:
        Number.isFinite(parsed) && parsed >= -1
          ? syncQuotaInFeaturesText(prev.features, parsed)
          : prev.features,
    }));
  }

  async function handleSave() {
    if (!editing) return;
    const monthly = Math.max(0, parseInt(editForm.price, 10) || 0);
    const yearlyRaw = parseInt(editForm.priceYearly, 10);
    const yearly = Number.isFinite(yearlyRaw) && yearlyRaw > 0 ? yearlyRaw : null;
    const quotaRaw = parseInt(editForm.aiCallsPerDay, 10);
    const aiCallsPerDay = Number.isFinite(quotaRaw) && quotaRaw >= -1 ? quotaRaw : 0;
    const maxTopicsRaw = parseInt(editForm.maxTopics, 10);
    const maxTopics = Number.isFinite(maxTopicsRaw) && maxTopicsRaw >= -1 ? maxTopicsRaw : -1;
    const maxWordsRaw = parseInt(editForm.maxWordsPerDay, 10);
    const maxWordsPerDay = Number.isFinite(maxWordsRaw) && maxWordsRaw >= -1 ? maxWordsRaw : -1;

    if (editing !== "free" && aiCallsPerDay === 0) {
      alert("Vui lòng nhập hạn mức AI lớn hơn 0 hoặc -1 cho không giới hạn.");
      return;
    }
    if (yearly !== null && yearly < monthly) {
      alert("Giá 12 tháng không được thấp hơn giá 1 tháng.");
      return;
    }

    setSaving(true);
    try {
      const targetPlan = plans.find((p) => p.id === editing);
      const syncedFeatures = syncQuotaInFeaturesText(editForm.features, aiCallsPerDay)
        .split("\n")
        .map((f) => f.trim())
        .filter(Boolean);

      await updatePlan(user.uid, editing, {
        price: monthly,
        priceYearly: yearly,
        aiCallsPerDay,
        limitations: {
          ...(targetPlan?.limitations || {}),
          maxTopics,
          maxWordsPerDay,
          maxAiCallsPerDay: aiCallsPerDay,
          hasAds: Boolean(editForm.hasAds),
          hasRoleplayChat: Boolean(editForm.hasRoleplayChat),
          hasStoryGenerator: Boolean(editForm.hasStoryGenerator),
          hasOfflineMode: Boolean(editForm.hasOfflineMode),
        },
        isActive: Boolean(editForm.isActive),
        features: syncedFeatures,
      });

      const updatedName = targetPlan?.name || editing;
      setEditing(null);
      await loadPlans();
      setSavedNotice(`Đã lưu thay đổi gói ${updatedName} và đẩy vào hàng chờ Publish.`);
    } catch (err) {
      console.error("Failed to save plan:", err);
      alert("Lỗi: " + err.message);
    }
    setSaving(false);
  }

  // Merge live editForm into comparison table so table below always reflects changes immediately
  const comparisonPlans = useMemo(() => {
    return plans.map((p) => {
      if (editing !== p.id) return p;
      const monthly = Math.max(0, parseInt(editForm.price, 10) || 0);
      const yearlyRaw = parseInt(editForm.priceYearly, 10);
      const yearly = Number.isFinite(yearlyRaw) && yearlyRaw > 0 ? yearlyRaw : null;
      const quotaRaw = parseInt(editForm.aiCallsPerDay, 10);
      const aiCallsPerDay = Number.isFinite(quotaRaw) && quotaRaw >= -1 ? quotaRaw : 0;
      const maxTopicsRaw = parseInt(editForm.maxTopics, 10);
      const maxTopics = Number.isFinite(maxTopicsRaw) && maxTopicsRaw >= -1 ? maxTopicsRaw : -1;
      const maxWordsRaw = parseInt(editForm.maxWordsPerDay, 10);
      const maxWordsPerDay = Number.isFinite(maxWordsRaw) && maxWordsRaw >= -1 ? maxWordsRaw : -1;
      return {
        ...p,
        price: monthly,
        priceYearly: yearly,
        aiCallsPerDay,
        isActive: Boolean(editForm.isActive),
        limitations: {
          ...(p.limitations || {}),
          maxTopics,
          maxWordsPerDay,
          maxAiCallsPerDay: aiCallsPerDay,
          hasAds: Boolean(editForm.hasAds),
          hasRoleplayChat: Boolean(editForm.hasRoleplayChat),
          hasStoryGenerator: Boolean(editForm.hasStoryGenerator),
          hasOfflineMode: Boolean(editForm.hasOfflineMode),
        },
      };
    });
  }, [plans, editing, editForm]);

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-wrap items-center justify-between gap-3"
      >
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">Quản lý gói VIP</h1>
          <p className="text-sm text-gray-500 mt-1">
            Cấu hình giá tiền, lượt AI/ngày và quyền lợi từng gói (tự đồng bộ Web, Mobile &amp; Publish)
          </p>
        </div>
        <Link
          href="/admin/settings"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/25 text-xs font-bold hover:bg-teal-500/15 transition"
        >
          <ArrowUpCircle className="w-4 h-4" /> Đi tới Publish (Cài đặt)
        </Link>
      </motion.div>

      {savedNotice && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-sm">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
            <span>{savedNotice}</span>
          </div>
          <Link href="/admin/settings" className="text-xs font-bold underline hover:opacity-80">
            Xuất bản ngay →
          </Link>
        </div>
      )}

      {/* Plans Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((plan, i) => {
          const isEditing = editing === plan.id;
          const gradient = PLAN_GRADIENTS[plan.id] || PLAN_GRADIENTS.free;
          const borderCls = PLAN_BORDER[plan.id] || PLAN_BORDER.free;

          return (
            <motion.div
              key={plan.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className={`glass-panel overflow-hidden border-2 ${borderCls} ${plan.badge ? "ring-2 ring-blue-300/60 dark:ring-blue-700/50 ring-offset-2 ring-offset-background" : ""}`}
            >
              {/* Header gradient */}
              <div className={`bg-gradient-to-r ${gradient} px-6 py-5 text-white relative`}>
                {plan.badge && (
                  <span className="absolute top-3 right-3 px-2 py-0.5 bg-white/20 backdrop-blur rounded-full text-[10px] font-bold uppercase tracking-wider">
                    {plan.badge}
                  </span>
                )}
                <div className="text-3xl mb-2">{plan.icon}</div>
                <h3 className="text-lg font-bold">{plan.name}</h3>
                {isEditing ? (
                  <div className="mt-3 space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-white/85 mb-1">Giá 1 tháng (VNĐ)</label>
                      <input
                        type="number"
                        min="0"
                        value={editForm.price}
                        onChange={(e) => setEditForm({ ...editForm, price: e.target.value })}
                        className="w-full px-3 py-1.5 bg-white/20 backdrop-blur rounded-lg text-white placeholder-white/50 text-sm outline-none border border-white/30"
                        placeholder="Giá 1 tháng (VNĐ)"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-white/85 mb-1">Giá 12 tháng (để trống = 10 tháng)</label>
                      <input
                        type="number"
                        min="0"
                        value={editForm.priceYearly}
                        onChange={(e) => setEditForm({ ...editForm, priceYearly: e.target.value })}
                        className="w-full px-3 py-1.5 bg-white/20 backdrop-blur rounded-lg text-white placeholder-white/50 text-sm outline-none border border-white/30"
                        placeholder="Giá 12 tháng"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-white/85 mb-1">Lượt AI / ngày (-1 = không giới hạn)</label>
                      <input
                        type="number"
                        min="-1"
                        value={editForm.aiCallsPerDay}
                        onChange={(e) => handleQuotaInputChange(e.target.value)}
                        className="w-full px-3 py-1.5 bg-white/20 backdrop-blur rounded-lg text-white placeholder-white/50 text-sm outline-none border border-white/30"
                        placeholder="VD: 5, 200, hoặc -1"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="mt-1">
                    <p className="text-2xl font-bold">
                      {plan.price === 0 ? "Miễn phí" : formatVND(plan.price)}
                      {plan.price > 0 && <span className="text-sm font-normal opacity-75"> /tháng</span>}
                    </p>
                    {plan.price > 0 && (
                      <p className="text-xs opacity-80 mt-0.5">
                        {plan.priceYearly
                          ? `${formatVND(plan.priceYearly)} /12 tháng`
                          : `${formatVND(plan.price * 10)} /12 tháng (mặc định)`}
                      </p>
                    )}
                    <p className="inline-flex items-center gap-1 mt-2 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-semibold">
                      ✨ {(() => {
                        const q = plan.aiCallsPerDay ?? plan.maxAiCallsPerDay ?? plan.limitations?.maxAiCallsPerDay ?? 0;
                        return Number(q) === -1 ? "AI không giới hạn" : `${q} lượt AI/ngày`;
                      })()}
                    </p>
                  </div>
                )}
              </div>

              {/* Features */}
              <div className="p-6 space-y-4">
                {isEditing ? (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">
                        Tính năng (mỗi dòng 1 tính năng)
                      </label>
                      <textarea
                        value={editForm.features}
                        onChange={(e) => setEditForm({ ...editForm, features: e.target.value })}
                        rows={5}
                        className="w-full px-3 py-2 bg-surface border border-border-color rounded-xl text-sm outline-none resize-none focus:border-primary-400"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="block text-[11px] font-semibold text-gray-500 mb-1">Chủ đề (-1 = ∞)</label>
                        <input
                          type="number"
                          min="-1"
                          value={editForm.maxTopics}
                          onChange={(e) => setEditForm({ ...editForm, maxTopics: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-surface border border-border-color rounded-lg text-xs outline-none focus:border-primary-400"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-gray-500 mb-1">Từ/ngày (-1 = ∞)</label>
                        <input
                          type="number"
                          min="-1"
                          value={editForm.maxWordsPerDay}
                          onChange={(e) => setEditForm({ ...editForm, maxWordsPerDay: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-surface border border-border-color rounded-lg text-xs outline-none focus:border-primary-400"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs text-foreground pt-1">
                      {[
                        { key: "hasAds", label: "Quảng cáo" },
                        { key: "hasRoleplayChat", label: "Roleplay Chat" },
                        { key: "hasStoryGenerator", label: "Story Generator" },
                        { key: "hasOfflineMode", label: "Offline Mode" },
                      ].map((toggle) => (
                        <label key={toggle.key} className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={Boolean(editForm[toggle.key])}
                            onChange={(e) => setEditForm({ ...editForm, [toggle.key]: e.target.checked })}
                            className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                          />
                          <span>{toggle.label}</span>
                        </label>
                      ))}
                    </div>

                    <div className="flex items-center gap-3 pt-1">
                      <label className="text-xs font-semibold text-gray-500">Kích hoạt:</label>
                      <button
                        type="button"
                        onClick={() => setEditForm({ ...editForm, isActive: !editForm.isActive })}
                        className="cursor-pointer"
                      >
                        {editForm.isActive ? (
                          <ToggleRight className="w-8 h-8 text-emerald-500" />
                        ) : (
                          <ToggleLeft className="w-8 h-8 text-gray-300" />
                        )}
                      </button>
                    </div>

                    <div className="flex gap-2 mt-3">
                      <button
                        type="button"
                        onClick={handleSave}
                        disabled={saving}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-sm font-semibold rounded-xl hover:shadow-lg transition-all cursor-pointer disabled:opacity-50"
                      >
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        Lưu
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(null)}
                        className="px-4 py-2.5 bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-300 text-sm font-semibold rounded-xl hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <ul className="space-y-2.5">
                      {plan.features?.map((feature, fi) => (
                        <li key={fi} className="flex items-start gap-2 text-sm text-gray-600 dark:text-slate-300">
                          <Check className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                          {feature}
                        </li>
                      ))}
                    </ul>

                    <div className="flex items-center justify-between pt-3 border-t border-border-color">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        plan.isActive
                          ? "bg-emerald-50 text-emerald-600 border border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-400 dark:border-emerald-800"
                          : "bg-gray-50 text-gray-400 border border-gray-200"
                      }`}>
                        {plan.isActive ? "Active" : "Disabled"}
                      </span>
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => startEdit(plan)}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-500 bg-blue-50 dark:bg-blue-900/20 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Chỉnh sửa
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Limitations Comparison Table (live-synced with edits above) */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="glass-panel p-6"
      >
        <div className="flex items-center justify-between gap-2 mb-4">
          <h3 className="text-sm font-bold text-foreground">📊 So sánh giới hạn &amp; giá các gói</h3>
          {editing && (
            <span className="text-[11px] font-semibold text-primary-500 bg-primary-500/10 px-2.5 py-1 rounded-full">
              Đang xem trước thay đổi gói {editing.toUpperCase()}
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border-color">
                <th className="text-left py-3 px-4 text-xs font-bold text-gray-500 uppercase">Tính năng / Mức giá</th>
                {comparisonPlans.map((p) => (
                  <th key={p.id} className="text-center py-3 px-4 text-xs font-bold text-gray-500 uppercase">
                    {p.icon} {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-color">
              {[
                {
                  label: "Giá / tháng",
                  key: "price",
                  getValue: (p) => p.price,
                  format: (v) => (Number(v) === 0 ? "Miễn phí" : formatVND(v || 0)),
                },
                {
                  label: "Giá / 12 tháng",
                  key: "priceYearly",
                  getValue: (p) => (Number(p.price) === 0 ? 0 : (p.priceYearly || Number(p.price || 0) * 10)),
                  format: (v) => (Number(v) === 0 ? "Miễn phí" : formatVND(v || 0)),
                },
                {
                  label: "Chủ đề",
                  key: "maxTopics",
                  getValue: (p) => p.limitations?.maxTopics,
                  format: (v) => (v === -1 ? "♾️ Không giới hạn" : v ?? 0),
                },
                {
                  label: "Từ vựng/ngày",
                  key: "maxWordsPerDay",
                  getValue: (p) => p.limitations?.maxWordsPerDay,
                  format: (v) => (v === -1 ? "♾️ Không giới hạn" : v ?? 0),
                },
                {
                  label: "AI/ngày",
                  key: "aiCallsPerDay",
                  getValue: (p) => p.aiCallsPerDay ?? p.maxAiCallsPerDay ?? p.limitations?.maxAiCallsPerDay ?? p.limitations?.aiCallsPerDay ?? 0,
                  format: (v) => (Number(v) === -1 ? "♾️ Không giới hạn" : `${v ?? 0} lần`),
                },
                {
                  label: "Quảng cáo",
                  key: "hasAds",
                  getValue: (p) => p.limitations?.hasAds,
                  format: (v) => (v ? "❌ Có" : "✅ Không"),
                },
                {
                  label: "Roleplay Chat",
                  key: "hasRoleplayChat",
                  getValue: (p) => p.limitations?.hasRoleplayChat,
                  format: (v) => (v ? "✅ Có" : "❌ Không"),
                },
                {
                  label: "Story Generator",
                  key: "hasStoryGenerator",
                  getValue: (p) => p.limitations?.hasStoryGenerator,
                  format: (v) => (v ? "✅ Có" : "❌ Không"),
                },
                {
                  label: "Offline Mode",
                  key: "hasOfflineMode",
                  getValue: (p) => p.limitations?.hasOfflineMode,
                  format: (v) => (v ? "✅ Có" : "❌ Không"),
                },
                {
                  label: "Trạng thái",
                  key: "isActive",
                  getValue: (p) => p.isActive !== false,
                  format: (v) => (v ? "✅ Active" : "⛔ Disabled"),
                },
              ].map((row) => (
                <tr key={row.key} className="hover:bg-gray-50/50 dark:hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 font-medium text-foreground">{row.label}</td>
                  {comparisonPlans.map((p) => (
                    <td key={p.id} className="py-3 px-4 text-center text-gray-600 dark:text-slate-300 font-medium">
                      {row.format(row.getValue(p))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>
  );
}
