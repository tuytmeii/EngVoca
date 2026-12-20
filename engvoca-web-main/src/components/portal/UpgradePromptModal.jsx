"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Crown, Sparkles, X, Clock, ArrowRight, BookOpen, Bot, Zap } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";

function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

const STATIC_PERKS = [
  { icon: BookOpen, badge: "bg-blue-500/15 text-blue-400", text: "Mở khóa toàn bộ chủ đề IELTS, TOEIC, Giao tiếp & Chuyên ngành" },
  { icon: Zap, badge: "bg-emerald-500/15 text-emerald-400", text: "Đồng bộ học tập mượt mà giữa Web và App Mobile" },
];

export default function UpgradePromptModal() {
  const { user, userData, effectivePlan, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [dismissedSession, setDismissedSession] = useState(false);
  const [ready, setReady] = useState(false);
  const [planLimits, setPlanLimits] = useState({ free: 5, plus: 200, premium: -1 });

  const shouldEvaluate =
    !loading &&
    !!user?.uid &&
    !!userData &&
    effectivePlan === "free" &&
    !pathname?.startsWith("/subscription") &&
    !pathname?.startsWith("/payment-result");

  useEffect(() => {
    if (!shouldEvaluate) return undefined;
    let active = true;
    fetch("/api/plans", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data?.plans) ? data.plans : [];
        const next = { free: 5, plus: 200, premium: -1 };
        for (const p of list) {
          const q = p.aiCallsPerDay ?? p.maxAiCallsPerDay ?? p.limitations?.maxAiCallsPerDay;
          if (Number.isFinite(Number(q))) next[p.id] = Number(q);
        }
        setPlanLimits(next);
      })
      .catch(() => {});
    const sessionKey = `vip_upgrade_prompt_seen_${user.uid}`;
    const snoozeKey = `vip_upgrade_snooze_date_${user.uid}`;
    const snoozedDate = localStorage.getItem(snoozeKey);
    const seenThisSession = sessionStorage.getItem(sessionKey);
    if (snoozedDate === todayKey() || seenThisSession === "1") {
      return () => { active = false; };
    }
    const timer = setTimeout(() => setReady(true), 600);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [shouldEvaluate, user?.uid]);

  if (!user?.uid) return null;

  const open = shouldEvaluate && ready && !dismissedSession;
  const sessionKey = `vip_upgrade_prompt_seen_${user.uid}`;
  const snoozeKey = `vip_upgrade_snooze_date_${user.uid}`;

  // Nút X: chỉ đóng phiên hiện tại, lần đăng nhập/mở lại tiếp theo vẫn hiện
  const handleCloseThisSession = () => {
    sessionStorage.setItem(sessionKey, "1");
    setDismissedSession(true);
  };

  // Nút "Nhắc lại sau": nhắc mỗi ngày 1 lần theo từng tài khoản
  const handleSnoozeToday = () => {
    localStorage.setItem(snoozeKey, todayKey());
    sessionStorage.setItem(sessionKey, "1");
    setDismissedSession(true);
  };

  const handleUpgrade = () => {
    sessionStorage.setItem(sessionKey, "1");
    setDismissedSession(true);
    router.push("/subscription");
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-md z-50"
            onClick={handleCloseThisSession}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 20 }}
            transition={{ type: "spring", damping: 24, stiffness: 280 }}
            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md z-50 p-4"
          >
            <div className="relative rounded-3xl bg-white dark:bg-[#131b35] border border-gray-200/80 dark:border-indigo-400/20 shadow-2xl shadow-primary-500/25 overflow-hidden">
              <div className="relative px-6 pt-7 pb-6 text-white bg-gradient-to-br from-primary-500 via-indigo-600 to-secondary-500 overflow-hidden">
                <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/15 blur-2xl pointer-events-none" />
                <div className="absolute left-1/3 -bottom-10 w-32 h-32 rounded-full bg-fuchsia-400/20 blur-2xl pointer-events-none" />

                <button
                  type="button"
                  onClick={handleCloseThisSession}
                  aria-label="Đóng"
                  className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4 text-white" />
                </button>

                <motion.div
                  animate={{ y: [0, -4, 0], rotate: [0, -3, 3, 0] }}
                  transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                  className="w-14 h-14 rounded-2xl bg-white/20 border border-white/30 backdrop-blur-md flex items-center justify-center mb-4 shadow-xl"
                >
                  <Crown className="w-7 h-7 text-amber-300 drop-shadow" />
                </motion.div>

                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 border border-white/25 text-[11px] font-extrabold uppercase tracking-wider mb-2.5">
                  <Sparkles className="w-3 h-3 text-amber-200" /> EngVoca Plus &amp; Premium
                </span>
                <h3 className="text-xl font-extrabold leading-snug tracking-tight">
                  Mở khóa toàn bộ lộ trình học tiếng Anh
                </h3>
                <p className="text-white/85 text-xs mt-1.5 leading-relaxed">
                  Tài khoản của bạn đang ở gói Free ({planLimits.free} lượt AI cơ bản/ngày). Nâng cấp để học không giới hạn!
                </p>
              </div>

              <div className="p-6 space-y-4">
                <div className="space-y-2.5">
                  {[
                    STATIC_PERKS[0],
                    {
                      icon: Bot,
                      badge: "bg-purple-500/15 text-purple-400",
                      text: `AI học tập mạnh mẽ: Plus ${planLimits.plus === -1 ? "không giới hạn" : `${planLimits.plus} lượt/ngày`}, Premium ${planLimits.premium === -1 ? "không giới hạn" : `${planLimits.premium} lượt/ngày`}`,
                    },
                    STATIC_PERKS[1],
                  ].map((perk) => {
                    const Icon = perk.icon;
                    return (
                      <div
                        key={perk.text}
                        className="flex items-center gap-3 rounded-2xl bg-gray-50 dark:bg-slate-900/70 border border-gray-200/70 dark:border-slate-800 px-3.5 py-2.5"
                      >
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${perk.badge}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-medium text-gray-700 dark:text-slate-200 leading-snug">{perk.text}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 space-y-2.5">
                  <button
                    type="button"
                    onClick={handleUpgrade}
                    className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-primary-500 via-indigo-500 to-secondary-500 text-white font-bold text-sm shadow-lg shadow-primary-500/30 hover:scale-[1.01] hover:opacity-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    Xem gói nâng cấp
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleSnoozeToday}
                    className="w-full py-2.5 px-4 rounded-xl bg-gray-100 dark:bg-slate-800/80 border border-transparent hover:border-gray-300 dark:hover:border-slate-700 text-gray-600 dark:text-slate-300 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Nhắc lại sau (hôm nay không hiện nữa)
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
