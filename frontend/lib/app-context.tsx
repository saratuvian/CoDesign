"use client";

// ============================================================================
// CoDesign - App State (lightweight, no external state library)
// Holds the demo navigation state: role, active nav section, and open project.
// Replace the `login` mock with real auth (Firebase Auth) later.
// ============================================================================

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User as FirebaseUser,
} from "firebase/auth";
import type {
  Client,
  Phase,
  Project,
  ProjectClient,
  ProjectMember,
  ProjectStatus,
  Role,
  UserProfile,
} from "./types";
import { auth, firebaseConfigured } from "./firebase";
import { clientService } from "./client-service";
import {
  ensureClientProfileFromMatchedClient,
  subscribeToUserProfile,
} from "./user-service";
import {
  projectService,
  projectClientService,
  projectMemberService,
  type ReplaceProjectMemberInput,
} from "./services";

type Screen = "login" | "app";

interface AppState {
  screen: Screen;
  authUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  authLoading: boolean;
  studioId: string | null;
  role: Role;
  userName: string;
  activeNav: string;
  projectId: string | null;
  projectInitialTab: string | null;
  projects: Project[];
  clients: Client[];
  projectClients: ProjectClient[];
  projectMembers: ProjectMember[];
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setActiveNav: (key: string) => void;
  openProject: (id: string, initialTab?: string) => void;
  clearProjectInitialTab: () => void;
  getProjectClientIds: (projectId: string) => string[];
  getProjectClients: (projectId: string) => Client[];
  getProjectClientLabel: (projectId: string) => string;
  createClient: (input: CreateClientInput) => void;
  createProject: (input: CreateProjectInput) => Project;
  updateProject: (id: string, patch: UpdateProjectInput) => void;
  deleteProject: (id: string) => void;
  updateClient: (id: string, patch: UpdateClientInput) => void;
  deleteClient: (id: string) => void;
}

const AppContext = createContext<AppState | null>(null);
export interface CreateClientInput {
  fullName: string;
  phone: string;
  email?: string;
  companyName?: string;
  notes?: string;
}

export interface UpdateClientInput {
  fullName: string;
  phone: string;
  email?: string;
  companyName?: string;
  notes?: string;
}

export interface CreateProjectInput {
  name: string;
  clientIds: string[];
  status?: ProjectStatus;
  budgetPlanned?: number;
  location?: string;
  nextPhaseNote?: string;
  coverImage?: string;
}

export interface UpdateProjectInput {
  name: string;
  clientIds: string[];
  status: ProjectStatus;
  budgetPlanned?: number;
  location?: string;
  nextPhaseNote?: string;
  coverImage?: string;
}

const defaultPhases: Phase[] = [
  { key: "characterization", label: "אפיון", progress: 0 },
  { key: "moodboard", label: "Moodboard", progress: 0 },
  { key: "visualization", label: "הדמיות", progress: 0 },
  { key: "decisions", label: "החלטות", progress: 0 },
  { key: "delivery", label: "מסירה", progress: 0 },
];

