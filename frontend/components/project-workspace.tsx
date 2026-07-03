"use client";

import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/status-badge";
import { OverviewTab } from "@/components/workspace/overview-tab";
import { VisualizationsTab } from "@/components/workspace/visualizations-tab";
import { FilesTab } from "@/components/workspace/files-tab";
import { BudgetTab } from "./workspace/budget-tab";
import { MeetingsTab } from "@/components/workspace/meetings-tab";
import { DecisionsTab } from "@/components/workspace/decisions-tab";
import { AssistantTab } from "@/components/workspace/assistant-tab";
import { useApp } from "@/lib/app-context";
import { formatHebrewRelativeTime } from "@/lib/utils";

const tabs = [
  { value: "overview", label: "סקירה" },
  { value: "visualizations", label: "הדמיות" },
  { value: "files", label: "קבצים" },
  { value: "budget", label: "תקציב" },
  { value: "meetings", label: "פגישות" },
  { value: "decisions", label: "החלטות" },
  { value: "assistant", label: "עוזר חכם" },
];

export function ProjectWorkspace({
  projectId,
  initialTab = "overview",
}: {
  projectId: string;
  initialTab?: string;
}) {
  const {
    role,
    setActiveNav,
    projects,
    projectInitialTab,
    getProjectClientLabel,
  } = useApp();
  const project = projects.find((item) => item.id === projectId) ?? null;
  const resolvedInitialTab = projectInitialTab ?? initialTab;
  const projectUpdateLabel = project
    ? formatHebrewRelativeTime(project.updatedAt)
    : "כעת";

  if (!project) {
    if (role === "client") {
      return (
        <div className="space-y-4">
          <p className="text-muted-foreground">
            לא נמצא פרויקט להצגה. בחרו פרויקט מהדשבורד.
          </p>
          <Button
            variant="outline"
            onClick={() => setActiveNav("dashboard")}
          ></Button>
        </div>
      );
    }

    return <p className="text-muted-foreground">טוען פרויקט...</p>;
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="space-y-4">
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          {role === "client" && (
            <Button
              variant="outline"
              size="sm"
              className="absolute right-0 top-0 z-10 w-fit gap-2"
              onClick={() => setActiveNav("dashboard")}
            >
              <ArrowRight className="size-4" />
            </Button>
          )}
          {role === "designer" && (
            <Button
              variant="outline"
              size="sm"
              className="absolute right-0 top-0 z-10 w-fit gap-2 px-2 text-muted-foreground"
              onClick={() => setActiveNav("projects")}
            >
              <ArrowRight className="size-4" />
            </Button>
          )}
          <div className="flex flex-1 flex-col items-center space-y-1 text-center">
            <div className="flex items-center justify-center gap-3">
              <h1 className="text-2xl font-semibold text-balance">
                {project.name}
              </h1>
              <StatusBadge status={project.status} />
            </div>
            <p className="mt-1 text-[#2e2016]">
              לקוחות: {getProjectClientLabel(project.id)} · עודכן{" "}
              {projectUpdateLabel}
            </p>
          </div>
        </div>
      </div>

      <Tabs
        key={resolvedInitialTab}
        defaultValue={resolvedInitialTab}
        className="w-full min-w-0 max-w-full"
      >
        <div className="w-full min-w-0 max-w-full overflow-x-auto rounded-full border border-border bg-background px-1 py-1.5">
          <TabsList className="w-max min-w-full flex-nowrap justify-start gap-1 rounded-full bg-background p-1">
            {tabs.map((t) => (
              <TabsTrigger
                key={t.value}
                value={t.value}
                className="shrink-0 whitespace-nowrap px-4 lg:flex-1"
              >
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="overview" className="mt-6">
          <OverviewTab project={project} />
        </TabsContent>
        <TabsContent value="visualizations" className="mt-6">
          <VisualizationsTab projectId={project.id} />
        </TabsContent>
        <TabsContent value="files" className="mt-6">
          <FilesTab projectId={project.id} />
        </TabsContent>
        <TabsContent value="budget" className="mt-6">
          <BudgetTab project={project} />
        </TabsContent>
        <TabsContent value="meetings" className="mt-6">
          <MeetingsTab projectId={project.id} />
        </TabsContent>
        <TabsContent value="decisions" className="mt-6">
          <DecisionsTab projectId={project.id} />
        </TabsContent>
        <TabsContent value="assistant" className="mt-6">
          <AssistantTab projectId={project.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
