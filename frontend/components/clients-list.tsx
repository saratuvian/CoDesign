"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  useApp,
  type CreateClientInput,
  type UpdateClientInput,
} from "@/lib/app-context";
import { Folder, Pencil, Plus, Trash2, User2 } from "lucide-react";
import type { Client, Project, ProjectClient } from "@/lib/types";

type ClientFormInput = CreateClientInput;
type ViewMode = "cards" | "table";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_ALLOWED_PATTERN = /^[0-9+\-()\s]+$/;

function isReasonablePhone(value: string): boolean {
  if (!PHONE_ALLOWED_PATTERN.test(value)) return false;
  const normalized = value.replace(/[\s\-()]/g, "");
  if (!/^\+?\d+$/.test(normalized)) return false;
  const digits = normalized.startsWith("+") ? normalized.slice(1) : normalized;
  return digits.length >= 7 && digits.length <= 15;
}

function formatContact(client: Client) {
  return `טלפון: ${client.phone} · אימייל: ${client.email ?? "ללא אימייל"}`;
}

function ClientActions({
  onEdit,
  onDelete,
}: {
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Button size="sm" variant="outline" onClick={onEdit} className="gap-1.5">
        <Pencil className="size-3.5" />
        עריכה
      </Button>
      <Button
        size="sm"
        variant="destructive"
        onClick={onDelete}
        className="gap-1.5"
      >
        <Trash2 className="size-3.5" />
        מחיקה
      </Button>
    </div>
  );
}

