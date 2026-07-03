"use client";

import { LogOut } from "lucide-react";
import { useApp } from "@/lib/app-context";
import { navForRole } from "@/lib/nav-config";
import { cn } from "@/lib/utils";

export function Sidebar() {
  const { role, activeNav, setActiveNav, logout } = useApp();
  const items = navForRole(role);

  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-[#8b6f5e] text-sidebar-foreground md:flex">
      <div className="flex items-center gap-2 px-6 py-6 ">
        <span className="font-heading text-2xl font-extrabold tracking-tight">
          CoDesign
        </span>
      </div>

      <nav className="flex-1 space-y-1 px-3" aria-label="ניווט ראשי">
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.key;
          return (
            <button
              key={item.key}
              onClick={() => setActiveNav(item.key)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right text-sm font-medium transition-colors",
                active
                  ? "bg-beige text-mocha"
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
          onClick={logout}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-right text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <LogOut className="size-5 shrink-0" aria-hidden="true" />
          <span>התנתקות</span>
        </button>
      </div>
    </aside>
  );
}
