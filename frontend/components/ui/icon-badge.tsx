import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

type IconBadgeSize = "sm" | "md" | "lg" | "xl";

const sizeClasses: Record<IconBadgeSize, { container: string; icon: string }> =
  {
    sm: { container: "size-10", icon: "size-5" },
    md: { container: "size-11", icon: "size-5" },
    lg: { container: "size-12", icon: "size-6" },
    xl: { container: "size-16", icon: "size-7" },
  };

interface IconBadgeProps {
  icon: LucideIcon;
  size?: IconBadgeSize;
  className?: string;
  iconClassName?: string;
}

export function IconBadge({
  icon: Icon,
  size = "md",
  className,
  iconClassName,
}: IconBadgeProps) {
  const classes = sizeClasses[size];

  return (
    <div
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-icon-circle-bg text-icon-neutral",
        classes.container,
        className,
      )}
    >
      <Icon className={cn(classes.icon, iconClassName)} aria-hidden="true" />
    </div>
  );
}
