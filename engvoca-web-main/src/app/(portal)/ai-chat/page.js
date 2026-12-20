"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Crown, Lock, MessageCircle, Send, Sparkles } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { callAi, getAiQuota, AiFeaturePlanError, AiQuotaError } from "@/lib/aiClient";
import UpgradeTopicModal from "@/components/portal/UpgradeTopicModal";

export default function AiChatPage() {
  const { user, effectivePlan } = useAuth();
  const router = useRouter();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [quota, setQuota] = useState(null);
  const [showUpgrade, setShowUpgrade] = useState(false);

  const isLocked = effectivePlan === "free";

  useEffect(() => {
    let active = true;
    if (!user?.uid) return undefined;
    const refreshQuota = () => {
      getAiQuota().then((data) => {
        if (active && data) setQuota(data);
      });
    };
    refreshQuota();
    window.addEventListener("focus", refreshQuota);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshQuota);
    };
  }, [user?.uid, effectivePlan]);

  async function send() {
    if (isLocked) {
      setShowUpgrade(true);
      return;
    }
    const text = input.trim();
    if (!text || loading) return;
    const next = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setLoading(true);
    setError("");
    try {
      const data = await callAi({
        feature: "chat",
        messages: [
          {
            role: "system",
            content:
              "You are a friendly English conversation partner. Reply in English in 2-4 concise sentences and add a Vietnamese correction only when useful.",
          },
          ...next.slice(-8),
        ],
        maxTokens: 500,
        temperature: 0.8,
      });
      setMessages((items) => [...items, { role: "assistant", content: data.content }]);
      if (data.quota) setQuota(data.quota);
    } catch (err) {
      if (err instanceof AiFeaturePlanError) {
        setShowUpgrade(true);
      } else if (err instanceof AiQuotaError) {
        setError(`Bạn đã hết quota AI hôm nay (${err.used}/${err.limit}).`);
      } else {
        setError("AI chưa thể trả lời, hãy thử lại.");
      }
    } finally {
      setLoading(false);
    }
  }

  const quotaText =
    quota && quota.limit >= 0
      ? `Còn ${Math.max(0, quota.remaining ?? (quota.limit - quota.used))}/${quota.limit} lượt hôm nay`
      : effectivePlan === "premium"
        ? "Không giới hạn lượt/ngày"
        : "";

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="rounded-3xl bg-gradient-to-br from-primary-500 via-indigo-500 to-secondary-500 p-8 text-white shadow-xl shadow-primary-500/20 relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-44 h-44 rounded-full bg-white/10 blur-2xl pointer-events-none" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" /> AI ROLEPLAY
            </span>
            <h1 className="text-3xl font-extrabold mt-2">Chat với AI</h1>
            <p className="text-white/80 mt-1.5 text-sm">Luyện hội thoại tiếng Anh 1-1 với trợ lý cá nhân.</p>
          </div>
          <div className="rounded-2xl bg-white/15 backdrop-blur-md px-4 py-2.5 text-xs font-semibold">
            Gói hiện tại: <strong className="uppercase">{effectivePlan}</strong>
            {quotaText ? <span className="block text-white/80 mt-0.5">{quotaText}</span> : null}
          </div>
        </div>
      </div>

      {isLocked ? (
        <div className="glass-panel rounded-3xl p-8 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-primary-500 to-secondary-500 text-white flex items-center justify-center shadow-lg shadow-primary-500/25">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-extrabold text-foreground">Chat với AI dành cho gói Plus &amp; Premium</h2>
          <p className="text-sm text-gray-500 max-w-md mx-auto">
            Tài khoản Free hiện có <strong>5 lượt/ngày</strong> ở mục <em>AI học tập</em> (Ví dụ, Đồng nghĩa, Cách dùng, Đánh giá câu). Nâng cấp Plus hoặc Premium để mở khóa hội thoại Roleplay không giới hạn ngữ cảnh.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/ai"
              className="px-5 py-2.5 rounded-xl bg-surface border border-border-color text-sm font-bold text-foreground hover:border-primary-400 transition"
            >
              Dùng AI học tập (5 lượt/ngày)
            </Link>
            <button
              type="button"
              onClick={() => setShowUpgrade(true)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-primary-500 to-secondary-500 text-white text-sm font-bold shadow-lg shadow-primary-500/25 hover:opacity-95 cursor-pointer"
            >
              <Crown className="w-4 h-4 text-amber-300" /> Mở khóa Chat với AI
            </button>
          </div>
        </div>
      ) : (
        <div className="glass-panel rounded-3xl p-5 min-h-[500px] flex flex-col">
          <div className="flex-1 space-y-3 overflow-y-auto pr-1">
            {messages.length === 0 && (
              <div className="h-full min-h-[340px] flex flex-col items-center justify-center text-gray-400 text-sm gap-2">
                <MessageCircle className="w-8 h-8 text-primary-400/70" />
                <span>Hãy bắt đầu bằng một câu tiếng Anh...</span>
              </div>
            )}
            {messages.map((message, index) => (
              <div key={index} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap ${
                    message.role === "user"
                      ? "bg-gradient-to-r from-primary-500 to-indigo-600 text-white shadow-md shadow-primary-500/20"
                      : "bg-surface text-foreground border border-border-color"
                  }`}
                >
                  {message.content}
                </div>
              </div>
            ))}
            {loading && <div className="text-sm text-gray-400">AI đang gõ...</div>}
          </div>
          {error && <p className="text-sm text-red-500 py-2">{error}</p>}
          <div className="flex gap-2 mt-4">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder="Nhập tin nhắn tiếng Anh..."
              className="flex-1 rounded-xl border border-border-color bg-surface px-4 py-3 text-sm outline-none focus:border-primary-400"
            />
            <button
              onClick={send}
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-primary-500 to-secondary-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-primary-500/20 disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-4 h-4" /> Gửi
            </button>
          </div>
        </div>
      )}

      <UpgradeTopicModal
        open={showUpgrade}
        onClose={() => setShowUpgrade(false)}
        onUpgrade={() => {
          setShowUpgrade(false);
          router.push("/subscription");
        }}
        itemName="Chat với AI (AI Roleplay)"
        requiredPlan="plus"
        description="Tính năng hội thoại Roleplay 1-1 với AI yêu cầu gói Plus trở lên. Tài khoản Free vẫn được tặng 5 lượt AI cơ bản mỗi ngày ở mục AI học tập."
      />
    </div>
  );
}
