"use client";

import { useEffect, useMemo, useState } from "react";
import { ProjectCard } from "@/components/project-card";
import { useApp, type CreateProjectInput } from "@/lib/app-context";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Plus } from "lucide-react";
import type { Project, ProjectStatus } from "@/lib/types";

const projectStatuses: ProjectStatus[] = [
  "אפיון",
  "בעיצוב",
  "בביצוע",
  "הדמיות",
  "מסירה",
  "הושלם",
];

const currency = new Intl.NumberFormat("he-IL", {
  style: "currency",
  currency: "ILS",
  maximumFractionDigits: 0,
});

function toggleClientIdSelection(
  clientIds: string[],
  clientId: string,
): string[] {
  return clientIds.includes(clientId)
    ? clientIds.filter((value) => value !== clientId)
    : [...clientIds, clientId];
}

function NewProjectDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { clients, createProject, openProject } = useApp();
  const [name, setName] = useState("");
  const [clientIds, setClientIds] = useState<string[]>([]);
  const [status, setStatus] = useState<ProjectStatus>("אפיון");
  const [budgetPlanned, setBudgetPlanned] = useState("");
  const [location, setLocation] = useState("");
  const [nextPhaseNote, setNextPhaseNote] = useState("");
  const [validationError, setValidationError] = useState("");

  const hasClients = clients.length > 0;
  const parsedBudget = budgetPlanned.trim() ? Number(budgetPlanned) : undefined;
  const hasInvalidBudget =
    parsedBudget !== undefined &&
    (!Number.isFinite(parsedBudget) ||
      Number.isNaN(parsedBudget) ||
      parsedBudget < 0);
  const canSubmit =
    Boolean(name.trim()) &&
    clientIds.length > 0 &&
    hasClients &&
    !hasInvalidBudget;

  const reset = () => {
    setName("");
    setClientIds([]);
    setStatus("אפיון");
    setBudgetPlanned("");
    setLocation("");
    setNextPhaseNote("");
    setValidationError("");
  };

  useEffect(() => {
    if (!open) {
      setValidationError("");
    }
  }, [open]);

  const handleSubmit = () => {
    if (!name.trim()) {
      setValidationError("יש למלא שם פרויקט.");
      return;
    }
    if (clientIds.length === 0) {
      setValidationError("יש לבחור לפחות לקוח אחד.");
      return;
    }
    if (hasInvalidBudget) {
      setValidationError("תקציב מתוכנן חייב להיות מספר תקין גדול או שווה ל-0.");
      return;
    }

    const payload: CreateProjectInput = {
      name,
      clientIds,
      status,
      budgetPlanned: parsedBudget,
      location,
      nextPhaseNote,
    };

    const created = createProject(payload);
    onOpenChange(false);
    reset();
    openProject(created.id);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="text-right">
        <DialogHeader>
          <DialogTitle>פרויקט חדש</DialogTitle>
          <DialogDescription>
            צרו פרויקט חדש על בסיס לקוח קיים.
          </DialogDescription>
        </DialogHeader>

        {!hasClients ? (
          <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            יש ליצור לקוח קודם כדי לפתוח פרויקט חדש.
          </p>
        ) : null}

        <div className="space-y-3">
          <div>
            <Label htmlFor="new-project-name">שם הפרויקט</Label>
            <Input
              id="new-project-name"
              className="mt-1"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setValidationError("");
              }}
            />
          </div>

          <div>
            <Label>לקוחות</Label>
            <div
              dir="ltr"
              className="mt-2 max-h-28 overflow-y-auto rounded-lg border border-border p-3"
            >
              <div dir="rtl" className="space-y-2">
                {clients.map((client) => (
                  <label
                    key={client.id}
                    className="flex cursor-pointer items-start gap-3 rounded-md px-1 py-1"
                  >
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={clientIds.includes(client.id)}
                      onChange={() => {
                        setClientIds((prev) =>
                          toggleClientIdSelection(prev, client.id),
                        );
                        setValidationError("");
                      }}
                    />
                    <span className="text-sm">
                      {client.fullName}
                      {client.companyName ? ` · ${client.companyName}` : ""}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div>
            <Label>סטטוס</Label>
            <Select
              value={status}
              onValueChange={(value) => setStatus(value as ProjectStatus)}
            >
              <SelectTrigger size="sm" className="mt-1 w-full" dir="rtl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end" dir="rtl">
                {projectStatuses.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="new-project-budget">תקציב מתוכנן</Label>
            <Input
              id="new-project-budget"
              type="number"
              min="0"
              className="mt-1"
              value={budgetPlanned}
              onChange={(e) => {
                setBudgetPlanned(e.target.value);
                setValidationError("");
              }}
            />
          </div>

          <div>
            <Label htmlFor="new-project-location">מיקום נכס/פרויקט</Label>
            <Input
              id="new-project-location"
              className="mt-1"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="new-project-note">הערת שלב הבא</Label>
            <Textarea
              id="new-project-note"
              className="mt-1"
              value={nextPhaseNote}
              onChange={(e) => setNextPhaseNote(e.target.value)}
            />
          </div>
        </div>

        {validationError ? (
          <p className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {validationError}
          </p>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ביטול
          </Button>
          <Button disabled={!canSubmit} onClick={handleSubmit}>
            יצירת פרויקט
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditProjectDialog({
  project,
  open,
  onOpenChange,
}: {
  project: Project | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { clients, getProjectClientIds, updateProject } = useApp();
  const [name, setName] = useState("");
  const [clientIds, setClientIds] = useState<string[]>([]);
  const [status, setStatus] = useState<ProjectStatus>("אפיון");
  const [budgetPlanned, setBudgetPlanned] = useState("");
  const [location, setLocation] = useState("");
  const [nextPhaseNote, setNextPhaseNote] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    if (!project) return;

    setName(project.name);
    setClientIds(getProjectClientIds(project.id));
    setStatus(project.status);
    setBudgetPlanned(
      typeof project.budgetPlanned === "number"
        ? String(project.budgetPlanned)
        : "",
    );
    setLocation(project.location ?? "");
    setNextPhaseNote(project.nextPhaseNote ?? "");
    setCoverImage(project.coverImage ?? "");
  }, [getProjectClientIds, project]);

  const hasClients = clients.length > 0;
  const parsedBudget = budgetPlanned.trim() ? Number(budgetPlanned) : undefined;
  const hasInvalidBudget =
    parsedBudget !== undefined &&
    (!Number.isFinite(parsedBudget) ||
      Number.isNaN(parsedBudget) ||
      parsedBudget < 0);
  const canSubmit =
    Boolean(project) &&
    Boolean(name.trim()) &&
    clientIds.length > 0 &&
    hasClients &&
    !hasInvalidBudget;

  useEffect(() => {
    if (!open) {
      setValidationError("");
    }
  }, [open]);

  const handleSubmit = () => {
    if (!project) return;
    if (!name.trim()) {
      setValidationError("יש למלא שם פרויקט.");
      return;
    }
    if (clientIds.length === 0) {
      setValidationError("יש לבחור לפחות לקוח אחד.");
      return;
    }
    if (hasInvalidBudget) {
      setValidationError("תקציב מתוכנן חייב להיות מספר תקין גדול או שווה ל-0.");
      return;
    }

    updateProject(project.id, {
      name,
      clientIds,
      status,
      budgetPlanned: parsedBudget,
      location,
      nextPhaseNote,
      coverImage,
    });

    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="text-right">
        <DialogHeader>
          <DialogTitle>עריכת פרויקט</DialogTitle>
          <DialogDescription>עדכנו את פרטי הפרויקט הקיים.</DialogDescription>
        </DialogHeader>

        {!hasClients ? (
          <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            יש ליצור לקוח קודם כדי לערוך פרויקט.
          </p>
        ) : null}

        <div className="space-y-3">
          <div>
            <Label htmlFor="edit-project-name">שם הפרויקט</Label>
            <Input
              id="edit-project-name"
              className="mt-1"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setValidationError("");
              }}
            />
          </div>

          <div>
            <Label>לקוחות</Label>
            <div className="mt-2 max-h-48 space-y-2 overflow-y-auto rounded-lg border border-border p-3">
              {clients.map((client) => (
                <label
                  key={client.id}
                  className="flex cursor-pointer items-start gap-3 rounded-md px-1 py-1"
                >
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={clientIds.includes(client.id)}
                    onChange={() => {
                      setClientIds((prev) =>
                        toggleClientIdSelection(prev, client.id),
                      );
                      setValidationError("");
                    }}
                  />
                  <span className="text-sm">
                    {client.fullName}
                    {client.companyName ? ` · ${client.companyName}` : ""}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <Label>סטטוס</Label>
            <Select
              value={status}
              onValueChange={(value) => setStatus(value as ProjectStatus)}
            >
              <SelectTrigger size="sm" className="mt-1 w-full" dir="rtl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end" dir="rtl">
                {projectStatuses.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="edit-project-budget">תקציב מתוכנן</Label>
            <Input
              id="edit-project-budget"
              type="number"
              min="0"
              className="mt-1"
              value={budgetPlanned}
              onChange={(e) => {
                setBudgetPlanned(e.target.value);
                setValidationError("");
              }}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {budgetPlanned.trim()
                ? currency.format(Number(budgetPlanned) || 0)
                : "לא הוגדר תקציב"}
            </p>
          </div>

          <div>
            <Label htmlFor="edit-project-location">מיקום נכס/פרויקט</Label>
            <Input
              id="edit-project-location"
              className="mt-1"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="edit-project-note">הערת שלב הבא</Label>
            <Textarea
              id="edit-project-note"
              className="mt-1"
              value={nextPhaseNote}
              onChange={(e) => setNextPhaseNote(e.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="edit-project-cover">
              קישור לתמונת כיסוי (אופציונלי)
            </Label>
            <Input
              id="edit-project-cover"
              className="mt-1"
              value={coverImage}
              onChange={(e) => setCoverImage(e.target.value)}
            />
          </div>
        </div>

        {validationError ? (
          <p className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {validationError}
          </p>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ביטול
          </Button>
          <Button disabled={!canSubmit} onClick={handleSubmit}>
            שמירת שינויים
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteProjectDialog({
  project,
  open,
  onOpenChange,
}: {
  project: Project | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { deleteProject } = useApp();

  const handleDelete = () => {
    if (!project) return;
    deleteProject(project.id);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="text-right">
        <DialogHeader>
          <DialogTitle>מחיקת פרויקט</DialogTitle>
          <DialogDescription>
            האם למחוק את הפרויקט {project ? `"${project.name}"` : ""}? פעולה זו
            מקומית בלבד.
          </DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ביטול
          </Button>
          <Button
            variant="destructive"
            className="bg-destructive text-white hover:bg-destructive/90"
            onClick={handleDelete}
          >
            מחיקה
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ProjectsList() {
  const { openProject, projects } = useApp();
  const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [deletingProjectId, setDeletingProjectId] = useState<string | null>(
    null,
  );

  const editingProject = useMemo(
    () => projects.find((project) => project.id === editingProjectId) ?? null,
    [projects, editingProjectId],
  );

  const deletingProject = useMemo(
    () => projects.find((project) => project.id === deletingProjectId) ?? null,
    [projects, deletingProjectId],
  );

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="text-center">
          <h1 className="page-title">הפרויקטים שלי</h1>
          <p className="mt-1 text-[#2e2016]">
            {projects.length} פרויקטים פעילים
          </p>
        </div>
        <div className="flex justify-start">
          <Button
            className="flex-row-reverse gap-2"
            onClick={() => setIsNewProjectOpen(true)}
          >
            <Plus className="size-4" />
            פרויקט חדש
          </Button>
        </div>
      </div>

      <NewProjectDialog
        open={isNewProjectOpen}
        onOpenChange={setIsNewProjectOpen}
      />

      <EditProjectDialog
        project={editingProject}
        open={Boolean(editingProjectId)}
        onOpenChange={(open) => {
          if (!open) setEditingProjectId(null);
        }}
      />

      <DeleteProjectDialog
        project={deletingProject}
        open={Boolean(deletingProjectId)}
        onOpenChange={(open) => {
          if (!open) setDeletingProjectId(null);
        }}
      />

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <ProjectCard
            key={p.id}
            project={p}
            onOpen={openProject}
            onEdit={setEditingProjectId}
            onDelete={setDeletingProjectId}
          />
        ))}
      </div>
    </div>
  );
}
