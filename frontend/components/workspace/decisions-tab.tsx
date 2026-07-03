"use client";

import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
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
import { StatusBadge } from "@/components/status-badge";
import { decisionService } from "@/lib/services";
import type { Decision, DecisionAttachmentType } from "@/lib/types";
import { useApp } from "@/lib/app-context";
import {
  Check,
  FileImage,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type DecisionFilter = "all" | "ממתין לאישור" | "נדרש שינוי" | "אושר";
const DESCRIPTION_PREVIEW_LIMIT = 50;
const COMMENT_PREVIEW_LIMIT = 50;

function formatDecisionTime(value: string) {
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

function truncateText(value: string, limit: number) {
  if (value.length <= limit) return value;
  return `${value.slice(0, limit).trim()}...`;
}

function revokeObjectUrl(url?: string | null) {
  if (!url || typeof URL === "undefined" || !url.startsWith("blob:")) return;
  try {
    URL.revokeObjectURL(url);
  } catch {
    // Ignore draft object URL cleanup failures in the prototype.
  }
}

function getAttachmentHref(decision: Decision) {
  return decision.attachmentUrl || decision.image;
}

function getAttachmentSummary(decision: Decision) {
  if (decision.attachmentType === "image") {
    return decision.attachmentName || "תמונה מצורפת";
  }
  if (decision.attachmentType === "pdf") {
    return decision.attachmentName || "קובץ PDF";
  }
  if (decision.attachmentType === "document") {
    return decision.attachmentName || "מסמך מצורף";
  }
  if (decision.image) {
    return "תמונה";
  }
  return "ללא קובץ";
}

function getAttachmentActionLabel(decision: Decision) {
  if (decision.attachmentType === "image" || decision.image) {
    return "צפייה בתמונה";
  }
  return "צפייה בקובץ";
}

function inferAttachmentType(file: File): DecisionAttachmentType {
  if (file.type.startsWith("image/")) return "image";
  if (file.type === "application/pdf") return "pdf";
  return "document";
}

export function DecisionsTab({ projectId }: { projectId: string }) {
  const { role } = useApp();
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialogValidationError, setDialogValidationError] = useState("");
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingDecision, setEditingDecision] = useState<Decision | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");
  const [attachmentName, setAttachmentName] = useState("");
  const [attachmentType, setAttachmentType] = useState<
    DecisionAttachmentType | undefined
  >();
  const [draftAttachmentUrl, setDraftAttachmentUrl] = useState<string | null>(
    null,
  );
  const [requestDecision, setRequestDecision] = useState<Decision | null>(null);
  const [descriptionDialogDecision, setDescriptionDialogDecision] =
    useState<Decision | null>(null);
  const [commentDialogDecision, setCommentDialogDecision] =
    useState<Decision | null>(null);
  const [editingCommentDecision, setEditingCommentDecision] =
    useState<Decision | null>(null);
  const [editingCommentText, setEditingCommentText] = useState("");
  const [commentDialogError, setCommentDialogError] = useState("");
  const [changeComment, setChangeComment] = useState("");
  const [statusFilter, setStatusFilter] = useState<DecisionFilter>("all");

  const filteredDecisions = decisions.filter((decision) => {
    if (statusFilter === "all") return true;
    return decision.status === statusFilter;
  });

  const sortedFilteredDecisions = [...filteredDecisions].sort((a, b) => {
    const aTimestamp = Date.parse(a.createdAt || a.updatedAt || "");
    const bTimestamp = Date.parse(b.createdAt || b.updatedAt || "");

    return (
      (Number.isNaN(bTimestamp) ? 0 : bTimestamp) -
      (Number.isNaN(aTimestamp) ? 0 : aTimestamp)
    );
  });

  async function loadDecisions() {
    try {
      setError("");
      setIsLoading(true);
      const next = await decisionService.listByProject(projectId);
      setDecisions(next);
    } catch {
      setError("לא הצלחנו לטעון את ההחלטות.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadDecisions();
    const unsubscribe = decisionService.subscribe(() => {
      void loadDecisions();
    });
    return unsubscribe;
  }, [projectId]);

  function resetEditorFields() {
    setEditingDecision(null);
    setTitle("");
    setDescription("");
    setImage("");
    setAttachmentUrl("");
    setAttachmentName("");
    setAttachmentType(undefined);
  }

  function clearDraftAttachment(options?: { revoke?: boolean }) {
    if (options?.revoke !== false) {
      revokeObjectUrl(draftAttachmentUrl);
    }
    setDraftAttachmentUrl(null);
  }

  function closeEditor() {
    clearDraftAttachment();
    resetEditorFields();
    setDialogValidationError("");
    setIsEditorOpen(false);
  }

  function openCreateDialog() {
    clearDraftAttachment();
    resetEditorFields();
    setIsEditorOpen(true);
  }

  function openEditDialog(decision: Decision) {
    clearDraftAttachment();
    setEditingDecision(decision);
    setTitle(decision.title);
    setDescription(decision.description);
    setImage(decision.image ?? "");
    setAttachmentUrl(decision.attachmentUrl ?? "");
    setAttachmentName(decision.attachmentName ?? "");
    setAttachmentType(decision.attachmentType);
    setIsEditorOpen(true);
  }

  function handleAttachmentSelected(file: File | null) {
    if (!file) return;

    const previousDraftAttachmentUrl = draftAttachmentUrl;
    clearDraftAttachment();
    const objectUrl = URL.createObjectURL(file);
    const nextType = inferAttachmentType(file);

    setDraftAttachmentUrl(objectUrl);
    setAttachmentUrl(objectUrl);
    setAttachmentName(file.name);
    setAttachmentType(nextType);

    if (nextType === "image") {
      setImage(objectUrl);
    } else if (image === previousDraftAttachmentUrl) {
      setImage("");
    }
  }

  function handleRemoveAttachment() {
    if (draftAttachmentUrl && draftAttachmentUrl === attachmentUrl) {
      revokeObjectUrl(draftAttachmentUrl);
      setDraftAttachmentUrl(null);
    }

    if (attachmentType === "image" && attachmentUrl === image) {
      setImage("");
    }

    setAttachmentUrl("");
    setAttachmentName("");
    setAttachmentType(undefined);
  }

  async function handleSaveDecision() {
    if (!title.trim() || !description.trim()) {
      setDialogValidationError("יש למלא כותרת ותיאור.");
      return;
    }

    const nextImage = image.trim() || null;
    const nextAttachmentUrl = attachmentUrl.trim() || null;
    const nextAttachmentName = attachmentName.trim() || null;
    const nextAttachmentType = nextAttachmentUrl
      ? (attachmentType ?? null)
      : null;

    try {
      setError("");
      setDialogValidationError("");
      if (editingDecision) {
        await decisionService.update(
          editingDecision.id,
          {
            title,
            description,
            image: nextImage,
            attachmentUrl: nextAttachmentUrl,
            attachmentName: nextAttachmentName,
            attachmentType: nextAttachmentType,
          },
          role,
        );
      } else {
        await decisionService.create(
          {
            projectId,
            title,
            description,
            image: nextImage ?? undefined,
            attachmentUrl: nextAttachmentUrl ?? undefined,
            attachmentName: nextAttachmentName ?? undefined,
            attachmentType: nextAttachmentType ?? undefined,
          },
          role,
        );
      }
      clearDraftAttachment({ revoke: false });
      resetEditorFields();
      setIsEditorOpen(false);
    } catch (serviceError) {
      setError(
        serviceError instanceof Error
          ? serviceError.message
          : "שמירת ההחלטה נכשלה.",
      );
    }
  }

  async function handleDeleteDecision(decision: Decision) {
    const confirmed = window.confirm(`למחוק את ההחלטה "${decision.title}"?`);
    if (!confirmed) return;

    try {
      setError("");
      await decisionService.delete(decision.id, role);
    } catch (serviceError) {
      setError(
        serviceError instanceof Error
          ? serviceError.message
          : "מחיקת ההחלטה נכשלה.",
      );
    }
  }

  async function handleApprove(decision: Decision) {
    try {
      setError("");
      await decisionService.approve(decision.id, role);
    } catch (serviceError) {
      setError(
        serviceError instanceof Error
          ? serviceError.message
          : "אישור ההחלטה נכשל.",
      );
    }
  }

  function openChangeRequestDialog(decision: Decision) {
    setRequestDecision(decision);
    setChangeComment("");
  }

  async function handleSubmitChangeRequest() {
    if (!requestDecision) return;

    try {
      setError("");
      await decisionService.requestChanges(
        requestDecision.id,
        changeComment,
        role,
      );
      setRequestDecision(null);
      setChangeComment("");
    } catch (serviceError) {
      setError(
        serviceError instanceof Error
          ? serviceError.message
          : "שליחת בקשת השינוי נכשלה.",
      );
    }
  }

  function handleOpenAttachment(decision: Decision) {
    const source = getAttachmentHref(decision);
    if (!source) return;
    window.open(source, "_blank", "noopener,noreferrer");
  }

  function openEditCommentDialog(decision: Decision) {
    setEditingCommentDecision(decision);
    setEditingCommentText(decision.changeRequestComment ?? "");
    setCommentDialogError("");
  }

  async function handleSaveEditedComment() {
    if (!editingCommentDecision) return;

    if (!editingCommentText.trim()) {
      setCommentDialogError("הערה לא יכולה להיות ריקה.");
      return;
    }

    try {
      setError("");
      setCommentDialogError("");
      const updatedDecision = await decisionService.updateChangeRequestComment(
        editingCommentDecision.id,
        editingCommentText,
        role,
      );
      setDecisions((current) =>
        current.map((decision) =>
          decision.id === updatedDecision.id ? updatedDecision : decision,
        ),
      );
      setEditingCommentDecision(null);
      setEditingCommentText("");
    } catch (serviceError) {
      const message =
        serviceError instanceof Error
          ? serviceError.message
          : "עדכון ההערה נכשל.";
      setCommentDialogError(message);
    }
  }

  async function handleDeleteComment(decision: Decision) {
    const confirmed = window.confirm("למחוק את הערת השינוי?");
    if (!confirmed) return;

    try {
      setError("");
      const updatedDecision = await decisionService.clearChangeRequestComment(
        decision.id,
        role,
      );
      setDecisions((current) =>
        current.map((item) =>
          item.id === updatedDecision.id ? updatedDecision : item,
        ),
      );
    } catch (serviceError) {
      setError(
        serviceError instanceof Error
          ? serviceError.message
          : "מחיקת ההערה נכשלה.",
      );
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap justify-end gap-2">
            {(
              ["all", "ממתין לאישור", "נדרש שינוי", "אושר"] as DecisionFilter[]
            ).map((option) => (
              <Button
                key={option}
                size="sm"
                variant={statusFilter === option ? "filterActive" : "outline"}
                onClick={() => setStatusFilter(option)}
              >
                {option === "all" ? "הכל" : option}
              </Button>
            ))}
          </div>
          {role === "designer" ? (
            <div className="w-full sm:w-auto">
              <Button
                size="sm"
                className="w-full flex-row-reverse gap-2 sm:w-auto"
                onClick={openCreateDialog}
              >
                <Plus className="size-4" />
                החלטה חדשה
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      {error ? (
        <p className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">טוען החלטות...</p>
      ) : null}

      {!isLoading && filteredDecisions.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {decisions.length === 0
              ? "עדיין אין החלטות לפרויקט זה."
              : "אין החלטות להצגה עבור הסינון שנבחר."}
          </CardContent>
        </Card>
      ) : null}

      {sortedFilteredDecisions.length > 0 ? (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="px-4 text-right">החלטה</TableHead>
                  <TableHead className="text-right">תיאור</TableHead>
                  <TableHead className="text-right">סטטוס</TableHead>
                  <TableHead className="text-right">עודכן</TableHead>
                  <TableHead className="text-right">קובץ מצורף</TableHead>
                  <TableHead className="text-right">
                    {role === "client" ? "הערה" : "הערת לקוח"}
                  </TableHead>
                  <TableHead className="px-4 text-right">פעולות</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedFilteredDecisions.map((decision) => {
                  const hasClientComment =
                    decision.status === "נדרש שינוי" &&
                    Boolean(decision.changeRequestComment);
                  const descriptionIsLong =
                    decision.description.length > DESCRIPTION_PREVIEW_LIMIT;
                  const commentPreview = decision.changeRequestComment
                    ? truncateText(
                        decision.changeRequestComment,
                        COMMENT_PREVIEW_LIMIT,
                      )
                    : "";
                  const commentIsLong = Boolean(
                    decision.changeRequestComment &&
                    decision.changeRequestComment.length >
                      COMMENT_PREVIEW_LIMIT,
                  );
                  const attachmentHref = getAttachmentHref(decision);
                  return (
                    <TableRow
                      key={decision.id}
                      className={
                        hasClientComment
                          ? "bg-amber-50/60 hover:bg-amber-50/60"
                          : "hover:bg-transparent"
                      }
                    >
                      <TableCell className="px-4 align-top whitespace-normal">
                        <p className="font-medium text-foreground">
                          {decision.title}
                        </p>
                      </TableCell>
                      <TableCell className="align-top whitespace-normal text-sm text-muted-foreground">
                        <p>
                          {truncateText(
                            decision.description,
                            DESCRIPTION_PREVIEW_LIMIT,
                          )}
                        </p>
                        {descriptionIsLong ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="link"
                            className="mt-1 h-auto px-0"
                            onClick={() =>
                              setDescriptionDialogDecision(decision)
                            }
                          >
                            קרא עוד
                          </Button>
                        ) : null}
                      </TableCell>
                      <TableCell className="align-top whitespace-normal">
                        <StatusBadge status={decision.status} />
                      </TableCell>
                      <TableCell className="align-top whitespace-normal text-sm text-muted-foreground">
                        {formatDecisionTime(decision.updatedAt)}
                      </TableCell>
                      <TableCell className="align-top whitespace-normal text-sm text-muted-foreground">
                        {attachmentHref ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="link"
                            className="h-auto px-0 text-right"
                            onClick={() => handleOpenAttachment(decision)}
                          >
                            {decision.attachmentType === "image" ||
                            decision.image ? (
                              <FileImage className="size-4" />
                            ) : (
                              <FileText className="size-4" />
                            )}
                            {getAttachmentActionLabel(decision)}
                          </Button>
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            אין קובץ
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="align-top whitespace-normal">
                        {hasClientComment ? (
                          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                            <p className="font-medium">
                              {role === "designer" ? "הערת לקוח" : "ההערה שלך"}
                            </p>
                            <p className="mt-1">{commentPreview}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              {commentIsLong ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="link"
                                  className="h-auto px-0 text-amber-900"
                                  onClick={() =>
                                    setCommentDialogDecision(decision)
                                  }
                                >
                                  קרא עוד
                                </Button>
                              ) : null}

                              {role === "client" ? (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="link"
                                    className="h-auto px-0 text-amber-900"
                                    onClick={() =>
                                      openEditCommentDialog(decision)
                                    }
                                  >
                                    עריכת הערה
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="link"
                                    className="h-auto px-0 text-amber-900"
                                    onClick={() =>
                                      handleDeleteComment(decision)
                                    }
                                  >
                                    מחיקת הערה
                                  </Button>
                                </>
                              ) : null}
                            </div>
                          </div>
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            -
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="px-4 align-top whitespace-normal">
                        <div className="flex flex-wrap gap-2">
                          {role === "client" &&
                          decision.status === "ממתין לאישור" ? (
                            <>
                              <Button
                                size="sm"
                                className="flex-row-reverse gap-1.5"
                                onClick={() => handleApprove(decision)}
                              >
                                <Check className="size-4" />
                                אישור
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="flex-row-reverse gap-1.5"
                                onClick={() =>
                                  openChangeRequestDialog(decision)
                                }
                              >
                                <Plus className="size-4" />
                                הוסף הערה
                              </Button>
                            </>
                          ) : null}

                          {role === "client" &&
                          decision.status === "נדרש שינוי" ? (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="flex-row-reverse gap-1.5"
                                onClick={() => openEditCommentDialog(decision)}
                              >
                                <Pencil className="size-4" />
                                עריכת הערה
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1.5"
                                onClick={() => handleDeleteComment(decision)}
                              >
                                <Trash2 className="size-4" />
                                מחיקת הערה
                              </Button>
                            </>
                          ) : null}

                          {role === "designer" ? (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="flex-row-reverse gap-1.5"
                                disabled={decision.status === "אושר"}
                                onClick={() => openEditDialog(decision)}
                              >
                                <Pencil className="size-4" />
                                עריכה
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                className="gap-1.5"
                                onClick={() => handleDeleteDecision(decision)}
                              >
                                <Trash2 className="size-4" />
                                מחיקה
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      <Dialog
        open={isEditorOpen}
        onOpenChange={(open) => {
          if (!open) {
            closeEditor();
          }
        }}
      >
        <DialogContent
          dir="rtl"
          className="flex max-h-[85vh] flex-col overflow-hidden text-right"
        >
          <DialogHeader>
            <DialogTitle>
              {editingDecision ? "עריכת החלטה" : "החלטה חדשה"}
            </DialogTitle>
            <DialogDescription>
              מלאו את פרטי ההחלטה. אפשר לשמור גם ללא קובץ מצורף.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto pr-1">
            <div className="space-y-4">
              <div>
                <Label htmlFor="decision-title">כותרת</Label>
                <Input
                  id="decision-title"
                  className="mt-1"
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    setDialogValidationError("");
                  }}
                />
              </div>

              <div>
                <Label htmlFor="decision-description">תיאור</Label>
                <Textarea
                  id="decision-description"
                  className="mt-1"
                  value={description}
                  onChange={(event) => {
                    setDescription(event.target.value);
                    setDialogValidationError("");
                  }}
                />
              </div>

              <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
                <div>
                  <Label htmlFor="decision-attachment">
                    קובץ מצורף אופציונלי
                  </Label>
                  <Input
                    id="decision-attachment"
                    className="mt-1"
                    type="file"
                    onChange={(event) => {
                      const selected = event.target.files?.[0] ?? null;
                      handleAttachmentSelected(selected);
                      event.currentTarget.value = "";
                    }}
                  />
                </div>

                {attachmentUrl ? (
                  <div className="space-y-3 rounded-lg border border-border bg-background p-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-medium">
                          {attachmentName || "קובץ מצורף"}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {draftAttachmentUrl
                            ? "ייבחר כקובץ החדש לשמירה"
                            : "קיים קובץ מצורף"}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleRemoveAttachment}
                      >
                        הסרת קובץ
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    לא נבחר קובץ. אפשר לשמור גם בלי קובץ מצורף.
                  </p>
                )}
              </div>
            </div>
          </div>

          {dialogValidationError ? (
            <p className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {dialogValidationError}
            </p>
          ) : null}

          <DialogFooter>
            <Button variant="outline" onClick={closeEditor}>
              ביטול
            </Button>
            <Button onClick={handleSaveDecision}>שמירה</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(descriptionDialogDecision)}
        onOpenChange={(open) => {
          if (!open) {
            setDescriptionDialogDecision(null);
          }
        }}
      >
        <DialogContent
          dir="rtl"
          className="max-h-[80vh] overflow-hidden pl-8 pr-8 pt-8 text-right"
        >
          {descriptionDialogDecision ? (
            <>
              <DialogHeader>
                <DialogTitle>{descriptionDialogDecision.title}</DialogTitle>
                <DialogDescription>תיאור מלא של ההחלטה</DialogDescription>
              </DialogHeader>

              <div className="max-h-[52vh] overflow-y-auto">
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/90 text-pretty">
                  {descriptionDialogDecision.description}
                </p>
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setDescriptionDialogDecision(null)}
                >
                  סגירה
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(commentDialogDecision)}
        onOpenChange={(open) => {
          if (!open) {
            setCommentDialogDecision(null);
          }
        }}
      >
        <DialogContent
          dir="rtl"
          className="max-h-[80vh] overflow-hidden pl-8 pr-8 pt-8 text-right"
        >
          {commentDialogDecision ? (
            <>
              <DialogHeader>
                <DialogTitle>
                  {role === "designer" ? "הערת לקוח" : "ההערה שלך"}
                </DialogTitle>
                <DialogDescription>
                  {commentDialogDecision.title}
                </DialogDescription>
              </DialogHeader>

              <div className="max-h-[52vh] overflow-y-auto">
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/90 text-pretty">
                  {commentDialogDecision.changeRequestComment}
                </p>
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setCommentDialogDecision(null)}
                >
                  סגירה
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(editingCommentDecision)}
        onOpenChange={(open) => {
          if (!open) {
            setEditingCommentDecision(null);
            setEditingCommentText("");
            setCommentDialogError("");
          }
        }}
      >
        <DialogContent
          dir="rtl"
          className="flex max-h-[85vh] flex-col overflow-hidden text-right"
        >
          <DialogHeader>
            <DialogTitle>עריכת הערה</DialogTitle>
            <DialogDescription>
              עדכנו את הערת השינוי. לא ניתן לשמור הערה ריקה.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[52vh] space-y-2 overflow-y-auto pr-1">
            <Label htmlFor="edit-change-comment">הערה</Label>
            <Textarea
              id="edit-change-comment"
              value={editingCommentText}
              onChange={(event) => {
                setEditingCommentText(event.target.value);
                setCommentDialogError("");
              }}
              className="mt-1 max-h-[40vh] resize-y whitespace-pre-wrap break-words"
            />
          </div>

          {commentDialogError ? (
            <p className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {commentDialogError}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setEditingCommentDecision(null);
                setEditingCommentText("");
                setCommentDialogError("");
              }}
            >
              ביטול
            </Button>
            <Button onClick={handleSaveEditedComment}>שמירה</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(requestDecision)}
        onOpenChange={(open) => {
          if (!open) {
            setRequestDecision(null);
            setChangeComment("");
          }
        }}
      >
        <DialogContent
          dir="rtl"
          className="flex max-h-[85vh] flex-col overflow-hidden text-right"
        >
          <DialogHeader>
            <DialogTitle>בקשת שינוי</DialogTitle>
            <DialogDescription>
              פרטו מה יש לשנות. הערה היא שדה חובה.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[52vh] space-y-2 overflow-y-auto pr-1">
            <Label htmlFor="change-comment">הערת שינוי</Label>
            <Textarea
              id="change-comment"
              value={changeComment}
              onChange={(event) => setChangeComment(event.target.value)}
              className="mt-1 max-h-[40vh] resize-y whitespace-pre-wrap break-words"
            />
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setRequestDecision(null);
                setChangeComment("");
              }}
            >
              ביטול
            </Button>
            <Button onClick={handleSubmitChangeRequest}>
              שליחת בקשת שינוי
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
