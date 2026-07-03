"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ExternalLink,
  Layers,
  Trash2,
  UploadCloud,
  FileText,
  ImageIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusBadge } from "@/components/status-badge";
import { VIEWER_URL, visualizationService } from "@/lib/services";
import { useApp } from "@/lib/app-context";
import type { Visualization } from "@/lib/types";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const MAX_VISUALIZATION_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024;

function getFileExtension(fileName: string): string {
  const segments = fileName.toLowerCase().split(".");
  return segments.length > 1 ? (segments.pop() ?? "") : "";
}

function matchesVisualizationType(
  file: File,
  visualizationType: "DWG" | "image" | "pdf",
): boolean {
  const extension = getFileExtension(file.name);
  const mime = (file.type || "").toLowerCase();

  if (visualizationType === "DWG") {
    return ["dwg", "dxf"].includes(extension);
  }

  if (visualizationType === "image") {
    return (
      mime.startsWith("image/") ||
      ["png", "jpg", "jpeg", "webp", "gif"].includes(extension)
    );
  }

  return mime === "application/pdf" || extension === "pdf";
}

export function VisualizationsTab({ projectId }: { projectId: string }) {
  const { role } = useApp();
  const [visualizations, setVisualizations] = useState<Visualization[]>([]);
  const [selectedVisualization, setSelectedVisualization] =
    useState<Visualization | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [upName, setUpName] = useState("");
  const [upType, setUpType] = useState<"DWG" | "image" | "pdf">("DWG");
  const [upFile, setUpFile] = useState<File | null>(null);
  const [upVersion, setUpVersion] = useState("");
  const [upNotes, setUpNotes] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [deleteError, setDeleteError] = useState("");

  const loadVisualizations = useCallback(async () => {
    const items = await visualizationService.listByProject(projectId);
    setVisualizations(items);
    setSelectedVisualization((current) => {
      if (current) {
        const stillExists = items.find((item) => item.id === current.id);
        if (stillExists) {
          return stillExists;
        }
      }

      return items[0] ?? null;
    });
  }, [projectId]);

  useEffect(() => {
    void loadVisualizations();
  }, [loadVisualizations]);

  const handleDeleteVisualization = async (visualization: Visualization) => {
    if (role !== "designer") {
      return;
    }

    const confirmed = window.confirm(
      `למחוק את ההדמיה "${visualization.name}"?`,
    );
    if (!confirmed) {
      return;
    }

    setDeleteError("");
    try {
      await visualizationService.delete(visualization.id);
      await loadVisualizations();
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "מחיקת הדמיה נכשלה",
      );
    }
  };

  const viewerUrl = selectedVisualization?.viewerUrl ?? VIEWER_URL;
  const previewSource =
    selectedVisualization?.fileUrl ?? selectedVisualization?.previewImage;

  return (
    <div className="space-y-6">
      <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="-mt-5 text-2xl font-semibold text-center sm:absolute sm:left-1/2 sm:-translate-x-1/2 sm:whitespace-nowrap">
            בחרו הדמיה לצפייה
          </h1>
        </div>
        {role === "designer" && (
          <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
            <Button
              size="default"
              className="flex-row-reverse gap-2 px-4 font-semibold shadow-sm"
              onClick={() => {
                setUploadError("");
                setUploadOpen(true);
              }}
            >
              <UploadCloud className="size-5" />
              העלאת הדמיה
            </Button>

            <DialogContent dir="rtl" className="text-right">
              <DialogHeader>
                <DialogTitle>העלאת הדמיה חדשה</DialogTitle>
                <DialogDescription>
                  אנא מלאו את פרטי ההדמיה. ההעלאה נשמרת מקומית בלבד.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3">
                <div>
                  <label className="text-sm">שם ההדמיה</label>
                  <Input
                    value={upName}
                    onChange={(e) => {
                      setUpName(e.target.value);
                      setUploadError("");
                    }}
                    placeholder="שם ההדמיה"
                    className="mt-1"
                  />
                </div>

                <div>
                  <label className="text-sm">סוג קובץ</label>
                  <Select
                    value={upType}
                    onValueChange={(v) => {
                      setUpType(v as "DWG" | "image" | "pdf");
                      setUploadError("");
                    }}
                  >
                    <SelectTrigger size="sm" className="w-full mt-1" dir="rtl">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="end" dir="rtl">
                      <SelectItem value="DWG">DWG</SelectItem>
                      <SelectItem value="image">תמונה</SelectItem>
                      <SelectItem value="pdf">PDF</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <label className="text-sm">קובץ</label>
                  <Input
                    type="file"
                    accept=".dwg,image/*,application/pdf"
                    onChange={(e: any) => {
                      setUpFile(e.target.files?.[0] ?? null);
                      setUploadError("");
                    }}
                    className="mt-1"
                  />
                </div>

                <div>
                  <label className="text-sm">גרסה</label>
                  <Input
                    value={upVersion}
                    onChange={(e) => setUpVersion(e.target.value)}
                    placeholder="גרסה"
                    className="mt-1"
                  />
                </div>

                <div>
                  <label className="text-sm">הערות</label>
                  <Textarea
                    value={upNotes}
                    onChange={(e) => setUpNotes(e.target.value)}
                    placeholder="הערות נוספות"
                    className="mt-1"
                  />
                </div>

                {uploadError ? (
                  <p className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {uploadError}
                  </p>
                ) : null}
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setUploadOpen(false)}
                  size="sm"
                >
                  ביטול
                </Button>

                <Button
                  size="sm"
                  className="ml-2 bg-rose-600 hover:bg-rose-700"
                  onClick={async () => {
                    const trimmedName = upName.trim();
                    if (!trimmedName) {
                      setUploadError("יש למלא שם הדמיה.");
                      return;
                    }

                    if (!upType) {
                      setUploadError("יש לבחור סוג הדמיה.");
                      return;
                    }

                    if (!upFile) {
                      setUploadError("יש לבחור קובץ להעלאה.");
                      return;
                    }

                    if (upFile.size <= 0) {
                      setUploadError("הקובץ שנבחר ריק. יש לבחור קובץ תקין.");
                      return;
                    }

                    if (upFile.size > MAX_VISUALIZATION_UPLOAD_SIZE_BYTES) {
                      setUploadError("הקובץ גדול מדי. הגודל המרבי הוא 25MB.");
                      return;
                    }

                    if (!matchesVisualizationType(upFile, upType)) {
                      setUploadError("סוג הקובץ לא תואם לסוג ההדמיה שנבחר.");
                      return;
                    }

                    setUploadError("");
                    try {
                      await visualizationService.create({
                        projectId,
                        name: trimmedName,
                        fileName: upFile.name,
                        type: upType,
                        uploadedBy: role,
                        visibleTo: ["designer", "client"],
                        version: upVersion || "1",
                        status: "חדש",
                        rawFile: upFile,
                        mimeType: upFile.type || undefined,
                        sizeBytes: upFile.size,
                        originalFileName: upFile.name,
                        // Keep current APS viewer behavior unchanged (no URN plumbing here).
                        viewerUrl: upType === "DWG" ? VIEWER_URL : undefined,
                        // Do not persist local blob URLs as durable metadata.
                        previewImage: undefined,
                      });

                      await loadVisualizations();

                      // reset form
                      setUpName("");
                      setUpType("DWG");
                      setUpFile(null);
                      setUpVersion("");
                      setUpNotes("");
                      setUploadError("");
                      setUploadOpen(false);
                    } catch (error) {
                      setUploadError(
                        error instanceof Error
                          ? error.message
                          : "שמירת מטא-דאטה נכשלה",
                      );
                    }
                  }}
                >
                  העלה
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div className="space-y-1">
            <CardTitle className="text-lg">הדמיות זמינות</CardTitle>
            <p className="text-sm text-muted-foreground">
              בחרו בין הדמיות על פי סוג וגרסה.
            </p>
          </div>
          <span className="text-sm text-muted-foreground">
            {visualizations.length} פריטים
          </span>
        </CardHeader>
        <CardContent>
          {deleteError ? (
            <p className="mb-3 rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {deleteError}
            </p>
          ) : null}
          {visualizations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              אין הדמיות זמינות לפרויקט זה.
            </p>
          ) : (
            <div className="space-y-4 text-right">
              <div className="space-y-2">
                <p className="text-sm font-medium">בחרו הדמיה</p>
                <Select
                  value={selectedVisualization?.id ?? ""}
                  onValueChange={(value) => {
                    const selected = visualizations.find(
                      (item) => item.id === value,
                    );
                    if (selected) setSelectedVisualization(selected);
                  }}
                >
                  <SelectTrigger
                    size="sm"
                    className="w-full justify-between text-right"
                    dir="rtl"
                  >
                    <span className="truncate">
                      {selectedVisualization
                        ? `${selectedVisualization.name} · ${selectedVisualization.version || "גרסה 1"}`
                        : "בחרו הדמיה"}
                    </span>
                  </SelectTrigger>
                  <SelectContent align="end" dir="rtl" className="text-right">
                    {visualizations.map((visualization) => (
                      <SelectItem
                        key={visualization.id}
                        value={visualization.id}
                        className="cursor-pointer text-right"
                        dir="rtl"
                      >
                        <div className="group flex w-full items-center justify-between gap-2">
                          <span className="truncate">
                            {visualization.name} ·{" "}
                            {visualization.version || "גרסה 1"}
                          </span>
                          {role === "designer" ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7 shrink-0 text-destructive opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100"
                              onPointerDown={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                              }}
                              onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                void handleDeleteVisualization(visualization);
                              }}
                              aria-label={`מחיקת ${visualization.name}`}
                            >
                              <Trash2 className="size-4" />
                            </Button>
                          ) : null}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {selectedVisualization ? (
        <Card className="overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-border bg-muted/40 px-5 py-3">
            <div className="flex items-center gap-2">
              <Layers className="size-5 text-icon-neutral" />
              <span className="font-medium">{selectedVisualization.name}</span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                if (selectedVisualization.type === "DWG") {
                  window.open(viewerUrl, "_blank", "noopener,noreferrer");
                  return;
                }

                if (previewSource) {
                  window.open(previewSource, "_blank", "noopener,noreferrer");
                }
              }}
              disabled={
                selectedVisualization.type === "DWG" ? false : !previewSource
              }
            >
              <ExternalLink className="size-4" />
              {selectedVisualization.type === "DWG" ? "פתח Viewer" : "פתח קובץ"}
            </Button>
          </div>

          <div className="w-full bg-mocha/95">
            <div className="h-[650px] min-h-[600px] w-full">
              {selectedVisualization.type === "DWG" ? (
                <iframe
                  src={viewerUrl}
                  title={`APS Viewer - ${selectedVisualization.name}`}
                  className="h-full w-full border-0"
                  allow="fullscreen"
                />
              ) : selectedVisualization.type === "image" ? (
                previewSource ? (
                  <img
                    src={previewSource}
                    alt={selectedVisualization.name}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center rounded-b-3xl bg-background p-10 text-center text-muted-foreground">
                    <div className="space-y-3">
                      <ImageIcon className="mx-auto size-10" />
                      <p className="text-sm">תצוגת תמונה תופיע כאן בקרוב</p>
                    </div>
                  </div>
                )
              ) : previewSource ? (
                <iframe
                  src={previewSource}
                  title={`PDF - ${selectedVisualization.name}`}
                  className="h-full w-full border-0"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center rounded-b-3xl bg-background p-10 text-center text-muted-foreground">
                  <div className="space-y-3">
                    <FileText className="mx-auto size-10" />
                    <p className="text-sm">הדמיית PDF</p>
                    <p className="text-sm">לא נמצא קישור קובץ להצגה.</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </Card>
      ) : (
        <Card>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              בחרו הדמיה כדי לראות תצוגה מקדימה.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
