"use client";

import { ArrowLeft } from "lucide-react";
import { Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { useApp } from "@/lib/app-context";
import type { Project } from "@/lib/types";

const headerStatusStyles: Record<Project["status"], string> = {
  אפיון: "bg-secondary/70 text-secondary-foreground",
  בעיצוב: "bg-pink/50 text-rose",
  בביצוע: "bg-mocha/15 text-mocha",
  הדמיות: "bg-accent/15 text-accent",
  מסירה: "bg-primary/15 text-primary",
  הושלם: "bg-accent/15 text-accent",
};

const currency = new Intl.NumberFormat("he-IL", {
  style: "currency",
  currency: "ILS",
  maximumFractionDigits: 0,
});

interface ProjectCardProps {
  project: Project;
  onOpen: (id: string) => void;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
}

export function ProjectCard({
  project,
  onOpen,
  onEdit,
  onDelete,
}: ProjectCardProps) {
  const { getProjectClientLabel } = useApp();

  return (
    <Card className="flex h-full flex-col overflow-hidden p-0 transition-shadow hover:shadow-lg">
      <div
        className={cn(
          "rounded-t-xl border-b px-4 py-3",
          headerStatusStyles[project.status],
        )}
      >
        <h3 className="font-heading text-2xl font-bold leading-tight">
          {project.name}
        </h3>
      </div>

      <CardContent className="flex-1 space-y-3 p-5">
        <div className="flex items-start justify-between gap-2">
          <StatusBadge status={project.status} />
          <p className="text-sm text-muted-foreground">
            לקוחות: {getProjectClientLabel(project.id)}
          </p>
        </div>

        {project.location ? (
          <p className="text-sm text-muted-foreground">
            מיקום: {project.location}
          </p>
        ) : null}

        {typeof project.budgetPlanned === "number" ? (
          <p className="text-sm text-muted-foreground">
            תקציב מתוכנן: {currency.format(project.budgetPlanned)}
          </p>
        ) : null}

        {project.nextPhaseNote ? (
          <p className="line-clamp-3 text-sm text-muted-foreground">
            השלב הבא: {project.nextPhaseNote}
          </p>
        ) : null}
      </CardContent>

      <CardFooter className="flex-col gap-2 px-5 pb-5">
        <Button
          className="w-full bg-[#6b4f3fb5] text-white hover:bg-[#6b4f3f]"
          onClick={() => onOpen(project.id)}
        >
          פתח פרויקט
          <ArrowLeft className="size-4" />
        </Button>

        {onEdit || onDelete ? (
          <div className="grid w-full grid-cols-2 gap-2">
            {onEdit ? (
              <Button
                variant="outline"
                className="w-full"
                onClick={() => onEdit(project.id)}
              >
                עריכה
                <Pencil className="size-4" />
              </Button>
            ) : null}
            {onDelete ? (
              <Button
                variant="outline"
                className="w-full border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => onDelete(project.id)}
              >
                מחיקה
                <Trash2 className="size-4" />
              </Button>
            ) : null}
          </div>
        ) : null}
      </CardFooter>
    </Card>
  );
}
