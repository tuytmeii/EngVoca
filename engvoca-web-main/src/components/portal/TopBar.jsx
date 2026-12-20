"use client";

import { useState, useCallback, useEffect } from "react";
import { collection, doc, limit, onSnapshot, query as fsQuery, updateDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Bell, Menu, X, Loader2, ChevronDown, Crown, User, Settings, Moon, HelpCircle, LogOut, CheckCheck, Megaphone } from "lucide-react";
import { searchWords } from "@/data/mockWords";
import { useAuth } from "@/lib/AuthContext";
import UserSettingsModal from "./UserSettingsModal";

export default function TopBar({ onMenuToggle }) {
  const router = useRouter();
  const { user, userData, effectivePlan, logout } = useAuth();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [results, setResults] = useState([]);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [userNotifications, setUserNotifications] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [readStorageVersion, setReadStorageVersion] = useState(0);
  const [selectedNotification, setSelectedNotification] = useState(null);
  const [settingsModal, setSettingsModal] = useState({ isOpen: false, tab: "profile" });
  const [darkMode, setDarkMode] = useState(() =>
    typeof window !== "undefined" && localStorage.getItem("theme") === "dark"
  );

  const readAnnouncementIds = (() => {
    void readStorageVersion;
    if (!user?.uid || typeof window === "undefined") return new Set();
    try {
      const raw = localStorage.getItem(`web_read_announcements_${user.uid}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  })();

  useEffect(() => {
    if (!user?.uid) return undefined;
    // Chỉ dùng where + limit (không orderBy trên server) để không cần composite index; sắp xếp client-side.
    const notificationsQuery = fsQuery(
      collection(db, "users", user.uid, "notifications"),
      limit(15),
    );
    const unsubUserNotifs = onSnapshot(notificationsQuery, (snapshot) => {
      const items = snapshot.docs.map((item) => ({ id: item.id, source: "user", ...item.data() }));
      setUserNotifications(items);
    }, (error) => {
      console.error("Notification listener failed", error);
      setUserNotifications([]);
    });

    const annQuery = fsQuery(
      collection(db, "announcements"),
      where("isActive", "==", true),
    );
    const unsubAnns = onSnapshot(annQuery, (snapshot) => {
      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      const userLevel = Number(userData?.level || 1);
      const items = snapshot.docs
        .map((d) => ({ id: d.id, source: "announcement", ...d.data() }))
        .filter((ann) => {
          if (ann.deleted) return false;
          const platform = String(ann.targetPlatform || "all").toLowerCase();
          if (platform !== "all" && platform !== "web") return false;
          if (ann.startDate && ann.startDate > todayStr) return false;
          if (ann.endDate && ann.endDate < todayStr) return false;
          const minLevel = Number(ann.targetMinLevel || 1);
          if (userLevel < minLevel) return false;
          return true;
        });
      setAnnouncements(items);
    }, (error) => {
      console.error("Announcements listener failed", error);
      setAnnouncements([]);
    });

    return () => {
      unsubUserNotifs();
      unsubAnns();
    };
  }, [user?.uid, userData?.level]);

  const notifications = [
    ...userNotifications.map((item) => ({
      ...item,
      isRead: item.read === true,
      sortTime: item.createdAt?.toDate?.()?.getTime?.() ?? (item.createdAt ? new Date(item.createdAt).getTime() : 0),
    })),
    ...announcements.map((item) => ({
      ...item,
      isRead: readAnnouncementIds.has(item.id),
      sortTime: item.createdAt?.toDate?.()?.getTime?.() ?? (item.createdAt ? new Date(item.createdAt).getTime() : 0),
    })),
  ].sort((a, b) => (b.sortTime || 0) - (a.sortTime || 0));

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAsRead = async (item) => {
    if (!item || !user?.uid) return;
    if (item.source === "announcement") {
      if (!readAnnouncementIds.has(item.id)) {
        const next = new Set(readAnnouncementIds);
        next.add(item.id);
        localStorage.setItem(`web_read_announcements_${user.uid}`, JSON.stringify([...next]));
        setReadStorageVersion((v) => v + 1);
      }
    } else if (!item.isRead) {
      try {
        await updateDoc(doc(db, "users", user.uid, "notifications", item.id), { read: true });
      } catch (err) {
        console.warn("Failed to mark notification read:", err);
      }
    }
  };

  const markAllAsRead = async () => {
    if (!user?.uid) return;
    const nextAnns = new Set(readAnnouncementIds);
    announcements.forEach((a) => nextAnns.add(a.id));
    localStorage.setItem(`web_read_announcements_${user.uid}`, JSON.stringify([...nextAnns]));
    setReadStorageVersion((v) => v + 1);
    const unreadUser = userNotifications.filter((n) => n.read !== true);
    await Promise.all(
      unreadUser.map((n) =>
        updateDoc(doc(db, "users", user.uid, "notifications", n.id), { read: true }).catch(() => {})
      )
    );
  };

  const displayName = userData?.displayName || user?.displayName || user?.email?.split("@")[0] || "U";
  const avatarInitials = displayName.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
  const hasValidAvatar = userData?.avatar && !userData.avatar.includes("default_avatar");

  const handleSearch = useCallback(
    (value) => {
      setQuery(value);
      if (value.trim().length >= 2) {
        const found = searchWords(value);
        setResults(found.slice(0, 5));
      } else {
        setResults([]);
      }
    },
    []
  );

  const handleSelect = (word) => {
    setQuery("");
    setResults([]);
    setFocused(false);
    router.push(`/dictionary?q=${encodeURIComponent(word.word.toLowerCase())}`);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && query.trim()) {
      setResults([]);
      setFocused(false);
      router.push(`/dictionary?q=${encodeURIComponent(query.trim().toLowerCase())}`);
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-surface-elevated/70 backdrop-blur-md border-b border-gray-100 dark:border-slate-800"
      style={{ height: "var(--topbar-height)" }}
    >
      <div className="flex items-center justify-between h-full px-6 lg:px-10 gap-6">
        {/* Mobile menu button */}
        <button
          onClick={onMenuToggle}
          className="lg:hidden w-11 h-11 rounded-2xl flex items-center justify-center bg-gray-50 dark:bg-slate-800 hover:bg-gray-100 transition-colors"
        >
          <Menu className="w-5 h-5 text-gray-600" />
        </button>

        {/* Global Search Bar */}
        <div className="flex-1 max-w-xl relative hidden md:block">
          <div
            className={`flex items-center gap-3 rounded-2xl border px-5 py-2.5 transition-all duration-300 glow-focus ${
              focused
                ? "border-primary-400 bg-white dark:bg-slate-900 shadow-xl shadow-primary-500/10"
                : "border-gray-100 dark:border-slate-800 bg-gray-50/50 dark:bg-slate-800/30 hover:border-gray-300"
            }`}
          >
            <Search className={`w-4 h-4 transition-colors ${focused ? "text-primary-500" : "text-gray-400"}`} />
            <input
              type="text"
              value={query}
              onChange={(e) => handleSearch(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 200)}
              onKeyDown={handleKeyDown}
              placeholder="Tìm kiếm từ vựng... (⌘K)"
              className="flex-1 text-sm bg-transparent outline-none text-foreground placeholder:text-gray-400 font-medium"
            />
            {query && (
              <button onClick={() => { setQuery(""); setResults([]); }} className="text-gray-300 hover:text-gray-500 transition-colors">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Autocomplete dropdown */}
          <AnimatePresence>
            {focused && results.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.98 }}
                className="absolute top-full left-0 right-0 mt-3 bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden z-50 p-2"
              >
                {results.map((word) => (
                  <button
                    key={word.id}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelect(word)}
                    className="w-full flex items-center gap-4 px-4 py-3 text-left rounded-xl hover:bg-primary-50 dark:hover:bg-primary-900/10 transition-all group"
                  >
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-100 to-secondary-100 dark:from-primary-900/30 dark:to-secondary-900/30 flex items-center justify-center text-sm font-bold text-primary-600 flex-shrink-0 group-hover:scale-110 transition-transform">
                      {word.word[0].toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-foreground truncate group-hover:text-primary-600 transition-colors">{word.word}</p>
                      <p className="text-xs text-gray-400 truncate mt-0.5">{word.meanings[0]}</p>
                    </div>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider bg-gray-100 dark:bg-slate-800 px-2 py-1 rounded-lg flex-shrink-0">
                      {word.pos}
                    </span>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right Actions Section */}
        <div className="flex items-center gap-4">
          <div className="relative">
            <button onClick={() => setShowNotifications((value) => !value)} className="relative group w-11 h-11 rounded-2xl flex items-center justify-center hover:bg-gray-50 dark:hover:bg-gray-800 transition-all cursor-pointer" title="Hộp thư thông báo">
              <Bell className="w-5 h-5 text-gray-400 group-hover:text-primary-500 transition-colors" />
              {unreadCount > 0 ? (
                <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center border-2 border-white dark:border-slate-900">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              ) : (
                <span className="absolute top-3 right-3 w-2 h-2 rounded-full bg-gray-300 dark:bg-slate-600" />
              )}
            </button>
            <AnimatePresence>
              {showNotifications && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowNotifications(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.96 }}
                    transition={{ type: "spring", damping: 24, stiffness: 320 }}
                    className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white dark:bg-[#131b35] border border-gray-200/80 dark:border-indigo-400/20 rounded-3xl shadow-2xl shadow-primary-500/15 z-50 overflow-hidden"
                  >
                    <div className="px-4 py-3.5 bg-gradient-to-r from-primary-500/10 via-indigo-500/10 to-secondary-500/10 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-primary-500 to-secondary-500 text-white flex items-center justify-center shadow-sm">
                          <Bell className="w-3.5 h-3.5" />
                        </div>
                        <h3 className="font-bold text-sm text-foreground">Hộp thư thông báo</h3>
                        {unreadCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500 text-[10px] font-extrabold">
                            {unreadCount} mới
                          </span>
                        )}
                      </div>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllAsRead}
                          className="text-[11px] font-bold text-primary-500 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" /> Đọc tất cả
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto p-3 space-y-2">
                      {notifications.length ? notifications.map((item) => (
                        <button
                          key={`${item.source}-${item.id}`}
                          type="button"
                          onClick={async () => {
                            await markAsRead(item);
                            setShowNotifications(false);
                            const link = item.deepLink;
                            if (link && link.startsWith("/")) {
                              router.push(link);
                            } else {
                              setSelectedNotification(item);
                            }
                          }}
                          className={`w-full text-left p-3 rounded-2xl border transition-all flex items-start gap-3 cursor-pointer ${
                            item.isRead
                              ? "border-transparent hover:bg-gray-50 dark:hover:bg-slate-800/70 opacity-75"
                              : "border-primary-500/20 bg-gradient-to-r from-primary-500/10 to-secondary-500/5 hover:from-primary-500/15 hover:to-secondary-500/10"
                          }`}
                        >
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 shadow-sm ${
                            item.isRead
                              ? "bg-gray-100 dark:bg-slate-800 text-gray-400"
                              : "bg-gradient-to-br from-primary-500 to-secondary-500 text-white"
                          }`}>
                            <Megaphone className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-bold text-foreground truncate">{item.title || "Thông báo EngVoca"}</p>
                              {!item.isRead && <span className="w-2 h-2 rounded-full bg-rose-500 flex-shrink-0 animate-pulse" />}
                            </div>
                            <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5 line-clamp-2 leading-relaxed">
                              {item.message || item.body || "Bạn có thông báo mới."}
                            </p>
                          </div>
                        </button>
                      )) : (
                        <div className="py-8 text-center space-y-2">
                          <div className="w-10 h-10 rounded-2xl bg-gray-100 dark:bg-slate-800 text-gray-400 flex items-center justify-center mx-auto">
                            <Bell className="w-5 h-5" />
                          </div>
                          <p className="text-sm font-medium text-gray-500">Bạn chưa có thông báo mới.</p>
                        </div>
                      )}
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          <div className="w-px h-6 bg-gray-100 dark:bg-slate-800 hidden sm:block" />

          {/* User Profile Dropdown */}
          <div className="relative">
            <button
              onClick={() => setShowUserMenu((p) => !p)}
              className="flex items-center gap-3 p-1 rounded-2xl hover:bg-gray-50 dark:hover:bg-gray-800 transition-all group"
            >
              <div className="hidden sm:flex flex-col items-end">
                <span className="text-sm font-bold text-gray-700 dark:text-slate-300 leading-tight">
                  {displayName}
                </span>
                <span className="text-[10px] font-bold text-primary-500 uppercase tracking-widest mt-0.5">{effectivePlan === "premium" ? "Premium" : effectivePlan === "plus" ? "Plus" : "Free"}</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-500 to-secondary-500 p-[2px] shadow-lg shadow-primary-500/20 group-hover:scale-110 group-hover:rotate-6 transition-all duration-300">
                <div className="w-full h-full rounded-full bg-white dark:bg-slate-950 flex items-center justify-center overflow-hidden">
                  {hasValidAvatar ? (
                    <img src={userData.avatar} alt="Avatar" className="w-full h-full object-cover rounded-full" />
                  ) : (
                    <span className="text-xs font-bold gradient-text">{avatarInitials}</span>
                  )}
                </div>
              </div>
            </button>

            {/* Dropdown Menu */}
            <AnimatePresence>
              {showUserMenu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="absolute right-0 top-full mt-2 w-64 bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl shadow-2xl py-2 z-50 overflow-hidden"
                  >
                    {/* Header: User Info */}
                    <div className="px-4 py-3 flex items-center gap-3 border-b border-gray-100 dark:border-slate-800">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-400 to-secondary-500 flex items-center justify-center text-white font-bold flex-shrink-0">
                        {hasValidAvatar ? (
                          <img src={userData.avatar} alt="Avatar" className="w-full h-full object-cover rounded-full" />
                        ) : (
                          avatarInitials
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-foreground truncate">{displayName}</p>
                        <p className="text-[10px] text-gray-500 truncate">{user?.email}</p>
                      </div>
                    </div>

                    {/* Links */}
                    <div className="p-2 space-y-1">
                      <button onClick={() => { setShowUserMenu(false); router.push("/subscription"); }} className="w-full flex items-center gap-3 px-3 py-2 text-sm font-bold text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-500/10 rounded-xl transition-colors">
                        <Crown className="w-4 h-4" /> Nâng cấp PRO
                      </button>
                      <button 
                        onClick={() => { setShowUserMenu(false); setSettingsModal({ isOpen: true, tab: "profile" }); }}
                        className="w-full flex items-center gap-3 px-3 py-2 text-sm font-semibold text-gray-600 dark:text-gray-300 hover:text-foreground hover:bg-gray-50 dark:hover:bg-slate-800 rounded-xl transition-colors"
                      >
                        <User className="w-4 h-4" /> Thông tin cá nhân
                      </button>
                      <button 
                        onClick={() => { setShowUserMenu(false); setSettingsModal({ isOpen: true, tab: "settings" }); }}
                        className="w-full flex items-center gap-3 px-3 py-2 text-sm font-semibold text-gray-600 dark:text-gray-300 hover:text-foreground hover:bg-gray-50 dark:hover:bg-slate-800 rounded-xl transition-colors"
                      >
                        <Settings className="w-4 h-4" /> Cài đặt
                      </button>
                      <button 
                        onClick={() => {
                          const next = !darkMode;
                          setDarkMode(next);
                          document.documentElement.setAttribute("data-theme", next ? "dark" : "light");
                          localStorage.setItem("theme", next ? "dark" : "light");
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 text-sm font-semibold text-gray-600 dark:text-gray-300 hover:text-foreground hover:bg-gray-50 dark:hover:bg-slate-800 rounded-xl transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <Moon className="w-4 h-4" /> Chế độ tối
                        </div>
                        <div className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${darkMode ? "bg-primary-500" : "bg-gray-200 dark:bg-slate-700"}`}>
                          <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${darkMode ? "translate-x-3.5" : "translate-x-0.5"}`} />
                        </div>
                      </button>
                    </div>

                    <div className="p-2 border-t border-gray-100 dark:border-slate-800 space-y-1">
                      <button onClick={() => { setShowUserMenu(false); router.push("/help"); }} className="w-full flex items-center gap-3 px-3 py-2 text-sm font-semibold text-gray-600 dark:text-gray-300 hover:text-foreground hover:bg-gray-50 dark:hover:bg-slate-800 rounded-xl transition-colors">
                        <HelpCircle className="w-4 h-4" /> Trợ giúp
                      </button>
                      <button 
                        onClick={() => { setShowUserMenu(false); logout(); }}
                        className="w-full flex items-center gap-3 px-3 py-2 text-sm font-semibold text-gray-600 dark:text-gray-300 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-xl transition-colors"
                      >
                        <LogOut className="w-4 h-4" /> Đăng xuất
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <UserSettingsModal 
        isOpen={settingsModal.isOpen} 
        onClose={() => setSettingsModal({ ...settingsModal, isOpen: false })} 
        initialTab={settingsModal.tab} 
      />

      <AnimatePresence>
        {selectedNotification && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-md p-4"
            onClick={() => setSelectedNotification(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.93, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.93, y: 16 }}
              transition={{ type: "spring", damping: 24, stiffness: 300 }}
              className="w-full max-w-md bg-white dark:bg-[#131b35] border border-gray-200/80 dark:border-indigo-400/20 rounded-3xl shadow-2xl shadow-primary-500/20 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="relative px-6 pt-6 pb-5 bg-gradient-to-br from-primary-500 via-indigo-600 to-secondary-500 text-white overflow-hidden">
                <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/15 blur-2xl pointer-events-none" />
                <button
                  onClick={() => setSelectedNotification(null)}
                  aria-label="Đóng"
                  className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-white" />
                </button>
                <div className="w-11 h-11 rounded-2xl bg-white/20 border border-white/25 backdrop-blur-md flex items-center justify-center mb-3 shadow-lg">
                  <Megaphone className="w-5 h-5 text-white" />
                </div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold uppercase tracking-wider mb-1.5">
                  Thông báo hệ thống
                </span>
                <h3 className="text-lg font-extrabold leading-snug">{selectedNotification.title || "Thông báo EngVoca"}</h3>
                {selectedNotification.subtitle && (
                  <p className="text-xs font-medium text-white/80 mt-1">{selectedNotification.subtitle}</p>
                )}
              </div>
              <div className="p-6 space-y-5">
                <p className="text-sm text-gray-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {selectedNotification.message || selectedNotification.body || ""}
                </p>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedNotification(null)}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary-500 to-secondary-500 text-white text-sm font-bold shadow-lg shadow-primary-500/25 hover:opacity-95 cursor-pointer"
                  >
                    Đã hiểu
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
