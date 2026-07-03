"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/status-badge";
import {
  canClientAccessMeeting,
  meetingService,
  type CreateMeetingInput,
  type ManualRescheduleMeetingInput,
  type UpdateMeetingInput,
} from "@/lib/services";
import { useApp } from "@/lib/app-context";
import type { Client, Meeting, Role } from "@/lib/types";
import {
  CalendarClock,
  Check,
  Clock,
  ListChecks,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  XCircle,
} from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";

type MeetingsFilter = "upcoming" | "pending" | "approved" | "past";

interface MeetingDraft {
  type: string;
  date: string;
  time: string;
  durationMinutes: string;
  clientIds: string[];
  location: string;
  notes: string;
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
  const day = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const year = Number(dateMatch[3]);
  const hours = Number(timeMatch[1]);
  const minutes = Number(timeMatch[2]);
  return new Date(year, month - 1, day, hours, minutes, 0, 0).getTime();
}

function isUpcomingMeeting(meeting: Meeting): boolean {
  if (meeting.status !== "מתוכננת") return false;
  const timestamp = parseMeetingDateTime(meeting.date, meeting.time);
  return timestamp == null ? true : timestamp >= Date.now();
}

function isPastMeeting(meeting: Meeting): boolean {
  if (meeting.status === "בוצעה" || meeting.status === "בוטלה") return true;
  const timestamp = parseMeetingDateTime(meeting.date, meeting.time);
  return timestamp == null ? false : timestamp < Date.now();
}

function sortMeetingsByDate(
  meetings: Meeting[],
  direction: "asc" | "desc" = "asc",
): Meeting[] {
  const multiplier = direction === "asc" ? 1 : -1;
  return [...meetings].sort((left, right) => {
    const leftTimestamp = parseMeetingDateTime(left.date, left.time);
    const rightTimestamp = parseMeetingDateTime(right.date, right.time);
    const normalizedLeft = leftTimestamp ?? Number.MAX_SAFE_INTEGER;
    const normalizedRight = rightTimestamp ?? Number.MAX_SAFE_INTEGER;
    return (normalizedLeft - normalizedRight) * multiplier;
  });
}

function createMeetingDraft(
  meeting?: Meeting | null,
  fallbackClientIds: string[] = [],
): MeetingDraft {
  const meetingClientIds = (meeting?.clientIds ?? []).filter(Boolean);
  return {
    type: meeting?.type ?? "",
    date: storedDateToInputValue(meeting?.date),
    time: meeting?.time ?? "",
    durationMinutes:
      meeting?.durationMinutes != null ? String(meeting.durationMinutes) : "",
    clientIds:
      meetingClientIds.length > 0 ? meetingClientIds : fallbackClientIds,
    location: meeting?.location ?? "",
    notes: meeting?.notes ?? "",
  };
}

function responseClassName(response: Meeting["clientResponse"]): string {
  switch (response) {
    case "אושר":
      return "bg-accent/15 text-accent";
    case "בקשת שינוי":
      return "bg-amber-100 text-amber-900";
    default:
      return "bg-secondary text-secondary-foreground";
  }
}

