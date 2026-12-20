"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bot, BookOpen, CheckCircle2, Crown, Loader2, Lock, MessageCircle, Sparkles, Wand2 } from "lucide-react";
import { callAi, getAiQuota, AiFeaturePlanError, AiQuotaError } from "@/lib/aiClient";
import { useAuth } from "@/lib/AuthContext";
import UpgradeTopicModal from "@/components/portal/UpgradeTopicModal";

const FEATURES = [
  { id: "examples", label: "Ví dụ", minPlan: "free", icon: BookOpen, prompt: "Viết 3 câu ví dụ tiếng Anh ngắn, kèm dịch tiếng Việt cho từ này." },
  { id: "synonyms", label: "Đồng nghĩa", minPlan: "free", icon: Sparkles, prompt: "Nêu 2 từ đồng nghĩa phổ biến và so sánh bằng tiếng Việt." },
  { id: "usage", label: "Cách dùng", minPlan: "free", icon: Wand2, prompt: "Giải thích cách dùng từ này bằng tiếng Việt, kèm cấu trúc và ví dụ." },
  { id: "evaluate", label: "Đánh giá câu", minPlan: "free", icon: CheckCircle2, prompt: "Đánh giá câu tiếng Anh của người học, giải thích và sửa nếu cần." },
  { id: "story", label: "Tạo truyện", minPlan: "plus", icon: BookOpen, prompt: "Viết một truyện ngắn tiếng Anh dùng các từ người học cung cấp, kèm nghĩa." },
  { id: "chat", label: "AI Chat", minPlan: "plus", icon: MessageCircle, prompt: "Bạn là bạn luyện hội thoại tiếng Anh thân thiện. Trả lời ngắn gọn." },
];

