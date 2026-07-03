import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// Maps Hebrew status strings to themed colors for consistent badges.
const statusStyles: Record<string, string> = {
  // project / phase
  אפיון: "bg-secondary text-secondary-foreground border-transparent",
  בעיצוב: "bg-pink/50 text-rose border-transparent",
  הדמיות: "bg-accent/15 text-accent border-transparent",
  בביצוע: "bg-mocha/15 text-mocha border-transparent",
  מסירה: "bg-primary/15 text-primary border-transparent",
  הושלם: "bg-accent/15 text-accent border-transparent",
  // generic / files / expenses
  חדש: "bg-primary/15 text-primary border-transparent",
  נצפה: "bg-secondary text-secondary-foreground border-transparent",
  מאושר: "bg-accent/15 text-accent border-transparent",
  שולם: "bg-accent/15 text-accent border-transparent",
  ממתין: "bg-pink/50 text-rose border-transparent",
  הוזמן: "bg-mocha/15 text-mocha border-transparent",
  // viewer
  הועלה: "bg-secondary text-secondary-foreground border-transparent",
  תורגם: "bg-pink/50 text-rose border-transparent",
  "מוכן לצפייה": "bg-accent/15 text-accent border-transparent",
  // decisions
  "ממתין לאישור": "bg-sky-100 text-sky-800 border-sky-200",
  אושר: "bg-accent/15 text-accent border-transparent",
  "נדרש שינוי": "bg-amber-100 text-amber-900 border-amber-300",
  // meetings
  מתוכננת: "bg-accent/15 text-accent border-transparent",
  בוצעה: "bg-secondary text-secondary-foreground border-transparent",
  בוטלה: "bg-destructive/15 text-destructive border-transparent",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <Badge
      variant="outline"
      className={cn("rounded-full font-medium", statusStyles[status])}
    >
      {status}
    </Badge>
  );
}