function MeetingEditorDialog({
  open,
  mode,
  draft,
  projectClients,
  onDraftChange,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  mode: "create" | "edit";
  draft: MeetingDraft;
  projectClients: Client[];
  onDraftChange: (patch: Partial<MeetingDraft>) => void;
  onOpenChange: (open: boolean) => void;
  onSubmit: () => void;
}) {
  const canSubmit =
    Boolean(draft.type.trim()) &&
    Boolean(draft.date.trim()) &&
    Boolean(draft.time.trim()) &&
    Number(draft.durationMinutes) > 0 &&
    draft.clientIds.length > 0;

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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir="rtl"
        className="max-h-[85vh] overflow-hidden text-right"
      >
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "תיאום פגישה חדשה" : "עריכת פגישה"}
          </DialogTitle>
          <DialogDescription>
            בחרו תאריך ושעה מסודרים מתוך שדות הטופס.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
          <div>
            <Label htmlFor="meeting-type">סוג פגישה</Label>
            <Input
              id="meeting-type"
              className="mt-1"
              value={draft.type}
              onChange={(event) => onDraftChange({ type: event.target.value })}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="meeting-date">תאריך</Label>
              <Input
                id="meeting-date"
                type="date"
                className="mt-1"
                value={draft.date}
                onChange={(event) =>
                  onDraftChange({ date: event.target.value })
                }
              />
            </div>
            <div>
              <Label htmlFor="meeting-time">שעה</Label>
              <Input
                id="meeting-time"
                type="time"
                className="mt-1"
                value={draft.time}
                onChange={(event) =>
                  onDraftChange({ time: event.target.value })
                }
              />
            </div>
          </div>

          <div>
            <Label htmlFor="meeting-duration">משך (בדקות)</Label>
            <Input
              id="meeting-duration"
              type="number"
              min="1"
              className="mt-1"
              value={draft.durationMinutes}
              onChange={(event) =>
                onDraftChange({ durationMinutes: event.target.value })
              }
            />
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
            <Label htmlFor="meeting-location">מיקום (אופציונלי)</Label>
            <Input
              id="meeting-location"
              className="mt-1"
              value={draft.location}
              onChange={(event) =>
                onDraftChange({ location: event.target.value })
              }
            />
          </div>

          <div>
            <Label htmlFor="meeting-notes">הערות (אופציונלי)</Label>
            <Textarea
              id="meeting-notes"
              className="mt-1 min-h-24 max-h-48 resize-y overflow-y-auto whitespace-pre-wrap break-words"
              value={draft.notes}
              onChange={(event) => onDraftChange({ notes: event.target.value })}
            />
          </div>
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

