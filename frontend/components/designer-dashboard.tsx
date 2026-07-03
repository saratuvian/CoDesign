"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckSquare,
  FolderKanban,
  MessageSquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { StatCard } from "@/components/stat-card";
import { StatusBadge } from "@/components/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { useApp, type CreateProjectInput } from "@/lib/app-context";
import {
  activityService,
  budgetService,
  dashboardDismissalService,
  decisionService,
  getUpcomingPlannedMeetings,
  meetingService,
} from "@/lib/services";
import type {
  Activity,
  DashboardDismissalItemType,
  Decision,
  Meeting,
  ProjectStatus,
} from "@/lib/types";

type DashboardMeetingItem = Meeting & { projectName: string };
type DashboardActivityItem = Activity & { projectName: string };
type DashboardPendingDecisionItem = Decision & { projectName: string };
type DashboardOverBudgetItem = {
  projectId: string;
  projectName: string;
  planned: number;
  committed: number;
  overBy: number;
};

function toggleClientIdSelection(
  clientIds: string[],
  clientId: string,
): string[] {
  return clientIds.includes(clientId)
    ? clientIds.filter((value) => value !== clientId)
    : [...clientIds, clientId];
}

function isMeetingActivity(activity: Activity): boolean {
  return activity.type.startsWith("meeting-");
}

function isDecisionActivity(activity: Activity): boolean {
  return activity.type.startsWith("decision-");
}

function isVisualizationUploadActivity(activity: Activity): boolean {
  return (
    activity.type === "file-uploaded" &&
    activity.message.startsWith("הועלתה הדמיה חדשה:")
  );
}

