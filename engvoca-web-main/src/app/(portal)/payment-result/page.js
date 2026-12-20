"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock3, Loader2, XCircle } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { getPaymentStatus } from "@/lib/paymentClient";
import { useAuth } from "@/lib/AuthContext";

export default function PaymentResultPage() {
  const params = useSearchParams();
  const orderId = params.get("orderId") || params.get("vnp_TxnRef");
  const { refreshUserData } = useAuth();
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);

  async function check() {
    if (!orderId) { setError("Không tìm thấy mã đơn hàng."); setChecking(false); return; }
    setChecking(true); setError("");
    try {
      let latest = null;
      for (let attempt = 0; attempt < 20; attempt += 1) {
        latest = await getPaymentStatus(orderId);
        setStatus(latest);
        if (latest.status !== "pending") break;
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
      if (latest?.status === "completed") refreshUserData();
    } catch (err) { setError(err.message || "Không kiểm tra được giao dịch."); }
    finally { setChecking(false); }
  }

  useEffect(() => { check(); }, [orderId]);
  const completed = status?.status === "completed";
  const failed = status?.status === "failed";

  return <div className="max-w-xl mx-auto py-12 space-y-6 text-center"><div className="glass-panel rounded-3xl p-8"><div className={`mx-auto w-20 h-20 rounded-full flex items-center justify-center ${completed ? "bg-emerald-100 text-emerald-600" : failed || error ? "bg-red-100 text-red-600" : "bg-primary-100 text-primary-600"}`}>{checking ? <Loader2 className="w-10 h-10 animate-spin" /> : completed ? <CheckCircle2 className="w-12 h-12" /> : failed || error ? <XCircle className="w-12 h-12" /> : <Clock3 className="w-12 h-12" />}</div><h1 className="text-2xl font-extrabold text-foreground mt-5">{checking ? "Đang xác nhận thanh toán..." : completed ? "Thanh toán thành công 🎉" : failed ? "Thanh toán không thành công" : "Đang chờ VNPay xác nhận"}</h1><p className="text-sm text-gray-500 mt-3">{error || (completed ? `Gói ${status.plan || status.planId || "VIP"} đã được kích hoạt.` : failed ? "Giao dịch thất bại hoặc đã bị hủy." : "Hệ thống đang chờ IPN từ VNPay.")}</p>{status && <div className="mt-6 rounded-2xl bg-surface p-4 text-left space-y-2 text-sm"><div className="flex justify-between"><span className="text-gray-500">Mã đơn</span><strong>{status.orderId}</strong></div><div className="flex justify-between"><span className="text-gray-500">Số tiền</span><strong>{new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(status.amount || 0)}</strong></div><div className="flex justify-between"><span className="text-gray-500">Trạng thái</span><strong>{status.status}</strong></div></div>}<div className="flex gap-3 mt-6"><Link href="/subscription" className="flex-1 rounded-xl border border-primary-200 px-4 py-3 text-sm font-bold text-primary-600">Gói thành viên</Link>{!checking && !completed && <button onClick={check} className="flex-1 rounded-xl bg-primary-600 px-4 py-3 text-sm font-bold text-white">Kiểm tra lại</button>}</div></div></div>;
}
