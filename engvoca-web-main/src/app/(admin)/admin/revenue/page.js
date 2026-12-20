"use client";

import { useState, useEffect } from "react";
import {
  getRevenueStats,
  getRevenueByMonth,
  getRevenueByPlan,
  getPaymentMethodStats,
  getPaymentHistory,
  getPlanDistribution,
} from "@/lib/adminService";
import StatCard from "@/components/admin/StatCard";
import DataTable from "@/components/admin/DataTable";
import { motion } from "framer-motion";
import {
  DollarSign,
  TrendingUp,
  CreditCard,
  Users,
  RefreshCw,
  Loader2,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, PieChart, Pie, LineChart, Line,
} from "recharts";

const CHART_COLORS = ["#3b82f6", "#a855f7", "#10b981", "#f59e0b", "#ef4444", "#ec4899"];

const METHOD_BADGE = {
  momo: "bg-pink-50 text-pink-600 border-pink-200",
  vnpay: "bg-blue-50 text-blue-600 border-blue-200",
  bank_transfer: "bg-emerald-50 text-emerald-600 border-emerald-200",
  demo: "bg-gray-50 text-gray-500 border-gray-200",
};

const STATUS_BADGE = {
  completed: "bg-emerald-50 text-emerald-600 border-emerald-200",
  pending: "bg-amber-50 text-amber-600 border-amber-200",
  failed: "bg-red-50 text-red-500 border-red-200",
  refunded: "bg-purple-50 text-purple-600 border-purple-200",
};

function formatVND(amount) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(amount);
}

function ChartTooltipContent({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-panel px-4 py-3 shadow-xl border-border-color backdrop-blur-xl bg-surface-elevated/90">
      <p className="text-xs font-semibold text-foreground">{label}</p>
      {payload.map((p, i) => (
        <p key={i} className="text-xs text-gray-500 mt-0.5">
          {p.name}: <span className="font-bold text-foreground">
            {p.name === "Doanh thu" ? formatVND(p.value) : p.value}
          </span>
        </p>
      ))}
    </div>
  );
}

