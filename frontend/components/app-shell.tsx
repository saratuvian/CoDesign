"use client";

import { useEffect, useMemo } from "react";
import { useApp } from "@/lib/app-context";
import { Sidebar } from "@/components/sidebar";
import { Topbar } from "@/components/topbar";
import { DesignerDashboard } from "@/components/designer-dashboard";
import { ClientDashboard } from "@/components/client-dashboard";
import { ProjectWorkspace } from "@/components/project-workspace";
import { ProjectsList } from "@/components/projects-list";
import { ClientsList } from "./clients-list";
import { SettingsPage } from "@/components/settings-page";
import { Placeholder } from "@/components/placeholder";
import { GlobalCalendar } from "./global-calendar";

export function AppShell() {
  const { role, activeNav, projectId, projects } = useApp();

  return (
    <div className="flex min-h-screen bg-background">
      {role === "designer" && <Sidebar />}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="relative flex-1 overflow-y-auto p-4 md:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 min-h-full bg-[url('/photo-1618221195710-dd6b41faaea6.avif')] bg-cover bg-center opacity-[0.80]"
            style={{
              WebkitMaskImage:
                "linear-gradient(to bottom, black 0%, rgba(0,0,0,0.70) 65%, transparent 100%)",
              maskImage:
                "linear-gradient(to bottom, black 0%, rgba(0,0,0,0.70) 65%, transparent 100%)",
            }}
          />
          <div className="relative z-10">
            <Content role={role} activeNav={activeNav} projectId={projectId} />
          </div>
        </main>
      </div>
    </div>
  );
}

function Content({
  role,
  activeNav,
  projectId,
}: {
  role: "designer" | "client";
  activeNav: string;
  projectId: string | null;
}) {
  const {
    authUser,
    userProfile,
    projects,
    clients,
    projectClients,
    projectMembers,
  } = useApp();

  const resolvedClient = useMemo(() => {
    if (!authUser || !userProfile) {
      return undefined;
    }

    const byLinkedUid = clients.find(
      (client) => client.linkedUserUid === authUser.uid,
    );
    if (byLinkedUid) {
      return byLinkedUid;
    }

    return clients.find(
      (client) =>
        client.email === userProfile.email &&
        client.studioId === userProfile.studioId,
    );
  }, [authUser, userProfile, clients]);

  const clientProjects = useMemo(() => {
    if (role !== "client" || !authUser) {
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

    const fallbackProjectIds = new Set(
      projectClients
        .filter((projectClient) => projectClient.clientId === resolvedClient.id)
        .map((projectClient) => projectClient.projectId),
    );

    return projects.filter((project) => fallbackProjectIds.has(project.id));
  }, [
    role,
    authUser,
    projectMembers,
    projects,
    resolvedClient,
    projectClients,
  ]);

  const hasSelectedClientProject =
    role === "client" &&
    Boolean(
      projectId && clientProjects.some((project) => project.id === projectId),
    );

  // Dashboard
  if (activeNav === "dashboard") {
    return role === "designer" ? <DesignerDashboard /> : <ClientDashboard />;
  }

  // Designer: list of projects
  if (role === "designer" && activeNav === "projects") {
    return <ProjectsList />;
  }

  // Open project workspace (designer drilled into a project)
  if (activeNav === "project") {
    if (role === "client") {
      return hasSelectedClientProject ? (
        <ProjectWorkspace projectId={projectId as string} />
      ) : (
        <ClientDashboard />
      );
    }

    const id = projectId ?? (projects.length > 0 ? projects[0].id : null);
    return id ? (
      <ProjectWorkspace projectId={id} />
    ) : (
      <Placeholder section="project" />
    );
  }

  // Designer global calendar should render before any tab routing.
  if (role === "designer" && activeNav === "calendar") {
    return <GlobalCalendar />;
  }

  if (activeNav === "settings") {
    return <SettingsPage />;
  }

  // Client uses dedicated nav items that map straight into the workspace.
  if (role === "client") {
    return hasSelectedClientProject ? (
      <ProjectWorkspace
        projectId={projectId as string}
        initialTab={mapNavToTab(activeNav)}
      />
    ) : (
      <ClientDashboard />
    );
  }

  // Designer-specific screens.
  if (role === "designer" && activeNav === "clients") {
    return <ClientsList />;
  }

  if (role === "designer" && activeNav === "settings") {
    return <SettingsPage />;
  }

  // Designer: workspace tabs (visualizations, files, budget, calendar, decisions, assistant)
  const tab = mapNavToTab(activeNav);
  if (role === "designer" && tab) {
    const id = projectId ?? (projects.length > 0 ? projects[0].id : null);
    return id ? (
      <ProjectWorkspace projectId={id} initialTab={tab} />
    ) : (
      <Placeholder section={activeNav} />
    );
  }

  // Designer top-level sections that aren't full screens yet.
  return <Placeholder section={activeNav} />;
}

function mapNavToTab(nav: string): string | undefined {
  const map: Record<string, string> = {
    visualizations: "visualizations",
    files: "files",
    budget: "budget",
    decisions: "decisions",
    assistant: "assistant",
  };
  return map[nav];
}
