"use client";

import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { Menu, Search, Bell, X, Rocket, MessageSquare } from "lucide-react";
import { useState, useEffect } from "react";
import { getPendingRelease, getNewFeedbackCount } from "@/lib/adminService";

const BREADCRUMB_MAP = {
  "/admin": "Dashboard",
  "/admin/vocabulary": "Từ vựng",
  "/admin/topics": "Chủ đề",
  "/admin/users": "Users",
  "/admin/sync": "Sync",
};

export default function AdminTopBar({ onMenuToggle }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, userData } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [adminAlerts, setAdminAlerts] = useState([]);

  useEffect(() => {
    let active = true;
    async function loadAlerts() {
      try {
        const [pending, newFeedback] = await Promise.all([
          getPendingRelease(),
          getNewFeedbackCount(),
        ]);
        if (!active) return;
        const alerts = [];
        const pendingTotal =
          (pending?.pendingTopicsCount || 0) +
          (pending?.pendingWordsCount || 0) +
          (pending?.pendingPlansCount || 0);
        if (pendingTotal > 0) {
          alerts.push({
            id: "pending-release",
            title: `${pendingTotal} thay đổi chờ Publish`,
            desc: `${pending?.pendingTopicsCount || 0} chủ đề, ${pending?.pendingWordsCount || 0} từ vựng, ${pending?.pendingPlansCount || 0} gói VIP chờ xuất bản.`,
            href: "/admin/settings",
            type: "release",
          });
        }
        if (newFeedback > 0) {
          alerts.push({
            id: "new-feedback",
            title: `${newFeedback} phản hồi mới chưa xử lý`,
            desc: "Bấm để xem và phản hồi người dùng.",
            href: "/admin/feedback",
            type: "feedback",
          });
        }
        setAdminAlerts(alerts);
      } catch (err) {
        console.warn("AdminTopBar loadAlerts error:", err);
      }
    }
    loadAlerts();
    return () => { active = false; };
  }, [pathname]);

  // Build breadcrumbs
  const segments = pathname.split("/").filter(Boolean);
  const breadcrumbs = segments.map((_, i) => {
    const path = "/" + segments.slice(0, i + 1).join("/");
    return {
      path,
      label: BREADCRUMB_MAP[path] || segments[i],
    };
  });

  const displayName = userData?.displayName || user?.displayName || "Admin";

  return (
    <header className="sticky top-0 z-30 bg-background/80 backdrop-blur-md border-b border-border-color">
      <div className="flex items-center justify-between h-16 px-4 lg:px-8">
        {/* Left: hamburger + breadcrumbs */}
        <div className="flex items-center gap-4">
          <button
            onClick={onMenuToggle}
            className="lg:hidden w-9 h-9 rounded-xl bg-surface flex items-center justify-center hover:bg-gray-100 transition-colors cursor-pointer"
          >
            <Menu className="w-5 h-5 text-gray-600" />
          </button>

          {/* Breadcrumbs */}
          <nav className="hidden sm:flex items-center gap-1.5 text-sm">
            {breadcrumbs.map((crumb, i) => (
              <span key={crumb.path} className="flex items-center gap-1.5">
                {i > 0 && <span className="text-gray-300">/</span>}
                <span
                  className={
                    i === breadcrumbs.length - 1
                      ? "font-semibold text-foreground"
                      : "text-gray-400"
                  }
                >
                  {crumb.label}
                </span>
              </span>
            ))}
          </nav>
        </div>

        {/* Right: search + profile */}
        <div className="flex items-center gap-3">
          <div className="relative">
            <button
              onClick={() => setSearchOpen(!searchOpen)}
              className="w-9 h-9 rounded-xl bg-surface flex items-center justify-center hover:bg-gray-100 transition-colors cursor-pointer"
              title="Tìm kiếm (⌘K)"
            >
              <Search className="w-4 h-4 text-gray-500" />
            </button>
            {searchOpen && (
              <div className="absolute right-0 top-full mt-2 w-72 bg-surface-elevated border border-border-color rounded-xl shadow-xl p-2 z-50">
                <div className="flex items-center gap-2 px-2">
                  <Search className="w-4 h-4 text-gray-400" />
                  <input autoFocus value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && searchQuery.trim()) router.push(`/admin/users?search=${encodeURIComponent(searchQuery.trim())}`); }} placeholder="Tìm user, email, UID..." className="flex-1 bg-transparent text-sm outline-none" />
                  <button onClick={() => { setSearchQuery(""); setSearchOpen(false); }}><X className="w-4 h-4 text-gray-400" /></button>
                </div>
                <p className="text-[11px] text-gray-400 px-2 pt-2">Enter để mở danh sách Users</p>
              </div>
            )}
          </div>

          <div className="relative">
            <button onClick={() => setNotificationsOpen(!notificationsOpen)} className="w-9 h-9 rounded-xl bg-surface flex items-center justify-center hover:bg-gray-100 transition-colors cursor-pointer relative" title="Thông báo">
              <Bell className="w-4 h-4 text-gray-500" />
              {adminAlerts.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {adminAlerts.length}
                </span>
              )}
            </button>
            {notificationsOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setNotificationsOpen(false)} />
                <div className="absolute right-0 top-full mt-2 w-80 bg-surface-elevated border border-border-color rounded-xl shadow-xl p-4 z-50">
                  <p className="text-sm font-semibold text-foreground mb-2">Thông báo quản trị</p>
                  {adminAlerts.length === 0 ? (
                    <p className="text-xs text-gray-400 py-2">Hệ thống ổn định, chưa có việc cần xử lý.</p>
                  ) : (
                    <div className="space-y-2">
                      {adminAlerts.map((alert) => (
                        <button
                          key={alert.id}
                          onClick={() => {
                            setNotificationsOpen(false);
                            router.push(alert.href);
                          }}
                          className="w-full text-left flex items-start gap-2.5 p-2.5 rounded-lg hover:bg-gray-100/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${alert.type === "release" ? "bg-indigo-50 text-indigo-500" : "bg-amber-50 text-amber-500"}`}>
                            {alert.type === "release" ? <Rocket className="w-3.5 h-3.5" /> : <MessageSquare className="w-3.5 h-3.5" />}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground">{alert.title}</p>
                            <p className="text-[11px] text-gray-400 mt-0.5">{alert.desc}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Admin avatar */}
          <div className="flex items-center gap-2.5 pl-2 border-l border-border-color">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-red-500 to-orange-500 flex items-center justify-center text-white text-xs font-bold">
              {displayName.substring(0, 2).toUpperCase()}
            </div>
            <div className="hidden md:block">
              <p className="text-xs font-semibold text-foreground leading-none">{displayName}</p>
              <p className="text-[10px] text-gray-400 mt-0.5">Admin</p>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