function ClientCard({
  client,
  clientProjects,
  onOpen,
  onEdit,
  onDelete,
}: {
  client: Client;
  clientProjects: Project[];
  onOpen: (id: string) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-foreground">
            {client.fullName}
          </h3>
          {client.companyName ? (
            <p className="mt-0.5 text-sm text-muted-foreground">
              {client.companyName}
            </p>
          ) : null}
          <p className="mt-1 text-sm text-muted-foreground">
            {formatContact(client)}
          </p>
        </div>
        <ClientActions onEdit={onEdit} onDelete={onDelete} />
      </div>

      {client.notes ? (
        <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
          {client.notes}
        </p>
      ) : null}

      <div className="space-y-1.5 rounded-lg border border-border bg-muted/40 px-3 py-2">
        {clientProjects.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Folder className="size-4 text-icon-neutral" />
            <span>ללא פרויקט פעיל</span>
          </div>
        ) : (
          clientProjects.map((project) => (
            <div
              key={project.id}
              className="flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Folder className="size-4 text-icon-neutral" />
                <span>{project.name}</span>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onOpen(project.id)}
              >
                פתח
              </Button>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}

function ClientFormDialog({
  open,
  onOpenChange,
  onSubmit,
  title,
  submitLabel,
  initialValues,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: ClientFormInput) => void;
  title: string;
  submitLabel: string;
  initialValues?: Partial<ClientFormInput>;
}) {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [notes, setNotes] = useState("");
  const [validationError, setValidationError] = useState("");

  const trimmedFullName = fullName.trim();
  const trimmedPhone = phone.trim();
  const trimmedEmail = email.trim();
  const hasEmail = Boolean(trimmedEmail);
  const hasPhone = Boolean(trimmedPhone);

  const currentValidationError = !trimmedFullName
    ? "יש למלא שם מלא."
    : !trimmedPhone
      ? "יש למלא טלפון."
      : !isReasonablePhone(trimmedPhone)
        ? "מספר טלפון לא תקין."
        : hasEmail && !EMAIL_PATTERN.test(trimmedEmail)
          ? "כתובת אימייל לא תקינה."
          : "";
  const canSubmit = currentValidationError.length === 0;

  useEffect(() => {
    if (!open) return;

    setFullName(initialValues?.fullName ?? "");
    setPhone(initialValues?.phone ?? "");
    setEmail(initialValues?.email ?? "");
    setCompanyName(initialValues?.companyName ?? "");
    setNotes(initialValues?.notes ?? "");
    setValidationError("");
  }, [initialValues, open]);

  const handleSubmit = () => {
    if (!canSubmit) {
      setValidationError(currentValidationError);
      return;
    }

    onSubmit({
      fullName,
      phone,
      email,
      companyName,
      notes,
    });

    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="text-right">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            מלאו את פרטי הלקוח. ניתן לשמור את השינויים באופן מקומי.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label htmlFor="client-full-name">שם מלא</Label>
            <Input
              id="client-full-name"
              className="mt-1"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                setValidationError("");
              }}
            />
          </div>

          <div>
            <Label htmlFor="client-phone">טלפון</Label>
            <Input
              id="client-phone"
              className="mt-1"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setValidationError("");
              }}
            />
          </div>

          <div>
            <Label htmlFor="client-email">אימייל</Label>
            <Input
              id="client-email"
              className="mt-1"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setValidationError("");
              }}
            />
          </div>

          <div>
            <Label htmlFor="client-company-name">שם חברה</Label>
            <Input
              id="client-company-name"
              className="mt-1"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="client-notes">הערות</Label>
            <Textarea
              id="client-notes"
              className="mt-1"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        {validationError ? (
          <p className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {validationError}
          </p>
        ) : null}

        {!validationError &&
        (trimmedFullName || hasPhone || hasEmail) &&
        currentValidationError ? (
          <p className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {currentValidationError}
          </p>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            ביטול
          </Button>
          <Button disabled={!canSubmit} onClick={handleSubmit}>
            {submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteClientDialog({
  open,
  onOpenChange,
  client,
  hasProject,
  onConfirmDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client: Client | null;
  hasProject: boolean;
  onConfirmDelete: () => void;
}) {
  if (!client) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="text-right">
        <DialogHeader>
          <DialogTitle>מחיקת לקוח</DialogTitle>
          <DialogDescription>
            {hasProject
              ? "לא ניתן למחוק לקוח שיש לו פרויקטים משויכים."
              : `האם למחוק את ${client.fullName}? פעולה זו תתבצע מקומית בלבד.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            סגירה
          </Button>
          {!hasProject ? (
            <Button variant="destructive" onClick={onConfirmDelete}>
              מחיקה
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ClientsTable({
  clients,
  projects,
  projectClients,
  openProject,
  onEdit,
  onDelete,
}: {
  clients: Client[];
  projects: Project[];
  projectClients: ProjectClient[];
  openProject: (id: string) => void;
  onEdit: (client: Client) => void;
  onDelete: (client: Client) => void;
}) {
  return (
    <Card className="p-0">
      <div dir="ltr" className="max-h-[28rem] overflow-y-auto">
        <Table dir="rtl" className="min-w-[900px] table-fixed">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[30%] pr-5 text-right">לקוח</TableHead>
              <TableHead className="w-[24%] text-right">פרטי קשר</TableHead>
              <TableHead className="w-[28%] text-right">פרויקט</TableHead>
              <TableHead className="w-[18%] text-right">פעולות</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {clients.map((client) => {
              const clientProjectIds = new Set(
                projectClients
                  .filter(
                    (projectClient) => projectClient.clientId === client.id,
                  )
                  .map((projectClient) => projectClient.projectId),
              );
              const clientProjects = projects.filter((item) =>
                clientProjectIds.has(item.id),
              );

              return (
                <TableRow key={client.id}>
                  <TableCell className="w-[30%] align-top pr-5">
                    <p className="font-medium">{client.fullName}</p>
                    {client.companyName ? (
                      <p className="text-xs text-muted-foreground">
                        {client.companyName}
                      </p>
                    ) : null}
                    {client.notes ? (
                      <p className="mt-1 max-w-72 truncate text-xs text-muted-foreground">
                        {client.notes}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell className="w-[24%] align-top">
                    <p className="text-sm">{client.phone}</p>
                    <p className="text-xs text-muted-foreground">
                      {client.email ?? "ללא אימייל"}
                    </p>
                  </TableCell>
                  <TableCell className="w-[28%] align-top">
                    {clientProjects.length === 0 ? (
                      <span className="text-sm text-muted-foreground">
                        ללא פרויקט פעיל
                      </span>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        {clientProjects.map((project) => (
                          <div
                            key={project.id}
                            className="flex items-center gap-2"
                          >
                            <span className="text-sm text-muted-foreground">
                              {project.name}
                            </span>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openProject(project.id)}
                            >
                              פתח
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="w-[18%] align-top">
                    <ClientActions
                      onEdit={() => onEdit(client)}
                      onDelete={() => onDelete(client)}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}

export function ClientsList() {
  const {
    openProject,
    projects,
    clients,
    projectClients,
    createClient,
    updateClient,
    deleteClient,
  } = useApp();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<Client | null>(null);

  const handleUpdateClient = (input: UpdateClientInput) => {
    if (!editingClient) return;
    updateClient(editingClient.id, input);
    setEditingClient(null);
  };

  const hasRelatedProject = deleteCandidate
    ? projectClients.some(
        (projectClient) => projectClient.clientId === deleteCandidate.id,
      )
    : false;

  const handleDelete = () => {
    if (!deleteCandidate || hasRelatedProject) return;
    deleteClient(deleteCandidate.id);
    setDeleteCandidate(null);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <div className="text-center">
          <h1 className="page-title">הלקוחות של CoDesign</h1>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-end gap-3">
            <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/50 p-1">
              <Button
                size="sm"
                variant={viewMode === "cards" ? "secondary" : "ghost"}
                onClick={() => setViewMode("cards")}
              >
                כרטיסים
              </Button>
              <Button
                size="sm"
                variant={viewMode === "table" ? "secondary" : "ghost"}
                onClick={() => setViewMode("table")}
              >
                רשימה
              </Button>
            </div>

            <div className="rounded-full bg-pink/40 px-3 py-1 text-sm font-semibold text-rose">
              {clients.length} לקוחות
            </div>
          </div>

          <Button
            onClick={() => setIsAddOpen(true)}
            className="flex-row-reverse gap-2"
          >
            <Plus className="size-4" />
            לקוח חדש
          </Button>
        </div>
      </div>

      <ClientFormDialog
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        onSubmit={createClient}
        title="הוספת לקוח חדש"
        submitLabel="יצירת לקוח"
      />

      <ClientFormDialog
        open={Boolean(editingClient)}
        onOpenChange={(open) => {
          if (!open) setEditingClient(null);
        }}
        onSubmit={handleUpdateClient}
        title="עריכת לקוח"
        submitLabel="שמירת שינויים"
        initialValues={
          editingClient
            ? {
                fullName: editingClient.fullName,
                phone: editingClient.phone,
                email: editingClient.email,
                companyName: editingClient.companyName,
                notes: editingClient.notes,
              }
            : undefined
        }
      />

      <DeleteClientDialog
        open={Boolean(deleteCandidate)}
        onOpenChange={(open) => {
          if (!open) setDeleteCandidate(null);
        }}
        client={deleteCandidate}
        hasProject={hasRelatedProject}
        onConfirmDelete={handleDelete}
      />

      {viewMode === "cards" ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {clients.map((client) => {
            const relatedProjectIds = new Set(
              projectClients
                .filter((projectClient) => projectClient.clientId === client.id)
                .map((projectClient) => projectClient.projectId),
            );
            const clientProjects = projects.filter((item) =>
              relatedProjectIds.has(item.id),
            );
            return (
              <ClientCard
                key={client.id}
                client={client}
                clientProjects={clientProjects}
                onOpen={openProject}
                onEdit={() => setEditingClient(client)}
                onDelete={() => setDeleteCandidate(client)}
              />
            );
          })}
        </div>
      ) : (
        <ClientsTable
          clients={clients}
          projects={projects}
          projectClients={projectClients}
          openProject={openProject}
          onEdit={setEditingClient}
          onDelete={setDeleteCandidate}
        />
      )}
    </div>
  );
}
