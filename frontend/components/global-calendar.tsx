"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { useApp } from "@/lib/app-context";
import {
  canClientAccessMeeting,
  getUpcomingPlannedMeetings,
  meetingService,
  type CreateMeetingInput,
  type UpdateMeetingInput,
} from "@/lib/services";
import type { Client, Meeting, Project } from "@/lib/types";
import { cn } from "@/lib/utils";

type CalendarView = "month" | "week" | "day";

interface CalendarMeetingDraft {
  projectId: string;
  type: string;
  date: string;
  time: string;
  durationMinutes: string;
  clientIds: string[];
  location: string;
  notes: string;
}

const DAY_VIEW_HOURS = Array.from({ length: 24 }, (_, index) => index);

function formatDurationLabel(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} דקות`;
  }

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  const hoursLabel = hours === 1 ? "שעה" : `${hours} שעות`;

  if (remainingMinutes === 0) {
    return hoursLabel;
  }

  return `${hoursLabel} ו-${remainingMinutes} דקות`;
}

function isValidTimeValue(value: string): boolean {
  const match = value.match(/^(\d{2}):(\d{2})$/);
  if (!match) return false;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

function storedDateToInputValue(date?: string): string {
  if (!date) return "";
  const dottedMatch = date.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (dottedMatch) {
    return `${dottedMatch[3]}-${dottedMatch[2]}-${dottedMatch[1]}`;
  }
  return date;
}

function inputDateToStoredValue(date?: string): string {
  if (!date) return "";
  const isoMatch = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
  }
  return date;
}

function parseMeetingDateTime(date: string, time: string): number | null {
  const dateMatch = date.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  const timeMatch = time.match(/^(\d{2}):(\d{2})$/);
  if (!dateMatch || !timeMatch) return null;

  return new Date(
    Number(dateMatch[3]),
    Number(dateMatch[2]) - 1,
    Number(dateMatch[1]),
    Number(timeMatch[1]),
    Number(timeMatch[2]),
    0,
    0,
  ).getTime();
}

function isSameDay(left: Date, right: Date): boolean {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

function startOfDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function addDays(date: Date, amount: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function addMonths(date: Date, amount: number): Date {
  const next = new Date(date);
  next.setDate(1);
  next.setMonth(next.getMonth() + amount);
  return next;
}

function startOfWeek(date: Date): Date {
  const next = startOfDay(date);
  next.setDate(next.getDate() - next.getDay());
  return next;
}

function startOfMonth(date: Date): Date {
  const next = startOfDay(date);
  next.setDate(1);
  return next;
}

function formatPeriodTitle(view: CalendarView, selectedDate: Date): string {
  if (view === "month") {
    return selectedDate.toLocaleDateString("he-IL", {
      month: "long",
      year: "numeric",
    });
  }

  if (view === "week") {
    const start = startOfWeek(selectedDate);
    const end = addDays(start, 6);
    return `${start.toLocaleDateString("he-IL", {
      day: "2-digit",
      month: "2-digit",
    })} - ${end.toLocaleDateString("he-IL", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    })}`;
  }

  return selectedDate.toLocaleDateString("he-IL", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function formatDayHeader(date: Date): string {
  return date.toLocaleDateString("he-IL", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });
}

function getDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getMeetingDateKey(meeting: Meeting): string {
  return storedDateToInputValue(meeting.date);
}

function sortMeetingsByTimestamp(meetings: Meeting[]): Meeting[] {
  return [...meetings].sort((left, right) => {
    const leftTime = parseMeetingDateTime(left.date, left.time);
    const rightTime = parseMeetingDateTime(right.date, right.time);
    return (
      (leftTime ?? Number.MAX_SAFE_INTEGER) -
      (rightTime ?? Number.MAX_SAFE_INTEGER)
    );
  });
}

function formatMeetingTimestamp(meeting: Meeting): string {
  return `${meeting.date} · ${meeting.time}`;
}

function isFuturePlannedMeeting(meeting: Meeting): boolean {
  return (
    meeting.status === "מתוכננת" &&
    getUpcomingPlannedMeetings([meeting]).length === 1
  );
}

function createMeetingDraft(date?: Date, time?: string): CalendarMeetingDraft {
  return {
    projectId: "",
    type: "",
    date: date ? getDateKey(date) : "",
    time: time ?? "",
    durationMinutes: "60",
    clientIds: [],
    location: "",
    notes: "",
  };
}

function createEditDraft(
  meeting: Meeting,
  fallbackClientIds: string[] = [],
): CalendarMeetingDraft {
  const meetingClientIds = (meeting.clientIds ?? []).filter(Boolean);

  return {
    projectId: meeting.projectId,
    type: meeting.type,
    date: storedDateToInputValue(meeting.date),
    time: meeting.time,
    durationMinutes: String(meeting.durationMinutes),
    clientIds:
      meetingClientIds.length > 0 ? meetingClientIds : fallbackClientIds,
    location: meeting.location ?? "",
    notes: meeting.notes ?? "",
  };
}

function getMeetingTone(meeting: Meeting): string {
  if (meeting.status === "בוצעה") {
    return "border-border bg-muted/60 text-foreground";
  }

  if (meeting.status === "בוטלה") {
    return "border-destructive/30 bg-destructive/10 text-destructive";
  }

  if (!isFuturePlannedMeeting(meeting)) {
    return "border-amber-300 bg-amber-100/80 text-amber-900";
  }

  if (meeting.clientResponse === "אושר") {
    return "border-emerald-300 bg-emerald-100/80 text-emerald-900";
  }

  return "border-primary/20 bg-primary/10 text-primary";
}

function CalendarMeetingDialog({
  open,
  mode,
  projects,
  projectClients,
  draft,
  projectName,
  error,
  onDraftChange,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  mode: "create" | "edit";
  projects: Project[];
  projectClients: Client[];
  draft: CalendarMeetingDraft;
  projectName?: string;
  error: string | null;
  onDraftChange: (patch: Partial<CalendarMeetingDraft>) => void;
  onOpenChange: (open: boolean) => void;
  onSubmit: () => void;
}) {
  const selectedProjectName =
    mode === "create"
      ? projects.find((project) => project.id === draft.projectId)?.name
      : projectName;
  const durationValue = Number(draft.durationMinutes);
  const isDurationValid =
    Number.isFinite(durationValue) &&
    durationValue >= 5 &&
    durationValue <= 300;
  const selectedClientIds = new Set(draft.clientIds);
  const toggleClient = (clientId: string) => {
    if (selectedClientIds.has(clientId)) {
      onDraftChange({
        clientIds: draft.clientIds.filter((value) => value !== clientId),
      });
      return;
    }

    onDraftChange({ clientIds: [...draft.clientIds, clientId] });
  };

  const canSubmit =
    Boolean(draft.projectId) &&
    Boolean(draft.type.trim()) &&
    Boolean(draft.date.trim()) &&
    isValidTimeValue(draft.time.trim()) &&
    isDurationValid &&
    draft.clientIds.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir="rtl"
        className="max-h-[90vh] overflow-hidden text-right"
      >
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "פגישה חדשה" : "עריכת פגישה"}
          </DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "בחרו פרויקט ומלאו את פרטי הפגישה."
              : "עדכנו את פרטי הפגישה הקיימת."}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[62vh] space-y-4 overflow-y-auto pr-1">
          {mode === "create" ? (
            <div>
              <Label>פרויקט</Label>
              <Select
                value={draft.projectId}
                onValueChange={(value) =>
                  onDraftChange({ projectId: value ?? "", clientIds: [] })
                }
              >
                <SelectTrigger size="sm" className="mt-1 w-full" dir="rtl">
                  <SelectValue placeholder="בחרו פרויקט">
                    {selectedProjectName}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent align="end" dir="rtl">
                  {projects.map((project) => (
                    <SelectItem key={project.id} value={project.id}>
                      {project.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div>
              <Label>פרויקט</Label>
              <Input className="mt-1" value={projectName ?? ""} disabled />
            </div>
          )}

          <div>
            <Label htmlFor={`calendar-meeting-type-${mode}`}>סוג פגישה</Label>
            <Input
              id={`calendar-meeting-type-${mode}`}
              className="mt-1"
              value={draft.type}
              onChange={(event) => onDraftChange({ type: event.target.value })}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor={`calendar-meeting-date-${mode}`}>תאריך</Label>
              <Input
                id={`calendar-meeting-date-${mode}`}
                type="date"
                className="mt-1"
                value={draft.date}
                onChange={(event) =>
                  onDraftChange({ date: event.target.value })
                }
              />
            </div>
            <div>
              <Label htmlFor={`calendar-meeting-time-${mode}`}>שעה</Label>
              <Input
                id={`calendar-meeting-time-${mode}`}
                type="time"
                step={300}
                className="mt-1"
                value={draft.time}
                onChange={(event) =>
                  onDraftChange({ time: event.target.value })
                }
              />
            </div>
          </div>

          <div>
            <Label htmlFor={`calendar-meeting-duration-${mode}`}>
              משך פגישה בדקות
            </Label>
            <Input
              id={`calendar-meeting-duration-${mode}`}
              type="number"
              min={5}
              max={300}
              step={5}
              className="mt-1"
              value={draft.durationMinutes}
              onChange={(event) =>
                onDraftChange({ durationMinutes: event.target.value })
              }
            />
            {!isDurationValid ? (
              <p className="mt-2 text-sm text-destructive">
                משך פגישה חייב להיות בין 5 ל-300 דקות.
              </p>
            ) : null}
          </div>

          <div>
            <Label>לקוחות בפגישה</Label>
            {projectClients.length === 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">
                אין לקוחות משויכים לפרויקט. לא ניתן ליצור פגישה בלי לפחות לקוח
                אחד.
              </p>
            ) : null}
            {projectClients.length === 1 ? (
              <div className="mt-1 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
                {projectClients[0].fullName}
              </div>
            ) : null}
            {projectClients.length > 1 ? (
              <div className="mt-2 space-y-2 rounded-md border border-border p-3">
                {projectClients.map((client) => {
                  const checked = selectedClientIds.has(client.id);

                  return (
                    <label
                      key={client.id}
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-transparent px-2 py-1 hover:border-border"
                    >
                      <span className="text-sm">{client.fullName}</span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleClient(client.id)}
                      />
                    </label>
                  );
                })}
              </div>
            ) : null}
            {projectClients.length > 0 && draft.clientIds.length === 0 ? (
              <p className="mt-2 text-sm text-destructive">
                יש לבחור לפחות לקוח אחד.
              </p>
            ) : null}
          </div>

          <div>
            <Label htmlFor={`calendar-meeting-location-${mode}`}>
              מיקום (אופציונלי)
            </Label>
            <Input
              id={`calendar-meeting-location-${mode}`}
              className="mt-1"
              value={draft.location}
              onChange={(event) =>
                onDraftChange({ location: event.target.value })
              }
            />
          </div>

          <div>
            <Label htmlFor={`calendar-meeting-notes-${mode}`}>
              הערות (אופציונלי)
            </Label>
            <Textarea
              id={`calendar-meeting-notes-${mode}`}
              className="mt-1 min-h-24 max-h-48 resize-y overflow-y-auto whitespace-pre-wrap break-words"
              value={draft.notes}
              onChange={(event) => onDraftChange({ notes: event.target.value })}
            />
          </div>

          {error ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ביטול
          </Button>
          <Button disabled={!canSubmit} onClick={onSubmit}>
            {mode === "create" ? "יצירת פגישה" : "שמירת שינויים"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function GlobalCalendar() {
  const {
    openProject,
    role,
    authUser,
    clients,
    projectMembers,
    projects,
    projectClients,
    studioId,
    getProjectClients,
  } = useApp();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [view, setView] = useState<CalendarView>("month");
  const [selectedDate, setSelectedDate] = useState<Date>(
    startOfDay(new Date()),
  );
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [draft, setDraft] = useState<CalendarMeetingDraft>(() =>
    createMeetingDraft(startOfDay(new Date())),
  );
  const [draftError, setDraftError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailMeetingId, setDetailMeetingId] = useState<string | null>(null);
  const [editingMeetingId, setEditingMeetingId] = useState<string | null>(null);
  const dayViewScrollRef = useRef<HTMLDivElement | null>(null);
  const dayHourRowRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const projectsById = useMemo(
    () => Object.fromEntries(projects.map((project) => [project.id, project])),
    [projects],
  );
  const projectClientIdsByProject = useMemo(() => {
    const map = new Map<string, string[]>();

    projectClients.forEach((relation) => {
      const current = map.get(relation.projectId) ?? [];
      map.set(relation.projectId, [...current, relation.clientId]);
    });

    return map;
  }, [projectClients]);
  const resolvedClientId = useMemo(() => {
    if (!authUser || role !== "client") {
      return null;
    }

    const memberClientId = projectMembers
      .find(
        (projectMember) =>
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
  }, [authUser, clients, projectMembers, role]);
  const scopedStudioId = studioId ?? projects[0]?.studioId;
  const detailMeeting = useMemo(
    () => meetings.find((meeting) => meeting.id === detailMeetingId) ?? null,
    [detailMeetingId, meetings],
  );
  const editingMeeting = useMemo(
    () => meetings.find((meeting) => meeting.id === editingMeetingId) ?? null,
    [editingMeetingId, meetings],
  );
  const draftProjectClients = useMemo(
    () => (draft.projectId ? getProjectClients(draft.projectId) : []),
    [draft.projectId, getProjectClients],
  );

  const loadMeetings = useCallback(async () => {
    if (projects.length === 0) {
      setMeetings([]);
      return;
    }

    const results = await Promise.all(
      projects.map((project) =>
        meetingService.listByProject(project.id, scopedStudioId),
      ),
    );
    const nextMeetings = results.flat();
    const visibleMeetings =
      role === "client"
        ? nextMeetings.filter((meeting) =>
            canClientAccessMeeting(
              meeting,
              resolvedClientId,
              projectClientIdsByProject.get(meeting.projectId) ?? [],
            ),
          )
        : nextMeetings;

    setMeetings(sortMeetingsByTimestamp(visibleMeetings));
  }, [
    projectClientIdsByProject,
    projects,
    resolvedClientId,
    role,
    scopedStudioId,
  ]);

  useEffect(() => {
    void loadMeetings();
  }, [loadMeetings]);

  useEffect(() => {
    const projectIds = projects.map((project) => project.id);
    const unsubscribe = meetingService.subscribeByProjects(
      projectIds,
      scopedStudioId ?? "",
      () => {
        void loadMeetings();
      },
    );

    return () => {
      unsubscribe();
    };
  }, [loadMeetings, scopedStudioId]);

  useEffect(() => {
    if (!editingMeeting) return;
    const editingProjectClientIds = getProjectClients(editingMeeting.projectId)
      .map((client) => client.id)
      .filter(Boolean);
    setDraft(createEditDraft(editingMeeting, editingProjectClientIds));
    setDraftError(null);
  }, [editingMeeting, getProjectClients]);

  useEffect(() => {
    if (!isCreateOpen && !isEditOpen) {
      return;
    }

    setDraft((current) => {
      if (!current.projectId) {
        if (current.clientIds.length === 0) {
          return current;
        }

        return { ...current, clientIds: [] };
      }

      const nextProjectClientIds = getProjectClients(current.projectId)
        .map((client) => client.id)
        .filter(Boolean);
      const selectedClientIds = current.clientIds.filter((clientId) =>
        nextProjectClientIds.includes(clientId),
      );

      let nextClientIds = selectedClientIds;
      if (nextProjectClientIds.length === 1) {
        nextClientIds = [nextProjectClientIds[0]];
      } else if (
        nextProjectClientIds.length > 1 &&
        selectedClientIds.length === 0
      ) {
        nextClientIds = nextProjectClientIds;
      }

      if (
        nextClientIds.length === current.clientIds.length &&
        nextClientIds.every(
          (value, index) => value === current.clientIds[index],
        )
      ) {
        return current;
      }

      return { ...current, clientIds: nextClientIds };
    });
  }, [draft.projectId, getProjectClients, isCreateOpen, isEditOpen]);

  const meetingsByDate = useMemo(() => {
    return meetings.reduce<Record<string, Meeting[]>>(
      (accumulator, meeting) => {
        const key = getMeetingDateKey(meeting);
        const current = accumulator[key] ?? [];
        accumulator[key] = sortMeetingsByTimestamp([...current, meeting]);
        return accumulator;
      },
      {},
    );
  }, [meetings]);

  const monthDays = useMemo(() => {
    const monthStart = startOfMonth(selectedDate);
    const year = monthStart.getFullYear();
    const month = monthStart.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const leadingBlankDays = monthStart.getDay();
    const totalVisibleCells = leadingBlankDays + daysInMonth;
    const trailingBlankDays = (7 - (totalVisibleCells % 7)) % 7;
    const totalCells = totalVisibleCells + trailingBlankDays;
    const gridStart = addDays(monthStart, -leadingBlankDays);

    return Array.from({ length: totalCells }, (_, index) =>
      addDays(gridStart, index),
    );
  }, [selectedDate]);

  const weekDays = useMemo(() => {
    const weekStart = startOfWeek(selectedDate);
    return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  }, [selectedDate]);

  const dayMeetings = useMemo(
    () => meetingsByDate[getDateKey(selectedDate)] ?? [],
    [meetingsByDate, selectedDate],
  );

  const dayMeetingsByHour = useMemo(() => {
    const hourMap = new Map<number, Meeting[]>();
    for (let hour = 0; hour < 24; hour += 1) {
      hourMap.set(hour, []);
    }

    dayMeetings.forEach((meeting) => {
      const hour = Number(meeting.time.split(":")[0]);
      if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
        return;
      }

      const current = hourMap.get(hour) ?? [];
      hourMap.set(hour, [...current, meeting]);
    });

    hourMap.forEach((hourMeetings, hour) => {
      hourMap.set(hour, sortMeetingsByTimestamp(hourMeetings));
    });

    return hourMap;
  }, [dayMeetings]);

  const openCreateDialog = (date?: Date, time?: string) => {
    setDraft(createMeetingDraft(date ?? selectedDate, time));
    setDraftError(null);
    setIsCreateOpen(true);
  };

  const handlePeriodShift = (direction: -1 | 1) => {
    if (view === "month") {
      setSelectedDate((current) => addMonths(current, direction));
      return;
    }

    if (view === "week") {
      setSelectedDate((current) => addDays(current, direction * 7));
      return;
    }

    setSelectedDate((current) => addDays(current, direction));
  };

  const handleCreate = async () => {
    setDraftError(null);

    try {
      const payload: CreateMeetingInput = {
        projectId: draft.projectId,
        type: draft.type,
        date: inputDateToStoredValue(draft.date),
        time: draft.time,
        durationMinutes: Number(draft.durationMinutes),
        clientIds: draft.clientIds,
        location: draft.location,
        notes: draft.notes,
      };

      await meetingService.create(payload, "designer");
      setIsCreateOpen(false);
    } catch (error) {
      setDraftError(
        error instanceof Error ? error.message : "יצירת פגישה נכשלה",
      );
    }
  };

  const handleEdit = async () => {
    if (!editingMeeting) return;
    setDraftError(null);

    try {
      const payload: UpdateMeetingInput = {
        type: draft.type,
        date: inputDateToStoredValue(draft.date),
        time: draft.time,
        durationMinutes: Number(draft.durationMinutes),
        clientIds: draft.clientIds,
        location: draft.location,
        notes: draft.notes,
      };

      await meetingService.update(editingMeeting.id, payload, "designer");
      setIsEditOpen(false);
      setEditingMeetingId(null);
    } catch (error) {
      setDraftError(
        error instanceof Error ? error.message : "עדכון פגישה נכשל",
      );
    }
  };

  const handleMeetingAction = async (action: () => Promise<void>) => {
    setDetailError(null);

    try {
      await action();
      setDetailMeetingId(null);
    } catch (error) {
      setDetailError(error instanceof Error ? error.message : "פעולה נכשלה");
    }
  };

  const renderMeetingItem = (meeting: Meeting) => {
    const projectName =
      projectsById[meeting.projectId]?.name ?? "פרויקט לא ידוע";

    return (
      <button
        key={meeting.id}
        type="button"
        className={cn(
          "w-full rounded-xl border px-3 py-2 text-right transition-colors hover:opacity-90",
          getMeetingTone(meeting),
        )}
        onClick={(event) => {
          event.stopPropagation();
          setDetailMeetingId(meeting.id);
          setDetailError(null);
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-medium">{meeting.time}</span>
          <span className="text-xs opacity-80">{projectName}</span>
        </div>
        <p className="mt-1 truncate text-sm font-medium">{meeting.type}</p>
      </button>
    );
  };

  useEffect(() => {
    if (view !== "day") return;

    const container = dayViewScrollRef.current;
    const target = dayHourRowRefs.current[6];
    if (!container || !target) return;

    requestAnimationFrame(() => {
      const targetTop = target.offsetTop - container.offsetTop;
      container.scrollTop = Math.max(targetTop, 0);
    });
  }, [selectedDate, view]);

  return (
    <div className="space-y-6">
      <div className="space-y-4 rounded-3xl border border-border bg-card p-6 shadow-sm">
        <div className="space-y-2 text-center">
          <h1 className="page-title">יומן הפגישות שלי</h1>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant={view === "month" ? "filterActive" : "outline"}
              size="sm"
              onClick={() => setView("month")}
            >
              חודש
            </Button>
            <Button
              variant={view === "week" ? "filterActive" : "outline"}
              size="sm"
              onClick={() => setView("week")}
            >
              שבוע
            </Button>
            <Button
              variant={view === "day" ? "filterActive" : "outline"}
              size="sm"
              onClick={() => setView("day")}
            >
              יום
            </Button>
          </div>

          <Button
            size="sm"
            className="flex-row-reverse gap-2"
            onClick={() => openCreateDialog()}
            disabled={projects.length === 0}
          >
            <Plus className="size-4" />
            פגישה חדשה
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="space-y-5 p-4 md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {view === "week" ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePeriodShift(-1)}
                >
                  שבוע קודם
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePeriodShift(1)}
                >
                  שבוע הבא
                </Button>
              </div>
            ) : view === "month" ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePeriodShift(-1)}
                >
                  חודש קודם
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePeriodShift(1)}
                >
                  חודש הבא
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => handlePeriodShift(1)}
                  aria-label="התקופה הבאה"
                >
                  <ChevronRight className="size-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => handlePeriodShift(-1)}
                  aria-label="התקופה הקודמת"
                >
                  <ChevronLeft className="size-4" />
                </Button>
              </div>
            )}
            <h2 className="text-lg font-semibold">
              {formatPeriodTitle(view, selectedDate)}
            </h2>
          </div>

          {projects.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">
              אין עדיין פרויקטים להצגת פגישות ביומן.
            </p>
          ) : view === "month" ? (
            <div className="space-y-2">
              <div className="grid grid-cols-7 gap-2 text-center text-xs font-medium text-muted-foreground">
                {["א'", "ב'", "ג'", "ד'", "ה'", "ו'", "ש'"].map((label) => (
                  <div key={label} className="py-1">
                    {label}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-7">
                {monthDays.map((day) => {
                  const dateKey = getDateKey(day);
                  const dayMeetingsList = meetingsByDate[dateKey] ?? [];
                  const inCurrentMonth =
                    day.getMonth() === selectedDate.getMonth();
                  const isSelected = isSameDay(day, selectedDate);

                  return (
                    <div
                      key={dateKey}
                      className={cn(
                        "min-h-40 rounded-2xl border p-3",
                        inCurrentMonth
                          ? "bg-card"
                          : "bg-muted/30 text-muted-foreground",
                        inCurrentMonth &&
                          isSelected &&
                          "border-primary ring-1 ring-primary/30",
                      )}
                    >
                      {inCurrentMonth ? (
                        <>
                          <div className="mb-3 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              className="text-sm font-semibold"
                              onClick={() => {
                                setSelectedDate(day);
                                setView("day");
                              }}
                            >
                              {day.getDate()}
                            </button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2"
                              onClick={() => openCreateDialog(day)}
                            >
                              +
                            </Button>
                          </div>

                          <div className="space-y-2">
                            {dayMeetingsList.slice(0, 3).map(renderMeetingItem)}
                            {dayMeetingsList.length > 3 ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-full justify-start px-2 text-xs"
                                onClick={() => {
                                  setSelectedDate(day);
                                  setView("day");
                                }}
                              >
                                +{dayMeetingsList.length - 3} נוספות
                              </Button>
                            ) : null}
                          </div>
                        </>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : view === "week" ? (
            <div className="grid gap-3 lg:grid-cols-7">
              {weekDays.map((day) => {
                const dateKey = getDateKey(day);
                const dayMeetingsList = meetingsByDate[dateKey] ?? [];

                return (
                  <div key={dateKey} className="rounded-2xl border bg-card p-3">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        className={cn(
                          "text-sm font-semibold",
                          isSameDay(day, selectedDate) && "text-primary",
                        )}
                        onClick={() => {
                          setSelectedDate(day);
                          setView("day");
                        }}
                      >
                        {formatDayHeader(day)}
                      </button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2"
                        onClick={() => openCreateDialog(day)}
                      >
                        +
                      </Button>
                    </div>

                    {dayMeetingsList.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        אין פגישות
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {dayMeetingsList.map(renderMeetingItem)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-4">
                <div>
                  <h3 className="font-semibold">
                    {formatDayHeader(selectedDate)}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {dayMeetings.length} פגישות ביום זה
                  </p>
                </div>
                <Button
                  size="sm"
                  className="gap-2"
                  onClick={() => openCreateDialog(selectedDate)}
                >
                  <Plus className="size-4" />
                  פגישה ביום זה
                </Button>
              </div>

              <div
                ref={dayViewScrollRef}
                className="max-h-[68vh] overflow-y-auto overflow-x-hidden rounded-2xl border bg-card"
              >
                {DAY_VIEW_HOURS.map((hour) => {
                  const meetingsAtHour = dayMeetingsByHour.get(hour) ?? [];
                  return (
                    <div
                      key={hour}
                      ref={(element) => {
                        dayHourRowRefs.current[hour] = element;
                      }}
                      className="grid grid-cols-[5.5rem_1fr] border-b last:border-b-0"
                    >
                      <div className="border-l bg-muted/20 px-3 py-4 text-xs font-medium text-muted-foreground">
                        {`${String(hour).padStart(2, "0")}:00`}
                      </div>
                      <div
                        className="space-y-2 px-3 py-3"
                        onClick={() =>
                          openCreateDialog(
                            selectedDate,
                            `${String(hour).padStart(2, "0")}:00`,
                          )
                        }
                      >
                        {meetingsAtHour.length === 0 ? (
                          <div className="h-7" />
                        ) : (
                          meetingsAtHour.map(renderMeetingItem)
                        )}
                      </div>
                    </div>
                  );
                })}
                <div className="grid grid-cols-[5.5rem_1fr]">
                  <div className="border-l bg-muted/20 px-3 py-3 text-xs font-medium text-muted-foreground">
                    00:00
                  </div>
                  <div className="px-3 py-3" />
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <CalendarMeetingDialog
        open={isCreateOpen}
        mode="create"
        projects={projects}
        projectClients={draftProjectClients}
        draft={draft}
        error={draftError}
        onDraftChange={(patch) =>
          setDraft((current) => ({ ...current, ...patch }))
        }
        onOpenChange={(open) => {
          setIsCreateOpen(open);
          if (!open) {
            setDraftError(null);
          }
        }}
        onSubmit={() => void handleCreate()}
      />

      <CalendarMeetingDialog
        open={isEditOpen}
        mode="edit"
        projects={projects}
        projectClients={draftProjectClients}
        draft={draft}
        projectName={
          editingMeeting
            ? projectsById[editingMeeting.projectId]?.name
            : undefined
        }
        error={draftError}
        onDraftChange={(patch) =>
          setDraft((current) => ({ ...current, ...patch }))
        }
        onOpenChange={(open) => {
          setIsEditOpen(open);
          if (!open) {
            setEditingMeetingId(null);
            setDraftError(null);
          }
        }}
        onSubmit={() => void handleEdit()}
      />

      <Dialog
        open={Boolean(detailMeeting)}
        onOpenChange={(open) => {
          if (!open) {
            setDetailMeetingId(null);
            setDetailError(null);
          }
        }}
      >
        <DialogContent
          dir="rtl"
          className="max-h-[90vh] overflow-hidden text-right"
        >
          <DialogHeader>
            <DialogTitle>{detailMeeting?.type}</DialogTitle>
            <DialogDescription>
              {detailMeeting ? projectsById[detailMeeting.projectId]?.name : ""}
            </DialogDescription>
          </DialogHeader>

          {detailMeeting ? (
            <div className="max-h-[62vh] space-y-4 overflow-y-auto pr-1">
              <div className="grid gap-3 rounded-2xl border bg-muted/20 p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-muted-foreground">תאריך ושעה</p>
                  <p className="font-medium">
                    {formatMeetingTimestamp(detailMeeting)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">משך</p>
                  <p className="font-medium">
                    {detailMeeting.durationMinutes} דק׳
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">סטטוס</p>
                  <p className="font-medium">{detailMeeting.status}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">תגובת לקוח</p>
                  <p className="font-medium">{detailMeeting.clientResponse}</p>
                </div>
                {detailMeeting.location ? (
                  <div>
                    <p className="text-xs text-muted-foreground">מיקום</p>
                    <p className="font-medium">{detailMeeting.location}</p>
                  </div>
                ) : null}
              </div>

              {detailMeeting.notes ? (
                <div>
                  <p className="text-xs text-muted-foreground">הערות</p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm">
                    {detailMeeting.notes}
                  </p>
                </div>
              ) : null}

              {detailMeeting.summary ? (
                <div>
                  <p className="text-xs text-muted-foreground">סיכום</p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm">
                    {detailMeeting.summary}
                  </p>
                </div>
              ) : null}

              {detailMeeting.followUps?.length ? (
                <div>
                  <p className="text-xs text-muted-foreground">משימות המשך</p>
                  <ul className="mt-1 space-y-1 text-sm">
                    {detailMeeting.followUps.map((followUp, index) => (
                      <li key={index}>• {followUp}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {detailError ? (
                <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {detailError}
                </div>
              ) : null}

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                <Button
                  variant="outline"
                  className="gap-1"
                  onClick={() => {
                    setDetailMeetingId(null);
                    openProject(detailMeeting.projectId);
                  }}
                >
                  פתח פרויקט
                </Button>

                {detailMeeting.status === "מתוכננת" ? (
                  <Button
                    variant="outline"
                    className="flex-row-reverse gap-1"
                    onClick={() => {
                      setEditingMeetingId(detailMeeting.id);
                      setIsEditOpen(true);
                      setDetailMeetingId(null);
                    }}
                  >
                    <Pencil className="size-4" />
                    עריכת פגישה
                  </Button>
                ) : null}

                {isFuturePlannedMeeting(detailMeeting) ? (
                  <Button
                    variant="outline"
                    className="flex-row-reverse gap-1"
                    onClick={() =>
                      void handleMeetingAction(async () => {
                        const reason =
                          window.prompt("סיבת ביטול (אופציונלי):") ?? undefined;
                        await meetingService.cancel(
                          detailMeeting.id,
                          "designer",
                          reason,
                        );
                      })
                    }
                  >
                    <XCircle className="size-4" />
                    ביטול פגישה
                  </Button>
                ) : null}

                {detailMeeting.status === "מתוכננת" ? (
                  <Button
                    variant="outline"
                    className="flex-row-reverse gap-1"
                    onClick={() =>
                      void handleMeetingAction(async () => {
                        await meetingService.markCompleted(
                          detailMeeting.id,
                          "designer",
                        );
                      })
                    }
                  >
                    <Check className="size-4" />
                    סימון כבוצעה
                  </Button>
                ) : null}

                {detailMeeting.status === "בוצעה" ||
                detailMeeting.status === "בוטלה" ? (
                  <Button
                    variant="outline"
                    className="gap-1 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => {
                      if (!window.confirm("למחוק את הפגישה?")) {
                        return;
                      }

                      void handleMeetingAction(async () => {
                        await meetingService.delete(
                          detailMeeting.id,
                          "designer",
                        );
                      });
                    }}
                  >
                    <Trash2 className="size-4" />
                    מחיקת פגישה
                  </Button>
                ) : null}

                <Button
                  variant="outline"
                  className="flex-row-reverse gap-1"
                  onClick={() => {
                    setDetailMeetingId(null);
                    openProject(detailMeeting.projectId, "meetings");
                  }}
                >
                  <CalendarClock className="size-4" />
                  פתח פגישות
                </Button>
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailMeetingId(null)}>
              סגירה
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