function OutcomeDialog({
  open,
  meeting,
  onOpenChange,
  onSave,
}: {
  open: boolean;
  meeting: Meeting | null;
  onOpenChange: (open: boolean) => void;
  onSave: (summary: string, followUpsText: string) => void;
}) {
  const [summary, setSummary] = useState("");
  const [followUpsText, setFollowUpsText] = useState("");

  useEffect(() => {
    if (!meeting) return;
    setSummary(meeting.summary ?? "");
    setFollowUpsText((meeting.followUps ?? []).join("\n"));
  }, [meeting]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir="rtl"
        className="max-h-[85vh] overflow-hidden text-right"
      >
        <DialogHeader>
          <DialogTitle>עדכון סיכום ומשימות המשך</DialogTitle>
          <DialogDescription>
            שמרו את הסיכום ואת משימות ההמשך של הפגישה.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
          <div>
            <Label htmlFor="meeting-summary">סיכום</Label>
            <Textarea
              id="meeting-summary"
              className="mt-1 min-h-28 max-h-56 resize-y overflow-y-auto whitespace-pre-wrap break-words"
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="meeting-followups">
              משימות המשך (שורה לכל משימה)
            </Label>
            <Textarea
              id="meeting-followups"
              className="mt-1 min-h-28 max-h-56 resize-y overflow-y-auto whitespace-pre-wrap break-words"
              value={followUpsText}
              onChange={(event) => setFollowUpsText(event.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ביטול
          </Button>
          <Button onClick={() => onSave(summary, followUpsText)}>שמירה</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RequestTimeChangeDialog({
  open,
  meeting,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  meeting: Meeting | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: {
    comment: string;
    proposedDate: string;
    proposedTime: string;
  }) => void;
}) {
  const [comment, setComment] = useState("");
  const [proposedDate, setProposedDate] = useState("");
  const [proposedTime, setProposedTime] = useState("");

  useEffect(() => {
    if (!meeting) return;
    setComment("");
    setProposedDate(storedDateToInputValue(meeting.date));
    setProposedTime(meeting.time);
  }, [meeting]);

  const canSubmit =
    Boolean(comment.trim()) ||
    (Boolean(proposedDate.trim()) && Boolean(proposedTime.trim()));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir="rtl"
        className="max-h-[85vh] overflow-hidden text-right"
      >
        <DialogHeader>
          <DialogTitle>בקשת שינוי מועד</DialogTitle>
          <DialogDescription>
            יש לציין הערה או להציע תאריך ושעה חלופיים.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
          <div>
            <Label htmlFor="time-change-comment">הערה</Label>
            <Textarea
              id="time-change-comment"
              className="mt-1 min-h-24 max-h-48 resize-y overflow-y-auto whitespace-pre-wrap break-words"
              value={comment}
              onChange={(event) => setComment(event.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="time-change-date">תאריך מוצע</Label>
              <Input
                id="time-change-date"
                type="date"
                className="mt-1"
                value={proposedDate}
                onChange={(event) => setProposedDate(event.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="time-change-time">שעה מוצעת</Label>
              <Input
                id="time-change-time"
                type="time"
                className="mt-1"
                value={proposedTime}
                onChange={(event) => setProposedTime(event.target.value)}
              />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ביטול
          </Button>
          <Button
            disabled={!canSubmit}
            onClick={() => onSubmit({ comment, proposedDate, proposedTime })}
          >
            שליחת בקשה
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ManualRescheduleDialog({
  open,
  meeting,
  onOpenChange,
  onSubmit,
}: {
  open: boolean;
  meeting: Meeting | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: ManualRescheduleMeetingInput) => void;
}) {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!meeting) return;
    setDate(storedDateToInputValue(meeting.date));
    setTime(meeting.time);
    setDurationMinutes(String(meeting.durationMinutes));
    setLocation(meeting.location ?? "");
    setNotes(meeting.notes ?? "");
  }, [meeting]);

  const canSubmit = Boolean(date.trim()) && Boolean(time.trim());

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir="rtl"
        className="max-h-[85vh] overflow-hidden text-right"
      >
        <DialogHeader>
          <DialogTitle>קביעת מועד חדש</DialogTitle>
          <DialogDescription>
            עדכון ידני לאחר בקשת שינוי מצד הלקוח.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="manual-date">תאריך</Label>
              <Input
                id="manual-date"
                type="date"
                className="mt-1"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="manual-time">שעה</Label>
              <Input
                id="manual-time"
                type="time"
                className="mt-1"
                value={time}
                onChange={(event) => setTime(event.target.value)}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="manual-duration">משך (בדקות)</Label>
            <Input
              id="manual-duration"
              type="number"
              min="1"
              className="mt-1"
              value={durationMinutes}
              onChange={(event) => setDurationMinutes(event.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="manual-location">מיקום (אופציונלי)</Label>
            <Input
              id="manual-location"
              className="mt-1"
              value={location}
              onChange={(event) => setLocation(event.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="manual-notes">הערות (אופציונלי)</Label>
            <Textarea
              id="manual-notes"
              className="mt-1 min-h-24 max-h-48 resize-y overflow-y-auto whitespace-pre-wrap break-words"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ביטול
          </Button>
          <Button
            disabled={!canSubmit}
            onClick={() =>
              onSubmit({
                date,
                time,
                durationMinutes: durationMinutes.trim()
                  ? Number(durationMinutes)
                  : undefined,
                location,
                notes,
              })
            }
          >
            שמירה
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MeetingsTab({ projectId }: { projectId: string }) {
  const {
    role,
    studioId,
    authUser,
    clients,
    projectMembers,
    getProjectClients,
  } = useApp();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [filter, setFilter] = useState<MeetingsFilter>("upcoming");
  const [error, setError] = useState<string | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [outcomeId, setOutcomeId] = useState<string | null>(null);
  const [timeChangeId, setTimeChangeId] = useState<string | null>(null);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);

  const [meetingDraft, setMeetingDraft] =
    useState<MeetingDraft>(createMeetingDraft());

  const projectClients = useMemo(
    () => getProjectClients(projectId),
    [getProjectClients, projectId],
  );
  const projectClientIds = useMemo(
    () => projectClients.map((client) => client.id),
    [projectClients],
  );
  const resolvedClientId = useMemo(() => {
    if (!authUser || role !== "client") {
      return null;
    }

    const memberClientId = projectMembers
      .find(
        (projectMember) =>
          projectMember.projectId === projectId &&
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
  }, [authUser, clients, projectId, projectMembers, role, studioId]);

  const editingMeeting = useMemo(
    () => meetings.find((meeting) => meeting.id === editingId) ?? null,
    [meetings, editingId],
  );
  const outcomeMeeting = useMemo(
    () => meetings.find((meeting) => meeting.id === outcomeId) ?? null,
    [meetings, outcomeId],
  );
  const timeChangeMeeting = useMemo(
    () => meetings.find((meeting) => meeting.id === timeChangeId) ?? null,
    [meetings, timeChangeId],
  );
  const rescheduleMeeting = useMemo(
    () => meetings.find((meeting) => meeting.id === rescheduleId) ?? null,
    [meetings, rescheduleId],
  );

  const loadMeetings = useCallback(async () => {
    try {
      setError(null);
      const nextMeetings = await meetingService.listByProject(
        projectId,
        studioId ?? undefined,
      );
      if (role !== "client") {
        setMeetings(nextMeetings);
        return;
      }

      const visibleClientMeetings = nextMeetings.filter((meeting) =>
        canClientAccessMeeting(meeting, resolvedClientId, projectClientIds),
      );
      setMeetings(visibleClientMeetings);
    } catch (nextError) {
      setError(
        nextError instanceof Error ? nextError.message : "טעינת פגישות נכשלה",
      );
    }
  }, [projectClientIds, projectId, resolvedClientId, role, studioId]);

  useEffect(() => {
    void loadMeetings();
  }, [loadMeetings]);

  useEffect(() => {
    const unsubscribe = meetingService.subscribeByProject(
      projectId,
      studioId ?? "",
      () => {
        void loadMeetings();
      },
    );

    return () => {
      unsubscribe();
    };
  }, [loadMeetings, projectId, studioId]);

  useEffect(() => {
    if (!editingMeeting) return;
    setMeetingDraft(createMeetingDraft(editingMeeting, projectClientIds));
  }, [editingMeeting, projectClientIds]);

  useEffect(() => {
    setMeetingDraft((prev) => {
      if (editingMeeting) {
        return prev;
      }

      const selected = prev.clientIds.filter((clientId) =>
        projectClientIds.includes(clientId),
      );
      if (selected.length > 0) {
        if (selected.length === prev.clientIds.length) {
          return prev;
        }
        return { ...prev, clientIds: selected };
      }

      if (projectClientIds.length === 0) {
        if (prev.clientIds.length === 0) {
          return prev;
        }
        return { ...prev, clientIds: [] };
      }

      return { ...prev, clientIds: projectClientIds };
    });
  }, [editingMeeting, projectClientIds]);

  const upcomingMeetings = useMemo(
    () =>
      sortMeetingsByDate(
        meetings.filter((meeting) => isUpcomingMeeting(meeting)),
      ),
    [meetings],
  );
  const pendingApprovalMeetings = useMemo(
    () =>
      upcomingMeetings.filter(
        (meeting) => meeting.clientResponse === "ממתין לאישור",
      ),
    [upcomingMeetings],
  );
  const approvedMeetings = useMemo(
    () =>
      upcomingMeetings.filter((meeting) => meeting.clientResponse === "אושר"),
    [upcomingMeetings],
  );
  const pastMeetings = useMemo(
    () =>
      sortMeetingsByDate(
        meetings.filter((meeting) => isPastMeeting(meeting)),
        "desc",
      ),
    [meetings],
  );
  const visibleMeetings = useMemo(() => {
    switch (filter) {
      case "pending":
        return pendingApprovalMeetings;
      case "approved":
        return approvedMeetings;
      case "past":
        return pastMeetings;
      default:
        return upcomingMeetings;
    }
  }, [
    approvedMeetings,
    filter,
    pastMeetings,
    pendingApprovalMeetings,
    upcomingMeetings,
  ]);

  const resetDraft = () => {
    setMeetingDraft(createMeetingDraft(null, projectClientIds));
  };

  const handleDesignerAction = async (action: () => Promise<void>) => {
    try {
      setError(null);
      await action();
      await loadMeetings();
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "פעולה נכשלה");
    }
  };

  const handleCreate = async () => {
    const payload: CreateMeetingInput = {
      projectId,
      type: meetingDraft.type,
      date: inputDateToStoredValue(meetingDraft.date),
      time: meetingDraft.time,
      durationMinutes: Number(meetingDraft.durationMinutes),
      clientIds: meetingDraft.clientIds,
      location: meetingDraft.location,
      notes: meetingDraft.notes,
    };

    await handleDesignerAction(async () => {
      await meetingService.create(payload, role);
      setIsCreateOpen(false);
      resetDraft();
    });
  };

  const handleEdit = async () => {
    if (!editingMeeting) return;
    const payload: UpdateMeetingInput = {
      type: meetingDraft.type,
      date: inputDateToStoredValue(meetingDraft.date),
      time: meetingDraft.time,
      durationMinutes: Number(meetingDraft.durationMinutes),
      clientIds: meetingDraft.clientIds,
      location: meetingDraft.location,
      notes: meetingDraft.notes,
    };

    await handleDesignerAction(async () => {
      await meetingService.update(editingMeeting.id, payload, role);
      setEditingId(null);
      resetDraft();
    });
  };

  const handleCancelMeeting = async (meeting: Meeting) => {
    const reason = window.prompt("סיבת ביטול (אופציונלי):") ?? undefined;
    await handleDesignerAction(async () => {
      await meetingService.cancel(meeting.id, role, reason);
    });
  };

  const handleMarkCompleted = async (meeting: Meeting) => {
    await handleDesignerAction(async () => {
      await meetingService.markCompleted(meeting.id, role);
    });
  };

  const handleDelete = async (meeting: Meeting) => {
    if (!window.confirm("למחוק את הפגישה?")) return;
    await handleDesignerAction(async () => {
      await meetingService.delete(meeting.id, role);
    });
  };

  const handleDeleteAllPastMeetings = async () => {
    if (pastMeetings.length === 0) return;

    const confirmed = window.confirm(
      "האם למחוק את כל הפגישות הקודמות? לא ניתן לבטל פעולה זו.",
    );
    if (!confirmed) return;

    const meetingsToDelete = [...pastMeetings];
    await handleDesignerAction(async () => {
      await Promise.all(
        meetingsToDelete.map((meeting) =>
          meetingService.delete(meeting.id, role),
        ),
      );
    });
  };

  const handleSaveOutcome = async (summary: string, followUpsText: string) => {
    if (!outcomeMeeting) return;
    await handleDesignerAction(async () => {
      await meetingService.upsertOutcome(
        outcomeMeeting.id,
        {
          summary,
          followUps: followUpsText
            .split("\n")
            .map((item) => item.trim())
            .filter(Boolean),
        },
        role,
      );
      setOutcomeId(null);
    });
  };

  const handleApproveAttendance = async (meeting: Meeting) => {
    if (
      role === "client" &&
      !canClientAccessMeeting(meeting, resolvedClientId, projectClientIds)
    ) {
      setError("אין הרשאה לאשר הגעה עבור פגישה זו");
      return;
    }

    await handleDesignerAction(async () => {
      await meetingService.approveAttendance(meeting.id, role);
    });
  };

  const handleRequestTimeChange = async (input: {
    comment: string;
    proposedDate: string;
    proposedTime: string;
  }) => {
    if (!timeChangeMeeting) return;
    if (
      role === "client" &&
      !canClientAccessMeeting(
        timeChangeMeeting,
        resolvedClientId,
        projectClientIds,
      )
    ) {
      setError("אין הרשאה לבקש שינוי מועד עבור פגישה זו");
      setTimeChangeId(null);
      return;
    }

    await handleDesignerAction(async () => {
      await meetingService.requestTimeChange(timeChangeMeeting.id, role, {
        comment: input.comment,
        proposedDate: inputDateToStoredValue(input.proposedDate),
        proposedTime: input.proposedTime,
      });
      setTimeChangeId(null);
    });
  };

  const handleApproveProposedTime = async (meeting: Meeting) => {
    await handleDesignerAction(async () => {
      await meetingService.approveProposedTime(meeting.id, role);
    });
  };

  const handleManualReschedule = async (
    input: ManualRescheduleMeetingInput,
  ) => {
    if (!rescheduleMeeting) return;
    await handleDesignerAction(async () => {
      await meetingService.rescheduleAfterRequest(rescheduleMeeting.id, role, {
        ...input,
        date: inputDateToStoredValue(input.date),
      });
      setRescheduleId(null);
    });
  };

  const isDesigner = role === "designer";
  const sectionTitle =
    filter === "upcoming"
      ? "פגישות הבאות"
      : filter === "pending"
        ? "ממתינות לאישור"
        : filter === "approved"
          ? "אושרו"
          : "פגישות קודמות";

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      <section className="space-y-3">
        <div className="space-y-3 rounded-2xl border border-border/70 bg-muted/30 p-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant={filter === "upcoming" ? "filterActive" : "ghost"}
                size="sm"
                className="min-w-36 justify-between"
                onClick={() => setFilter("upcoming")}
              >
                <span>פגישות הבאות</span>
                <span className="text-xs opacity-80">
                  {upcomingMeetings.length}
                </span>
              </Button>
              <Button
                variant={filter === "pending" ? "filterActive" : "ghost"}
                size="sm"
                className="min-w-36 justify-between"
                onClick={() => setFilter("pending")}
              >
                <span>ממתינות לאישור</span>
                <span className="text-xs opacity-80">
                  {pendingApprovalMeetings.length}
                </span>
              </Button>
              <Button
                variant={filter === "approved" ? "filterActive" : "ghost"}
                size="sm"
                className="min-w-36 justify-between"
                onClick={() => setFilter("approved")}
              >
                <span>אושרו</span>
                <span className="text-xs opacity-80">
                  {approvedMeetings.length}
                </span>
              </Button>
              <Button
                variant={filter === "past" ? "filterActive" : "ghost"}
                size="sm"
                className="min-w-36 justify-between"
                onClick={() => setFilter("past")}
              >
                <span>פגישות קודמות</span>
                <span className="text-xs opacity-80">
                  {pastMeetings.length}
                </span>
              </Button>
            </div>
            {isDesigner && (
              <div className="flex w-full gap-2 sm:w-auto">
                <Button
                  size="sm"
                  className="w-full flex-row-reverse gap-2 sm:w-auto"
                  onClick={() => {
                    resetDraft();
                    setIsCreateOpen(true);
                  }}
                >
                  <Plus className="size-4" />
                  תיאום פגישה
                </Button>
                {filter === "past" && pastMeetings.length > 0 ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full flex-row-reverse gap-2 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive sm:w-auto"
                    onClick={() => void handleDeleteAllPastMeetings()}
                  >
                    <Trash2 className="size-4" />
                    מחק הכל
                  </Button>
                ) : null}
              </div>
            )}
          </div>
        </div>
        {visibleMeetings.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {filter === "upcoming"
              ? "אין פגישות עתידיות מתוכננות."
              : filter === "pending"
                ? "אין פגישות ממתינות לאישור."
                : filter === "approved"
                  ? "אין פגישות שאושרו להצגה."
                  : "אין פגישות קודמות להצגה."}
          </p>
        ) : (
          visibleMeetings.map((meeting) => (
            <MeetingCard
              key={meeting.id}
              meeting={meeting}
              isPastSection={filter === "past"}
              role={role}
              onEdit={() => setEditingId(meeting.id)}
              onCancel={() => void handleCancelMeeting(meeting)}
              onMarkCompleted={() => void handleMarkCompleted(meeting)}
              onDelete={() => void handleDelete(meeting)}
              onOutcome={() => setOutcomeId(meeting.id)}
              onApproveAttendance={() => void handleApproveAttendance(meeting)}
              onRequestTimeChange={() => setTimeChangeId(meeting.id)}
              canClientRespond={
                role !== "client" ||
                canClientAccessMeeting(
                  meeting,
                  resolvedClientId,
                  projectClientIds,
                )
              }
              onApproveProposedTime={() =>
                void handleApproveProposedTime(meeting)
              }
              onManualReschedule={() => setRescheduleId(meeting.id)}
            />
          ))
        )}
      </section>

      <MeetingEditorDialog
        open={isCreateOpen}
        mode="create"
        draft={meetingDraft}
        projectClients={projectClients}
        onDraftChange={(patch) =>
          setMeetingDraft((prev) => ({ ...prev, ...patch }))
        }
        onOpenChange={setIsCreateOpen}
        onSubmit={() => void handleCreate()}
      />

      <MeetingEditorDialog
        open={Boolean(editingMeeting)}
        mode="edit"
        draft={meetingDraft}
        projectClients={projectClients}
        onDraftChange={(patch) =>
          setMeetingDraft((prev) => ({ ...prev, ...patch }))
        }
        onOpenChange={(open) => {
          if (!open) setEditingId(null);
        }}
        onSubmit={() => void handleEdit()}
      />

      <OutcomeDialog
        open={Boolean(outcomeMeeting)}
        meeting={outcomeMeeting}
        onOpenChange={(open) => {
          if (!open) setOutcomeId(null);
        }}
        onSave={(summary, followUpsText) =>
          void handleSaveOutcome(summary, followUpsText)
        }
      />

      <RequestTimeChangeDialog
        open={Boolean(timeChangeMeeting)}
        meeting={timeChangeMeeting}
        onOpenChange={(open) => {
          if (!open) setTimeChangeId(null);
        }}
        onSubmit={(input) => void handleRequestTimeChange(input)}
      />

      <ManualRescheduleDialog
        open={Boolean(rescheduleMeeting)}
        meeting={rescheduleMeeting}
        onOpenChange={(open) => {
          if (!open) setRescheduleId(null);
        }}
        onSubmit={(input) => void handleManualReschedule(input)}
      />
    </div>
  );
}

export function MeetingCard({
  meeting,
  isPastSection,
  role,
  onEdit,
  onCancel,
  onMarkCompleted,
  onDelete,
  onOutcome,
  onApproveAttendance,
  onRequestTimeChange,
  canClientRespond,
  onApproveProposedTime,
  onManualReschedule,
}: {
  meeting: Meeting;
  isPastSection: boolean;
  role: Role;
  onEdit: () => void;
  onCancel: () => void;
  onMarkCompleted: () => void;
  onDelete: () => void;
  onOutcome: () => void;
  onApproveAttendance: () => void;
  onRequestTimeChange: () => void;
  canClientRespond: boolean;
  onApproveProposedTime: () => void;
  onManualReschedule: () => void;
}) {
  const isDesigner = role === "designer";
  const meetingIsPast = isPastMeeting(meeting);
  const canDelete =
    meeting.status === "בוצעה" || meeting.status === "בוטלה" || meetingIsPast;
  const canManagePlanned = meeting.status === "מתוכננת" && !meetingIsPast;
  const canEditOutcome = meeting.status === "בוצעה";
  const hasRequestChange =
    canManagePlanned && meeting.clientResponse === "בקשת שינוי";

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="text-base">{meeting.type}</CardTitle>
            <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <CalendarClock className="size-4" />
                {meeting.date}
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="size-4" />
                {meeting.time}
              </span>
              <span>{meeting.durationMinutes} דק׳</span>
            </div>
            {meeting.location && (
              <p className="text-sm text-muted-foreground">
                מיקום: {meeting.location}
              </p>
            )}
            {meeting.notes && (
              <p className="text-sm text-muted-foreground whitespace-pre-wrap break-words">
                הערות: {meeting.notes}
              </p>
            )}
          </div>
          <div className="flex flex-col items-end gap-2">
            <StatusBadge status={meeting.status} />
            <span
              className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${responseClassName(meeting.clientResponse)}`}
            >
              תגובת לקוח: {meeting.clientResponse}
            </span>
          </div>
        </div>

        {hasRequestChange && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
            <p className="font-medium text-amber-900">בקשת שינוי זמן מהלקוח</p>
            {meeting.timeChangeRequestComment && (
              <p className="mt-1 text-amber-900/90 whitespace-pre-wrap break-words">
                הערה: {meeting.timeChangeRequestComment}
              </p>
            )}
            {meeting.proposedDate && meeting.proposedTime && (
              <p className="mt-1 text-amber-900/90">
                מועד מוצע: {meeting.proposedDate} בשעה {meeting.proposedTime}
              </p>
            )}
          </div>
        )}
      </CardHeader>

      {canEditOutcome && (meeting.summary || meeting.followUps?.length) && (
        <CardContent className="space-y-3">
          {meeting.summary && (
            <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
              {meeting.summary}
            </p>
          )}
          {meeting.followUps && meeting.followUps.length > 0 && (
            <div className="rounded-lg bg-secondary/60 p-3">
              <p className="mb-2 flex items-center gap-1.5 text-sm font-medium">
                <ListChecks className="size-4" />
                משימות המשך
              </p>
              <ul className="space-y-1">
                {meeting.followUps.map((followUp, index) => (
                  <li
                    key={index}
                    className="text-sm text-muted-foreground break-words"
                  >
                    • {followUp}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      )}

      <CardContent className="pt-0">
        {isDesigner ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {canManagePlanned && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-row-reverse gap-1"
                  onClick={onEdit}
                >
                  <Pencil className="size-4" />
                  עריכה
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-row-reverse gap-1"
                  onClick={onCancel}
                >
                  <XCircle className="size-4" />
                  ביטול פגישה
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-row-reverse gap-1"
                  onClick={onMarkCompleted}
                >
                  <Check className="size-4" />
                  סימון כבוצעה
                </Button>
              </>
            )}

            {canEditOutcome && (
              <Button
                variant="outline"
                size="sm"
                className="flex-row-reverse gap-1"
                onClick={onOutcome}
              >
                <ListChecks className="size-4" />
                סיכום ומשימות
              </Button>
            )}

            {!isPastSection &&
              hasRequestChange &&
              meeting.proposedDate &&
              meeting.proposedTime && (
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-row-reverse gap-1"
                  onClick={onApproveProposedTime}
                >
                  <Check className="size-4" />
                  אישור מועד מוצע
                </Button>
              )}

            {!isPastSection && hasRequestChange && (
              <Button
                variant="outline"
                size="sm"
                className="flex-row-reverse gap-1"
                onClick={onManualReschedule}
              >
                <RefreshCw className="size-4" />
                קביעת מועד ידנית
              </Button>
            )}

            {isPastSection && canDelete && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={onDelete}
              >
                <Trash2 className="size-4" />
                מחיקת פגישה
              </Button>
            )}
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {canClientRespond &&
              meeting.status === "מתוכננת" &&
              meeting.clientResponse !== "אושר" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onApproveAttendance}
                >
                  אישור הגעה
                </Button>
              )}
            {canClientRespond && meeting.status === "מתוכננת" && (
              <Button variant="outline" size="sm" onClick={onRequestTimeChange}>
                בקשת שינוי מועד
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
