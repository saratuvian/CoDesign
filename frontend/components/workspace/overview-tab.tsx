"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarClock, CheckSquare, ClipboardList, Flag } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { useApp } from "@/lib/app-context";
import {
  budgetService,
  canClientAccessMeeting,
  decisionService,
  getUpcomingPlannedMeetings,
  meetingService,
  type BudgetSummary,
} from "@/lib/services";
import type { Decision, Meeting, Project } from "@/lib/types";
import { Progress } from "@/components/ui/progress";

function formatMeetingDateTime(meeting: Meeting): string {
  return `${meeting.date} · ${meeting.time}`;
}

export function OverviewTab({ project }: { project: Project }) {
  const {
    role,
    authUser,
    clients,
    projectMembers,
    getProjectClientIds,
    getProjectClientLabel,
    studioId,
  } = useApp();
  const scopedStudioId = studioId ?? project.studioId;
  const [pendingDecisions, setPendingDecisions] = useState<Decision[]>([]);
  const [isLoadingPendingDecisions, setIsLoadingPendingDecisions] =
    useState(true);
  const [upcomingMeetings, setUpcomingMeetings] = useState<Meeting[]>([]);
  const [upcomingMeetingCount, setUpcomingMeetingCount] = useState(0);
  const [allMeetings, setAllMeetings] = useState<Meeting[]>([]);
  const [isLoadingUpcomingMeetings, setIsLoadingUpcomingMeetings] =
    useState(true);
  const [budgetSummary, setBudgetSummary] = useState<BudgetSummary | null>(
    null,
  );
  const [isLoadingBudgetSummary, setIsLoadingBudgetSummary] = useState(true);
  const projectClientIds = useMemo(
    () => getProjectClientIds(project.id),
    [getProjectClientIds, project.id],
  );
  const resolvedClientId = useMemo(() => {
    if (!authUser || role !== "client") {
      return null;
    }

    const memberClientId = projectMembers
      .find(
        (projectMember) =>
          projectMember.projectId === project.id &&
          projectMember.userUid === authUser.uid &&
          projectMember.role === "client" &&
          projectMember.isActive,
      )
      ?.clientId?.trim();
    if (memberClientId) {
      return memberClientId;
    }

    const linkedClient = clients.find(
      (client) => client.linkedUserUid === authUser.uid,
    );
    if (linkedClient?.id) {
      return linkedClient.id;
    }

    return null;
  }, [authUser, clients, project.id, projectMembers, role, studioId]);
  const currentPhase =
    project.phases.find((p) => p.progress > 0 && p.progress < 100) ??
    project.phases[0];
  const clientLabel = getProjectClientLabel(project.id);
  const statusWorkflow: Project["status"][] = [
    "אפיון",
    "בעיצוב",
    "בביצוע",
    "הדמיות",
    "מסירה",
    "הושלם",
  ];
  const statusIndex = statusWorkflow.indexOf(project.status);
  const nextStage =
    statusIndex >= 0 && statusIndex < statusWorkflow.length - 1
      ? statusWorkflow[statusIndex + 1]
      : null;

  const summarySentences: string[] = [];
  const locationPart = project.location?.trim()
    ? ` במיקום ${project.location.trim()}`
    : "";
  summarySentences.push(
    `הפרויקט '${project.name}' עבור ${clientLabel} נמצא בשלב ${project.status}${locationPart}.`,
  );
  summarySentences.push(
    `התקציב המתוכנן הוא ₪${project.budgetPlanned.toLocaleString("he-IL")} ומתוכו נוצלו ₪${(budgetSummary?.committed ?? project.budgetUsed).toLocaleString("he-IL")}.`,
  );

  const pendingDecisionsCount = pendingDecisions.length;
  if (upcomingMeetingCount === 0 && pendingDecisionsCount === 0) {
    summarySentences.push("כרגע אין פגישות מתוכננות ואין החלטות פתוחות.");
  } else {
    const availabilityParts: string[] = [];
    if (upcomingMeetingCount > 0) {
      if (upcomingMeetingCount === 1) {
        availabilityParts.push("יש פגישה קרובה אחת.");
      } else {
        availabilityParts.push(`יש ${upcomingMeetingCount} פגישות קרובות.`);
      }
    }
    if (pendingDecisionsCount > 0) {
      availabilityParts.push(`ממתינות ${pendingDecisionsCount} החלטות לאישור.`);
    }
    summarySentences.push(availabilityParts.join(" "));
  }

  if (project.status === "הושלם") {
    summarySentences.push("הפרויקט הושלם.");
  } else if (nextStage) {
    summarySentences.push(`השלב הבא: ${nextStage}.`);
  }

  const projectSummary = summarySentences.join(" ");

  useEffect(() => {
    let isMounted = true;

    async function loadPendingDecisions() {
      setIsLoadingPendingDecisions(true);
      const nextDecisions = await decisionService.listByProject(project.id);
      if (!isMounted) return;
      setPendingDecisions(
        nextDecisions.filter((decision) => decision.status !== "אושר"),
      );
      setIsLoadingPendingDecisions(false);
    }

    void loadPendingDecisions();
    const unsubscribe = decisionService.subscribe(() => {
      void loadPendingDecisions();
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [project.id]);

  useEffect(() => {
    let isMounted = true;

    async function loadBudgetSummary() {
      setIsLoadingBudgetSummary(true);
      const nextSummary = await budgetService.getSummaryByProject(
        project.id,
        project.budgetPlanned,
      );

      if (!isMounted) return;
      setBudgetSummary(nextSummary);
      setIsLoadingBudgetSummary(false);
    }

    void loadBudgetSummary();
    const unsubscribe = budgetService.subscribe(() => {
      void loadBudgetSummary();
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [project.id, project.budgetPlanned]);

  const currentBudgetSummary: BudgetSummary = budgetSummary ?? {
    planned: project.budgetPlanned,
    committed: 0,
    paid: 0,
    remaining: project.budgetPlanned,
    utilizationPct: 0,
    isOverBudget: false,
  };

  useEffect(() => {
    let isMounted = true;

    async function loadUpcomingMeetings() {
      setIsLoadingUpcomingMeetings(true);
      const nextMeetings = await meetingService.listByProject(
        project.id,
        scopedStudioId,
      );
      if (!isMounted) return;
      const visibleMeetings =
        role === "client"
          ? nextMeetings.filter((meeting) =>
              canClientAccessMeeting(
                meeting,
                resolvedClientId,
                projectClientIds,
              ),
            )
          : nextMeetings;
      const upcoming = getUpcomingPlannedMeetings(visibleMeetings);
      setAllMeetings(visibleMeetings);
      setUpcomingMeetingCount(upcoming.length);
      setUpcomingMeetings(upcoming.slice(0, 3));
      setIsLoadingUpcomingMeetings(false);
    }

    void loadUpcomingMeetings();
    const unsubscribe = meetingService.subscribeByProject(
      project.id,
      scopedStudioId,
      () => {
        void loadUpcomingMeetings();
      },
    );

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [project.id, projectClientIds, resolvedClientId, role, scopedStudioId]);

  const isLoadingAttention =
    isLoadingPendingDecisions ||
    isLoadingUpcomingMeetings ||
    isLoadingBudgetSummary;

  const visiblePendingDecisions = useMemo(
    () => pendingDecisions.slice(0, 5),
    [pendingDecisions],
  );

  const attentionItems: string[] = [];
  if (!isLoadingAttention) {
    if (pendingDecisions.length > 0) {
      attentionItems.push(`ממתינות ${pendingDecisions.length} החלטות לאישור`);
    }
    if (upcomingMeetingCount === 0) {
      attentionItems.push("אין פגישה קרובה מתוכננת");
    }
    if (currentBudgetSummary.isOverBudget) {
      attentionItems.push("התקציב חורג מהתכנון");
    }
    if (
      allMeetings.some(
        (m) =>
          m.status === "בוצעה" &&
          !m.summary &&
          (!m.followUps || m.followUps.length === 0),
      )
    ) {
      attentionItems.push("יש פגישות שהושלמו ללא סיכום");
    }
    if (
      allMeetings.some(
        (m) => m.clientResponse === "ממתין לאישור" && m.status === "מתוכננת",
      )
    ) {
      attentionItems.push("יש פגישות שממתינות לאישור לקוח");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ClipboardList className="size-5 text-icon-neutral" />
            סיכום הפרויקט
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="leading-relaxed text-foreground/90 text-pretty">
            {projectSummary}
          </p>
          <div className="flex items-center gap-3 rounded-xl bg-muted/50 p-4">
            <Flag className="size-5 text-icon-neutral" />
            <div>
              <p className="text-sm text-muted-foreground">שלב נוכחי</p>
              <p className="font-semibold">{currentPhase.label}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
          <CardTitle className="text-lg">תקציב</CardTitle>
          {currentBudgetSummary.isOverBudget ? (
            <span className="rounded-full bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive">
              חריגה
            </span>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoadingBudgetSummary ? (
            <p className="text-sm text-muted-foreground">טוען תקציב...</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-muted-foreground">מתוכנן</p>
                  <p className="font-medium">
                    ₪{currentBudgetSummary.planned.toLocaleString("he-IL")}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">התחייבויות</p>
                  <p className="font-medium">
                    ₪{currentBudgetSummary.committed.toLocaleString("he-IL")}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">שולם</p>
                  <p className="font-medium">
                    ₪{currentBudgetSummary.paid.toLocaleString("he-IL")}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">יתרה</p>
                  <p
                    className={
                      currentBudgetSummary.remaining < 0
                        ? "font-medium text-destructive"
                        : "font-medium"
                    }
                  >
                    ₪{currentBudgetSummary.remaining.toLocaleString("he-IL")}
                  </p>
                </div>
              </div>
              <Progress
                value={Math.min(currentBudgetSummary.utilizationPct, 100)}
              />
              <p
                className={
                  currentBudgetSummary.isOverBudget
                    ? "text-sm font-medium text-destructive"
                    : "text-sm text-muted-foreground"
                }
              >
                {currentBudgetSummary.isOverBudget
                  ? "הפרויקט חרג מהתקציב המתוכנן"
                  : `${Math.round(currentBudgetSummary.utilizationPct)}% נוצלו מהתקציב`}
              </p>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <CalendarClock className="size-5 text-icon-neutral" />
            פגישות הבאות
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoadingUpcomingMeetings ? (
            <p className="text-sm text-muted-foreground">טוען פגישות...</p>
          ) : upcomingMeetings.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              אין כרגע פגישות מתוכננות להמשך הפרויקט.
            </p>
          ) : (
            upcomingMeetings.map((meeting) => (
              <div key={meeting.id} className="space-y-1">
                <p className="font-semibold">{meeting.type}</p>
                <p className="text-sm text-muted-foreground">
                  {formatMeetingDateTime(meeting)}
                </p>
                {meeting.notes ? (
                  <p className="text-sm text-muted-foreground text-pretty">
                    {meeting.notes}
                  </p>
                ) : meeting.location ? (
                  <p className="text-sm text-muted-foreground text-pretty">
                    {meeting.location}
                  </p>
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <CheckSquare className="size-5 text-icon-neutral" />
            דורש טיפול
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoadingAttention ? (
            <p className="text-sm text-muted-foreground">טוען...</p>
          ) : attentionItems.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              אין פעולות הדורשות טיפול כרגע.
            </p>
          ) : (
            <ul className="space-y-3">
              {attentionItems.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span className="mt-1 size-2 shrink-0 rounded-full bg-primary" />
                  <span className="text-sm text-foreground/90 text-pretty">
                    {item}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">החלטות ממתינות</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoadingPendingDecisions ? (
            <p className="text-sm text-muted-foreground">טוען החלטות...</p>
          ) : visiblePendingDecisions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              אין כרגע החלטות ממתינות.
            </p>
          ) : (
            visiblePendingDecisions.map((decision) => (
              <div
                key={decision.id}
                className="flex items-center justify-between"
              >
                <span className="text-sm">{decision.title}</span>
                <StatusBadge status={decision.status} />
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