export default function RevenuePage() {
  const [stats, setStats] = useState(null);
  const [monthlyData, setMonthlyData] = useState([]);
  const [planData, setPlanData] = useState([]);
  const [methodData, setMethodData] = useState([]);
  const [planDist, setPlanDist] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [s, monthly, byPlan, byMethod, dist, history] = await Promise.all([
        getRevenueStats(),
        getRevenueByMonth(6),
        getRevenueByPlan(),
        getPaymentMethodStats(),
        getPlanDistribution(),
        getPaymentHistory({ pageSize: 50 }),
      ]);
      setStats(s);
      setMonthlyData(monthly);
      setPlanData(byPlan);
      setMethodData(byMethod);
      setPlanDist(dist);
      setPayments(history);
    } catch (err) {
      console.error("Failed to load revenue:", err);
    }
    setLoading(false);
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 text-primary-500 animate-spin" />
      </div>
    );
  }

  const columns = [
    {
      key: "userName",
      label: "Người dùng",
      width: "1.5fr",
      render: (val, row) => (
        <div>
          <p className="text-sm font-semibold text-foreground">{val || "Unknown"}</p>
          <p className="text-[11px] text-gray-400">{row.userEmail}</p>
        </div>
      ),
    },
    {
      key: "plan",
      label: "Gói",
      width: "0.6fr",
      render: (val) => (
        <span className={`admin-badge ${val === "premium" ? "admin-badge-purple" : "admin-badge-blue"}`}>
          {val === "premium" ? "👑" : "⭐"} {val?.charAt(0).toUpperCase() + val?.slice(1)}
        </span>
      ),
    },
    {
      key: "amount",
      label: "Số tiền",
      width: "0.8fr",
      render: (val) => (
        <span className="text-sm font-bold text-foreground font-mono">{formatVND(val)}</span>
      ),
    },
    {
      key: "method",
      label: "Phương thức",
      width: "0.7fr",
      render: (val) => (
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${METHOD_BADGE[val] || METHOD_BADGE.demo}`}>
          {val === "momo" ? "MoMo" : val === "vnpay" ? "VNPay" : val === "bank_transfer" ? "Chuyển khoản" : val}
        </span>
      ),
    },
    {
      key: "status",
      label: "Trạng thái",
      width: "0.7fr",
      render: (val) => (
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${STATUS_BADGE[val] || STATUS_BADGE.pending}`}>
          {val === "completed" ? "✅ Thành công" : val === "failed" ? "❌ Thất bại" : val === "pending" ? "⏳ Chờ" : val}
        </span>
      ),
    },
    {
      key: "createdAt",
      label: "Thời gian",
      width: "0.8fr",
      render: (val) => (
        <span className="text-xs text-gray-500">
          {val ? new Date(val).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">Doanh thu & Thanh toán</h1>
          <p className="text-sm text-gray-500 mt-1">Thống kê doanh thu và quản lý giao dịch</p>
        </div>
        <button onClick={loadData}
          className="flex items-center gap-2 px-4 py-2 bg-surface border border-border-color rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer">
          <RefreshCw className="w-4 h-4" /> Làm mới
        </button>
      </motion.div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass-panel p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center">
              <DollarSign className="w-5 h-5 text-emerald-500" />
            </div>
            {stats?.growthPercent !== 0 && (
              <span className={`flex items-center gap-0.5 text-xs font-bold ${stats?.growthPercent > 0 ? "text-emerald-500" : "text-red-500"}`}>
                {stats?.growthPercent > 0 ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                {Math.abs(stats?.growthPercent || 0)}%
              </span>
            )}
          </div>
          <p className="text-xl font-bold text-foreground">{formatVND(stats?.totalRevenue || 0)}</p>
          <p className="text-xs text-gray-400 mt-0.5">Tổng doanh thu</p>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="glass-panel p-5">
          <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center mb-3">
            <TrendingUp className="w-5 h-5 text-blue-500" />
          </div>
          <p className="text-xl font-bold text-foreground">{formatVND(stats?.thisMonthRevenue || 0)}</p>
          <p className="text-xs text-gray-400 mt-0.5">Tháng này</p>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="glass-panel p-5">
          <div className="w-10 h-10 rounded-xl bg-purple-50 flex items-center justify-center mb-3">
            <CreditCard className="w-5 h-5 text-purple-500" />
          </div>
          <p className="text-xl font-bold text-foreground">{stats?.successfulTransactions || 0}<span className="text-sm text-gray-400">/{stats?.totalTransactions || 0}</span></p>
          <p className="text-xs text-gray-400 mt-0.5">Giao dịch thành công</p>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="glass-panel p-5">
          <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center mb-3">
            <Users className="w-5 h-5 text-orange-500" />
          </div>
          <p className="text-xl font-bold text-foreground">{stats?.activeSubscriptions || 0}</p>
          <p className="text-xs text-gray-400 mt-0.5">Đang hoạt động</p>
        </motion.div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Revenue Trend */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="glass-panel p-6">
          <h3 className="text-sm font-bold text-foreground mb-1">📈 Doanh thu theo tháng</h3>
          <p className="text-xs text-gray-400 mb-6">6 tháng gần nhất</p>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={monthlyData} barCategoryGap="25%">
              <defs>
                <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={1} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.4} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: "var(--gray-500)" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "var(--gray-500)" }} axisLine={false} tickLine={false}
                tickFormatter={(v) => v >= 1000000 ? `${(v/1000000).toFixed(0)}M` : v >= 1000 ? `${(v/1000).toFixed(0)}K` : v} />
              <Tooltip content={<ChartTooltipContent />} cursor={{ fill: "var(--surface-elevated)", opacity: 0.4 }} />
              <Bar dataKey="revenue" name="Doanh thu" radius={[6, 6, 0, 0]} fill="url(#revenueGrad)" />
            </BarChart>
          </ResponsiveContainer>
        </motion.div>

        {/* Plan Distribution */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="glass-panel p-6">
          <h3 className="text-sm font-bold text-foreground mb-1">👥 Phân bổ người dùng theo gói</h3>
          <p className="text-xs text-gray-400 mb-6">Free / Plus / Premium</p>
          <div className="flex items-center gap-6">
            <ResponsiveContainer width="55%" height={200}>
              <PieChart>
                <Pie data={planDist} cx="50%" cy="50%" innerRadius={50} outerRadius={80}
                  dataKey="value" paddingAngle={3} strokeWidth={0}>
                  {planDist.map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltipContent />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex-1 space-y-3">
              {planDist.map((item, i) => (
                <div key={item.name} className="flex items-center gap-2 text-sm">
                  <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: CHART_COLORS[i] }} />
                  <span className="text-gray-500 flex-1">{item.name}</span>
                  <span className="font-bold text-foreground font-mono">{item.value}</span>
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>

      {/* Revenue by Plan + Payment Method */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="glass-panel p-6">
          <h3 className="text-sm font-bold text-foreground mb-1">💰 Doanh thu theo gói</h3>
          <p className="text-xs text-gray-400 mb-6">Plus vs Premium</p>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={planData} cx="50%" cy="50%" innerRadius={45} outerRadius={75}
                dataKey="value" paddingAngle={3} strokeWidth={0}
                label={({ name, value }) => `${name}: ${formatVND(value)}`}>
                {planData.map((_, i) => (
                  <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip content={<ChartTooltipContent />} />
            </PieChart>
          </ResponsiveContainer>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="glass-panel p-6">
          <h3 className="text-sm font-bold text-foreground mb-1">💳 Phương thức thanh toán</h3>
          <p className="text-xs text-gray-400 mb-6">Phân bổ theo phương thức</p>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={methodData} layout="vertical" barCategoryGap="20%">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11, fill: "var(--gray-500)" }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 11, fill: "var(--gray-500)" }} axisLine={false} tickLine={false} />
              <Tooltip content={<ChartTooltipContent />} />
              <Bar dataKey="value" name="Giao dịch" radius={[0, 6, 6, 0]}>
                {methodData.map((_, i) => (
                  <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </motion.div>
      </div>

      {/* Payment History Table */}
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}>
        <h3 className="text-lg font-bold text-foreground mb-4">📋 Lịch sử giao dịch</h3>
        <DataTable
          columns={columns}
          data={payments}
          loading={false}
          pageSize={10}
          searchable
          searchValue={(row) => `${row.userName || ""} ${row.userEmail || ""} ${row.userId || ""} ${row.id || ""}`}
        searchPlaceholder="Tìm theo tên, email hoặc mã giao dịch..."
          emptyMessage="Chưa có giao dịch nào"
          emptyIcon="💳"
        />
      </motion.div>
    </div>
  );
}

