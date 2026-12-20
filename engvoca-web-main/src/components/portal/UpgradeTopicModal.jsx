"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Crown, Lock, Sparkles, X, ArrowRight, BookOpen, Bot, RefreshCw } from "lucide-react";

const PLAN_LABELS = {
  plus: "Plus",
  premium: "Premium",
};

const BENEFITS = [
  { icon: BookOpen, tone: "text-blue-400 bg-blue-500/15", text: "Mở khóa toàn bộ chủ đề IELTS, TOEIC & Giao tiếp nâng cao" },
  { icon: Bot, tone: "text-purple-400 bg-purple-500/15", text: "Chat với AI, Tạo truyện & giải thích chi tiết từ điển" },
  { icon: RefreshCw, tone: "text-emerald-400 bg-emerald-500/15", text: "Đồng bộ tức thì tiến độ học giữa Web và App Mobile" },
];

export default function UpgradeTopicModal({
  open,
  onClose,
  onUpgrade,
  title,
  itemName,
  requiredPlan = "plus",
  description,
}) {
  const normalizedPlan = String(requiredPlan || "plus").toLowerCase();
  const planLabel = PLAN_LABELS[normalizedPlan] || "Plus";
  const isPremium = normalizedPlan === "premium";

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-md z-50"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 20 }}
            transition={{ type: "spring", damping: 24, stiffness: 300 }}
            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-md z-50 p-4"
          >
            <div className="relative rounded-3xl bg-white dark:bg-[#131b35] border border-gray-200/80 dark:border-indigo-400/20 shadow-2xl shadow-primary-500/20 overflow-hidden">
              {/* Top Gradient Header with decorative glow */}
              <div
                className={`relative px-6 pt-7 pb-6 text-white overflow-hidden ${
                  isPremium
                    ? "bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500"
                    : "bg-gradient-to-br from-primary-500 via-indigo-600 to-secondary-500"
                }`}
              >
                <div className="absolute -right-10 -top-10 w-36 h-36 rounded-full bg-white/15 blur-2xl pointer-events-none" />
                <div className="absolute -left-8 -bottom-10 w-28 h-28 rounded-full bg-white/10 blur-xl pointer-events-none" />

                <button
                  onClick={onClose}
                  aria-label="Đóng"
                  className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4 text-white" />
                </button>

                <motion.div
                  animate={{ y: [0, -4, 0] }}
                  transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
                  className="relative w-14 h-14 rounded-2xl bg-white/20 border border-white/30 backdrop-blur-md flex items-center justify-center mb-4 shadow-xl"
                >
                  {isPremium ? (
                    <Crown className="w-7 h-7 text-amber-200 drop-shadow" />
                  ) : (
                    <Lock className="w-6 h-6 text-white drop-shadow" />
                  )}
                </motion.div>

                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 border border-white/25 text-[11px] font-extrabold uppercase tracking-wider mb-2.5">
                  <Sparkles className="w-3 h-3 text-amber-200" /> Gói {planLabel}
                </span>
                <h3 className="text-xl font-extrabold leading-snug tracking-tight">
                  {title || `Nâng cấp gói ${planLabel} để mở khóa`}
                </h3>
              </div>

              {/* Body */}
              <div className="p-6 space-y-5">
                <p className="text-sm text-gray-600 dark:text-slate-300 leading-relaxed">
                  {description || (
                    <>
                      {itemName ? (
                        <>
                          <strong className="text-foreground">&ldquo;{itemName}&rdquo;</strong>{" "}
                          yêu cầu gói{" "}
                          <strong className={isPremium ? "text-amber-500" : "text-primary-500"}>
                            {planLabel}
                          </strong>{" "}
                          trở lên để sử dụng.
                        </>
                      ) : (
                        <>
                          Tính năng này yêu cầu gói{" "}
                          <strong className={isPremium ? "text-amber-500" : "text-primary-500"}>
                            {planLabel}
                          </strong>{" "}
                          trở lên để sử dụng.
                        </>
                      )}
                    </>
                  )}
                </p>

                <div className="space-y-2.5">
                  {BENEFITS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.text}
                        className="flex items-center gap-3 rounded-2xl bg-gray-50 dark:bg-slate-900/70 border border-gray-200/70 dark:border-slate-800 px-3.5 py-2.5"
                      >
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${item.tone}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="text-xs font-medium text-gray-700 dark:text-slate-200">{item.text}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-xl text-sm font-semibold text-gray-600 dark:text-slate-300 bg-gray-100 dark:bg-slate-800/80 border border-transparent hover:border-gray-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
                  >
                    Để sau
                  </button>
                  <button
                    type="button"
                    onClick={onUpgrade}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white shadow-lg transition-all hover:scale-[1.02] hover:opacity-95 cursor-pointer ${
                      isPremium
                        ? "bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 shadow-amber-500/30"
                        : "bg-gradient-to-r from-primary-500 via-indigo-500 to-secondary-500 shadow-primary-500/30"
                    }`}
                  >
                    Xem gói nâng cấp
                    <ArrowRight className="w-4 h-4" />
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
