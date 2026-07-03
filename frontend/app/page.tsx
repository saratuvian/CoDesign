"use client";

import { AppProvider, useApp } from "@/lib/app-context";
import { LoginPage } from "@/components/login-page";
import { AppShell } from "@/components/app-shell";

function AppContent() {
  const { screen, authLoading } = useApp();
  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">טוען התחברות...</p>
      </main>
    );
  }
  return screen === "login" ? <LoginPage /> : <AppShell />;
}

export default function Page() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
