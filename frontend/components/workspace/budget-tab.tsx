"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { IconBadge } from "@/components/ui/icon-badge";
import { Progress } from "@/components/ui/progress";
import { StatusBadge } from "@/components/status-badge";
import {
  budgetService,
  type BudgetSummary,
  type CreateExpenseInput,
  type UpdateExpenseInput,
} from "@/lib/services";
import { useApp } from "@/lib/app-context";
import type {
  Expense,
  ExpenseCategory,
  ExpenseStatus,
  Project,
} from "@/lib/types";
import {
  Plus,
  Wallet,
  TrendingUp,
  HandCoins,
  ReceiptText,
  PiggyBank,
  Pencil,
  Trash2,
  Paperclip,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const fmt = (n: number) => `₪${n.toLocaleString("he-IL")}`;

const expenseStatuses: ExpenseStatus[] = ["ממתין", "הוזמן", "שולם"];
const expenseCategories: ExpenseCategory[] = [
  "ריהוט",
  "תאורה",
  "חומרי גמר",
  "עבודה / קבלן",
  "טקסטיל",
  "סטיילינג",
  "שונות",
];

type StatusFilter = "all" | ExpenseStatus;
type CategoryFilter = "all" | ExpenseCategory;

interface ExpenseDraft {
  item: string;
  category: ExpenseCategory;
  supplier: string;
  date: string;
  cost: string;
  status: ExpenseStatus;
  notes: string;
  invoiceFileName: string;
  invoiceUrl: string;
  invoiceMimeType: string;
  invoiceRawFile: File | null;
}

function createExpenseDraft(expense?: Expense | null): ExpenseDraft {
  return {
    item: expense?.item ?? "",
    category: expense?.category ?? "שונות",
    supplier: expense?.supplier ?? "",
    date: expense?.date ?? "",
    cost: expense?.cost != null ? String(expense.cost) : "",
    status: expense?.status ?? "ממתין",
    notes: expense?.notes ?? "",
    invoiceFileName: expense?.invoiceFileName ?? "",
    invoiceUrl: expense?.invoiceUrl ?? "",
    invoiceMimeType: expense?.invoiceMimeType ?? "",
    invoiceRawFile: null,
  };
}

function parseStoredDate(value: string): number {
  const dateMatch = value.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!dateMatch) {
    return new Date(value).getTime();
  }

  const day = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const year = Number(dateMatch[3]);
  return new Date(year, month - 1, day, 0, 0, 0, 0).getTime();
}

function toDateInputValue(value: string): string {
  const dateMatch = value.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!dateMatch) return value;
  return `${dateMatch[3]}-${dateMatch[2]}-${dateMatch[1]}`;
}

function toStoredDateValue(value: string): string {
  const dateMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateMatch) return value;
  return `${dateMatch[3]}.${dateMatch[2]}.${dateMatch[1]}`;
}

