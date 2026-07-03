"use client";

import { useState } from "react";
import { FirebaseError } from "firebase/app";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useApp } from "@/lib/app-context";

export function LoginPage() {
  const { login, authLoading } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setErrorMessage("יש למלא אימייל וסיסמה.");
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage("");
      await login(email.trim(), password);
    } catch (error) {
      if (error instanceof FirebaseError) {
        if (
          error.code === "auth/invalid-credential" ||
          error.code === "auth/user-not-found" ||
          error.code === "auth/wrong-password"
        ) {
          setErrorMessage("פרטי ההתחברות אינם תקינים.");
        } else {
          setErrorMessage("ההתחברות נכשלה. נסו שוב.");
        }
      } else {
        setErrorMessage("ההתחברות נכשלה. נסו שוב.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const isBusy = authLoading || isSubmitting;

  return (
    <main className="flex min-h-screen w-full">
      {/* Visual brand panel */}
      <section
        className="relative hidden shrink-0 lg:block lg:w-[40%] xl:w-[50%]"
        aria-hidden="true"
      >
        <img
          src="/login-bg3.jpg"
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-mocha/55" />
        <div className="absolute inset-0 flex flex-col justify-between p-12 text-cream">
          <span
            className="font-heading text-6xl font-extrabold tracking-[-0.05em] mt-15 ml-35"
            style={{
              filter: "drop-shadow(0 2px 3px rgba(0,0,0,.25))",
            }}
          >
            CoDesign
          </span>
          <div className="max-w-md">
            <h2
              className="font-heading text-4xl font-bold tracking-[-0.05em] leading-tight text-balance"
              style={{
                filter: "drop-shadow(0 2px 3px rgba(0,0,0,.25))",
              }}
            >
              כל פרויקט העיצוב שלך, במקום אחד.
            </h2>
            <p
              className="mt-4 text-lg leading-relaxed text-cream/85 text-pretty tracking-[-0.05em]"
              style={{
                filter: "drop-shadow(0 2px 3px rgba(0,0,0,.25))",
              }}
            >
              נהלו הדמיות, Mood Boards, קבצים, תקציב, פגישות והחלטות בפלטפורמה
              אחת לשיתוף פעולה בין המעצבת ללקוח.
            </p>
          </div>
        </div>
      </section>

      {/* Form panel */}
      <section className="flex w-full items-center justify-center bg-background px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex w-full flex-col items-center text-center">
            <span
              className="font-heading text-3xl font-extrabold tracking-[-0.05em] text-mocha lg:hidden"
              style={{
                filter: "drop-shadow(0 2px 3px rgba(0,0,0,.25))",
              }}
            >
              CoDesign
            </span>
            <h1
              className="mt-2 font-heading text-4xl font-bold"
              style={{
                filter: "drop-shadow(0 2px 3px rgba(0,0,0,.25))",
              }}
            >
              ברוכים הבאים
            </h1>
            <p
              className="mt-1 text-muted-foreground"
              style={{
                filter: "drop-shadow(0 2px 3px rgba(0,0,0,.25))",
              }}
            >
              התחברו כדי להמשיך לפלטפורמה
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email">אימייל</Label>
              <Input
                id="email"
                type="email"
                dir="ltr"
                value={email}
                placeholder="הזינו כתובת אימייל"
                onChange={(e) => setEmail(e.target.value)}
                className="text-right"
                disabled={isBusy}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">סיסמה</Label>
              <Input
                id="password"
                type="password"
                dir="ltr"
                value={password}
                placeholder="הזינו סיסמה"
                onChange={(e) => setPassword(e.target.value)}
                className="text-right"
                disabled={isBusy}
                required
              />
            </div>

            {errorMessage ? (
              <p className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {errorMessage}
              </p>
            ) : null}

            <Button
              type="submit"
              className="w-full bg-[#6b4f3fe0]"
              size="lg"
              disabled={isBusy}
            >
              {isBusy ? "מתחבר..." : "כניסה"}
            </Button>
          </form>
        </div>
      </section>
    </main>
  );
}
