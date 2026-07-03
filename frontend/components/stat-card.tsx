import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { IconBadge } from "@/components/ui/icon-badge";

interface StatCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  accent?: "rose" | "turquoise" | "mocha" | "pink";
  hint?: string;
}

export function StatCard({ label, value, icon: Icon, hint }: StatCardProps) {
  return (
    <Card className="flex flex-row items-center gap-4 p-5">
      <IconBadge icon={Icon} size="lg" />
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="font-heading text-2xl font-bold leading-tight">{value}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    </Card>
  );
}
