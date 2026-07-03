"use client";

import { useEffect, useState } from "react";
import {
  Bell,
  CalendarClock,
  Menu,
  FileText,
  LogOut,
  X,
  Settings,
  Scale,
  Sparkles,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useApp } from "@/lib/app-context";
import { navForRole } from "@/lib/nav-config";
import { notificationService } from "@/lib/services";
import type { Notification } from "@/lib/types";
import { cn } from "@/lib/utils";

function isVisualizationUploadNotification(
  notification: Notification,
): boolean {
  return (
    notification.type === "visualization-uploaded" ||
    (notification.type === "file-uploaded" &&
      notification.message.startsWith("הועלתה הדמיה חדשה:"))
  );
}

function getRelativeTime(value: string) {
  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) return "עכשיו";

  const diffMs = Date.now() - timestamp;
  const diffMinutes = Math.max(1, Math.floor(diffMs / 60000));
  if (diffMinutes < 60) return `לפני ${diffMinutes} דק׳`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `לפני ${diffHours} שעות`;

  const diffDays = Math.floor(diffHours / 24);
  return `לפני ${diffDays} ימים`;
}

function resolveNotificationTab(type: Notification["type"]) {
  if (type === "visualization-uploaded") return "visualizations";
  if (type.startsWith("meeting-")) return "meetings";
  if (type.startsWith("decision-")) return "decisions";
  if (type === "file-uploaded") return "files";
  if (type.startsWith("expense-") || type === "budget-overrun") return "budget";
  return "overview";
}

function resolveNotificationActionLabel(notification: Notification): string {
  if (isVisualizationUploadNotification(notification)) {
    return "פתח הדמיות";
  }

  return "פתח";
}

function resolveNotificationIcon(type: Notification["type"]) {
  if (type.startsWith("meeting-")) {
    return <CalendarClock className="size-4 text-muted-foreground" />;
  }
  if (type.startsWith("decision-")) {
    return <Sparkles className="size-4 text-muted-foreground" />;
  }
  if (type === "file-uploaded") {
    return <FileText className="size-4 text-muted-foreground" />;
  }
  if (type.startsWith("expense-") || type === "budget-overrun") {
    return <Scale className="size-4 text-muted-foreground" />;
  }
  return <Bell className="size-4 text-muted-foreground" />;
}