function formatRequestTime(value?: string) {
  if (!value) return "ללא תאריך";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString("he-IL", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatActivityTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleString("he-IL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCurrency(value: number) {
  return `₪${value.toLocaleString("he-IL")}`;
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
                <SelectItem value="אפיון">אפיון</SelectItem>
                <SelectItem value="בעיצוב">בעיצוב</SelectItem>
                <SelectItem value="בביצוע">בביצוע</SelectItem>
                <SelectItem value="הדמיות">הדמיות</SelectItem>
                <SelectItem value="מסירה">מסירה</SelectItem>
                <SelectItem value="הושלם">הושלם</SelectItem>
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

export function DesignerDashboard() {
  const {
    authUser,
    userName,
    studioId,
    projects,
    openProject,
    setActiveNav,
    getProjectClientLabel,
  } = useApp();
  const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);
  const [isUpcomingMeetingsDialogOpen, setIsUpcomingMeetingsDialogOpen] =
    useState(false);
  const [isPendingDecisionsDialogOpen, setIsPendingDecisionsDialogOpen] =
    useState(false);
  const [isBudgetOverrunsDialogOpen, setIsBudgetOverrunsDialogOpen] =
    useState(false);
  const [pendingDecisions, setPendingDecisions] = useState<
    DashboardPendingDecisionItem[]
  >([]);
  const [recentClientRequests, setRecentClientRequests] = useState<Decision[]>(
    [],
  );
  const [overBudgetProjects, setOverBudgetProjects] = useState<
    DashboardOverBudgetItem[]
  >([]);
  const [upcomingMeetings, setUpcomingMeetings] = useState<
    DashboardMeetingItem[]
  >([]);
  const [recentUpdates, setRecentUpdates] = useState<DashboardActivityItem[]>(
    [],
  );
  const [dismissedItemKeys, setDismissedItemKeys] = useState<Set<string>>(
    new Set(),
  );
  const activeProjectsCount = projects.filter(
    (p) => p.status !== "הושלם",
  ).length;
  const projectsById = useMemo(
    () => Object.fromEntries(projects.map((project) => [project.id, project])),
    [projects],
  );
  const scopedStudioId = studioId ?? projects[0]?.studioId;

  const visibleUpcomingMeetings = useMemo(
    () =>
      upcomingMeetings.filter(
        (meeting) => !dismissedItemKeys.has(`upcoming-meeting:${meeting.id}`),
      ),
    [upcomingMeetings, dismissedItemKeys],
  );

  const visiblePendingDecisions = useMemo(
    () =>
      pendingDecisions.filter(
        (decision) => !dismissedItemKeys.has(`pending-decision:${decision.id}`),
      ),
    [pendingDecisions, dismissedItemKeys],
  );

  const visibleOverBudgetProjects = useMemo(
    () =>
      overBudgetProjects.filter(
        (project) =>
          !dismissedItemKeys.has(`budget-overrun-project:${project.projectId}`),
      ),
    [overBudgetProjects, dismissedItemKeys],
  );

  const visibleRecentUpdates = useMemo(
    () =>
      recentUpdates.filter(
        (activity) =>
          !dismissedItemKeys.has(`dashboard-activity-update:${activity.id}`),
      ),
    [recentUpdates, dismissedItemKeys],
  );

  useEffect(() => {
    let isMounted = true;

    async function loadDismissals() {
      const userUid = authUser?.uid?.trim();
      if (!userUid) {
        setDismissedItemKeys(new Set());
        return;
      }

      const dismissals = await dashboardDismissalService.listForUser(userUid);
      if (!isMounted) return;

      setDismissedItemKeys(
        new Set(
          dismissals.map(
            (dismissal) => `${dismissal.itemType}:${dismissal.itemId}`,
          ),
        ),
      );
    }

    void loadDismissals();

    return () => {
      isMounted = false;
    };
  }, [authUser?.uid]);

  async function handleDismissItem(
    itemType: DashboardDismissalItemType,
    itemId: string,
    projectId?: string,
  ) {
    const userUid = authUser?.uid?.trim();
    if (!userUid) return;

    const key = `${itemType}:${itemId}`;
    setDismissedItemKeys((current) => {
      const next = new Set(current);
      next.add(key);
      return next;
    });

    try {
      await dashboardDismissalService.dismissItem({
        userUid,
        itemType,
        itemId,
        projectId,
      });
    } catch {
      setDismissedItemKeys((current) => {
        const next = new Set(current);
        next.delete(key);
        return next;
      });
    }
  }

  async function handleClearRecentUpdates() {
    const userUid = authUser?.uid?.trim();
    if (!userUid || visibleRecentUpdates.length === 0) return;

    const keys = visibleRecentUpdates.map(
      (activity) => `dashboard-activity-update:${activity.id}`,
    );

    setDismissedItemKeys((current) => {
      const next = new Set(current);
      keys.forEach((key) => next.add(key));
      return next;
    });

    try {
      await Promise.all(
        visibleRecentUpdates.map((activity) =>
          dashboardDismissalService.dismissItem({
            userUid,
            itemType: "dashboard-activity-update",
            itemId: activity.id,
            projectId: activity.projectId,
          }),
        ),
      );
    } catch {
      setDismissedItemKeys((current) => {
        const next = new Set(current);
        keys.forEach((key) => next.delete(key));
        return next;
      });
    }
  }

  useEffect(() => {
    let isMounted = true;

    async function loadDecisionMetrics() {
      const projectIds = projects.map((project) => project.id);
      const [, recentRequests, decisionResults] = await Promise.all([
        decisionService.listPendingCount({ role: "designer" }),
        decisionService.listRecentClientRequests(
          Number.MAX_SAFE_INTEGER,
          projectIds,
        ),
        Promise.all(
          projectIds.map((projectId) =>
            decisionService.listByProject(projectId),
          ),
        ),
      ]);

      if (!isMounted) return;
      setRecentClientRequests(recentRequests);
      setPendingDecisions(
        decisionResults
          .flat()
          .filter((decision) => decision.status !== "אושר")
          .map((decision) => ({
            ...decision,
            projectName:
              projectsById[decision.projectId]?.name ?? "פרויקט לא ידוע",
          }))
          .sort(
            (left, right) =>
              new Date(right.updatedAt).getTime() -
              new Date(left.updatedAt).getTime(),
          ),
      );
    }

    void loadDecisionMetrics();
    const unsubscribe = decisionService.subscribe(() => {
      void loadDecisionMetrics();
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [projects, projectsById]);

  useEffect(() => {
    let isMounted = true;

    async function loadBudgetMetrics() {
      const overBudgetProjects =
        await budgetService.listOverBudgetProjects(projects);
      const overBudgetWithSummary = await Promise.all(
        overBudgetProjects.map(async (project) => {
          const summary = await budgetService.getSummaryByProject(
            project.id,
            project.budgetPlanned,
          );
          return {
            projectId: project.id,
            projectName: project.name,
            planned: summary.planned,
            committed: summary.committed,
            overBy: Math.max(0, summary.committed - summary.planned),
          };
        }),
      );

      if (!isMounted) return;
      setOverBudgetProjects(overBudgetWithSummary);
    }

    void loadBudgetMetrics();
    const unsubscribe = budgetService.subscribe(() => {
      void loadBudgetMetrics();
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [projects]);

  useEffect(() => {
    let isMounted = true;

    async function loadMeetingAndActivityData() {
      const projectIds = projects.map((project) => project.id);

      const [meetingResults, activityResults] = await Promise.all([
        meetingService.listUpcoming(scopedStudioId),
        Promise.all(
          projectIds.map((projectId) =>
            activityService.listByProject(projectId, "designer"),
          ),
        ),
      ]);

      if (!isMounted) return;

      setUpcomingMeetings(
        getUpcomingPlannedMeetings(meetingResults)
          .filter((meeting) => projectsById[meeting.projectId])
          .map((meeting) => ({
            ...meeting,
            projectName:
              projectsById[meeting.projectId]?.name ?? "פרויקט לא ידוע",
          })),
      );

      setRecentUpdates(
        activityResults
          .flat()
          .filter((activity) => projectsById[activity.projectId])
          .map((activity) => ({
            ...activity,
            projectName:
              projectsById[activity.projectId]?.name ?? "פרויקט לא ידוע",
          }))
          .sort(
            (left, right) =>
              new Date(right.createdAt).getTime() -
              new Date(left.createdAt).getTime(),
          ),
      );
    }

    void loadMeetingAndActivityData();
    const projectIds = projects.map((project) => project.id);

    const unsubscribeMeetings = meetingService.subscribeByProjects(
      projectIds,
      scopedStudioId ?? "",
      () => {
        void loadMeetingAndActivityData();
      },
    );
    const unsubscribeActivities = activityService.subscribe(() => {
      void loadMeetingAndActivityData();
    });

    return () => {
      isMounted = false;
      unsubscribeMeetings();
      unsubscribeActivities();
    };
  }, [projects, projectsById, scopedStudioId]);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex-1 text-center">
          <h1
            className="
font-heading text-5xl font-extrabold tracking-[-0.03em] leading-none bg-gradient-to-l from-[#6b4f3f] via-[#c49a6c] to-[#f6ead9] bg-clip-text text-transparent
          "
            style={{
              filter: "drop-shadow(0 1px 1px rgba(0,0,0,0.30))",
            }}
          >
            שלום {userName}
          </h1>
          <p className="mt-1 text-[#2e2016]">
            הנה סקירה של הפרויקטים והמשימות שלך להיום.
          </p>
        </div>
      </div>

      <NewProjectDialog
        open={isNewProjectOpen}
        onOpenChange={setIsNewProjectOpen}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          className="text-right"
          onClick={() => setActiveNav("projects")}
        >
          <StatCard
            label="פרויקטים פעילים"
            value={activeProjectsCount}
            icon={FolderKanban}
            accent="rose"
          />
        </button>
        <button
          type="button"
          className="text-right"
          onClick={() => setIsUpcomingMeetingsDialogOpen(true)}
        >
          <StatCard
            label="פגישות קרובות"
            value={visibleUpcomingMeetings.length}
            icon={CalendarClock}
            accent="turquoise"
          />
        </button>
        <button
          type="button"
          className="text-right"
          onClick={() => setIsPendingDecisionsDialogOpen(true)}
        >
          <StatCard
            label="החלטות ממתינות"
            value={visiblePendingDecisions.length}
            icon={CheckSquare}
            accent="mocha"
          />
        </button>
        <button
          type="button"
          className="text-right"
          onClick={() => setIsBudgetOverrunsDialogOpen(true)}
        >
          <StatCard
            label="חריגות תקציב"
            value={visibleOverBudgetProjects.length}
            icon={AlertTriangle}
            accent="pink"
          />
        </button>
      </div>

      <Dialog
        open={isUpcomingMeetingsDialogOpen}
        onOpenChange={setIsUpcomingMeetingsDialogOpen}
      >
        <DialogContent
          dir="rtl"
          className="max-h-[80vh] overflow-hidden text-right"
        >
          <DialogHeader>
            <DialogTitle>פגישות קרובות</DialogTitle>
            <DialogDescription>רשימת הפגישות הקרובות.</DialogDescription>
          </DialogHeader>

          <div dir="ltr" className="max-h-96 overflow-y-auto pr-1">
            <div dir="rtl" className="space-y-3">
              {visibleUpcomingMeetings.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  אין פגישות קרובות
                </p>
              ) : (
                visibleUpcomingMeetings.map((meeting) => (
                  <div
                    key={meeting.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3"
                  >
                    <div className="space-y-1">
                      <p className="font-medium">{meeting.type}</p>
                      <p className="text-sm text-muted-foreground">
                        {meeting.projectName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {meeting.date} · {meeting.time}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        openProject(meeting.projectId, "meetings");
                        setIsUpcomingMeetingsDialogOpen(false);
                      }}
                    >
                      פתח פרויקט
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isPendingDecisionsDialogOpen}
        onOpenChange={setIsPendingDecisionsDialogOpen}
      >
        <DialogContent
          dir="rtl"
          className="max-h-[80vh] overflow-hidden text-right"
        >
          <DialogHeader>
            <DialogTitle>החלטות ממתינות</DialogTitle>
            <DialogDescription>החלטות ממתינות לאישור.</DialogDescription>
          </DialogHeader>

          <div dir="ltr" className="max-h-96 overflow-y-auto pr-1">
            <div dir="rtl" className="space-y-3">
              {visiblePendingDecisions.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  אין החלטות ממתינות
                </p>
              ) : (
                visiblePendingDecisions.map((decision) => (
                  <div
                    key={decision.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3"
                  >
                    <div className="space-y-1">
                      <p className="font-medium">{decision.title}</p>
                      <p className="text-sm text-muted-foreground">
                        {decision.projectName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatActivityTime(decision.updatedAt)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        openProject(decision.projectId, "decisions");
                        setIsPendingDecisionsDialogOpen(false);
                      }}
                    >
                      פתח החלטות
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isBudgetOverrunsDialogOpen}
        onOpenChange={setIsBudgetOverrunsDialogOpen}
      >
        <DialogContent
          dir="rtl"
          className="max-h-[80vh] overflow-hidden text-right"
        >
          <DialogHeader>
            <DialogTitle>חריגות תקציב</DialogTitle>
            <DialogDescription>פרויקטים בחריגת תקציב.</DialogDescription>
          </DialogHeader>

          <div dir="ltr" className="max-h-96 overflow-y-auto pr-1">
            <div dir="rtl" className="space-y-3">
              {visibleOverBudgetProjects.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  אין חריגות תקציב
                </p>
              ) : (
                visibleOverBudgetProjects.map((project) => (
                  <div
                    key={project.projectId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3"
                  >
                    <div className="space-y-1">
                      <p className="font-medium">{project.projectName}</p>
                      <p className="text-sm text-muted-foreground">
                        מתוכנן: {formatCurrency(project.planned)}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        בשימוש: {formatCurrency(project.committed)}
                      </p>
                      <p className="text-xs text-destructive">
                        חריגה: {formatCurrency(project.overBy)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        openProject(project.projectId, "budget");
                        setIsBudgetOverrunsDialogOpen(false);
                      }}
                    >
                      פתח תקציב
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <CalendarClock className="size-5 text-icon-neutral" />
              פגישות קרובות
            </CardTitle>
          </CardHeader>
          <CardContent>
            {visibleUpcomingMeetings.length === 0 ? (
              <p className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
                אין כרגע פגישות קרובות.
              </p>
            ) : (
              <div dir="ltr" className="max-h-64 overflow-y-auto pr-1">
                <div dir="rtl" className="space-y-3">
                  {visibleUpcomingMeetings.map((meeting) => (
                    <div
                      key={meeting.id}
                      className="flex items-center justify-between rounded-xl border border-border bg-muted/40 p-4"
                    >
                      <div>
                        <p className="font-medium">{meeting.type}</p>
                        <p className="text-sm text-muted-foreground">
                          {meeting.projectName}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {meeting.date} · {meeting.time}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={meeting.status} />
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            openProject(meeting.projectId, "meetings")
                          }
                        >
                          פתח פגישות
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <MessageSquare className="size-5 text-icon-neutral" />
              בקשות אחרונות מלקוחות
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentClientRequests.length === 0 ? (
              <p className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
                אין כרגע בקשות שינוי מלקוחות.
              </p>
            ) : (
              <div dir="ltr" className="max-h-64 overflow-y-auto pr-1">
                <div dir="rtl" className="space-y-3">
                  {recentClientRequests.map((request) => {
                    const projectClientName = getProjectClientLabel(
                      request.projectId,
                    );
                    return (
                      <div
                        key={request.id}
                        className="rounded-xl border border-border bg-muted/40 p-4"
                      >
                        <div className="flex items-center justify-between">
                          <p className="font-medium">{projectClientName}</p>
                          <span className="text-xs text-muted-foreground">
                            {formatRequestTime(request.changeRequestedAt)}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {request.title}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground text-pretty">
                          {request.changeRequestComment}
                        </p>
                        <div className="mt-3">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              openProject(request.projectId, "decisions")
                            }
                          >
                            פתח החלטות
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-lg">
            <MessageSquare className="size-5 text-icon-neutral" />
            עדכונים אחרונים
          </CardTitle>
          <Button
            size="sm"
            variant="clearAction"
            disabled={visibleRecentUpdates.length === 0}
            onClick={() => void handleClearRecentUpdates()}
          >
            נקה הכל
          </Button>
        </CardHeader>
        <CardContent>
          {visibleRecentUpdates.length === 0 ? (
            <p className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
              אין עדכונים אחרונים להצגה.
            </p>
          ) : (
            <div dir="ltr" className="max-h-80 overflow-y-auto pr-1">
              <ul dir="rtl" className="space-y-3">
                {visibleRecentUpdates.map((activity) => {
                  const meetingActivity = isMeetingActivity(activity);
                  const decisionActivity = isDecisionActivity(activity);
                  const visualizationUploadActivity =
                    isVisualizationUploadActivity(activity);
                  return (
                    <li
                      key={activity.id}
                      className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-muted/40 p-4"
                    >
                      <div className="space-y-1">
                        <p className="font-medium text-foreground/90">
                          {activity.message}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {activity.projectName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          {formatActivityTime(activity.createdAt)}
                        </span>
                        {activity.projectId ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              openProject(
                                activity.projectId,
                                visualizationUploadActivity
                                  ? "visualizations"
                                  : meetingActivity
                                    ? "meetings"
                                    : decisionActivity
                                      ? "decisions"
                                      : undefined,
                              )
                            }
                          >
                            {visualizationUploadActivity
                              ? "פתח הדמיות"
                              : meetingActivity
                                ? "פתח פגישות"
                                : decisionActivity
                                  ? "פתח החלטות"
                                  : "פתח פרויקט"}
                          </Button>
                        ) : null}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void handleDismissItem(
                              "dashboard-activity-update",
                              activity.id,
                              activity.projectId,
                            )
                          }
                        >
                          סמן כנקרא
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