export default function AiPage() {
  const { user, effectivePlan } = useAuth();
  const router = useRouter();
  const [feature, setFeature] = useState("examples");
  const [word, setWord] = useState("");
  const [input, setInput] = useState("");
  const [result, setResult] = useState("");
  const [quota, setQuota] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [upgradeModal, setUpgradeModal] = useState({ open: false, itemName: "", requiredPlan: "plus" });
  const selected = useMemo(() => FEATURES.find((item) => item.id === feature) || FEATURES[0], [feature]);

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

  const isFeatureLocked = (item) => item.minPlan !== "free" && effectivePlan === "free";

  const handleSelectFeature = (item) => {
    if (isFeatureLocked(item)) {
      setUpgradeModal({ open: true, itemName: `Tính năng ${item.label}`, requiredPlan: item.minPlan });
      return;
    }
    setFeature(item.id);
    setResult("");
    setError(null);
  };

  async function run() {
    const cleanWord = word.trim();
    const cleanInput = input.trim();
    if (!cleanWord && !cleanInput) return;

    if (isFeatureLocked(selected)) {
      setUpgradeModal({ open: true, itemName: `Tính năng ${selected.label}`, requiredPlan: selected.minPlan });
      return;
    }

    setLoading(true);
    setError(null);
    setResult("");

    const combinedTarget = cleanWord && cleanInput
      ? `Từ vựng: ${cleanWord}\nNgữ cảnh / yêu cầu thêm: ${cleanInput}`
      : cleanWord || cleanInput;

    const messages = feature === "chat"
      ? [{ role: "system", content: selected.prompt }, { role: "user", content: combinedTarget }]
      : [{ role: "user", content: `${selected.prompt}\n${combinedTarget}\n(Nếu từ vựng có lỗi chính tả nhẹ, hãy tự hiểu từ đúng gần nhất và trả lời thật hữu ích bằng tiếng Việt kèm tiếng Anh.)` }];

    const cacheKey = feature === "chat"
      ? undefined
      : `${feature}:${cleanWord.toLowerCase()}:${cleanInput.toLowerCase()}`;

    try {
      const data = await callAi({
        feature,
        messages,
        cacheKey,
        maxTokens: 600,
      });
      setResult(data.content || "");
      if (data.quota) setQuota(data.quota);
    } catch (err) {
      if (err instanceof AiFeaturePlanError) {
        setUpgradeModal({ open: true, itemName: `Tính năng ${selected.label}`, requiredPlan: err.requiredPlan || "plus" });
      } else {
        setError(err);
      }
    } finally {
      setLoading(false);
    }
  }

  const quotaLabel = (() => {
    if (!quota) return effectivePlan === "free" ? " · 5 lượt AI cơ bản / ngày" : "";
    if (quota.limit < 0) return " · Không giới hạn lượt/ngày";
    const remaining = Math.max(0, quota.remaining ?? (quota.limit - quota.used));
    return ` · Còn ${remaining}/${quota.limit} lượt hôm nay`;
  })();

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="rounded-3xl bg-gradient-to-br from-primary-500 via-primary-600 to-secondary-500 p-8 text-white shadow-xl shadow-primary-500/20 relative overflow-hidden">
        <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-white/10 blur-2xl pointer-events-none" />
        <div className="relative flex items-start gap-4">
          <div className="rounded-2xl bg-white/20 backdrop-blur-md p-3.5 shadow-lg">
            <Bot className="w-8 h-8" />
          </div>
          <div>
            <p className="text-white/75 text-xs font-bold uppercase tracking-wider">ENG VOCA AI</p>
            <h1 className="text-3xl font-extrabold mt-1">Trợ lý học tiếng Anh</h1>
            <p className="text-white/80 mt-2 text-sm">
              Ví dụ, đồng nghĩa, cách dùng, đánh giá câu, tạo truyện và hội thoại trong một nơi.
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {FEATURES.map((item) => {
          const { id, label, icon: Icon } = item;
          const locked = isFeatureLocked(item);
          return (
            <button
              key={id}
              onClick={() => handleSelectFeature(item)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition cursor-pointer ${
                feature === id
                  ? "bg-gradient-to-r from-primary-500 to-indigo-600 text-white shadow-lg shadow-primary-500/25"
                  : locked
                    ? "bg-surface border border-amber-500/30 text-gray-400 hover:border-amber-400 hover:text-amber-500"
                    : "bg-surface border border-border-color text-gray-500 hover:text-primary-500 hover:border-primary-400/50"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
              {locked && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-500">
                  <Lock className="w-2.5 h-2.5" /> Plus
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-[0.9fr_1.1fr] gap-6">
        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <h2 className="text-lg font-bold text-foreground">Nội dung cần AI hỗ trợ</h2>
          <input
            value={word}
            onChange={(e) => setWord(e.target.value)}
            placeholder="Từ vựng (vd: banana, resilient)"
            className="w-full rounded-xl border border-border-color bg-surface px-4 py-3 text-sm outline-none focus:border-primary-400"
          />
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={7}
            placeholder={feature === "chat" ? "Nhập câu hỏi của bạn..." : "Nhập ngữ cảnh, chủ đề hoặc câu tiếng Anh (không bắt buộc)..."}
            className="w-full resize-none rounded-xl border border-border-color bg-surface px-4 py-3 text-sm outline-none focus:border-primary-400"
          />
          <button
            onClick={run}
            disabled={loading || !(input.trim() || word.trim())}
            className="w-full rounded-xl bg-gradient-to-r from-primary-500 to-secondary-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-primary-500/20 hover:opacity-95 disabled:opacity-40 transition cursor-pointer"
          >
            {loading ? <Loader2 className="mx-auto w-5 h-5 animate-spin" /> : "✨ Tạo nội dung"}
          </button>
          <div className="rounded-xl bg-primary-50 dark:bg-primary-900/20 border border-primary-500/15 px-4 py-3 text-xs text-primary-700 dark:text-primary-300 flex items-center justify-between gap-2">
            <span>
              Gói hiện tại: <strong>{effectivePlan === "premium" ? "Premium" : effectivePlan === "plus" ? "Plus" : "Free"}</strong>
              {quotaLabel}
            </span>
            {effectivePlan === "free" && (
              <Link href="/subscription" className="inline-flex items-center gap-1 font-bold text-amber-500 hover:underline flex-shrink-0">
                <Crown className="w-3.5 h-3.5" /> Nâng cấp
              </Link>
            )}
          </div>
        </div>

        <div className="glass-panel rounded-3xl p-6 min-h-[360px]">
          <h2 className="text-lg font-bold text-foreground mb-4">Kết quả</h2>
          {loading ? (
            <div className="h-64 flex flex-col items-center justify-center text-gray-400 gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-primary-500" />
              <span>AI đang suy nghĩ...</span>
            </div>
          ) : error instanceof AiQuotaError ? (
            <div className="h-64 flex flex-col items-center justify-center text-center gap-4 px-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                <Crown className="w-6 h-6" />
              </div>
              <div>
                <p className="font-bold text-foreground">Bạn đã dùng hết lượt AI hôm nay</p>
                <p className="text-sm text-gray-500 mt-1">
                  Đã dùng {error.used}/{error.limit} lượt miễn phí hôm nay. Nâng cấp Plus hoặc Premium để có thêm lượt AI mỗi ngày.
                </p>
              </div>
              <Link href="/subscription" className="rounded-xl bg-gradient-to-r from-primary-500 to-secondary-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-primary-500/25">
                Nâng cấp gói ngay
              </Link>
            </div>
          ) : error ? (
            <div className="rounded-xl bg-red-500/10 border border-red-500/25 p-4 text-sm text-red-500">
              AI chưa thể trả lời ({error.reason || error.message}). Vui lòng thử lại.
            </div>
          ) : result ? (
            <div className="whitespace-pre-wrap text-sm leading-7 text-foreground">{result}</div>
          ) : (
            <div className="h-64 flex items-center justify-center text-sm text-gray-400">
              Kết quả sẽ xuất hiện ở đây.
            </div>
          )}
        </div>
      </div>

      <UpgradeTopicModal
        open={upgradeModal.open}
        onClose={() => setUpgradeModal((prev) => ({ ...prev, open: false }))}
        onUpgrade={() => {
          setUpgradeModal((prev) => ({ ...prev, open: false }));
          router.push("/subscription");
        }}
        itemName={upgradeModal.itemName}
        requiredPlan={upgradeModal.requiredPlan}
        description="Gói Free bao gồm 5 lượt/ngày cho Ví dụ, Đồng nghĩa, Cách dùng và Đánh giá câu. Nâng cấp Plus hoặc Premium để mở khóa Tạo truyện & AI Chat."
      />
    </div>
  );
}
