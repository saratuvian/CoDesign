"use client";

import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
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
import { IconBadge } from "@/components/ui/icon-badge";
import { useApp } from "@/lib/app-context";
import { fileService } from "@/lib/services";
import type { ProjectFile, FileKind, Role } from "@/lib/types";
import {
  FileText,
  ImageIcon,
  Receipt,
  FileSignature,
  File,
  ExternalLink,
  Upload,
  Eye,
  EyeOff,
  Trash2,
} from "lucide-react";

const kindIcon: Record<FileKind, typeof File> = {
  תוכניות: FileText,
  Moodboard: ImageIcon,
  חשבוניות: Receipt,
  חוזים: FileSignature,
  מסמכים: File,
};

const kinds: (FileKind | "הכל")[] = [
  "הכל",
  "תוכניות",
  "Moodboard",
  "חשבוניות",
  "חוזים",
  "מסמכים",
];

const fileFilterOptions: { value: FileKind | "הכל"; label: string }[] = [
  { value: "הכל", label: "הכל" },
  { value: "תוכניות", label: "תוכניות" },
  { value: "Moodboard", label: "Moodboard" },
  { value: "חשבוניות", label: "חשבוניות" },
  { value: "חוזים", label: "חוזים" },
  { value: "מסמכים", label: "מסמכים" },
];

const MAX_FILE_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024;

function getFileExtension(fileName: string): string {
  const segments = fileName.toLowerCase().split(".");
  return segments.length > 1 ? (segments.pop() ?? "") : "";
}

function isAllowedForKind(file: File, kind: FileKind): boolean {
  const extension = getFileExtension(file.name);
  const mime = (file.type || "").toLowerCase();
  const isImage = mime.startsWith("image/");
  const isPdf = mime === "application/pdf" || extension === "pdf";

  if (kind === "Moodboard") {
    return (
      isImage ||
      isPdf ||
      ["png", "jpg", "jpeg", "webp", "gif"].includes(extension)
    );
  }

  if (kind === "חשבוניות") {
    return isPdf || isImage || ["png", "jpg", "jpeg"].includes(extension);
  }

  if (kind === "תוכניות") {
    return (
      isPdf ||
      ["dwg", "dxf", "pdf", "png", "jpg", "jpeg", "webp"].includes(extension)
    );
  }

  if (kind === "חוזים") {
    return isPdf || ["doc", "docx", "rtf", "txt", "odt"].includes(extension);
  }

  return (
    isPdf ||
    isImage ||
    ["doc", "docx", "xls", "xlsx", "txt", "csv", "rtf", "odt"].includes(
      extension,
    )
  );
}

function oppositeRole(role: Role): Role {
  return role === "designer" ? "client" : "designer";
}

function visibilityLabel(file: ProjectFile): string {
  return file.visibleTo.includes("designer") &&
    file.visibleTo.includes("client")
    ? "משותף לשני הצדדים"
    : file.visibleTo.includes("designer")
      ? "גלוי למעצבת בלבד"
      : "גלוי ללקוח בלבד";
}

type ProjectFileWithUploader = ProjectFile & {
  uploadedByUid?: string;
  uploadedByName?: string;
};