export function Topbar() {
  const {
    role,
    authUser,
    userName,
    userProfile,
    logout,
    openProject,
    activeNav,
    setActiveNav,
  } = useApp();
  const [unreadNotifications, setUnreadNotifications] = useState<
    Notification[]
  >([]);
  const [displayedNotifications, setDisplayedNotifications] = useState<
    Notification[]
  >([]);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const fullName = userProfile?.displayName || userName;
  const subtitle = role === "designer" ? "מעצבת ראשית" : "לקוחה";
  const unreadCount = unreadNotifications.length;
  const visibleUnreadNotifications = displayedNotifications;
  const mobileNavItems = navForRole(role);

  useEffect(() => {
    let isMounted = true;

    async function loadNotifications() {
      const nextNotifications = authUser?.uid
        ? await notificationService.listUnreadForUser(role, authUser.uid)
        : await notificationService.listUnreadByRole(role);
      if (!isMounted) return;
      setUnreadNotifications(nextNotifications);
    }

    void loadNotifications();
    const unsubscribe = notificationService.subscribe(() => {
      void loadNotifications();
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [authUser?.uid, role]);

  async function handleOpenNotification(notification: Notification) {
    await notificationService.markAsRead(notification.id);
    setUnreadNotifications((prev) =>
      prev.filter((item) => item.id !== notification.id),
    );
    setDisplayedNotifications((prev) =>
      prev.filter((item) => item.id !== notification.id),
    );
    openProject(
      notification.projectId,
      isVisualizationUploadNotification(notification)
        ? "visualizations"
        : resolveNotificationTab(notification.type),
    );
    setIsNotificationsOpen(false);
  }

  function handleNotificationsBellClick() {
    const nextIsOpen = !isNotificationsOpen;
    setIsNotificationsOpen(nextIsOpen);

    if (!nextIsOpen) {
      return;
    }

    if (unreadNotifications.length === 0) {
      setDisplayedNotifications([]);
      return;
    }

    const notificationsToDisplay = unreadNotifications;
    setDisplayedNotifications(notificationsToDisplay);
    setUnreadNotifications([]);

    void Promise.all(
      notificationsToDisplay.map((notification) =>
        notificationService.markAsRead(notification.id),
      ),
    ).catch(() => {
      setDisplayedNotifications(notificationsToDisplay);
      setUnreadNotifications(notificationsToDisplay);
    });
  }

  function handleMobileNavClick(key: string) {
    setActiveNav(key);
    setIsMobileMenuOpen(false);
  }

  const notificationBell = (
    <div className="relative">
      <button
        className="relative rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label="התראות"
        onClick={handleNotificationsBellClick}
      >
        <Bell className="size-5" />
        {unreadCount > 0 ? (
          <>
            <span className="absolute left-1.5 top-1.5 size-2 rounded-full bg-primary ring-2 ring-background" />
            <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
              {unreadCount}
            </span>
          </>
        ) : null}
      </button>

      {isNotificationsOpen ? (
        <div className="absolute left-0 top-12 z-30 w-80 rounded-xl border border-border bg-background p-2 shadow-xl">
          {visibleUnreadNotifications.length === 0 ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">
              אין התראות חדשות
            </p>
          ) : (
            <div className="space-y-2">
              <div dir="ltr" className="max-h-80 overflow-y-auto pr-1">
                <div dir="rtl" className="space-y-2">
                  {visibleUnreadNotifications.map((notification) => (
                    <div
                      key={notification.id}
                      className="rounded-lg border border-border bg-card p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2">
                          <span className="mt-0.5">
                            {resolveNotificationIcon(notification.type)}
                          </span>
                          <div className="space-y-1">
                            <p className="text-sm leading-tight">
                              {notification.message}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {getRelativeTime(notification.createdAt)}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center gap-2">
                        <button
                          className="rounded-md bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground"
                          onClick={() =>
                            void handleOpenNotification(notification)
                          }
                        >
                          {resolveNotificationActionLabel(notification)}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      <header className="sticky top-0 z-20 flex items-center border-b border-border bg-background/80 px-4 py-3 backdrop-blur md:px-8">
        {role === "designer" ? (
          <>
            <div className="flex items-center gap-2 md:hidden">
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(true)}
                className="rounded-xl p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                aria-label="פתיחת תפריט ניווט"
              >
                <Menu className="size-5" />
              </button>
              <span className="font-heading text-lg font-extrabold tracking-tight text-mocha">
                CoDesign
              </span>
            </div>

            <div className="hidden flex-1 justify-center md:flex md:-translate-x-22">
              <span className="font-heading text-lg font-extrabold tracking-tight text-[#2e2016]">
                CoDesign
              </span>
            </div>

            <div className="flex flex-1 items-center justify-end gap-3 md:flex-none">
              {notificationBell}

              <div className="flex items-center gap-3">
                <div className="hidden text-left sm:block">
                  <p className="text-sm font-semibold leading-tight">
                    {fullName}
                  </p>
                  <p className="text-xs text-muted-foreground">{subtitle}</p>
                </div>
                <Avatar className="size-9 border border-border">
                  <AvatarFallback className="bg-primary/15 font-semibold text-primary">
                    {userName.charAt(0)}
                  </AvatarFallback>
                </Avatar>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Logout button - appears on right in RTL flex layout */}
            <button
              onClick={() => void logout()}
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="התנתקות"
            >
              <LogOut className="size-4" />
              <span className="hidden sm:inline">התנתקות</span>
            </button>

            <button
              onClick={() => setActiveNav("settings")}
              className="rounded-xl p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-label="הגדרות"
            >
              <Settings className="size-4" />
            </button>

            {/* CoDesign logo - centered */}
            <div className="flex flex-1 justify-center">
              <span className="font-heading text-lg font-extrabold tracking-tight text-[#2e2016]">
                CoDesign
              </span>
            </div>

            {/* User info and notifications - appears on left in RTL flex layout */}
            <div className="flex items-center gap-3">
              {notificationBell}

              <div className="hidden text-left sm:block">
                <p className="text-sm font-semibold leading-tight">
                  {fullName}
                </p>
                <p className="text-xs text-muted-foreground">{subtitle}</p>
              </div>

              <Avatar className="size-9 border border-border">
                <AvatarFallback className="bg-primary/15 font-semibold text-primary">
                  {userName.charAt(0)}
                </AvatarFallback>
              </Avatar>
            </div>
          </>
        )}
      </header>

      {role === "designer" && isMobileMenuOpen ? (
        <div className="fixed inset-0 z-50 md:hidden" role="presentation">
          <button
            type="button"
            aria-label="סגירת תפריט ניווט"
            className="absolute inset-0 bg-black/40"
            onClick={() => setIsMobileMenuOpen(false)}
          />

          <aside className="absolute right-0 top-0 flex h-full w-64 flex-col bg-[#8b6f5e] text-sidebar-foreground shadow-2xl">
            <div className="flex items-center justify-between gap-2 px-6 py-6">
              <span className="font-heading text-2xl font-extrabold tracking-tight">
                CoDesign
              </span>
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(false)}
                className="rounded-xl p-2 text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                aria-label="סגירת תפריט"
              >
                <X className="size-5" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 px-3" aria-label="ניווט ראשי">
              {mobileNavItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.key;

                return (
                  <button
                    key={item.key}
                    onClick={() => handleMobileNavClick(item.key)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right text-sm font-medium transition-colors",
                      active
                        ? "bg-sidebar-primary text-sidebar-primary-foreground"
                        : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    )}
                  >
                    <Icon className="size-5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-sidebar-border px-3 py-4">
              <button
                type="button"
                onClick={() => {
                  logout();
                  setIsMobileMenuOpen(false);
                }}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              >
                <LogOut className="size-5 shrink-0" aria-hidden="true" />
                <span>התנתקות</span>
              </button>
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
