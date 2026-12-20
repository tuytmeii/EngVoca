"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/lib/AuthContext";
import {
  getContentVersion, commitVersionBump, getAdminUsers,
  getDashboardStats, getAuditLogs, changeUserRole, getPendingRelease, getDraftItems, getUserDetail
} from "@/lib/adminService";
import { hasPermission, ROLE_LABELS, ROLE_COLORS, ROLES } from "@/lib/permissions";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { motion } from "framer-motion";
import {
  Settings, Zap, Database, Shield, Users, BookOpen, FolderTree,
  RefreshCw, Loader2, Clock, ArrowUpCircle, CheckCircle2, Crown, Eye, ChevronDown,
} from "lucide-react";

export default function SettingsPage() {
  const { user, userRole } = useAuth();
  const isSuperAdmin = userRole === ROLES.SUPERADMIN;
  const [contentVersion, setContentVersion] = useState(null);
  const [adminUsers, setAdminUsers] = useState([]);
  const [stats, setStats] = useState(null);
  const [changelogs, setChangelogs] = useState([]);
  const [changelogAdmins, setChangelogAdmins] = useState({});
  const [loading, setLoading] = useState(true);
  const [bumpConfirm, setBumpConfirm] = useState(null);
  const [bumpLoading, setBumpLoading] = useState(false);
  const [bumpSuccess, setBumpSuccess] = useState(false);

  const [pendingRelease, setPendingRelease] = useState(null);
  const [draftDetail, setDraftDetail] = useState(null); // { draftTopics, draftWords }
  const [draftLoading, setDraftLoading] = useState(false);
  const [showDraftDetail, setShowDraftDetail] = useState(false);

  async function loadSettings() {
    setLoading(true);
    try {
      const [cv, admins, st, logs, pending] = await Promise.all([
        getContentVersion(),
        getAdminUsers(),
        getDashboardStats(),
        getAuditLogs({ actionFilter: "PUBLISH_RELEASE", maxCount: 10 }),
        getPendingRelease()
      ]);
      setContentVersion(cv);
      setAdminUsers(admins);
      setStats(st);
      setChangelogs(logs);
      setPendingRelease(pending);

      // Resolve admin names for changelog
      const uids = [...new Set(logs.map(l => l.adminUid).filter(Boolean))];
      const names = { ...changelogAdmins };
      for (const uid of uids) {
        if (!names[uid]) {
          try { const u = await getUserDetail(uid); names[uid] = u?.displayName || uid.substring(0, 8); } catch {}
        }
      }
      setChangelogAdmins(names);
    } catch (err) {
      console.error("Failed to load settings:", err);
    }
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadSettings();
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleBump() {
    if (!bumpConfirm) return;
    setBumpLoading(true);
    try {
      await commitVersionBump(user.uid);
      await loadSettings(); // Reload to get new cv and changelogs
      setBumpSuccess(true);
      setTimeout(() => setBumpSuccess(false), 3000);
    } catch (err) {
      console.error("Failed to publish version:", err);
      alert("Lỗi: " + err.message);
    }
    setBumpLoading(false);
    setBumpConfirm(null);
  }

  async function handleLoadDraftDetail() {
    if (showDraftDetail) {
      setShowDraftDetail(false);
      return;
    }
    setDraftLoading(true);
    try {
      const detail = await getDraftItems();
      setDraftDetail(detail);
      setShowDraftDetail(true);
    } catch (err) {
      console.error("Failed to load draft detail:", err);
    }
    setDraftLoading(false);
  }

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <Loader2 className="w-8 h-8 text-primary-500 animate-spin mx-auto mb-3" />
          <p className="text-sm text-gray-500">Đang tải cài đặt...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-2xl font-bold text-foreground tracking-tight">Cài đặt hệ thống</h1>
        <p className="text-sm text-gray-500 mt-1">Quản lý content version, thông tin hệ thống và admin</p>
      </motion.div>

      {/* Section 1: Pending Release & Content Version */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="glass-panel p-6">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-teal-500/20">
              <Zap className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">Pending Release & Content Version</h2>
              <p className="text-xs text-gray-500">Quản lý và xuất bản các thay đổi nội dung (Draft ➔ Publish)</p>
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm font-semibold">
            <div className="text-blue-600">Words Ver: <span className="text-lg font-mono">{contentVersion?.wordsVersion ?? 0}</span></div>
            <div className="text-purple-600">Topics Ver: <span className="text-lg font-mono">{contentVersion?.topicsVersion ?? 0}</span></div>
            <div className="text-amber-600">Plans Ver: <span className="text-lg font-mono">{contentVersion?.plansVersion ?? 0}</span></div>
          </div>
        </div>

        {bumpSuccess && (
          <div className="flex items-center gap-2 px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl mb-4 animate-slide-in-up">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            <span className="text-sm font-medium text-emerald-700">Đã xuất bản thành công tới người dùng!</span>
          </div>
        )}

        <div className="mt-4 border border-gray-100 rounded-2xl overflow-hidden">
          <div className="bg-surface px-4 py-3 border-b border-border-color flex items-center justify-between">
            <span className="text-sm font-bold text-foreground flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-gray-400" />
              Dữ liệu đang chờ xuất bản
            </span>
            {pendingRelease && ((pendingRelease.pendingTopicsCount || 0) > 0 || (pendingRelease.pendingWordsCount || 0) > 0 || (pendingRelease.pendingPlansCount || 0) > 0) ? (
              <span className="px-2.5 py-0.5 bg-amber-100 text-amber-700 text-xs font-bold rounded-full">Có thay đổi mới</span>
            ) : (
              <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-full">Đã đồng bộ</span>
            )}
          </div>
          
          <div className="p-5 bg-surface-elevated">
            {(!pendingRelease || ((pendingRelease.pendingTopicsCount || 0) === 0 && (pendingRelease.pendingWordsCount || 0) === 0 && (pendingRelease.pendingPlansCount || 0) === 0)) ? (
              <div className="flex flex-col items-center justify-center py-6 text-gray-400">
                <CheckCircle2 className="w-10 h-10 mb-2 text-gray-200" />
                <p className="text-sm font-medium">Hệ thống đang đồng bộ.</p>
                <p className="text-xs">Không có thay đổi nào đang chờ xuất bản.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <button
                    onClick={handleLoadDraftDetail}
                    className="p-3 bg-purple-50 rounded-xl border border-purple-100 text-left hover:bg-purple-100/70 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-purple-600 uppercase">Chủ đề thay đổi</span>
                      <Eye className="w-3.5 h-3.5 text-purple-300 group-hover:text-purple-500 transition-colors" />
                    </div>
                    <p className="text-2xl font-bold text-purple-700 mt-1">{pendingRelease.pendingTopicsCount || 0}</p>
                  </button>
                  <button
                    onClick={handleLoadDraftDetail}
                    className="p-3 bg-blue-50 rounded-xl border border-blue-100 text-left hover:bg-blue-100/70 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-blue-600 uppercase">Từ vựng thay đổi</span>
                      <Eye className="w-3.5 h-3.5 text-blue-300 group-hover:text-blue-500 transition-colors" />
                    </div>
                    <p className="text-2xl font-bold text-blue-700 mt-1">{pendingRelease.pendingWordsCount || 0}</p>
                  </button>
                  <button
                    onClick={handleLoadDraftDetail}
                    className="p-3 bg-amber-50 rounded-xl border border-amber-100 text-left hover:bg-amber-100/70 transition-colors cursor-pointer group"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-600 uppercase">Gói VIP thay đổi</span>
                      <Eye className="w-3.5 h-3.5 text-amber-300 group-hover:text-amber-500 transition-colors" />
                    </div>
                    <p className="text-2xl font-bold text-amber-700 mt-1">{pendingRelease.pendingPlansCount || 0}</p>
                  </button>
                </div>

                {/* Draft Detail Panel */}
                {draftLoading && (
                  <div className="flex items-center justify-center py-6 border border-gray-100 rounded-xl bg-gray-50/50">
                    <Loader2 className="w-5 h-5 text-gray-400 animate-spin" />
                    <span className="text-sm font-medium text-gray-500 ml-3">Đang tải chi tiết dữ liệu...</span>
                  </div>
                )}
                
                {showDraftDetail && draftDetail && !draftLoading && (
                  <div className="mt-4 border border-gray-100 rounded-xl bg-gray-50/30 overflow-hidden shadow-sm">
                    <button
                      onClick={() => setShowDraftDetail(false)}
                      className="w-full px-5 py-3.5 flex items-center justify-between bg-surface-elevated hover:bg-surface border-b border-border-color transition-colors cursor-pointer"
                    >
                      <span className="text-sm font-bold text-foreground flex items-center gap-2">
                        <FolderTree className="w-4 h-4 text-gray-400" />
                        Chi tiết dữ liệu chờ xuất bản
                      </span>
                      <span className="text-xs font-semibold text-gray-400 bg-gray-100 px-2.5 py-1 rounded-md">Bấm để ẩn ▲</span>
                    </button>
                    
                    <div className="p-5 max-h-[400px] overflow-y-auto space-y-6">
                      {draftDetail.draftPlans?.length > 0 && (
                        <div>
                          <div className="flex items-center gap-2 mb-3">
                            <span className="w-1.5 h-4 bg-amber-500 rounded-full"></span>
                            <h3 className="text-sm font-bold text-foreground">
                              Gói thành viên đã cập nhật <span className="text-xs font-semibold text-amber-600 bg-amber-100 px-2 py-0.5 rounded-full ml-1">{draftDetail.draftPlans.length}</span>
                            </h3>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            {draftDetail.draftPlans.map((p) => (
                              <div key={p.id} className="px-3.5 py-2.5 bg-surface-elevated border border-amber-200 dark:border-amber-800 rounded-xl shadow-sm">
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-sm font-bold text-foreground">{p.name || p.id}</span>
                                  <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded uppercase">
                                    {Number(p.aiCallsPerDay) === -1 ? "AI Không GH" : `${p.aiCallsPerDay} AI/ngày`}
                                  </span>
                                </div>
                                <span className="text-[11px] text-gray-500 block">
                                  {Number(p.price) === 0 ? "Miễn phí" : `${Number(p.price).toLocaleString("vi-VN")}đ / tháng`}
                                  {p.priceYearly ? ` · ${Number(p.priceYearly).toLocaleString("vi-VN")}đ / 12T` : ""}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {draftDetail.draftTopics.length > 0 && (
                        <div>
                          <div className="flex items-center gap-2 mb-3">
                            <span className="w-1.5 h-4 bg-purple-500 rounded-full"></span>
                            <h3 className="text-sm font-bold text-foreground">
                              Chủ đề mới cập nhật <span className="text-xs font-semibold text-purple-600 bg-purple-100 px-2 py-0.5 rounded-full ml-1">{draftDetail.draftTopics.length}</span>
                            </h3>
                          </div>
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
                            {draftDetail.draftTopics.map(t => (
                              <div key={t.id} className="flex flex-col px-3.5 py-2.5 bg-surface-elevated border border-purple-200 dark:border-purple-800 rounded-xl shadow-sm hover:border-purple-300 transition-colors">
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-sm font-bold text-foreground truncate" title={t.name}>{t.name}</span>
                                  {t.parent_id && <span className="text-[9px] font-bold tracking-wider text-purple-500 bg-purple-50 px-1.5 py-0.5 rounded uppercase">Sub</span>}
                                </div>
                                <span className="text-[11px] text-gray-400 truncate">{t.description || "Không có mô tả"}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      
                      {draftDetail.draftTopics.length > 0 && draftDetail.draftWords.length > 0 && (
                        <hr className="border-gray-100" />
                      )}

                      {draftDetail.draftWords.length > 0 && (
                        <div>
                          <div className="flex items-center gap-2 mb-3">
                            <span className="w-1.5 h-4 bg-blue-500 rounded-full"></span>
                            <h3 className="text-sm font-bold text-foreground">
                              Từ vựng mới cập nhật <span className="text-xs font-semibold text-blue-600 bg-blue-100 px-2 py-0.5 rounded-full ml-1">{draftDetail.draftWords.length}{draftDetail.draftWords.length >= 200 ? '+' : ''}</span>
                            </h3>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                            {draftDetail.draftWords.map(w => (
                              <div key={w.id} className="px-3 py-2 bg-surface-elevated border border-blue-200 dark:border-blue-800 rounded-lg shadow-sm hover:border-blue-300 transition-colors flex flex-col justify-center">
                                <span className="text-sm font-bold text-foreground truncate" title={w.word}>{w.word}</span>
                                <span className="text-[11px] text-gray-500 truncate" title={w.meaning}>{w.meaning}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {pendingRelease.changesSummary && pendingRelease.changesSummary.length > 0 && (
                  <div className="mt-6 pt-6 border-t border-gray-100">
                    <p className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-gray-400" />
                      Lịch sử thao tác (Release Notes)
                    </p>
                    <div className="relative border-l-2 border-gray-100 ml-2 pl-4 py-1 max-h-60 overflow-y-auto space-y-4">
                      {[...pendingRelease.changesSummary].reverse().map((log, idx) => {
                        // Phân tích chuỗi log "[HH:MM:SS] Nội dung"
                        const match = log.match(/^\[(.*?)\]\s*(.*)$/);
                        const time = match ? match[1] : "";
                        const content = match ? match[2] : log;
                        
                        return (
                          <div key={idx} className="relative">
                            <div className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full bg-surface-elevated border-2 border-teal-500 shadow-[0_0_0_2px_var(--surface-elevated)]"></div>
                            <div className="flex items-start gap-3">
                              {time && <span className="text-[11px] font-mono font-semibold text-gray-400 mt-0.5 min-w-[60px]">{time}</span>}
                              <p className="text-sm font-medium text-gray-700">{content}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-4 flex justify-end">
                  <button
                    onClick={() => setBumpConfirm("all")}
                    className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-teal-500 to-cyan-500 text-white text-sm font-bold rounded-xl hover:shadow-lg hover:shadow-teal-500/25 transition-all cursor-pointer"
                  >
                    <ArrowUpCircle className="w-5 h-5" />
                    PUBLISH & BUMP VERSION
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </motion.div>

      {/* Section 2: System Info */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="glass-panel p-6">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-500 flex items-center justify-center">
              <Database className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">Thông tin hệ thống</h2>
              <p className="text-xs text-gray-400">Tổng quan dữ liệu trong Firestore</p>
            </div>
          </div>
          <button onClick={loadSettings} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-500 bg-gray-50 border border-gray-200 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer">
            <RefreshCw className="w-3.5 h-3.5" />
            Làm mới
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-surface-elevated border border-border-color shadow-sm hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-xl bg-blue-50/80 flex items-center justify-center border border-blue-100/50">
              <Users className="w-5 h-5 text-blue-500" />
            </div>
            <div>
              <p className="text-xl font-bold text-foreground font-mono">{(stats?.totalUsers ?? 0).toLocaleString()}</p>
              <p className="text-xs font-medium text-gray-400">Người dùng</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-surface-elevated border border-border-color shadow-sm hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-xl bg-emerald-50/80 flex items-center justify-center border border-emerald-100/50">
              <BookOpen className="w-5 h-5 text-emerald-500" />
            </div>
            <div>
              <p className="text-xl font-bold text-foreground font-mono">{(stats?.totalWords ?? 0).toLocaleString()}</p>
              <p className="text-xs font-medium text-gray-400">Từ vựng</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-surface-elevated border border-border-color shadow-sm hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-xl bg-purple-50/80 flex items-center justify-center border border-purple-100/50">
              <FolderTree className="w-5 h-5 text-purple-500" />
            </div>
            <div>
              <p className="text-xl font-bold text-foreground font-mono">{(stats?.totalTopics ?? 0).toLocaleString()}</p>
              <p className="text-xs font-medium text-gray-400">Chủ đề</p>
            </div>
          </div>
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-surface-elevated border border-border-color shadow-sm hover:shadow-md transition-shadow">
            <div className="w-10 h-10 rounded-xl bg-orange-50/80 flex items-center justify-center border border-orange-100/50">
              <Zap className="w-5 h-5 text-orange-500" />
            </div>
            <div>
              <p className="text-xl font-bold text-foreground font-mono">{(stats?.activeToday ?? 0).toLocaleString()}</p>
              <p className="text-xs font-medium text-gray-400">Active hôm nay</p>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Section 3: Admin Role Management (superadmin only) */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="glass-panel p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-500 to-pink-500 flex items-center justify-center">
            <Shield className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">Quản lý Admin</h2>
            <p className="text-xs text-gray-400">{adminUsers.length} tài khoản có quyền quản trị</p>
          </div>
        </div>

        {adminUsers.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-6">Không tìm thấy admin nào</p>
        ) : (
          <div className="space-y-3">
            {adminUsers.map((admin) => {
              const rc = ROLE_COLORS[admin.role] || ROLE_COLORS.user;
              const isMe = admin.id === user?.uid;
              return (
                <div key={admin.id} className="flex items-center gap-4 p-3.5 rounded-2xl bg-surface-elevated border border-border-color shadow-[0_2px_10px_-4px_rgba(0,0,0,0.05)] hover:border-gray-300 dark:hover:border-slate-600 transition-colors">
                  <div className="w-11 h-11 rounded-full bg-gradient-to-br from-red-400 to-pink-500 flex items-center justify-center text-white font-bold flex-shrink-0 shadow-inner">
                    {(admin.displayName || "A").substring(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-foreground">
                      {admin.displayName}
                      {isMe && <span className="text-xs font-semibold text-gray-400 ml-2 bg-gray-100 px-2 py-0.5 rounded-full">(bạn)</span>}
                    </p>
                    <p className="text-[11px] font-medium text-gray-400">{admin.email}</p>
                  </div>
                  {isSuperAdmin && !isMe ? (
                    <select
                      value={admin.role}
                      onChange={async (e) => {
                        const newRole = e.target.value;
                        if (confirm(`Đổi role của ${admin.displayName} thành ${ROLE_LABELS[newRole]}?`)) {
                          try {
                            await changeUserRole(user.uid, admin.id, newRole);
                            await loadSettings();
                          } catch (err) {
                            alert("Lỗi: " + err.message);
                          }
                        }
                      }}
                      className="px-3 py-2 bg-gray-50 border border-gray-200 hover:border-gray-300 rounded-xl text-xs font-bold text-gray-600 cursor-pointer outline-none transition-colors"
                    >
                      <option value="superadmin">👑 Super Admin</option>
                      <option value="admin">🛡️ Admin</option>
                      <option value="editor">✏️ Editor</option>
                      <option value="user">👤 User (revoke)</option>
                    </select>
                  ) : (
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider ${rc.bg} ${rc.text} border ${rc.border}`}>
                      <div className={`w-1.5 h-1.5 rounded-full ${rc.dot}`} />
                      {ROLE_LABELS[admin.role] || admin.role}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <p className="text-xs text-gray-400 mt-4 pt-3 border-t border-border-color">
          {isSuperAdmin
            ? "👑 Bạn là Super Admin — có thể thay đổi role của bất kỳ admin nào khác."
            : "🔒 Chỉ Super Admin mới có thể thay đổi role. Liên hệ Super Admin nếu cần."}
        </p>
      </motion.div>

      {/* Section 4: Changelog */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="glass-panel p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-gray-500 to-slate-500 flex items-center justify-center">
            <Clock className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="text-base font-bold text-foreground">Lịch sử Cập nhật (Changelog)</h2>
            <p className="text-xs text-gray-400">10 lần Bump Version gần nhất</p>
          </div>
        </div>

        {changelogs.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-6">Chưa có lịch sử bump version</p>
        ) : (
          <div className="relative border-l-2 border-gray-100 ml-5 pl-8 space-y-8 mt-2">
            {changelogs.map((log) => {
              const adminName = changelogAdmins[log.adminUid] || log.adminUid?.substring(0, 8) || "System";
              const d = log.details || {};
              const topicsCount = d.topicsCount || d.pendingTopicsCount || 0;
              const wordsCount = d.wordsCount || d.pendingWordsCount || 0;
              const plansCount = d.plansCount || d.pendingPlansCount || 0;
              const summaryNotes = d.summary || d.changesSummary || [];
              return (
                <div key={log.id} className="relative">
                  <div className="absolute -left-[43px] top-0 w-9 h-9 rounded-full bg-gradient-to-br from-teal-400 to-cyan-500 flex items-center justify-center text-white text-[11px] font-bold shadow-[0_0_0_4px_white]">
                    {adminName[0]?.toUpperCase()}
                  </div>
                  <div className="bg-gray-50/50 border border-gray-100 rounded-2xl p-4 transition-shadow hover:shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <p className="text-sm font-bold text-foreground">Xuất bản dữ liệu</p>
                          <span className="text-[10px] font-mono font-bold text-teal-600 bg-teal-50 border border-teal-100 px-2 py-0.5 rounded-md">
                            W v{d.wordsVersion || d.wordsVersionAssigned || "-"} • T v{d.topicsVersion || d.topicsVersionAssigned || "-"} • P v{d.plansVersion || d.plansVersionAssigned || "-"}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-gray-500">
                          bởi <span className="font-bold text-gray-700">{adminName}</span>
                          {(topicsCount > 0 || wordsCount > 0 || plansCount > 0) && (
                            <span className="ml-1.5 text-gray-400">— {[topicsCount > 0 ? `${topicsCount} chủ đề` : "", wordsCount > 0 ? `${wordsCount} từ vựng` : "", plansCount > 0 ? `${plansCount} gói VIP` : ""].filter(Boolean).join(", ")}</span>
                          )}
                        </p>
                        
                        {summaryNotes.length > 0 && (
                          <div className="mt-3 bg-surface border border-border-color rounded-xl p-3 space-y-1.5">
                            {summaryNotes.slice(-5).map((note, idx) => {
                              const match = note.match(/^\[(.*?)\]\s*(.*)$/);
                              const content = match ? match[2] : note;
                              return (
                                <p key={idx} className="text-xs text-gray-600 font-mono truncate before:content-['›'] before:mr-2 before:text-gray-300 before:font-bold">{content}</p>
                              );
                            })}
                          </div>
                        )}
                      </div>
                      <div className="flex-shrink-0">
                        <p className="text-[11px] font-bold text-gray-400 bg-surface px-2 py-1 rounded border border-border-color">
                          {new Date(log.timestamp).toLocaleString("vi-VN", {
                            day: "2-digit", month: "2-digit", year: "numeric",
                            hour: "2-digit", minute: "2-digit"
                          })}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </motion.div>

      {/* Publish Confirm */}
      <ConfirmDialog
        open={!!bumpConfirm}
        onClose={() => setBumpConfirm(null)}
        onConfirm={handleBump}
        title="Publish Release"
        message="Bạn có chắc muốn xuất bản toàn bộ dữ liệu đang chờ (Draft) tới người dùng? Tất cả mobile clients sẽ cập nhật dữ liệu khi mở app."
        confirmText="Xuất bản"
        destructive={false}
        loading={bumpLoading}
      />
    </div>
  );
}
