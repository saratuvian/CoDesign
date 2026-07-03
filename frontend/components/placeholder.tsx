"use client";

import { Construction } from "lucide-react";
import { IconBadge } from "@/components/ui/icon-badge";
import { navForRole } from "@/lib/nav-config";
import { useApp } from "@/lib/app-context";

export function Placeholder({ section }: { section: string }) {
  const { role } = useApp();
  const item = navForRole(role).find((n) => n.key === section);
  const label = item?.label ?? "מסך";

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
      <IconBadge icon={Construction} size="xl" />
      <div className="space-y-1">
        <h2 className="text-xl font-semibold text-foreground">{label}</h2>
        <p className="max-w-sm text-pretty text-muted-foreground">
          המסך הזה בפיתוח. בקרוב תוכלו לנהל כאן את {label} של הפרויקטים שלכם.
        </p>
      </div>
    </div>
  );
}
