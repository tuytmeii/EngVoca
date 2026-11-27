"use client";

import { useEffect, useState } from "react";
import { getAiUsageStats } from "@/lib/adminService";
import { Loader2, Cpu } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

function Metric({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-border-color p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-2xl font-bold text-foreground mt-1">{value}</p>
      {hint && <p className="text-[10px] text-gray-400 mt-0.5">{hint}</p>}
    </div>
  );
}

export default function AiUsageWidget({ days = 7 }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getAiUsageStats(days).then(setData).catch((e) => setError(e?.message || "Lỗi tải thống kê AI"));
  }, [days]);

  return (
    <div className="glass-panel p-6">
      <div className="flex items-center gap-2 mb-4">
        <Cpu className="w-5 h-5 text-indigo-500" />
        <h3 className="text-sm font-bold text-foreground">Local AI (Ollama) — {days} ngày qua</h3>
      </div>

      {!data && !error && (
        <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
      )}
      {error && <p className="text-xs text-red-500">{error}</p>}

      {data && data.total === 0 && (
        <p className="text-xs text-gray-400">Chưa có request AI nào trong {days} ngày qua.</p>
      )}

      {data && data.total > 0 && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Metric label="Tổng request" value={data.total} hint={data.truncated ? "đã cắt ở 5000" : null} />
            <Metric label="Ollama" value={`${data.ollamaPct}%`} hint={`${data.ollamaOk} request`} />
            <Metric label="Cache" value={`${data.cachePct}%`} hint={`${data.cacheCount} request`} />
            <Metric label="Fallback (lỗi)" value={`${data.fallbackPct}%`} hint={`${data.failCount} request`} />
            <Metric label="Độ trễ TB (Ollama)" value={`${data.avgLatencyMs} ms`} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div>
              <p className="text-xs font-semibold text-gray-500 mb-2">Request theo tính năng</p>
              <div style={{ height: 200 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.byFeature}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="value" name="Request" fill="#6366f1" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-gray-500 mb-2">Lỗi theo lý do</p>
              {data.byReason.length === 0 ? (
                <p className="text-xs text-gray-400">Không có lỗi 🎉</p>
              ) : (
                <div style={{ height: 200 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.byReason}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="value" name="Lỗi" fill="#ef4444" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
