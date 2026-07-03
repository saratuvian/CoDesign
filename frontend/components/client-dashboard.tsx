"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, CheckSquare, Folder } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { IconBadge } from "@/components/ui/icon-badge";
import { ProjectCard } from "@/components/project-card";
import { useApp } from "@/lib/app-context";
import {
  activityService,
  canClientAccessMeeting,
  dashboardDismissalService,
  getUpcomingPlannedMeetings,
  meetingService,
  decisionService,
} from "@/lib/services";
import type {
  Activity,
  DashboardDismissalItemType,
  Decision,
  Meeting,
} from "@/lib/types";

type DashboardMeetingItem = Meeting & { projectName: string };
type DashboardDecisionItem = Decision & { projectName: string };
type DashboardActivityItem = Activity & { projectName: string };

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

function formatDateTime(value: string) {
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

function formatMeetingDateTime(meeting: Meeting) {
  const parsed = new Date(
    `${meeting.date.split(".").reverse().join("-")}T${meeting.time}`,
  );
  if (Number.isNaN(parsed.getTime())) {
    return `${meeting.date} · ${meeting.time}`;
  }

  return parsed.toLocaleString("he-IL", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ClientDashboard() {
  const {
    userName,
    openProject,
    authUser,
    userProfile,
    projects,
    clients,
    projectClients,
    projectMembers,
    studioId,
  } = useApp();
  const [allMeetings, setAllMeetings] = useState<Meeting[]>([]);
  const [pendingDecisions, setPendingDecisions] = useState<
    DashboardDecisionItem[]
  >([]);
  const [recentUpdates, setRecentUpdates] = useState<DashboardActivityItem[]>(
    [],
  );
  const [dismissedItemKeys, setDismissedItemKeys] = useState<Set<string>>(
    new Set(),
  );
  const [isMeetingsDialogOpen, setIsMeetingsDialogOpen] = useState(false);
  const [isDecisionsDialogOpen, setIsDecisionsDialogOpen] = useState(false);
  const projectsSectionRef = useRef<HTMLElement | null>(null);

  const resolvedClient = useMemo(() => {
    if (!authUser) {
      return undefined;
    }

    const byLinkedUid = clients.find(
      (client) => client.linkedUserUid === authUser.uid,
    );
    return byLinkedUid;
  }, [authUser, clients]);

  const clientProjects = useMemo(() => {
    if (!authUser) {
      return [];
    }

    const memberProjectIds = new Set(
      projectMembers
        .filter(
          (projectMember) =>
            projectMember.userUid === authUser.uid &&
            projectMember.role === "client" &&
            projectMember.isActive,
        )
        .map((projectMember) => projectMember.projectId),
    );

    if (memberProjectIds.size > 0) {
      return projects.filter((project) => memberProjectIds.has(project.id));
    }

    if (!resolvedClient?.id) {
      return [];
    }

    const relatedProjectIds = new Set(
      projectClients
        .filter((projectClient) => projectClient.clientId === resolvedClient.id)
        .map((projectClient) => projectClient.projectId),
    );

    return projects.filter((project) => relatedProjectIds.has(project.id));
  }, [authUser, projectMembers, projects, resolvedClient, projectClients]);

  const projectsById = useMemo(
    () =>
      Object.fromEntries(
        clientProjects.map((project) => [project.id, project.name]),
      ),
    [clientProjects],
  );
  const currentClientUid = authUser?.uid ?? null;
  const scopedStudioId = studioId ?? clientProjects[0]?.studioId;
  const projectClientIdsByProject = useMemo(() => {
    const map = new Map<string, string[]>();

    projectClients.forEach((relation) => {
      const current = map.get(relation.projectId) ?? [];
      map.set(relation.projectId, [...current, relation.clientId]);
    });

    return map;
  }, [projectClients]);

  const upcomingMeetings = useMemo(
    () =>
      getUpcomingPlannedMeetings(allMeetings).map((meeting) => ({
        ...meeting,
        projectName: projectsById[meeting.projectId] ?? "פרויקט לא ידוע",
      })),
    [allMeetings, projectsById],
  );

  const filteredUpcomingMeetings = useMemo(
    () =>
      upcomingMeetings.filter(
        (meeting) => !dismissedItemKeys.has(`upcoming-meeting:${meeting.id}`),
      ),
    [upcomingMeetings, dismissedItemKeys],
  );

  const filteredPendingDecisions = useMemo(
    () =>
      pendingDecisions.filter(
        (decision) => !dismissedItemKeys.has(`pending-decision:${decision.id}`),
      ),
    [pendingDecisions, dismissedItemKeys],
  );

  const filteredRecentUpdates = useMemo(
    () =>
      recentUpdates.filter(
        (activity) =>
          !dismissedItemKeys.has(`dashboard-activity-update:${activity.id}`),
      ),
    [recentUpdates, dismissedItemKeys],
  );

  const visibleUpcomingMeetings = useMemo(
    () => filteredUpcomingMeetings,
    [filteredUpcomingMeetings],
  );

  const visiblePendingDecisions = useMemo(
    () => filteredPendingDecisions,
    [filteredPendingDecisions],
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
    if (!userUid || filteredRecentUpdates.length === 0) return;

    const keys = filteredRecentUpdates.map(
      (activity) => `dashboard-activity-update:${activity.id}`,
    );

    setDismissedItemKeys((current) => {
      const next = new Set(current);
      keys.forEach((key) => next.add(key));
      return next;
    });

    try {
      await Promise.all(
        filteredRecentUpdates.map((activity) =>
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

    if (clientProjects.length === 0) {
      setAllMeetings([]);
      setPendingDecisions([]);
      setRecentUpdates([]);
      return;
    }

    async function loadDashboardData() {
      const projectIds = clientProjects.map((project) => project.id);
      const [meetingResults, decisionResults, activityResults] =
        await Promise.all([
          Promise.all(
            projectIds.map((id) =>
              meetingService.listByProject(id, scopedStudioId),
            ),
          ),
          Promise.all(
            projectIds.map((id) => decisionService.listByProject(id)),
          ),
          Promise.all(
            projectIds.map((id) =>
              activityService.listByProject(
                id,
                "client",
                currentClientUid ?? undefined,
              ),
            ),
          ),
        ]);

      if (!isMounted) return;

      const nextMeetings = meetingResults.flat();
      const visibleMeetings = nextMeetings.filter((meeting) =>
        canClientAccessMeeting(
          meeting,
          resolvedClient?.id,
          projectClientIdsByProject.get(meeting.projectId) ?? [],
        ),
      );
      const nextPendingDecisions = decisionResults
        .flat()
        .filter((decision) => decision.status !== "אושר")
        .map((decision) => ({
          ...decision,
          projectName: projectsById[decision.projectId] ?? "פרויקט לא ידוע",
        }))
        .sort(
          (left, right) =>
            new Date(right.updatedAt).getTime() -
            new Date(left.updatedAt).getTime(),
        );
      const nextRecentUpdates = activityResults
        .flat()
        .map((activity) => ({
          ...activity,
          projectName: projectsById[activity.projectId] ?? "פרויקט לא ידוע",
        }))
        .sort(
          (left, right) =>
            new Date(right.createdAt).getTime() -
            new Date(left.createdAt).getTime(),
        );

      setAllMeetings(visibleMeetings);
      setPendingDecisions(nextPendingDecisions);
      setRecentUpdates(nextRecentUpdates);
    }

    void loadDashboardData();
    const projectIds = clientProjects.map((project) => project.id);

    const unsubscribeDecisions = decisionService.subscribe(() => {
      void loadDashboardData();
    });
    const unsubscribeMeetings = meetingService.subscribeByProjects(
      projectIds,
      scopedStudioId ?? "",
      () => {
        void loadDashboardData();
      },
    );
    const unsubscribeActivities = activityService.subscribe(() => {
      void loadDashboardData();
    });

    return () => {
      isMounted = false;
      unsubscribeDecisions();
      unsubscribeMeetings();
      unsubscribeActivities();
    };
  }, [
    currentClientUid,
    clientProjects,
    projectClientIdsByProject,
    projectsById,
    resolvedClient?.id,
    scopedStudioId,
  ]);

  function handleOpenProjectFromDialog(
    projectId: string,
    dialog: "meetings" | "decisions",
  ) {
    if (dialog === "meetings") {
      setIsMeetingsDialogOpen(false);
    } else {
      setIsDecisionsDialogOpen(false);
    }
    openProject(projectId, dialog === "meetings" ? "meetings" : "decisions");
  }

  function handleProjectsCardClick() {
    projectsSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  if (clientProjects.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col items-center text-center">
          <h1 className="page-title">שלום {userName}</h1>
          <p className="mt-1 text-[#2e2016]">
            כאשר ייווצרו פרויקטים משויכים, הם יופיעו כאן.
          </p>
        </div>

        <Card className="border-dashed">
          <CardContent className="py-10 text-center text-muted-foreground">
            עדיין אין פרויקטים משויכים ללקוח זה.
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col items-center text-center">
        <h1 className="page-title">שלום {userName}</h1>
        <p className="mt-1 text-[#2e2016]">
          סקירת כל הפרויקטים שלך ועדכונים חדשים.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <button
          type="button"
          className="text-right"
          onClick={handleProjectsCardClick}
        >
          <Card className="transition-shadow hover:shadow-md">
            <CardContent className="flex items-center gap-4 p-4">
              <IconBadge icon={Folder} size="sm" />
              <div>
                <p className="text-sm text-muted-foreground">פרויקטים</p>
                <p className="text-2xl font-bold">{clientProjects.length}</p>
              </div>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          className="text-right"
          onClick={() => setIsMeetingsDialogOpen(true)}
        >
          <Card className="transition-shadow hover:shadow-md">
            <CardContent className="flex items-center gap-4 p-4">
              <IconBadge icon={CalendarClock} size="sm" />
              <div>
                <p className="text-sm text-muted-foreground">פגישות קרובות</p>
                <p className="text-2xl font-bold">
                  {filteredUpcomingMeetings.length}
                </p>
              </div>
            </CardContent>
          </Card>
        </button>

        <button
          type="button"
          className="text-right"
          onClick={() => setIsDecisionsDialogOpen(true)}
        >
          <Card className="transition-shadow hover:shadow-md">
            <CardContent className="flex items-center gap-4 p-4">
              <IconBadge icon={CheckSquare} size="sm" />
              <div>
                <p className="text-sm text-muted-foreground">החלטות ממתינות</p>
                <p className="text-2xl font-bold">
                  {filteredPendingDecisions.length}
                </p>
              </div>
            </CardContent>
          </Card>
        </button>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[40rem_minmax(0,1fr)]">
        <section ref={projectsSectionRef} className="space-y-4">
          <div className="space-y-5">
            {clientProjects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onOpen={openProject}
              />
            ))}
          </div>
        </section>

        <section>
          <Card>
            <CardHeader className="flex items-center justify-between gap-3">
              <CardTitle className="font-heading text-xl font-bold">
                עדכונים אחרונים
              </CardTitle>
              <Button
                size="sm"
                variant="clearAction"
                disabled={filteredRecentUpdates.length === 0}
                onClick={() => void handleClearRecentUpdates()}
              >
                נקה הכל
              </Button>
            </CardHeader>
            <CardContent className="p-4">
              {filteredRecentUpdates.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  אין עדכונים אחרונים
                </p>
              ) : (
                <div dir="ltr" className="max-h-80 overflow-y-auto pr-1">
                  <ul dir="rtl" className="space-y-4">
                    {filteredRecentUpdates.map((activity) => {
                      const meetingActivity = isMeetingActivity(activity);
                      const decisionActivity = isDecisionActivity(activity);
                      const budgetExpenseCreatedActivity =
                        activity.type === "expense-created";
                      const visualizationUploadActivity =
                        isVisualizationUploadActivity(activity);
                      return (
                        <li
                          key={activity.id}
                          className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4 last:border-b-0 last:pb-0"
                        >
                          <div className="space-y-1">
                            <p className="text-sm font-medium text-foreground/90">
                              {activity.message}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {activity.projectName}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-xs text-muted-foreground">
                              {formatDateTime(activity.createdAt)}
                            </span>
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
                                        : budgetExpenseCreatedActivity
                                          ? "budget"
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
                                    : budgetExpenseCreatedActivity
                                      ? "צפה בתקציב"
                                      : "פתח פרויקט"}
                            </Button>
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
        </section>
      </div>

      <Dialog
        open={isDecisionsDialogOpen}
        onOpenChange={setIsDecisionsDialogOpen}
      >
        <DialogContent
          dir="rtl"
          className="max-h-[80vh] overflow-hidden text-right"
        >
          <DialogHeader>
            <DialogTitle>החלטות ממתינות</DialogTitle>
            <DialogDescription>
              כל ההחלטות הממתינות בכל הפרויקטים שלך.
            </DialogDescription>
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
                    </div>
                    <Button
                      size="sm"
                      onClick={() =>
                        handleOpenProjectFromDialog(
                          decision.projectId,
                          "decisions",
                        )
                      }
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
        open={isMeetingsDialogOpen}
        onOpenChange={setIsMeetingsDialogOpen}
      >
        <DialogContent
          dir="rtl"
          className="max-h-[80vh] overflow-hidden text-right"
        >
          <DialogHeader>
            <DialogTitle>פגישות קרובות</DialogTitle>
            <DialogDescription>
              כל הפגישות הקרובות בכל הפרויקטים שלך.
            </DialogDescription>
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
                        {formatMeetingDateTime(meeting)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() =>
                        handleOpenProjectFromDialog(
                          meeting.projectId,
                          "meetings",
                        )
                      }
                    >
                      פתח פגישות
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