export function FilesTab({ projectId }: { projectId: string }) {
  const { role, userProfile } = useApp();
  const [files, setFiles] = useState<ProjectFileWithUploader[]>([]);
  const [filter, setFilter] = useState<FileKind | "הכל">("הכל");
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadName, setUploadName] = useState("");
  const [uploadKind, setUploadKind] = useState<FileKind>("מסמכים");
  const [shareWithOther, setShareWithOther] = useState(true);
  const [editingFile, setEditingFile] = useState<ProjectFile | null>(null);
  const [shareEditEnabled, setShareEditEnabled] = useState(false);

  const otherRole = oppositeRole(role);
  const shareToggleLabel =
    role === "designer"
      ? "האם הלקוח יוכל לראות את הקובץ?"
      : "האם המעצבת תוכל לראות את הקובץ?";

  async function loadFiles() {
    try {
      setErrorMessage("");
      const nextFiles = await fileService.listByProject(projectId, role);
      setFiles(nextFiles as ProjectFileWithUploader[]);
    } catch (error) {
      setErrorMessage("לא הצלחנו לטעון את הקבצים של הפרויקט.");
    }
  }

  useEffect(() => {
    void loadFiles();
  }, [projectId, role]);

  useEffect(() => {
    setSelectedFileIds([]);
  }, [filter]);

  function resetUploadForm() {
    setUploadFile(null);
    setUploadName("");
    setUploadKind("מסמכים");
    setShareWithOther(true);
    setUploadError("");
  }

  async function handleUploadSubmit() {
    if (!uploadFile) {
      setUploadError("יש לבחור קובץ להעלאה.");
      return;
    }

    if (uploadFile.size <= 0) {
      setUploadError("הקובץ שנבחר ריק. יש לבחור קובץ תקין.");
      return;
    }

    if (uploadFile.size > MAX_FILE_UPLOAD_SIZE_BYTES) {
      setUploadError("הקובץ גדול מדי. הגודל המרבי הוא 25MB.");
      return;
    }

    if (!isAllowedForKind(uploadFile, uploadKind)) {
      setUploadError("סוג הקובץ לא מתאים לקטגוריה שנבחרה.");
      return;
    }

    const trimmedName = uploadName.trim() || uploadFile.name;
    try {
      setUploadError("");
      setErrorMessage("");
      const created = (await fileService.create({
        projectId,
        name: trimmedName,
        kind: uploadKind,
        uploadedBy: role,
        uploadedByUid: userProfile?.uid,
        uploadedByName: userProfile?.displayName,
        visibleTo: shareWithOther ? [role, otherRole] : [role],
        rawFile: uploadFile,
        localObjectUrl: URL.createObjectURL(uploadFile),
        mimeType: uploadFile.type || undefined,
        originalFileName: uploadFile.name,
        sizeBytes: uploadFile.size,
      })) as ProjectFileWithUploader;
      setFiles((current) => [created, ...current]);
      setUploadOpen(false);
      resetUploadForm();
    } catch (error) {
      setUploadError("שמירת הקובץ נכשלה. נסו שוב.");
    }
  }

  function openVisibilityEditor(file: ProjectFile) {
    if (file.uploadedBy !== role) {
      return;
    }

    setEditingFile(file);
    setShareEditEnabled(file.visibleTo.includes(otherRole));
  }

  async function handleVisibilitySave() {
    if (!editingFile) return;
    if (editingFile.uploadedBy !== role) {
      setEditingFile(null);
      return;
    }

    try {
      setErrorMessage("");
      await fileService.updateVisibility(
        editingFile.id,
        role,
        shareEditEnabled ? [role, otherRole] : [role],
      );
      setEditingFile(null);
      await loadFiles();
    } catch (error) {
      setErrorMessage("עדכון השיתוף נכשל. נסו שוב.");
    }
  }

  async function handleHideForMe(file: ProjectFile) {
    const confirmed = window.confirm(
      `למחוק את הקובץ "${file.name}" עבורך? הקובץ יוסר רק מהתצוגה שלך, ויימחק לגמרי רק אם שני הצדדים ימחקו אותו.`,
    );
    if (!confirmed) return;

    try {
      setErrorMessage("");
      await fileService.hideForRole(file.id, role);
      await loadFiles();
    } catch (error) {
      setErrorMessage("לא הצלחנו להסתיר את הקובץ.");
    }
  }

  function handleDownload(file: ProjectFile) {
    const source = file.localObjectUrl || file.fileUrl;
    if (!source) {
      setErrorMessage("הקובץ זמין כרגע כמטא-דאטה בלבד עד חיבור Storage.");
      return;
    }

    const link = document.createElement("a");
    link.href = source;
    link.download = file.originalFileName || file.name;
    link.rel = "noopener noreferrer";
    link.target = "_blank";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  const filtered =
    filter === "הכל" ? files : files.filter((f) => f.kind === filter);
  const filteredIds = new Set(filtered.map((file) => file.id));
  const selectedVisibleFileIds = selectedFileIds.filter((id) =>
    filteredIds.has(id),
  );

  function toggleFileSelection(id: string) {
    setSelectedFileIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }

  function handleSelectAllFiltered() {
    setSelectedFileIds(filtered.map((file) => file.id));
  }

  async function handleBulkDeleteSelected() {
    if (selectedVisibleFileIds.length === 0) return;

    const confirmed = window.confirm(
      `למחוק ${selectedVisibleFileIds.length} קבצים מסומנים עבורך? הקבצים יוסרו מהתצוגה שלך, ויימחקו לגמרי רק אם שני הצדדים ימחקו אותם.`,
    );
    if (!confirmed) return;

    setErrorMessage("");
    const results = await Promise.allSettled(
      selectedVisibleFileIds.map((id) => fileService.hideForRole(id, role)),
    );

    const hasFailure = results.some((result) => result.status === "rejected");
    if (hasFailure) {
      setErrorMessage("לא הצלחנו למחוק את כל הקבצים המסומנים.");
    }

    await loadFiles();
    setSelectedFileIds([]);
  }

  const fileCounts = useMemo(() => {
    return files.reduce(
      (counts, file) => {
        counts.הכל += 1;
        counts[file.kind] += 1;
        return counts;
      },
      {
        הכל: 0,
        תוכניות: 0,
        Moodboard: 0,
        חשבוניות: 0,
        חוזים: 0,
        מסמכים: 0,
      } as Record<FileKind | "הכל", number>,
    );
  }, [files]);

  return (
    <div className="space-y-6">
      {errorMessage && (
        <p className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {errorMessage}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {fileFilterOptions.map((option) => (
            <Button
              key={option.value}
              variant={filter === option.value ? "filterActive" : "outline"}
              size="sm"
              onClick={() => setFilter(option.value)}
            >
              <span>{option.label}</span>
              <span className="ml-1 text-xs opacity-80">
                ({fileCounts[option.value] ?? 0})
              </span>
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!selectionMode ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectionMode(true);
                setSelectedFileIds([]);
              }}
            >
              בחר
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSelectionMode(false);
                  setSelectedFileIds([]);
                }}
              >
                ביטול בחירה
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleSelectAllFiltered}
                disabled={filtered.length === 0}
              >
                בחר הכל
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="border-destructive/30 text-destructive hover:bg-destructive/10"
                disabled={selectedVisibleFileIds.length === 0}
                onClick={() => void handleBulkDeleteSelected()}
              >
                מחק נבחרים
              </Button>
            </>
          )}

          <Dialog
            open={uploadOpen}
            onOpenChange={(open) => {
              setUploadOpen(open);
              if (!open) {
                resetUploadForm();
              } else {
                setUploadError("");
              }
            }}
          >
            <Button
              className="flex-row-reverse gap-2"
              onClick={() => setUploadOpen(true)}
            >
              <Upload className="size-4" />
              העלאת קובץ
            </Button>

            <DialogContent dir="rtl" className="text-right">
              <DialogHeader>
                <DialogTitle>העלאת קובץ</DialogTitle>
                <DialogDescription>
                  העלו קובץ חדש ובחרו האם לשתף אותו עם הצד השני.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div>
                  <Label htmlFor="file-upload-input">קובץ</Label>
                  <Input
                    id="file-upload-input"
                    className="mt-1"
                    type="file"
                    onChange={(event) => {
                      const selected = event.target.files?.[0] ?? null;
                      setUploadFile(selected);
                      setUploadName(selected?.name ?? "");
                      setUploadError("");
                    }}
                  />
                </div>

                <div>
                  <Label htmlFor="file-display-name">שם לתצוגה</Label>
                  <Input
                    id="file-display-name"
                    className="mt-1"
                    value={uploadName}
                    onChange={(event) => {
                      setUploadName(event.target.value);
                      setUploadError("");
                    }}
                  />
                </div>

                <div>
                  <Label>סוג קובץ</Label>
                  <Select
                    value={uploadKind}
                    onValueChange={(value) => {
                      setUploadKind(value as FileKind);
                      setUploadError("");
                    }}
                  >
                    <SelectTrigger size="sm" className="mt-1 w-full" dir="rtl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="end" dir="rtl">
                      {kinds
                        .filter((kind): kind is FileKind => kind !== "הכל")
                        .map((kind) => (
                          <SelectItem key={kind} value={kind}>
                            {kind}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>

                <label className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
                  <span>{shareToggleLabel}</span>
                  <input
                    type="checkbox"
                    checked={shareWithOther}
                    onChange={(event) =>
                      setShareWithOther(event.target.checked)
                    }
                  />
                </label>

                {uploadError ? (
                  <p className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {uploadError}
                  </p>
                ) : null}
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setUploadOpen(false)}>
                  ביטול
                </Button>
                <Button onClick={handleUploadSubmit}>שמירת קובץ</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((file) => {
          const Icon = kindIcon[file.kind];
          const canDownload = Boolean(file.localObjectUrl || file.fileUrl);
          const canEditSharing = file.uploadedBy === role;
          const isSelected = selectedFileIds.includes(file.id);
          const uploaderLabel =
            file.uploadedByName ||
            (file.uploadedBy === "designer" ? "מעצבת" : "לקוח");
          return (
            <Card key={file.id} className="flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between">
                <IconBadge icon={Icon} size="md" />
                {selectionMode ? (
                  <input
                    type="checkbox"
                    aria-label={`בחירת הקובץ ${file.name}`}
                    checked={isSelected}
                    onChange={() => toggleFileSelection(file.id)}
                  />
                ) : null}
              </div>
              <div>
                <p className="font-medium leading-tight text-pretty">
                  {file.name}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {file.kind} · הועלה {file.uploadDate}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  הועלה על ידי {uploaderLabel} · {visibilityLabel(file)}
                </p>
              </div>

              <div className="mt-auto flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-row-reverse gap-2"
                  disabled={!canDownload}
                  onClick={() => handleDownload(file)}
                >
                  <ExternalLink className="size-4" />
                  פתח קובץ
                </Button>

                {canEditSharing ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-row-reverse gap-2"
                    onClick={() => openVisibilityEditor(file)}
                  >
                    <Eye className="size-4" />
                    עריכת שיתוף
                  </Button>
                ) : null}

                <Button
                  variant="outline"
                  size="sm"
                  className="flex-row-reverse gap-2"
                  onClick={() => handleHideForMe(file)}
                >
                  <EyeOff className="size-4" />
                  מחק
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <p className="py-12 text-center text-muted-foreground">
          אין קבצים בקטגוריה זו
        </p>
      )}

      <Dialog
        open={Boolean(editingFile)}
        onOpenChange={(open) => !open && setEditingFile(null)}
      >
        <DialogContent dir="rtl" className="text-right">
          <DialogHeader>
            <DialogTitle>עריכת שיתוף</DialogTitle>
            <DialogDescription>
              קבעו האם הקובץ יהיה גלוי גם לצד השני.
            </DialogDescription>
          </DialogHeader>

          {editingFile ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
                {editingFile.name}
              </div>

              <label className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
                <span>{shareToggleLabel}</span>
                <input
                  type="checkbox"
                  checked={shareEditEnabled}
                  onChange={(event) =>
                    setShareEditEnabled(event.target.checked)
                  }
                />
              </label>
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingFile(null)}>
              ביטול
            </Button>
            <Button onClick={handleVisibilitySave}>
              <Trash2 className="hidden" />
              שמירת שיתוף
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
