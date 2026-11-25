"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/lib/AuthContext";
import { getPlans, updatePlan } from "@/lib/adminService";
import { motion } from "framer-motion";
import {
  Crown, Pencil, Loader2, Check, X, ToggleRight, ToggleLeft, Save,
} from "lucide-react";

function formatVND(amount) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(amount);
}

const PLAN_GRADIENTS = {
  free: "from-gray-400 to-gray-500",
  plus: "from-blue-500 to-cyan-500",
  premium: "from-purple-500 to-pink-500",
};

const PLAN_BORDER = {
  free: "border-gray-200",
  plus: "border-blue-200",
  premium: "border-purple-200",
};

export default function PlansPage() {
  const { user, userRole } = useAuth();
  const isSuperAdmin = userRole === "superadmin";
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // plan id
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => { loadPlans(); }, []);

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

  function startEdit(plan) {
    setEditing(plan.id);
    setEditForm({
      price: plan.price,
      isActive: plan.isActive,
      features: plan.features?.join("\n") || "",
    });
  }

  async function handleSave() {
    if (!editing) return;
    setSaving(true);
    try {
      await updatePlan(user.uid, editing, {
        price: parseInt(editForm.price) || 0,
        isActive: editForm.isActive,
        features: editForm.features.split("\n").filter((f) => f.trim()),
      });
      setEditing(null);
      await loadPlans();
    } catch (err) {
      console.error("Failed to save plan:", err);
      alert("Lỗi: " + err.message);
    }
    setSaving(false);
  }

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
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-2xl font-bold text-foreground tracking-tight">Quản lý gói VIP</h1>
        <p className="text-sm text-gray-500 mt-1">Cấu hình các gói người dùng và tính năng</p>
      </motion.div>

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
              className={`glass-panel overflow-hidden border-2 ${borderCls} ${plan.badge ? "ring-2 ring-blue-200 ring-offset-2" : ""}`}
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
                  <div className="mt-2">
                    <input
                      type="number"
                      value={editForm.price}
                      onChange={(e) => setEditForm({ ...editForm, price: e.target.value })}
                      className="w-full px-3 py-1.5 bg-white/20 backdrop-blur rounded-lg text-white placeholder-white/50 text-sm outline-none border border-white/30"
                      placeholder="Giá (VNĐ)"
                    />
                  </div>
                ) : (
                  <p className="text-2xl font-bold mt-1">
                    {plan.price === 0 ? "Miễn phí" : formatVND(plan.price)}
                    {plan.duration > 0 && <span className="text-sm font-normal opacity-75"> /tháng</span>}
                  </p>
                )}
              </div>

              {/* Features */}
              <div className="p-6 space-y-4">
                {isEditing ? (
                  <div>
                    <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">
                      Tính năng (mỗi dòng 1 tính năng)
                    </label>
                    <textarea
                      value={editForm.features}
                      onChange={(e) => setEditForm({ ...editForm, features: e.target.value })}
                      rows={7}
                      className="w-full px-3 py-2 bg-surface border border-border-color rounded-xl text-sm outline-none resize-none focus:border-primary-400"
                    />

                    <div className="flex items-center gap-3 mt-3">
                      <label className="text-xs font-semibold text-gray-500">Kích hoạt:</label>
                      <button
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

                    <div className="flex gap-2 mt-4">
                      <button
                        onClick={handleSave}
                        disabled={saving}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-sm font-semibold rounded-xl hover:shadow-lg transition-all cursor-pointer disabled:opacity-50"
                      >
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        Lưu
                      </button>
                      <button
                        onClick={() => setEditing(null)}
                        className="px-4 py-2.5 bg-gray-100 text-gray-600 text-sm font-semibold rounded-xl hover:bg-gray-200 transition-colors cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <ul className="space-y-2.5">
                      {plan.features?.map((feature, fi) => (
                        <li key={fi} className="flex items-start gap-2 text-sm text-gray-600">
                          <Check className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                          {feature}
                        </li>
                      ))}
                    </ul>

                    <div className="flex items-center justify-between pt-3 border-t border-border-color">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        plan.isActive
                          ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                          : "bg-gray-50 text-gray-400 border border-gray-200"
                      }`}>
                        {plan.isActive ? "Active" : "Disabled"}
                      </span>
                      {isSuperAdmin && (
                        <button
                          onClick={() => startEdit(plan)}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-500 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors cursor-pointer"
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

      {/* Limitations Table */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}
        className="glass-panel p-6">
        <h3 className="text-sm font-bold text-foreground mb-4">📊 So sánh giới hạn các gói</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border-color">
                <th className="text-left py-3 px-4 text-xs font-bold text-gray-500 uppercase">Tính năng</th>
                {plans.map((p) => (
                  <th key={p.id} className="text-center py-3 px-4 text-xs font-bold text-gray-500 uppercase">{p.icon} {p.name}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-color">
              {[
                { label: "Chủ đề", key: "maxTopics", format: (v) => v === -1 ? "♾️ Không giới hạn" : v },
                { label: "Từ vựng/ngày", key: "maxWordsPerDay", format: (v) => v === -1 ? "♾️ Không giới hạn" : v },
                { label: "AI/ngày", key: "maxAiCallsPerDay", format: (v) => v === -1 ? "♾️ Không giới hạn" : `${v} lần` },
                { label: "Quảng cáo", key: "hasAds", format: (v) => v ? "❌ Có" : "✅ Không" },
                { label: "Roleplay Chat", key: "hasRoleplayChat", format: (v) => v ? "✅ Có" : "❌ Không" },
                { label: "Story Generator", key: "hasStoryGenerator", format: (v) => v ? "✅ Có" : "❌ Không" },
                { label: "Offline Mode", key: "hasOfflineMode", format: (v) => v ? "✅ Có" : "❌ Không" },
              ].map((row) => (
                <tr key={row.key} className="hover:bg-gray-50/50 transition-colors">
                  <td className="py-3 px-4 font-medium text-foreground">{row.label}</td>
                  {plans.map((p) => (
                    <td key={p.id} className="py-3 px-4 text-center text-gray-600">
                      {row.format(p.limitations?.[row.key])}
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

