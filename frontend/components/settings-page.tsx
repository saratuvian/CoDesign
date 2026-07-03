"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useApp } from "@/lib/app-context";
import { updateUserSettings } from "@/lib/user-service";

export function SettingsPage() {
  const { authUser, userName, role, studioId, userProfile, setActiveNav } =
    useApp();
  const profileDisplayName = userProfile?.displayName || userName;
  const profileEmail = authUser?.email || userProfile?.email || "";
  const profilePhone = userProfile?.phone || "";

  const [baseline, setBaseline] = useState({
    displayName: profileDisplayName,
    email: profileEmail,
    phone: profilePhone,
  });
  const [displayName, setDisplayName] = useState(profileDisplayName);
  const [email, setEmail] = useState(profileEmail);
  const [phone, setPhone] = useState(profilePhone);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    const nextBaseline = {
      displayName: profileDisplayName,
      email: profileEmail,
      phone: profilePhone,
    };
    setBaseline(nextBaseline);
    setDisplayName(nextBaseline.displayName);
    setEmail(nextBaseline.email);
    setPhone(nextBaseline.phone);
  }, [profileDisplayName, profileEmail, profilePhone]);

  const canSave = useMemo(() => {
    if (!authUser) {
      return false;
    }

    if (!displayName.trim() || !email.trim()) {
      return false;
    }

    return (
      displayName.trim() !== baseline.displayName.trim() ||
      email.trim() !== baseline.email.trim() ||
      phone.trim() !== baseline.phone.trim()
    );
  }, [
    authUser,
    baseline.displayName,
    baseline.email,
    baseline.phone,
    displayName,
    email,
    phone,
  ]);

  async function handleSave() {
    if (!authUser) {
      setErrorMessage("לא נמצא משתמש מחובר.");
      return;
    }

    if (!displayName.trim() || !email.trim()) {
      setErrorMessage("יש למלא שם תצוגה ואימייל.");
      return;
    }

    setIsSaving(true);
    setErrorMessage("");
    setSuccessMessage("");

    try {
      const nextDisplayName = displayName.trim();
      const nextEmail = email.trim();
      const nextPhone = phone.trim();

      await updateUserSettings(authUser, {
        displayName: nextDisplayName,
        email: nextEmail,
        phone: nextPhone,
      });

      setBaseline({
        displayName: nextDisplayName,
        email: nextEmail,
        phone: nextPhone,
      });
      setDisplayName(nextDisplayName);
      setEmail(nextEmail);
      setPhone(nextPhone);
      setSuccessMessage("הפרטים נשמרו בהצלחה.");
    } catch (error) {
      console.error("[settings] failed to save user settings", error);
      setErrorMessage(
        error instanceof Error ? error.message : "שמירת ההגדרות נכשלה.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {role === "client" && (
        <Button
          variant="outline"
          size="sm"
          className="w-fit gap-2"
          onClick={() => setActiveNav("dashboard")}
        >
          <ArrowRight className="size-4" />
        </Button>
      )}
      <div className="flex justify-center text-center">
        <h1 className="page-title">הגדרות חשבון ופרופיל</h1>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">פרופיל משתמש</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="settings-display-name">שם תצוגה</Label>
              <Input
                id="settings-display-name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="שם תצוגה"
                disabled={isSaving}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="settings-email">אימייל</Label>
              <Input
                id="settings-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@example.com"
                disabled={isSaving}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="settings-phone">מספר טלפון</Label>
              <Input
                id="settings-phone"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="050-0000000"
                disabled={isSaving}
              />
            </div>

            {errorMessage ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {errorMessage}
              </p>
            ) : null}
            {successMessage ? (
              <p className="rounded-lg border border-emerald-300/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700">
                {successMessage}
              </p>
            ) : null}

            <Button
              variant="secondary"
              className="w-full"
              disabled={isSaving || !canSave}
              onClick={() => void handleSave()}
            >
              {isSaving ? "שומר..." : "שמירת פרופיל"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">פרטי חשבון (קריאה בלבד)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">תפקיד</p>
              <p className="font-medium">
                {role === "designer" ? "מעצבת" : "לקוח"}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">Studio ID</p>
              <p className="font-medium">{studioId ?? "לא הוגדר"}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
