"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/lib/AuthContext";
import { hasPermission } from "@/lib/permissions";
import { getFeatureFlags, toggleFeatureFlag } from "@/lib/adminService";
import { auth } from "@/lib/firebase";
import { motion } from "framer-motion";
import {
  ToggleLeft,
  ToggleRight,
  Loader2,
  ShieldAlert,
  Zap,
  Sparkles,
  Cloud,
  Cpu,
  Play,
  CheckCircle2,
  AlertTriangle,
  Clock,
} from "lucide-react";

const OLLAMA_KEY = "ollama_enabled";

export default function FeatureFlagsPage() {
  const { userRole } = useAuth();
  const canToggle = hasPermission(userRole, "flags.toggle") || userRole === "superadmin";
  const canView = hasPermission(userRole, "flags.view") || userRole === "superadmin";

  const [flagsData, setFlagsData] = useState({ flags: {} });
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);

  // Test AI state
  const [testWord, setTestWord] = useState("resilient");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  async function loadFlags() {
    setLoading(true);
    try {
      const data = await getFeatureFlags();
      setFlagsData(data);
    } catch (err) {
      console.error("Failed to load feature flags:", err);
    }
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadFlags();
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleToggle(currentEnabled) {
    if (!canToggle || toggling) return;
    setToggling(true);
    try {
      const currentUser = auth.currentUser;
      await toggleFeatureFlag(currentUser?.uid || "admin", OLLAMA_KEY, !currentEnabled);
      await loadFlags();
    } catch (err) {
      console.error("Failed to toggle AI flag:", err);
      alert("Lỗi: " + err.message);
    }
    setToggling(false);
  }

  async function handleTestAi() {
    if (testing) return;
    const currentUser = auth.currentUser;
    if (!currentUser) return;
    setTesting(true);
    setTestResult(null);
    try {
      const token = await currentUser.getIdToken();
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ word: testWord.trim() || "resilient" }),
      });
      const data = await res.json();
      setTestResult(data);
    } catch (err) {
      setTestResult({ ok: false, reason: err.message || "network_error" });
    }
    setTesting(false);
  }

  if (!canView) {
    return (
      <div className="max-w-4xl mx-auto flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <ShieldAlert className="w-12 h-12 text-gray-300 mx-auto mb-3" />
          <p className="text-sm text-gray-500">Bạn không có quyền truy cập trang này</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
      </div>
    );
  }

  const ollamaFlag = flagsData.flags?.[OLLAMA_KEY];
  const ollamaOn = ollamaFlag?.enabled === true;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-2xl font-bold text-foreground tracking-tight">Cấu hình AI (Feature Flags)</h1>
        <p className="text-sm text-gray-500 mt-1">
          Điều khiển chế độ ưu tiên Local AI (Ollama) hay Cloud AI (Gemini / OpenAI) và kiểm tra kết nối trực tiếp.
        </p>
      </motion.div>

      {/* Main AI Routing Card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className={`glass-panel overflow-hidden border-2 ${
          ollamaOn ? "border-emerald-300/60" : "border-blue-300/60"
        }`}
      >
        <div
          className={`px-6 py-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            ollamaOn
              ? "bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500"
              : "bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500"
          }`}
        >
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center shadow-lg">
              {ollamaOn ? <Cpu className="w-6 h-6 text-white" /> : <Cloud className="w-6 h-6 text-white" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold">Local AI (Ollama)</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/25">
                  {ollamaOn ? "ĐANG BẬT" : "ĐANG TẮT"}
                </span>
              </div>
              <p className="text-xs text-white/85 mt-0.5">
                {ollamaOn
                  ? "Ưu tiên chạy Ollama local trước → nếu lỗi hoặc timeout mới fallback sang Gemini / OpenAI."
                  : "Bỏ qua Ollama local, gọi thẳng AI đám mây (Gemini → OpenAI)."}
              </p>
            </div>
          </div>

          {canToggle && (
            <button
              onClick={() => handleToggle(ollamaOn)}
              disabled={toggling || !ollamaFlag}
              className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-white text-gray-900 font-bold text-sm shadow-lg hover:bg-white/95 transition-all cursor-pointer disabled:opacity-50 self-start sm:self-auto"
            >
              {toggling ? (
                <Loader2 className="w-5 h-5 animate-spin text-primary-500" />
              ) : ollamaOn ? (
                <ToggleRight className="w-6 h-6 text-emerald-500" />
              ) : (
                <ToggleLeft className="w-6 h-6 text-gray-400" />
              )}
              {ollamaOn ? "Tắt Local AI" : "Bật Local AI"}
            </button>
          )}
        </div>

        {/* Pipeline Visualization */}
        <div className="p-6 grid sm:grid-cols-3 gap-4 bg-surface/50">
          <div className={`rounded-2xl p-4 border ${ollamaOn ? "border-emerald-200 bg-emerald-50/60 dark:bg-emerald-950/20" : "border-border-color bg-surface opacity-60"}`}>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600 mb-1">
              <Cpu className="w-4 h-4" /> Bước 1 • Local
            </div>
            <p className="text-sm font-bold text-foreground">Ollama (qwen2.5:3b)</p>
            <p className="text-xs text-gray-500 mt-1">
              {ollamaOn ? "Đang được ưu tiên gọi đầu tiên" : "Đang tắt — bỏ qua bước này"}
            </p>
          </div>
          <div className="rounded-2xl p-4 border border-blue-200 bg-blue-50/60 dark:bg-blue-950/20">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-600 mb-1">
              <Sparkles className="w-4 h-4" /> {ollamaOn ? "Bước 2 • Dự phòng" : "Bước 1 • Chính"}
            </div>
            <p className="text-sm font-bold text-foreground">Google Gemini</p>
            <p className="text-xs text-gray-500 mt-1">Phản hồi nhanh từ Cloud API</p>
          </div>
          <div className="rounded-2xl p-4 border border-purple-200 bg-purple-50/60 dark:bg-purple-950/20">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-purple-600 mb-1">
              <Cloud className="w-4 h-4" /> Dự phòng cuối
            </div>
            <p className="text-sm font-bold text-foreground">OpenAI GPT</p>
            <p className="text-xs text-gray-500 mt-1">Tự động chạy nếu Gemini lỗi</p>
          </div>
        </div>
      </motion.div>

      {/* Test AI Card */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
        className="glass-panel p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <Zap className="w-5 h-5 text-amber-500" />
              Kiểm tra AI trực tiếp (Test AI)
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Gửi thử 1 yêu cầu tới backend <code>/api/ai/test</code> theo cấu hình hiện tại (không trừ lượt người dùng).
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={testWord}
            onChange={(e) => setTestWord(e.target.value)}
            placeholder="Nhập từ vựng để test (vd: resilient)..."
            className="flex-1 px-4 py-2.5 bg-surface border border-border-color rounded-xl text-sm outline-none focus:border-primary-400"
          />
          <button
            onClick={handleTestAi}
            disabled={testing}
            className="flex items-center justify-center gap-2 px-6 py-2.5 bg-gradient-to-r from-primary-500 to-secondary-500 text-white rounded-xl text-sm font-bold shadow-lg shadow-primary-500/25 hover:opacity-95 transition-all cursor-pointer disabled:opacity-50"
          >
            {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {testing ? "Đang test AI..." : "Test AI"}
          </button>
        </div>

        {testResult && (
          <div
            className={`rounded-2xl p-5 border space-y-3 ${
              testResult.ok
                ? "bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200"
                : "bg-red-50/70 dark:bg-red-950/20 border-red-200"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {testResult.ok ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-red-500" />
                )}
                <span className={`text-sm font-bold ${testResult.ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>
                  {testResult.ok ? "AI phản hồi thành công!" : `Test thất bại (${testResult.reason})`}
                </span>
              </div>
              {testResult.ok && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-border-color font-bold text-primary-600">
                    Nguồn: {testResult.activeSource?.toUpperCase()}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-border-color font-mono text-gray-600">
                    {testResult.model}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-border-color text-gray-600 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {testResult.latencyMs}ms
                  </span>
                </div>
              )}
            </div>

            {testResult.content && (
              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-border-color text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                {testResult.content}
              </div>
            )}

            {testResult.trace?.ollama && !testResult.trace.ollama.ok && (
              <p className="text-xs text-amber-600">
                ℹ️ Ollama Local không trả lời ({testResult.trace.ollama.reason}) nên đã tự chuyển sang {testResult.activeSource || "Cloud"}.
              </p>
            )}
          </div>
        )}
      </motion.div>
    </div>
  );
}