function getDefaultNextPhaseNoteByStatus(status: ProjectStatus): string {
  const nextPhaseByStatus: Record<ProjectStatus, string> = {
    אפיון: "השלב הבא: בעיצוב",
    בעיצוב: "השלב הבא: בביצוע",
    בביצוע: "השלב הבא: הדמיות",
    הדמיות: "השלב הבא: מסירה",
    מסירה: "השלב הבא: הושלם",
    הושלם: "הפרויקט הושלם",
  };

  return nextPhaseByStatus[status];
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [screen, setScreen] = useState<Screen>("login");
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [activeNav, setActiveNav] = useState("dashboard");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [projectInitialTab, setProjectInitialTab] = useState<string | null>(
    null,
  );
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [projectClients, setProjectClients] = useState<ProjectClient[]>([]);
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);
  const role: Role = userProfile?.role ?? "client";
  const userName = userProfile?.displayName?.trim() || "משתמש";
  const studioId = userProfile?.studioId ?? null;

  const getProjectClientIds = useCallback(
    (projectId: string) =>
      projectClients
        .filter((projectClient) => projectClient.projectId === projectId)
        .map((projectClient) => projectClient.clientId),
    [projectClients],
  );

  const getProjectClients = useCallback(
    (projectId: string) => {
      const clientsById = new Map(clients.map((client) => [client.id, client]));
      return getProjectClientIds(projectId)
        .map((clientId) => clientsById.get(clientId))
        .filter((client): client is Client => Boolean(client));
    },
    [clients, getProjectClientIds],
  );

  const getProjectClientLabel = useCallback(
    (projectId: string) => {
      const relatedClients = getProjectClients(projectId);
      if (relatedClients.length === 0) {
        return "ללא לקוח משויך";
      }
      if (relatedClients.length === 1) {
        return relatedClients[0].fullName;
      }
      if (relatedClients.length === 2) {
        return `${relatedClients[0].fullName}, ${relatedClients[1].fullName}`;
      }
      return `${relatedClients[0].fullName} + ${relatedClients.length - 1} נוספים`;
    },
    [getProjectClients],
  );

  const syncProjectClients = useCallback(
    (projectId: string, nextProjectClients: ProjectClient[]) => {
      setProjectClients((prev) => [
        ...prev.filter(
          (projectClient) => projectClient.projectId !== projectId,
        ),
        ...nextProjectClients,
      ]);
    },
    [],
  );

  const syncProjectMembers = useCallback(
    (projectId: string, nextProjectMembers: ProjectMember[]) => {
      setProjectMembers((prev) => [
        ...prev.filter(
          (projectMember) => projectMember.projectId !== projectId,
        ),
        ...nextProjectMembers,
      ]);
    },
    [],
  );

  const buildProjectMemberInputs = useCallback(
    (
      targetStudioId: string,
      clientRecords: Client[],
      existingMembers: ProjectMember[],
    ): ReplaceProjectMemberInput[] => {
      const nextMembers: ReplaceProjectMemberInput[] = [];
      const seen = new Set<string>();

      const addMember = (member: ReplaceProjectMemberInput) => {
        const key = `${member.userUid}:${member.role}:${member.clientId ?? ""}`;
        if (seen.has(key)) {
          return;
        }
        seen.add(key);
        nextMembers.push(member);
      };

      const designerUserUids = authUser?.uid
        ? [authUser.uid]
        : existingMembers
            .filter((member) => member.role === "designer")
            .map((member) => member.userUid);

      designerUserUids.forEach((userUid) => {
        addMember({
          studioId: targetStudioId,
          userUid,
          role: "designer",
          isActive: true,
        });
      });

      clientRecords.forEach((client) => {
        if (!client.linkedUserUid) {
          return;
        }

        addMember({
          studioId: targetStudioId,
          userUid: client.linkedUserUid,
          role: "client",
          clientId: client.id,
          isActive: true,
        });
      });

      return nextMembers;
    },
    [authUser],
  );

  useEffect(() => {
    if (!firebaseConfigured || !auth) {
      setAuthUser(null);
      setUserProfile(null);
      setScreen("login");
      setAuthLoading(false);
      return;
    }

    let profileUnsubscribe: (() => void) | null = null;

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setAuthUser(nextUser);

      if (profileUnsubscribe) {
        profileUnsubscribe();
        profileUnsubscribe = null;
      }

      if (!nextUser) {
        setUserProfile(null);
        setScreen("login");
        setAuthLoading(false);
        return;
      }

      setAuthLoading(true);
      void (async () => {
        try {
          await ensureClientProfileFromMatchedClient(nextUser);
        } catch (error) {
          console.error(
            "[auth] ensureClientProfileFromMatchedClient failed",
            error,
          );
        }

        if (auth?.currentUser?.uid !== nextUser.uid) {
          return;
        }

        profileUnsubscribe = subscribeToUserProfile(nextUser.uid, (profile) => {
          setUserProfile(profile);
          setScreen(profile ? "app" : "login");
          setAuthLoading(false);
        });
      })();
    });

    return () => {
      if (profileUnsubscribe) {
        profileUnsubscribe();
      }
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!studioId) {
      setClients([]);
      return;
    }

    return clientService.subscribeByStudio(studioId, (nextClients) => {
      setClients(nextClients);
    });
  }, [studioId]);

  useEffect(() => {
    if (!studioId) {
      setProjects([]);
      setProjectClients([]);
      setProjectMembers([]);
      return;
    }

    let cancelled = false;

    const loadProjectDomain = async () => {
      const [nextProjects, nextProjectClients, nextProjectMembers] =
        await Promise.all([
          projectService.list(studioId),
          projectClientService.listByStudio(studioId),
          projectMemberService.listByStudio(studioId),
        ]);

      if (cancelled) {
        return;
      }

      setProjects(nextProjects);
      setProjectClients(nextProjectClients);
      setProjectMembers(nextProjectMembers);
    };

    void loadProjectDomain();

    return () => {
      cancelled = true;
    };
  }, [studioId]);

  // One-time repair of stale projectClients for demo/local data.
  // Runs when a designer session starts. Idempotent – skips if clientIds are valid.
  useEffect(() => {
    if (!studioId || role !== "designer") return;

    const repairProjectClientIds = async () => {
      try {
        const result =
          await projectClientService.repairStaleClientIds(studioId);
        if (result.repaired > 0) {
          const nextProjectClients =
            await projectClientService.listByStudio(studioId);
          setProjectClients(nextProjectClients);
        }
      } catch (error) {
        console.error("[repair] repairStaleClientIds failed", error);
      }
    };

    void repairProjectClientIds();
  }, [studioId, role]);

  useEffect(() => {
    if (!authUser || !userProfile) {
      return;
    }
    if (userProfile.role !== "client") {
      return;
    }

    const email = userProfile.email?.trim();
    const targetStudioId = userProfile.studioId?.trim();
    if (!email || !targetStudioId) {
      return;
    }

    let cancelled = false;

    const autoLinkClientMembership = async () => {
      try {
        const linkedClient = await clientService.linkClientUserByEmail(
          authUser.uid,
          email,
          targetStudioId,
        );
        if (!linkedClient || cancelled) {
          return;
        }
        const refreshedProjectMembers =
          await projectMemberService.listByStudio(targetStudioId);
        if (!cancelled) {
          setProjectMembers(refreshedProjectMembers);
        }
      } catch (error) {
        console.error("[auto-link] autoLinkClientMembership failed", {
          code:
            typeof error === "object" && error !== null && "code" in error
              ? (error as { code?: unknown }).code
              : undefined,
          message: error instanceof Error ? error.message : String(error),
          error,
        });
      }
    };

    void autoLinkClientMembership();

    return () => {
      cancelled = true;
    };
  }, [authUser, userProfile]);

  const login = useCallback(async (email: string, password: string) => {
    if (!auth) {
      throw new Error(
        "Firebase is not configured. Please set NEXT_PUBLIC_FIREBASE_* variables.",
      );
    }

    await signInWithEmailAndPassword(auth, email, password);
    setActiveNav("dashboard");
    setProjectId(null);
    setProjectInitialTab(null);
  }, []);

  const logout = useCallback(async () => {
    if (!auth) return;
    await signOut(auth);
    setProjectId(null);
    setActiveNav("dashboard");
    setProjectInitialTab(null);
  }, []);

  const openProject = useCallback((id: string, initialTab?: string) => {
    setProjectId(id);
    setProjectInitialTab(initialTab ?? null);
    setActiveNav("project");
  }, []);

  const clearProjectInitialTab = useCallback(() => {
    setProjectInitialTab(null);
  }, []);

  const createClient = useCallback(
    (input: CreateClientInput) => {
      if (!studioId) return;

      void clientService.create({
        studioId,
        fullName: input.fullName.trim(),
        phone: input.phone.trim(),
        email: input.email?.trim() || undefined,
        companyName: input.companyName?.trim() || undefined,
        notes: input.notes?.trim() || undefined,
      });
    },
    [studioId],
  );

  const createProject = useCallback(
    (input: CreateProjectInput) => {
      if (!studioId) {
        throw new Error("Studio is required to create a project");
      }

      const uniqueClientIds = Array.from(new Set(input.clientIds));
      if (uniqueClientIds.length === 0) {
        throw new Error("At least one client must be selected");
      }

      const selectedClients = uniqueClientIds.map((clientId) => {
        const selectedClient = clients.find((client) => client.id === clientId);
        if (!selectedClient) {
          throw new Error("Selected client not found");
        }
        return selectedClient;
      });

      const projectId = projectService.createId();
      const projectStatus = input.status ?? "אפיון";
      const project: Project = {
        id: projectId,
        studioId,
        name: input.name.trim(),
        status: projectStatus,
        updatedAt: new Date().toISOString(),
        coverImage: input.coverImage?.trim() || undefined,
        location: input.location?.trim() || undefined,
        budgetPlanned: input.budgetPlanned ?? 0,
        budgetUsed: 0,
        phases: defaultPhases.map((phase) => ({ ...phase })),
        nextPhaseNote:
          input.nextPhaseNote?.trim() ||
          getDefaultNextPhaseNoteByStatus(projectStatus),
      };

      setProjects((prev) => [project, ...prev]);

      const memberInputs = buildProjectMemberInputs(
        studioId,
        selectedClients,
        [],
      );
      const now = new Date().toISOString();

      syncProjectClients(
        projectId,
        uniqueClientIds.map((clientId) => ({
          id: `${projectId}_${clientId}`,
          studioId,
          projectId,
          clientId,
          createdAt: now,
          updatedAt: now,
        })),
      );

      syncProjectMembers(
        projectId,
        memberInputs.map((member) => ({
          id: `${projectId}_${member.userUid}`,
          studioId,
          projectId,
          userUid: member.userUid,
          role: member.role,
          clientId: member.clientId,
          isActive: member.isActive,
          createdAt: now,
          updatedAt: now,
        })),
      );

      void projectService
        .create({
          id: projectId,
          studioId,
          name: project.name,
          status: project.status,
          coverImage: project.coverImage,
          location: project.location,
          budgetPlanned: project.budgetPlanned,
          budgetUsed: project.budgetUsed,
          phases: project.phases,
          nextPhaseNote: project.nextPhaseNote,
          clientIds: uniqueClientIds,
          members: memberInputs,
        })
        .then(async () => {
          const [nextProjectClients, nextProjectMembers] = await Promise.all([
            projectClientService.listByProject(projectId),
            projectMemberService.listByProject(projectId),
          ]);
          syncProjectClients(projectId, nextProjectClients);
          syncProjectMembers(projectId, nextProjectMembers);
        })
        .catch((error: unknown) => {
          console.error(
            "[createProject] Firestore batch write failed – project is in local state but NOT persisted to Firestore",
            {
              projectId,
              studioId,
              clientIds: uniqueClientIds,
              memberUids: memberInputs.map((m) => m.userUid),
              code:
                typeof error === "object" && error !== null && "code" in error
                  ? (error as { code?: unknown }).code
                  : undefined,
              message: error instanceof Error ? error.message : String(error),
              error,
            },
          );
        });

      return project;
    },
    [
      buildProjectMemberInputs,
      clients,
      studioId,
      syncProjectClients,
      syncProjectMembers,
    ],
  );

  const updateProject = useCallback(
    (id: string, patch: UpdateProjectInput) => {
      const project = projects.find((item) => item.id === id);
      if (!project) {
        throw new Error("Project not found");
      }

      const uniqueClientIds = Array.from(new Set(patch.clientIds));
      if (uniqueClientIds.length === 0) {
        throw new Error("At least one client must be selected");
      }

      const selectedClients = uniqueClientIds.map((clientId) => {
        const selectedClient = clients.find((client) => client.id === clientId);
        if (!selectedClient) {
          throw new Error("Selected client not found");
        }
        return selectedClient;
      });

      setProjects((prev) =>
        prev.map((project) =>
          project.id === id
            ? {
                ...project,
                name: patch.name.trim(),
                status: patch.status,
                location: patch.location?.trim() || undefined,
                budgetPlanned: patch.budgetPlanned ?? 0,
                nextPhaseNote:
                  patch.nextPhaseNote?.trim() || "ממתין לאפיון הפרויקט",
                coverImage: patch.coverImage?.trim() || undefined,
                updatedAt: new Date().toISOString(),
              }
            : project,
        ),
      );

      const memberInputs = buildProjectMemberInputs(
        project.studioId,
        selectedClients,
        projectMembers.filter(
          (projectMember) => projectMember.projectId === id,
        ),
      );

      void projectService.update({
        id,
        studioId: project.studioId,
        name: patch.name.trim(),
        status: patch.status,
        coverImage: patch.coverImage?.trim() || undefined,
        location: patch.location?.trim() || undefined,
        budgetPlanned: patch.budgetPlanned ?? 0,
        budgetUsed: project.budgetUsed,
        phases: project.phases,
        nextPhaseNote: patch.nextPhaseNote?.trim() || "ממתין לאפיון הפרויקט",
      });

      void projectClientService
        .replaceForProject(id, uniqueClientIds, project.studioId)
        .then((nextProjectClients) => {
          syncProjectClients(id, nextProjectClients);
        });

      void projectMemberService
        .replaceForProject(id, memberInputs)
        .then((nextProjectMembers) => {
          syncProjectMembers(id, nextProjectMembers);
        });
    },
    [
      buildProjectMemberInputs,
      clients,
      projectMembers,
      projects,
      syncProjectClients,
      syncProjectMembers,
    ],
  );

  const deleteProject = useCallback((id: string) => {
    setProjects((prev) => prev.filter((project) => project.id !== id));
    setProjectClients((prev) =>
      prev.filter((projectClient) => projectClient.projectId !== id),
    );
    setProjectMembers((prev) =>
      prev.filter((projectMember) => projectMember.projectId !== id),
    );

    setProjectId((current) => {
      if (current !== id) return current;
      setProjectInitialTab(null);
      setActiveNav("dashboard");
      return null;
    });

    void projectService.deleteWithRelations(id).catch((error: unknown) => {
      console.error(
        "[deleteProject] Firestore deletion failed – local state was updated but Firestore may still contain the project",
        {
          projectId: id,
          code:
            typeof error === "object" && error !== null && "code" in error
              ? (error as { code?: unknown }).code
              : undefined,
          message: error instanceof Error ? error.message : String(error),
          error,
        },
      );
    });
  }, []);

  const updateClient = useCallback((id: string, patch: UpdateClientInput) => {
    void clientService.update(id, {
      fullName: patch.fullName.trim(),
      phone: patch.phone.trim(),
      email: patch.email?.trim() || undefined,
      companyName: patch.companyName?.trim() || undefined,
      notes: patch.notes?.trim() || undefined,
    });
  }, []);

  const deleteClient = useCallback(
    (id: string) => {
      const hasRelatedProject = projectClients.some(
        (projectClient) => projectClient.clientId === id,
      );
      if (hasRelatedProject) return;

      void clientService.delete(id);
    },
    [projectClients],
  );

  const value = useMemo<AppState>(
    () => ({
      screen,
      authUser,
      userProfile,
      authLoading,
      studioId,
      role,
      userName,
      activeNav,
      projectId,
      projectInitialTab,
      projects,
      clients,
      projectClients,
      projectMembers,
      login,
      logout,
      setActiveNav,
      openProject,
      clearProjectInitialTab,
      getProjectClientIds,
      getProjectClients,
      getProjectClientLabel,
      createClient,
      createProject,
      updateProject,
      deleteProject,
      updateClient,
      deleteClient,
    }),
    [
      screen,
      authUser,
      userProfile,
      authLoading,
      studioId,
      role,
      userName,
      activeNav,
      projectId,
      projectInitialTab,
      projects,
      clients,
      projectClients,
      projectMembers,
      login,
      logout,
      openProject,
      clearProjectInitialTab,
      getProjectClientIds,
      getProjectClients,
      getProjectClientLabel,
      createClient,
      createProject,
      updateProject,
      deleteProject,
      updateClient,
      deleteClient,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