function ExpenseEditorDialog({
  open,
  mode,
  draft,
  validationError,
  onOpenChange,
  onDraftChange,
  onInvoiceFileChange,
  onSubmit,
}: {
  open: boolean;
  mode: "create" | "edit";
  draft: ExpenseDraft;
  validationError: string;
  onOpenChange: (open: boolean) => void;
  onDraftChange: (patch: Partial<ExpenseDraft>) => void;
  onInvoiceFileChange: (file: File | null) => void;
  onSubmit: () => void;
}) {
  const canSubmit =
    Boolean(draft.item.trim()) &&
    Boolean(draft.supplier.trim()) &&
    Boolean(draft.date.trim()) &&
    Boolean(draft.cost.trim());

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        dir="rtl"
        className="max-h-[85vh] overflow-hidden text-right"
      >
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "הוצאה חדשה" : "עריכת הוצאה"}
          </DialogTitle>
          <DialogDescription>מלאו פרטי הוצאה ושמרו לפרויקט.</DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
          {validationError ? (
            <p className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {validationError}
            </p>
          ) : null}

          <div>
            <Label htmlFor="expense-item">פריט</Label>
            <Input
              id="expense-item"
              className="mt-1"
              value={draft.item}
              onChange={(event) => onDraftChange({ item: event.target.value })}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>קטגוריה</Label>
              <Select
                value={draft.category}
                onValueChange={(value) =>
                  onDraftChange({ category: value as ExpenseCategory })
                }
              >
                <SelectTrigger size="sm" className="mt-1 w-full" dir="rtl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end" dir="rtl">
                  {expenseCategories.map((category) => (
                    <SelectItem key={category} value={category}>
                      {category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>סטטוס</Label>
              <Select
                value={draft.status}
                onValueChange={(value) =>
                  onDraftChange({ status: value as ExpenseStatus })
                }
              >
                <SelectTrigger size="sm" className="mt-1 w-full" dir="rtl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end" dir="rtl">
                  {expenseStatuses.map((status) => (
                    <SelectItem key={status} value={status}>
                      {status}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="expense-supplier">ספק</Label>
              <Input
                id="expense-supplier"
                className="mt-1"
                value={draft.supplier}
                onChange={(event) =>
                  onDraftChange({ supplier: event.target.value })
                }
              />
            </div>
            <div>
              <Label htmlFor="expense-date">תאריך</Label>
              <Input
                id="expense-date"
                type="date"
                className="mt-1"
                value={toDateInputValue(draft.date)}
                onChange={(event) =>
                  onDraftChange({ date: toStoredDateValue(event.target.value) })
                }
              />
            </div>
          </div>

          <div>
            <Label htmlFor="expense-cost">סכום</Label>
            <Input
              id="expense-cost"
              type="number"
              min="1"
              className="mt-1"
              value={draft.cost}
              onChange={(event) => onDraftChange({ cost: event.target.value })}
            />
          </div>

          <div>
            <Label htmlFor="expense-notes">הערה (אופציונלי)</Label>
            <Textarea
              id="expense-notes"
              className="mt-1 min-h-20"
              value={draft.notes}
              onChange={(event) => onDraftChange({ notes: event.target.value })}
            />
          </div>

          <div>
            <Label htmlFor="expense-invoice">חשבונית (אופציונלי)</Label>
            <Input
              id="expense-invoice"
              type="file"
              className="mt-1"
              onChange={(event) =>
                onInvoiceFileChange(event.target.files?.[0] ?? null)
              }
            />
            {draft.invoiceFileName ? (
              <p className="mt-1 text-xs text-muted-foreground">
                קובץ נבחר: {draft.invoiceFileName}
              </p>
            ) : null}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ביטול
          </Button>
          <Button disabled={!canSubmit} onClick={onSubmit}>
            {mode === "create" ? "הוספת הוצאה" : "שמירת שינויים"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteExpenseDialog({
  expense,
  open,
  onOpenChange,
  onConfirm,
}: {
  expense: Expense | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="text-right">
        <DialogHeader>
          <DialogTitle>מחיקת הוצאה</DialogTitle>
          <DialogDescription>
            האם למחוק את ההוצאה {expense ? `"${expense.item}"` : ""}?
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ביטול
          </Button>
          <Button variant="destructive" onClick={onConfirm}>
            מחיקה
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function UpdatePlannedBudgetDialog({
  open,
  initialValue,
  onOpenChange,
  onSave,
}: {
  open: boolean;
  initialValue: number;
  onOpenChange: (open: boolean) => void;
  onSave: (nextBudget: number) => void;
}) {
  const [value, setValue] = useState(String(initialValue));

  useEffect(() => {
    setValue(String(initialValue));
  }, [initialValue, open]);

  const parsed = Number(value);
  const canSave = Number.isFinite(parsed) && parsed >= 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="text-right">
        <DialogHeader>
          <DialogTitle>עדכון תקציב מתוכנן</DialogTitle>
          <DialogDescription>
            עדכנו את התקציב המתוכנן לפרויקט.
          </DialogDescription>
        </DialogHeader>

        <div>
          <Label htmlFor="planned-budget-input">סכום</Label>
          <Input
            id="planned-budget-input"
            type="number"
            min="0"
            className="mt-1"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ביטול
          </Button>
          <Button disabled={!canSave} onClick={() => onSave(parsed)}>
            שמירה
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function BudgetTab({ project }: { project: Project }) {
  const { role, userProfile, updateProject, getProjectClientIds } = useApp();
  const isDesigner = role === "designer";

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState<BudgetSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<"create" | "edit">("create");
  const [draft, setDraft] = useState<ExpenseDraft>(createExpenseDraft());
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [validationError, setValidationError] = useState("");
  const [deleteExpense, setDeleteExpense] = useState<Expense | null>(null);
  const [isPlannedBudgetDialogOpen, setIsPlannedBudgetDialogOpen] =
    useState(false);

  async function loadBudgetData() {
    try {
      setErrorMessage("");
      setIsLoading(true);
      const [nextExpenses, nextSummary] = await Promise.all([
        budgetService.listByProject(project.id),
        budgetService.getSummaryByProject(project.id, project.budgetPlanned),
      ]);
      setExpenses(nextExpenses);
      setSummary(nextSummary);
    } catch {
      setErrorMessage("לא הצלחנו לטעון את נתוני התקציב של הפרויקט.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    let isMounted = true;

    async function load() {
      if (!isMounted) return;
      await loadBudgetData();
    }

    void load();
    const unsubscribe = budgetService.subscribe(() => {
      void loadBudgetData();
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [project.id, project.budgetPlanned]);

  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((expense) =>
        statusFilter === "all" ? true : expense.status === statusFilter,
      )
      .filter((expense) =>
        categoryFilter === "all" ? true : expense.category === categoryFilter,
      )
      .sort(
        (left, right) =>
          parseStoredDate(right.date) - parseStoredDate(left.date),
      );
  }, [expenses, statusFilter, categoryFilter]);

  const statusCounts = useMemo(() => {
    return expenses.reduce<Record<StatusFilter, number>>(
      (counts, expense) => {
        counts.all += 1;
        counts[expense.status] += 1;
        return counts;
      },
      {
        all: 0,
        ממתין: 0,
        הוזמן: 0,
        שולם: 0,
      },
    );
  }, [expenses]);

  const categoryCounts = useMemo(() => {
    return expenses.reduce<Record<CategoryFilter, number>>(
      (counts, expense) => {
        counts.all += 1;
        counts[expense.category] += 1;
        return counts;
      },
      {
        all: 0,
        ריהוט: 0,
        תאורה: 0,
        "חומרי גמר": 0,
        "עבודה / קבלן": 0,
        טקסטיל: 0,
        סטיילינג: 0,
        שונות: 0,
      },
    );
  }, [expenses]);

  const statusFilterLabel =
    statusFilter === "all"
      ? ` הכל (${statusCounts.all})`
      : `${statusFilter} (${statusCounts[statusFilter]})`;

  const categoryFilterLabel =
    categoryFilter === "all"
      ? ` הכל (${categoryCounts.all})`
      : `${categoryFilter} (${categoryCounts[categoryFilter]})`;

  const totals: BudgetSummary = summary ?? {
    planned: project.budgetPlanned,
    committed: 0,
    paid: 0,
    remaining: project.budgetPlanned,
    utilizationPct: 0,
    isOverBudget: false,
  };

  const progressValue = Math.max(0, Math.min(totals.utilizationPct, 100));

  function openCreateDialog() {
    setEditorMode("create");
    setEditingExpense(null);
    setValidationError("");
    setDraft(createExpenseDraft());
    setEditorOpen(true);
  }

  function openEditDialog(expense: Expense) {
    setEditorMode("edit");
    setEditingExpense(expense);
    setValidationError("");
    setDraft(createExpenseDraft(expense));
    setEditorOpen(true);
  }

  function closeEditor() {
    setEditorOpen(false);
    setValidationError("");
    setEditingExpense(null);
    setDraft(createExpenseDraft());
  }

  function handleInvoiceFileChange(file: File | null) {
    if (!file) return;
    setDraft((current) => ({
      ...current,
      invoiceFileName: file.name,
      invoiceMimeType: file.type || "",
      invoiceRawFile: file,
    }));
  }

  async function handleSaveExpense() {
    const parsedCost = Number(draft.cost);
    const payloadBase: CreateExpenseInput = {
      projectId: project.id,
      item: draft.item,
      supplier: draft.supplier,
      cost: parsedCost,
      status: draft.status,
      category: draft.category,
      date: draft.date,
      notes: draft.notes,
      invoiceFileName: draft.invoiceFileName || undefined,
      invoiceUrl: draft.invoiceUrl || undefined,
      invoiceMimeType: draft.invoiceMimeType || undefined,
      rawInvoiceFile: draft.invoiceRawFile || undefined,
      createdByUid: userProfile?.uid,
      createdByName: userProfile?.displayName,
      updatedByUid: userProfile?.uid,
      updatedByName: userProfile?.displayName,
    };

    try {
      setValidationError("");
      if (editorMode === "create") {
        await budgetService.create(payloadBase, role);
      } else if (editingExpense) {
        const patch: UpdateExpenseInput = {
          item: payloadBase.item,
          supplier: payloadBase.supplier,
          cost: payloadBase.cost,
          status: payloadBase.status,
          category: payloadBase.category,
          date: payloadBase.date,
          notes: payloadBase.notes ?? null,
          invoiceFileName: payloadBase.invoiceFileName ?? null,
          invoiceUrl: payloadBase.invoiceUrl ?? null,
          invoiceMimeType: payloadBase.invoiceMimeType ?? null,
          rawInvoiceFile: payloadBase.rawInvoiceFile ?? null,
          updatedByUid: userProfile?.uid,
          updatedByName: userProfile?.displayName,
        };
        await budgetService.update(editingExpense.id, patch, role);
      }
      closeEditor();
    } catch (error) {
      setValidationError(
        error instanceof Error ? error.message : "שמירת ההוצאה נכשלה.",
      );
    }
  }

  async function handleDeleteExpense() {
    if (!deleteExpense) return;
    try {
      setErrorMessage("");
      await budgetService.delete(deleteExpense.id, role);
      setDeleteExpense(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "מחיקת ההוצאה נכשלה.",
      );
    }
  }

  async function handleStatusChange(expense: Expense, status: ExpenseStatus) {
    try {
      setErrorMessage("");
      await budgetService.update(
        expense.id,
        {
          status,
          updatedByUid: userProfile?.uid,
          updatedByName: userProfile?.displayName,
        },
        role,
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "עדכון סטטוס ההוצאה נכשל.",
      );
    }
  }

  function handleUpdatePlannedBudget(nextBudget: number) {
    const clientIds = getProjectClientIds(project.id);
    if (clientIds.length === 0) {
      setErrorMessage("לא ניתן לעדכן תקציב לפרויקט ללא לקוח משויך.");
      return;
    }

    updateProject(project.id, {
      name: project.name,
      clientIds,
      status: project.status,
      budgetPlanned: nextBudget,
      location: project.location,
      nextPhaseNote: project.nextPhaseNote,
      coverImage: project.coverImage,
    });

    setIsPlannedBudgetDialogOpen(false);
  }

  return (
    <div className="space-y-6">
      {errorMessage ? (
        <p className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {errorMessage}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          icon={Wallet}
          label="תקציב מתוכנן"
          value={fmt(totals.planned)}
          action={
            isDesigner
              ? {
                  label: "עדכון תקציב מתוכנן",
                  onClick: () => setIsPlannedBudgetDialogOpen(true),
                }
              : undefined
          }
        />
        <SummaryCard
          icon={ReceiptText}
          label="סך התחייבויות"
          value={fmt(totals.committed)}
        />
        <SummaryCard
          icon={HandCoins}
          label="שולם בפועל"
          value={fmt(totals.paid)}
        />
        <SummaryCard
          icon={PiggyBank}
          label="יתרה"
          value={fmt(totals.remaining)}
          tone={totals.remaining < 0 ? "danger" : "default"}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">ניצול תקציב</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Progress
            value={progressValue}
            className={
              totals.isOverBudget
                ? "[&_[data-slot=progress-indicator]]:bg-destructive"
                : undefined
            }
          />
          <p
            className={
              totals.isOverBudget
                ? "text-sm font-medium text-destructive"
                : "text-sm text-muted-foreground"
            }
          >
            {totals.isOverBudget
              ? `חריגה מהתקציב: ${fmt(totals.committed)} מתוך ${fmt(totals.planned)}`
              : `${Math.round(totals.utilizationPct)}% מהתקציב נוצל · ${fmt(totals.committed)} מתוך ${fmt(totals.planned)}`}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">הוצאות וספקים</CardTitle>
          {isDesigner ? (
            <Button
              size="sm"
              className="flex-row-reverse gap-2"
              onClick={openCreateDialog}
            >
              <Plus className="size-4" />
              הוצאה חדשה
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex flex-wrap gap-3">
            <div className="min-w-44">
              <Label className="text-xs text-muted-foreground">
                סינון לפי סטטוס
              </Label>
              <Select
                value={statusFilter}
                onValueChange={(value) =>
                  setStatusFilter(value as StatusFilter)
                }
              >
                <SelectTrigger size="sm" className="mt-1 w-full" dir="rtl">
                  <span className="flex-1 truncate text-right">
                    {statusFilterLabel}
                  </span>
                </SelectTrigger>
                <SelectContent align="end" dir="rtl">
                  <SelectItem value="all">
                    <span> הכל</span>
                    <span aria-hidden="true" className="text-muted-foreground">
                      ({statusCounts.all})
                    </span>
                  </SelectItem>
                  {expenseStatuses.map((status) => (
                    <SelectItem key={status} value={status}>
                      <span>{status}</span>
                      <span
                        aria-hidden="true"
                        className="text-muted-foreground"
                      >
                        ({statusCounts[status]})
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-44">
              <Label className="text-xs text-muted-foreground">
                סינון לפי קטגוריה
              </Label>
              <Select
                value={categoryFilter}
                onValueChange={(value) =>
                  setCategoryFilter(value as CategoryFilter)
                }
              >
                <SelectTrigger size="sm" className="mt-1 w-full" dir="rtl">
                  <span className="flex-1 truncate text-right">
                    {categoryFilterLabel}
                  </span>
                </SelectTrigger>
                <SelectContent align="end" dir="rtl">
                  <SelectItem value="all">
                    <span> הכל</span>
                    <span aria-hidden="true" className="text-muted-foreground">
                      ({categoryCounts.all})
                    </span>
                  </SelectItem>
                  {expenseCategories.map((category) => (
                    <SelectItem key={category} value={category}>
                      <span>{category}</span>
                      <span
                        aria-hidden="true"
                        className="text-muted-foreground"
                      >
                        ({categoryCounts[category]})
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              טוען נתוני תקציב...
            </p>
          ) : filteredExpenses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/30 px-4 py-8 text-center">
              <p className="text-sm text-muted-foreground">
                {isDesigner
                  ? "עדיין לא נוספו הוצאות לפרויקט. ניתן להתחיל בהוספת ההוצאה הראשונה."
                  : "עדיין לא נוספו הוצאות לפרויקט זה."}
              </p>
            </div>
          ) : (
            <div
              dir="ltr"
              className="max-h-[18rem] overflow-x-auto overflow-y-auto"
            >
              <div dir="rtl">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-card">
                    <TableRow>
                      <TableHead className="text-right">פריט</TableHead>
                      <TableHead className="text-right">נוצר ע״י</TableHead>
                      <TableHead className="text-right">קטגוריה</TableHead>
                      <TableHead className="text-right">ספק</TableHead>
                      <TableHead className="text-right">תאריך</TableHead>
                      <TableHead className="text-right">סכום</TableHead>
                      <TableHead className="text-right">סטטוס</TableHead>
                      <TableHead className="text-right">הערה</TableHead>
                      <TableHead className="text-right">חשבונית</TableHead>
                      <TableHead className="text-right">פעולות</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredExpenses.map((expense) => (
                      <TableRow key={expense.id}>
                        <TableCell className="font-medium">
                          {expense.item}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                          {expense.createdByName || expense.createdBy}
                        </TableCell>
                        <TableCell>{expense.category}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {expense.supplier}
                        </TableCell>
                        <TableCell>{expense.date}</TableCell>
                        <TableCell>{fmt(expense.cost)}</TableCell>
                        <TableCell>
                          {isDesigner ? (
                            <Select
                              value={expense.status}
                              onValueChange={(value) =>
                                void handleStatusChange(
                                  expense,
                                  value as ExpenseStatus,
                                )
                              }
                            >
                              <SelectTrigger
                                size="sm"
                                className="w-32"
                                dir="rtl"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent align="end" dir="rtl">
                                {expenseStatuses.map((status) => (
                                  <SelectItem key={status} value={status}>
                                    {status}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <StatusBadge status={expense.status} />
                          )}
                        </TableCell>
                        <TableCell className="max-w-56 text-sm text-muted-foreground">
                          {expense.notes || "—"}
                        </TableCell>
                        <TableCell>
                          {expense.invoiceUrl ? (
                            <Button
                              variant="outline"
                              size="sm"
                              className="flex-row-reverse gap-2"
                              onClick={() =>
                                window.open(
                                  expense.invoiceUrl,
                                  "_blank",
                                  "noopener,noreferrer",
                                )
                              }
                            >
                              <Paperclip className="size-4" />
                              {expense.invoiceFileName || "צפייה"}
                            </Button>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              —
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          {isDesigner ? (
                            <div className="flex gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                className="flex-row-reverse gap-1"
                                onClick={() => openEditDialog(expense)}
                              >
                                <Pencil className="size-4" />
                                עריכה
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                className="gap-1 border-destructive/30 text-destructive hover:bg-destructive/10"
                                onClick={() => setDeleteExpense(expense)}
                              >
                                <Trash2 className="size-4" />
                                מחיקה
                              </Button>
                            </div>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              —
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <ExpenseEditorDialog
        open={editorOpen}
        mode={editorMode}
        draft={draft}
        validationError={validationError}
        onOpenChange={(open) => {
          if (!open) {
            closeEditor();
            return;
          }
          setEditorOpen(open);
        }}
        onDraftChange={(patch) =>
          setDraft((current) => ({
            ...current,
            ...patch,
          }))
        }
        onInvoiceFileChange={handleInvoiceFileChange}
        onSubmit={() => {
          void handleSaveExpense();
        }}
      />

      <DeleteExpenseDialog
        expense={deleteExpense}
        open={Boolean(deleteExpense)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteExpense(null);
          }
        }}
        onConfirm={() => {
          void handleDeleteExpense();
        }}
      />

      <UpdatePlannedBudgetDialog
        open={isPlannedBudgetDialogOpen}
        initialValue={project.budgetPlanned}
        onOpenChange={setIsPlannedBudgetDialogOpen}
        onSave={handleUpdatePlannedBudget}
      />
    </div>
  );
}

function SummaryCard({
  icon: Icon,
  label,
  value,
  tone = "default",
  action,
}: {
  icon: typeof Wallet;
  label: string;
  value: string;
  tone?: "default" | "danger";
  action?: {
    label: string;
    onClick: () => void;
  };
}) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <IconBadge icon={Icon} size="sm" />
            <div>
              <p className="text-sm text-muted-foreground">{label}</p>
              <p
                className={
                  tone === "danger"
                    ? "text-lg font-semibold text-destructive"
                    : "text-lg font-semibold"
                }
              >
                {value}
              </p>
            </div>
          </div>
          {action ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={action.label}
              onClick={action.onClick}
            >
              <Pencil className="size-4" />
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
