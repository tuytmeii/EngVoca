"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/lib/AuthContext";
import {
  getDeletedItems,
  restoreWord, permanentDeleteWord,
  restoreTopic, permanentDeleteTopic,
  restoreAnnouncement, permanentDeleteAnnouncement,
} from "@/lib/adminService";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { motion } from "framer-motion";
import {
  Trash2, RotateCcw, AlertTriangle, Loader2,
  BookOpen, FolderTree, Megaphone, Search,
} from "lucide-react";

const TABS = [
  { key: "words", label: "Từ vựng", icon: BookOpen, color: "blue" },
  { key: "topics", label: "Chủ đề", icon: FolderTree, color: "purple" },
  { key: "announcements", label: "Thông báo", icon: Megaphone, color: "orange" },
];

export default function TrashPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("words");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ words: [], topics: [], announcements: [] });
  const [searchQuery, setSearchQuery] = useState("");

  // Confirm dialog
  const [confirmAction, setConfirmAction] = useState(null); // { type: "restore"|"delete", item, collection }
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const items = await getDeletedItems();
      setData(items);
    } catch (err) {
      console.error("Failed to load trash:", err);
    }
    setLoading(false);
  }

  async function handleAction() {
    if (!confirmAction) return;
    setActionLoading(true);
    const { type, item, collection } = confirmAction;

    try {
      if (type === "restore") {
        if (collection === "words") await restoreWord(user.uid, item.id);
        else if (collection === "topics") await restoreTopic(user.uid, item.id);
        else if (collection === "announcements") await restoreAnnouncement(user.uid, item.id);
      } else if (type === "delete") {
        if (collection === "words") await permanentDeleteWord(user.uid, item.id);
        else if (collection === "topics") await permanentDeleteTopic(user.uid, item.id);
        else if (collection === "announcements") await permanentDeleteAnnouncement(user.uid, item.id);
      }
      setConfirmAction(null);
      await loadData();
    } catch (err) {
      console.error("Action failed:", err);
      alert("Lỗi: " + err.message);
    }
    setActionLoading(false);
  }

  function getItemName(item, collection) {
    if (collection === "words") return item.word || "N/A";
    if (collection === "topics") return item.name || "N/A";
    if (collection === "announcements") return item.title || "N/A";
    return "N/A";
  }

  function getItemDetail(item, collection) {
    if (collection === "words") return item.meaning || "";
    if (collection === "topics") return item.description || "";
    if (collection === "announcements") return item.message?.substring(0, 80) || "";
    return "";
  }

  function formatDate(dateStr) {
    if (!dateStr) return "—";
    try {
      return new Date(dateStr).toLocaleString("vi-VN", {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit",
      });
    } catch { return dateStr; }
  }

  const currentItems = data[activeTab] || [];
  const filteredItems = searchQuery
    ? currentItems.filter(item => {
        const name = getItemName(item, activeTab).toLowerCase();
        const detail = getItemDetail(item, activeTab).toLowerCase();
        return name.includes(searchQuery.toLowerCase()) || detail.includes(searchQuery.toLowerCase());
      })
    : currentItems;

  const totalCount = data.words.length + data.topics.length + data.announcements.length;

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <Loader2 className="w-8 h-8 text-primary-500 animate-spin mx-auto mb-3" />
          <p className="text-sm text-gray-500">Đang tải thùng rác...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight">🗑️ Thùng rác</h1>
            <p className="text-sm text-gray-500 mt-1">
              {totalCount} mục đã xóa • Khôi phục hoặc xóa vĩnh viễn
            </p>
          </div>
          <button
            onClick={loadData}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-600 bg-gray-50 border border-gray-200 rounded-xl hover:bg-gray-100 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Làm mới
          </button>
        </div>
      </motion.div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border-color pb-0">
        {TABS.map((tab) => {
          const count = data[tab.key]?.length || 0;
          const isActive = activeTab === tab.key;
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              onClick={() => { setActiveTab(tab.key); setSearchQuery(""); }}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-all cursor-pointer ${
                isActive
                  ? `border-${tab.color}-500 text-${tab.color}-600`
                  : "border-transparent text-gray-400 hover:text-gray-600"
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
              {count > 0 && (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                  isActive ? `bg-${tab.color}-100 text-${tab.color}-600` : "bg-gray-100 text-gray-500"
                }`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Search */}
      {currentItems.length > 0 && (
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Tìm trong thùng rác..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 bg-surface border border-border-color rounded-xl text-sm outline-none focus:border-primary-400 transition-colors"
          />
        </div>
      )}

      {/* Items List */}
      {filteredItems.length === 0 ? (
        <div className="text-center py-16">
          <Trash2 className="w-12 h-12 text-gray-200 mx-auto mb-3" />
          <p className="text-sm text-gray-400">
            {currentItems.length === 0
              ? `Không có ${TABS.find(t => t.key === activeTab)?.label.toLowerCase()} nào trong thùng rác`
              : "Không tìm thấy kết quả"
            }
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredItems.map((item, i) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.02 }}
              className="glass-panel p-4 hover-lift"
            >
              <div className="flex items-center gap-4">
                {/* Icon */}
                <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center flex-shrink-0">
                  <Trash2 className="w-5 h-5 text-red-300" />
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground line-through opacity-70">
                    {getItemName(item, activeTab)}
                  </p>
                  <p className="text-xs text-gray-400 truncate mt-0.5">
                    {getItemDetail(item, activeTab)}
                  </p>
                  <div className="flex items-center gap-3 mt-1.5">
                    <span className="text-[10px] text-gray-400">
                      🗓️ {formatDate(item.deletedAt)}
                    </span>
                    {item.deletedBy && (
                      <span className="text-[10px] text-gray-400">
                        👤 {item.deletedBy.substring(0, 8)}...
                      </span>
                    )}
                    {activeTab === "words" && item.topic_id && (
                      <span className="text-[10px] px-1.5 py-0.5 bg-blue-50 text-blue-500 rounded font-medium">
                        {item.topic_id.substring(0, 12)}...
                      </span>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    onClick={() => setConfirmAction({ type: "restore", item, collection: activeTab })}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-600 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Khôi phục
                  </button>
                  <button
                    onClick={() => setConfirmAction({ type: "delete", item, collection: activeTab })}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-500 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Xóa vĩnh viễn
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={!!confirmAction}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleAction}
        title={confirmAction?.type === "restore" ? "Khôi phục" : "Xóa vĩnh viễn"}
        message={
          confirmAction?.type === "restore"
            ? `Bạn có chắc muốn khôi phục "${getItemName(confirmAction?.item, confirmAction?.collection)}"?`
            : `⚠️ Bạn có chắc muốn XÓA VĨNH VIỄN "${getItemName(confirmAction?.item, confirmAction?.collection)}"? Hành động này KHÔNG THỂ hoàn tác!`
        }
        confirmText={confirmAction?.type === "restore" ? "Khôi phục" : "Xóa vĩnh viễn"}
        destructive={confirmAction?.type === "delete"}
        loading={actionLoading}
      />
    </div>
  );
}
