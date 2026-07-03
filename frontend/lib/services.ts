// ============================================================================
// CoDesign - Service Layer
// ----------------------------------------------------------------------------
// These services abstract all data access. Today they return mock data
// synchronously wrapped in Promises so the components already use an async
// contract. When Firebase is connected, replace the bodies with Firestore
// calls - the component code will not need to change.
//
// Example (later):
//   import { db } from './firebase'
//   const snap = await getDocs(collection(db, 'projects'))
//   return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Project)
// ============================================================================

import {
  addDoc,
  collection,
  deleteField,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Timestamp,
} from 'firebase/firestore'
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { db, storage } from './firebase'
import {
  activities as mockActivities,
  decisions as mockDecisions,
  expenses as mockExpenses,
  files as mockFiles,
  notifications as mockNotifications,
  projects as mockProjects,
} from './mock-data'
import type {
  Activity,
  DashboardDismissal,
  DashboardDismissalItemType,
  Decision,
  DecisionAttachmentType,
  DecisionStatus,
  ExpenseCategory,
  ExpenseStatus,
  Expense,
  Meeting,
  Notification,
  Project,
  ProjectClient,
  ProjectMember,
  ProjectFile,
  Role,
  Visualization,
} from './types'

// Simulates async latency so the UI is ready for real network calls.
function resolve<T>(data: T): Promise<T> {
  return Promise.resolve(data)
}

function cloneProjectFile(file: ProjectFile): ProjectFile {
  return {
    ...file,
    visibleTo: [...file.visibleTo],
    deletedFor: [...file.deletedFor],
  }
}

function normalizeRoles(roles: Role[]): Role[] {
  return Array.from(new Set(roles))
}

function cloneActivity(activity: Activity): Activity {
  return {
    ...activity,
    visibleTo: [...activity.visibleTo],
    recipientUid: activity.recipientUid,
  }
}

function cloneNotification(notification: Notification): Notification {
  return { ...notification }
}

function cloneDashboardDismissal(
  dismissal: DashboardDismissal,
): DashboardDismissal {
  return { ...dismissal }
}

function cloneDecision(decision: Decision): Decision {
  return { ...decision }
}

function cloneMeeting(meeting: Meeting): Meeting {
  return {
    ...meeting,
    clientIds: meeting.clientIds ? [...meeting.clientIds] : undefined,
    followUps: meeting.followUps ? [...meeting.followUps] : undefined,
  }
}

function cloneExpense(expense: Expense): Expense {
  return { ...expense }
}

function parseMeetingDateTime(date: string, time: string): number | null {
  const dateMatch = date.match(/^(\d{2})\.(\d{2})\.(\d{4})$/)
  const timeMatch = time.match(/^(\d{2}):(\d{2})$/)
  if (!dateMatch || !timeMatch) return null

  const day = Number(dateMatch[1])
  const month = Number(dateMatch[2])
  const year = Number(dateMatch[3])
  const hours = Number(timeMatch[1])
  const minutes = Number(timeMatch[2])
  return new Date(year, month - 1, day, hours, minutes, 0, 0).getTime()
}

function isMeetingInPast(meeting: Meeting): boolean {
  const timestamp = parseMeetingDateTime(meeting.date, meeting.time)
  return timestamp == null ? false : timestamp < Date.now()
}

function sortNewestFirst<T extends { createdAt: string }>(items: T[]): T[] {
  return [...items].sort(
    (left, right) =>
      new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
  )
}

function formatUploadDate(date: Date): string {
  const day = `${date.getDate()}`.padStart(2, '0')
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const year = date.getFullYear()
  return `${day}.${month}.${year}`
}

function revokeLocalObjectUrl(url?: string) {
  if (!url || typeof URL === 'undefined' || !url.startsWith('blob:')) return
  try {
    URL.revokeObjectURL(url)
  } catch {
    // Ignore object URL cleanup failures in the prototype.
  }
}

function normalizeOptionalText(value?: string | null): string | undefined {
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

function normalizeOptionalProjectText(
  value?: string | null,
): string | null | undefined {
  if (value == null) {
    return value
  }

  const trimmed = value.trim()
  return trimmed ? trimmed : undefined
}

function buildProjectOptionalFields(input: {
  coverImage?: string | null
  location?: string | null
}): { coverImage?: string | null; location?: string | null } {
  const optionalFields: { coverImage?: string | null; location?: string | null } = {}

  const coverImage = normalizeOptionalProjectText(input.coverImage)
  if (coverImage !== undefined) {
    optionalFields.coverImage = coverImage
  }

  const location = normalizeOptionalProjectText(input.location)
  if (location !== undefined) {
    optionalFields.location = location
  }

  return optionalFields
}

function removeUndefinedFields<T extends Record<string, unknown>>(input: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined),
  ) as Partial<T>
}

function revokeDecisionObjectUrls(decision: Pick<Decision, 'image' | 'attachmentUrl'>) {
  const urls = new Set([decision.image, decision.attachmentUrl])
  urls.forEach((url) => revokeLocalObjectUrl(url))
}

function timestampToIsoString(value: unknown): string | undefined {
  if (!value) return undefined
  if (typeof value === 'string') return value
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    return (value as Timestamp).toDate().toISOString()
  }
  return undefined
}

function chunkArray<T>(items: T[], size: number): T[][] {
  if (items.length === 0 || size <= 0) return []

  const chunks: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size))
  }
  return chunks
}

interface ProjectDoc {
  studioId: string
  name: string
  status: Project['status']
  coverImage?: string
  location?: string
  budgetPlanned: number
  budgetUsed: number
  phases: Project['phases']
  nextPhaseNote: string
  createdAt?: Timestamp
  updatedAt?: Timestamp
  lastUpdate?: string
}

interface ProjectClientDoc {
  studioId: string
  projectId: string
  clientId: string
  createdAt?: Timestamp
  updatedAt?: Timestamp
}

interface ProjectMemberDoc {
  studioId: string
  projectId: string
  userUid: string
  role: Role
  clientId?: string
  isActive: boolean
  createdAt?: Timestamp
  updatedAt?: Timestamp
}

interface DecisionDoc {
  projectId: string
  studioId: string
  title: string
  description: string
  image?: string
  attachmentUrl?: string
  attachmentName?: string
  attachmentType?: DecisionAttachmentType
  status: DecisionStatus
  createdAt?: string | Timestamp
  updatedAt?: string | Timestamp
  createdBy: Role
  updatedBy: Role
  approvedAt?: string | Timestamp
  approvedBy?: Role
  changeRequestComment?: string
  changeRequestedAt?: string | Timestamp
  changeRequestedBy?: Role
  revision?: number
}

interface ExpenseDoc {
  projectId: string
  studioId: string
  item: string
  supplier: string
  cost: number
  status: ExpenseStatus
  category: ExpenseCategory
  date: string
  notes?: string
  invoiceFileName?: string
  invoiceUrl?: string
  invoiceMimeType?: string
  createdAt?: string | Timestamp
  updatedAt?: string | Timestamp
  createdBy: Role
  createdByUid?: string
  createdByName?: string
  updatedBy?: Role
  updatedByUid?: string
  updatedByName?: string
}

interface FileDoc {
  projectId: string
  studioId: string
  name: string
  kind: ProjectFile['kind']
  uploadDate: string
  status: ProjectFile['status']
  uploadedBy: Role
  uploadedByUid?: string
  uploadedByName?: string
  visibleTo: Role[]
  deletedFor: Role[]
  fileUrl?: string
  storagePath?: string
  mimeType?: string
  originalFileName?: string
  sizeBytes?: number
  createdAt?: string | Timestamp
  updatedAt?: string | Timestamp
}

interface VisualizationDoc {
  projectId: string
  studioId: string
  name: string
  fileName: string
  type: Visualization['type']
  version: string
  status: string
  viewerUrl?: string
  previewImage?: string
  fileUrl?: string
  storagePath?: string
  mimeType?: string
  sizeBytes?: number
  originalFileName?: string
  createdAt?: string | Timestamp
  updatedAt?: string | Timestamp
}

interface ActivityDoc {
  projectId: string
  type: Activity['type']
  message: string
  createdAt?: string | Timestamp
  createdBy: Role
  visibleTo: Role[]
  recipientUid?: string | null
}

interface NotificationDoc {
  projectId: string
  activityId?: string | null
  type: Notification['type']
  message: string
  createdAt?: string | Timestamp
  recipientRole: Role
  recipientUid?: string | null
  read: boolean
}

interface DashboardDismissalDoc {
  userUid: string
  itemType: DashboardDismissalItemType
  itemId: string
  projectId?: string | null
  dismissedAt?: string | Timestamp
}

function mapProjectDoc(snapshot: QueryDocumentSnapshot<DocumentData>): Project {
  const data = snapshot.data() as ProjectDoc
  const updatedAtIso = timestampToIsoString(data.updatedAt)

  return {
    id: snapshot.id,
    studioId: data.studioId,
    name: data.name,
    status: data.status,
    updatedAt: updatedAtIso ?? new Date().toISOString(),
    coverImage: normalizeOptionalText(data.coverImage),
    location: normalizeOptionalText(data.location),
    budgetPlanned: Number.isFinite(data.budgetPlanned) ? data.budgetPlanned : 0,
    budgetUsed: Number.isFinite(data.budgetUsed) ? data.budgetUsed : 0,
    phases: Array.isArray(data.phases) ? data.phases : [],
    nextPhaseNote: data.nextPhaseNote ?? 'ממתין לאפיון הפרויקט',
  }
}

function mapProjectClientDoc(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): ProjectClient {
  const data = snapshot.data() as ProjectClientDoc

  return {
    id: snapshot.id,
    studioId: data.studioId,
    projectId: data.projectId,
    clientId: data.clientId,
    createdAt: timestampToIsoString(data.createdAt) ?? new Date().toISOString(),
    updatedAt: timestampToIsoString(data.updatedAt),
  }
}

function mapProjectMemberDoc(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): ProjectMember {
  const data = snapshot.data() as ProjectMemberDoc

  return {
    id: snapshot.id,
    studioId: data.studioId,
    projectId: data.projectId,
    userUid: data.userUid,
    role: data.role,
    clientId: normalizeOptionalText(data.clientId),
    isActive: data.isActive,
    createdAt: timestampToIsoString(data.createdAt) ?? new Date().toISOString(),
    updatedAt: timestampToIsoString(data.updatedAt),
  }
}

function mapDecisionDoc(snapshot: QueryDocumentSnapshot<DocumentData>): Decision {
  const data = snapshot.data() as DecisionDoc

  return {
    id: snapshot.id,
    projectId: data.projectId,
    studioId: data.studioId,
    title: data.title,
    description: data.description,
    image: normalizeOptionalText(data.image),
    attachmentUrl: normalizeOptionalText(data.attachmentUrl),
    attachmentName: normalizeOptionalText(data.attachmentName),
    attachmentType: data.attachmentType,
    status: data.status,
    createdAt: timestampToIsoString(data.createdAt) ?? new Date().toISOString(),
    updatedAt: timestampToIsoString(data.updatedAt) ?? new Date().toISOString(),
    createdBy: data.createdBy,
    updatedBy: data.updatedBy,
    approvedAt: timestampToIsoString(data.approvedAt),
    approvedBy: data.approvedBy,
    changeRequestComment: normalizeOptionalText(data.changeRequestComment),
    changeRequestedAt: timestampToIsoString(data.changeRequestedAt),
    changeRequestedBy: data.changeRequestedBy,
    revision: Number.isFinite(data.revision) ? data.revision : 1,
  }
}

function mapExpenseDoc(snapshot: QueryDocumentSnapshot<DocumentData>): Expense {
  const data = snapshot.data() as ExpenseDoc

  return {
    id: snapshot.id,
    projectId: data.projectId,
    item: data.item,
    supplier: data.supplier,
    cost: Number.isFinite(data.cost) ? data.cost : 0,
    status: normalizeExpenseStatus(data.status),
    category: normalizeExpenseCategory(data.category),
    date: data.date,
    notes: normalizeExpenseText(data.notes),
    invoiceFileName: normalizeExpenseText(data.invoiceFileName),
    invoiceUrl: normalizeExpenseText(data.invoiceUrl),
    invoiceMimeType: normalizeExpenseText(data.invoiceMimeType),
    createdAt: timestampToIsoString(data.createdAt) ?? new Date().toISOString(),
    updatedAt: timestampToIsoString(data.updatedAt) ?? new Date().toISOString(),
    createdBy: data.createdBy,
    createdByUid: normalizeOptionalText(data.createdByUid),
    createdByName: normalizeOptionalText(data.createdByName),
    updatedBy: data.updatedBy,
    updatedByUid: normalizeOptionalText(data.updatedByUid),
    updatedByName: normalizeOptionalText(data.updatedByName),
  }
}

function mapFileDoc(snapshot: QueryDocumentSnapshot<DocumentData>): ProjectFile {
  const data = snapshot.data() as FileDoc

  return {
    id: snapshot.id,
    projectId: data.projectId,
    name: data.name,
    kind: data.kind,
    uploadDate: data.uploadDate,
    status: data.status,
    uploadedBy: data.uploadedBy,
    visibleTo: Array.isArray(data.visibleTo)
      ? data.visibleTo.filter((value): value is Role => value === 'designer' || value === 'client')
      : [],
    deletedFor: Array.isArray(data.deletedFor)
      ? data.deletedFor.filter((value): value is Role => value === 'designer' || value === 'client')
      : [],
    fileUrl: normalizeOptionalText(data.fileUrl),
    storagePath: normalizeOptionalText(data.storagePath),
    mimeType: normalizeOptionalText(data.mimeType),
    originalFileName: normalizeOptionalText(data.originalFileName),
    sizeBytes: Number.isFinite(data.sizeBytes) ? data.sizeBytes : undefined,
    uploadedByUid: normalizeOptionalText(data.uploadedByUid),
    uploadedByName: normalizeOptionalText(data.uploadedByName),
  } as ProjectFile
}

function sanitizeStorageFileName(fileName: string): string {
  const trimmed = fileName.trim()
  const normalized = trimmed.replace(/[\\/]/g, '_')
  return normalized.replace(/[^a-zA-Z0-9._-]/g, '_') || 'file'
}

function mapVisualizationDoc(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): Visualization {
  const data = snapshot.data() as VisualizationDoc

  return {
    id: snapshot.id,
    projectId: data.projectId,
    name: data.name,
    fileName: data.fileName,
    type: data.type,
    version: data.version,
    status: data.status,
    createdAt: timestampToIsoString(data.createdAt) ?? new Date().toISOString(),
    viewerUrl: normalizeOptionalText(data.viewerUrl),
    previewImage: normalizeOptionalText(data.previewImage),
    fileUrl: normalizeOptionalText(data.fileUrl),
    storagePath: normalizeOptionalText(data.storagePath),
    mimeType: normalizeOptionalText(data.mimeType),
    sizeBytes: Number.isFinite(data.sizeBytes) ? data.sizeBytes : undefined,
    originalFileName: normalizeOptionalText(data.originalFileName),
  }
}

function mapActivityDoc(snapshot: QueryDocumentSnapshot<DocumentData>): Activity {
  const data = snapshot.data() as ActivityDoc

  return {
    id: snapshot.id,
    projectId: data.projectId,
    type: data.type,
    message: data.message,
    createdAt: timestampToIsoString(data.createdAt) ?? new Date().toISOString(),
    createdBy: data.createdBy,
    visibleTo: Array.isArray(data.visibleTo)
      ? data.visibleTo.filter((value): value is Role => value === 'designer' || value === 'client')
      : [],
    recipientUid: normalizeOptionalText(data.recipientUid),
  }
}

function mapNotificationDoc(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): Notification {
  const data = snapshot.data() as NotificationDoc

  return {
    id: snapshot.id,
    projectId: data.projectId,
    activityId: normalizeOptionalText(data.activityId),
    type: data.type,
    message: data.message,
    createdAt: timestampToIsoString(data.createdAt) ?? new Date().toISOString(),
    recipientRole: data.recipientRole,
    recipientUid: normalizeOptionalText(data.recipientUid),
    read: data.read === true,
  }
}

function mapDashboardDismissalDoc(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): DashboardDismissal {
  const data = snapshot.data() as DashboardDismissalDoc

  return {
    id: snapshot.id,
    userUid: data.userUid,
    itemType: data.itemType,
    itemId: data.itemId,
    projectId: normalizeOptionalText(data.projectId),
    dismissedAt: timestampToIsoString(data.dismissedAt) ?? new Date().toISOString(),
  }
}

async function getDecisionOrThrow(id: string): Promise<Decision> {
  if (!db) {
    throw new Error('Firestore is not configured')
  }

  const snapshot = await getDoc(doc(db, 'decisions', id))
  if (!snapshot.exists()) {
    throw new Error('Decision not found')
  }

  return mapDecisionDoc(snapshot as QueryDocumentSnapshot<DocumentData>)
}

async function getExpenseOrThrow(id: string): Promise<Expense> {
  if (!db) {
    throw new Error('Firestore is not configured')
  }

  const snapshot = await getDoc(doc(db, 'expenses', id))
  if (!snapshot.exists()) {
    throw new Error('Expense not found')
  }

  return mapExpenseDoc(snapshot as QueryDocumentSnapshot<DocumentData>)
}

async function getFileOrThrow(id: string): Promise<ProjectFile> {
  if (!db) {
    throw new Error('Firestore is not configured')
  }

  const snapshot = await getDoc(doc(db, 'files', id))
  if (!snapshot.exists()) {
    throw new Error('File not found')
  }

  return mapFileDoc(snapshot as QueryDocumentSnapshot<DocumentData>)
}

async function resolveDecisionScopeProjectIds(
  projectIds?: string[],
): Promise<string[]> {
  const normalizedProjectIds = Array.from(
    new Set((projectIds ?? []).map((projectId) => projectId.trim()).filter(Boolean)),
  )
  if (normalizedProjectIds.length > 0) {
    return normalizedProjectIds
  }

  const visibleProjects = await projectService.list()
  return Array.from(
    new Set(visibleProjects.map((project) => project.id.trim()).filter(Boolean)),
  )
}

const expenseStatuses: ExpenseStatus[] = ['ממתין', 'הוזמן', 'שולם']
const expenseCategories: ExpenseCategory[] = [
  'ריהוט',
  'תאורה',
  'חומרי גמר',
  'עבודה / קבלן',
  'טקסטיל',
  'סטיילינג',
  'שונות',
]

let fileStore: ProjectFile[] = mockFiles.map(cloneProjectFile)
let activityStore: Activity[] = mockActivities.map(cloneActivity)
let notificationStore: Notification[] = mockNotifications.map(cloneNotification)
let dashboardDismissalStore: DashboardDismissal[] = []
let decisionStore: Decision[] = mockDecisions.map(cloneDecision)
let expenseStore: Expense[] = mockExpenses.map(cloneExpense)

const activityListeners = new Set<() => void>()
const notificationListeners = new Set<() => void>()
const decisionListeners = new Set<() => void>()
const budgetListeners = new Set<() => void>()
const overrunAlertedProjects = new Set<string>()

function emitActivityChange() {
  activityListeners.forEach((listener) => listener())
}

function emitNotificationChange() {
  notificationListeners.forEach((listener) => listener())
}

function emitDecisionChange() {
  decisionListeners.forEach((listener) => listener())
}

function emitBudgetChange() {
  budgetListeners.forEach((listener) => listener())
}

export interface CreateProjectFileInput {
  projectId: string
  name: string
  kind: ProjectFile['kind']
  uploadedBy: Role
  uploadedByUid?: string
  uploadedByName?: string
  visibleTo: Role[]
  status?: ProjectFile['status']
  rawFile?: File
  fileUrl?: string
  storagePath?: string
  localObjectUrl?: string
  mimeType?: string
  originalFileName?: string
  sizeBytes?: number
}

export interface CreateFileUploadActivityInput {
  projectId: string
  fileName: string
  createdBy: Role
  visibleTo: Role[]
}

export interface CreateActivityInput {
  projectId: string
  type: Activity['type']
  message: string
  createdBy: Role
  visibleTo: Role[]
  recipientUid?: string
  createdAt?: string
}

export interface CreateDecisionInput {
  projectId: string
  title: string
  description: string
  image?: string
  attachmentUrl?: string
  attachmentName?: string
  attachmentType?: DecisionAttachmentType
}

export interface UpdateDecisionInput {
  title?: string
  description?: string
  image?: string | null
  attachmentUrl?: string | null
  attachmentName?: string | null
  attachmentType?: DecisionAttachmentType | null
}

export interface ListPendingCountOptions {
  role: Role
  projectIds?: string[]
}

export interface ReplaceProjectMemberInput {
  studioId: string
  userUid: string
  role: Role
  clientId?: string
  isActive: boolean
}

export interface CreateMeetingInput {
  projectId: string
  clientIds?: string[]
  type: string
  date: string
  time: string
  durationMinutes: number
  location?: string
  notes?: string
}

export interface UpdateMeetingInput {
  type: string
  date: string
  time: string
  durationMinutes: number
  clientIds?: string[]
  location?: string
  notes?: string
}

export interface UpsertMeetingOutcomeInput {
  summary?: string
  followUps?: string[]
}

export interface RequestMeetingTimeChangeInput {
  comment?: string
  proposedDate?: string
  proposedTime?: string
}

export interface ManualRescheduleMeetingInput {
  date: string
  time: string
  durationMinutes?: number
  location?: string
  notes?: string
}

export interface CreateExpenseInput {
  projectId: string
  item: string
  supplier: string
  cost: number
  status?: ExpenseStatus
  category: ExpenseCategory
  date: string
  notes?: string
  invoiceFileName?: string
  invoiceUrl?: string
  invoiceMimeType?: string
  rawInvoiceFile?: File
  createdByUid?: string
  createdByName?: string
  updatedByUid?: string
  updatedByName?: string
}

export interface CreateVisualizationInput {
  projectId: string
  name: string
  fileName: string
  type: Visualization['type']
  uploadedBy: Role
  visibleTo: Role[]
  version?: string
  status?: string
  viewerUrl?: string
  previewImage?: string
  rawFile?: File
  fileUrl?: string
  storagePath?: string
  mimeType?: string
  sizeBytes?: number
  originalFileName?: string
}

export interface UpdateExpenseInput {
  item?: string
  supplier?: string
  cost?: number
  status?: ExpenseStatus
  category?: ExpenseCategory
  date?: string
  notes?: string | null
  invoiceFileName?: string | null
  invoiceUrl?: string | null
  invoiceMimeType?: string | null
  rawInvoiceFile?: File | null
  updatedByUid?: string
  updatedByName?: string
}

export interface BudgetSummary {
  planned: number
  committed: number
  paid: number
  remaining: number
  utilizationPct: number
  isOverBudget: boolean
}

function ensureDesigner(actorRole: Role, actionLabel: string): void {
  if (actorRole !== 'designer') {
    throw new Error(`Only designers can ${actionLabel}`)
  }
}

function ensureClient(actorRole: Role, actionLabel: string): void {
  if (actorRole !== 'client') {
    throw new Error(`Only clients can ${actionLabel}`)
  }
}

function ensureDesignerOrThrow(actorRole: Role, actionLabel: string): void {
  ensureDesigner(actorRole, actionLabel)
}

function normalizeExpenseStatus(value?: ExpenseStatus): ExpenseStatus {
  const normalized = value ?? 'ממתין'
  if (!expenseStatuses.includes(normalized)) {
    throw new Error('Invalid expense status')
  }
  return normalized
}

function normalizeExpenseCategory(value?: ExpenseCategory | string): ExpenseCategory {
  if (!value || !expenseCategories.includes(value as ExpenseCategory)) {
    throw new Error('Invalid expense category')
  }
  return value as ExpenseCategory
}

function normalizeExpenseText(value?: string | null): string | undefined {
  return normalizeOptionalText(value)
}

function cloneExpenseWithStore(expense: Expense): Expense {
  return cloneExpense(expense)
}

async function uploadExpenseInvoiceFile(input: {
  projectId: string
  expenseId: string
  rawInvoiceFile: File
  invoiceMimeType?: string
}): Promise<{ invoiceUrl: string; invoiceFileName: string; invoiceMimeType?: string }> {
  if (!storage) {
    throw new Error('Firebase Storage is not configured')
  }

  const safeFileName = sanitizeStorageFileName(input.rawInvoiceFile.name)
  const storagePath = `budget-invoices/${input.projectId}/${input.expenseId}/${safeFileName}`
  const fileRef = ref(storage, storagePath)

  await uploadBytes(fileRef, input.rawInvoiceFile, {
    contentType: input.rawInvoiceFile.type || normalizeOptionalText(input.invoiceMimeType),
  })

  return {
    invoiceUrl: await getDownloadURL(fileRef),
    invoiceFileName: input.rawInvoiceFile.name,
    invoiceMimeType:
      normalizeOptionalText(input.rawInvoiceFile.type) ??
      normalizeOptionalText(input.invoiceMimeType),
  }
}

function getExpenseIndexOrThrow(id: string): number {
  const index = expenseStore.findIndex((expense) => expense.id === id)
  if (index === -1) {
    throw new Error('Expense not found')
  }
  return index
}

function getProjectPlannedBudget(projectId: string): number {
  return mockProjects.find((project) => project.id === projectId)?.budgetPlanned ?? 0
}

function calculateBudgetSummary(
  projectExpenses: Expense[],
  plannedBudget?: number,
  projectId?: string,
): BudgetSummary {
  const committed = projectExpenses.reduce((sum, expense) => sum + expense.cost, 0)
  const paid = projectExpenses
    .filter((expense) => expense.status === 'שולם')
    .reduce((sum, expense) => sum + expense.cost, 0)
  const planned =
    plannedBudget ?? (projectId ? getProjectPlannedBudget(projectId) : 0)
  const remaining = planned - committed
  const utilizationPct = planned > 0 ? (committed / planned) * 100 : 0
  const isOverBudget = planned > 0 && committed > planned

  return {
    planned,
    committed,
    paid,
    remaining,
    utilizationPct,
    isOverBudget,
  }
}

async function createBudgetActivityAndNotification(
  projectId: string,
  type: Activity['type'],
  message: string,
  createdBy: Role,
  visibleTo: Role[],
  notificationRecipients: Role[],
): Promise<void> {
  const activity = await activityService.create({
    projectId,
    type,
    message,
    createdBy,
    visibleTo,
  })

  if (notificationRecipients.length > 0) {
    await notificationService.createFromActivity({
      ...activity,
      visibleTo: notificationRecipients,
    })
  }
}

async function syncBudgetOverrunState(projectId: string): Promise<void> {
  const summary = await budgetService.getSummaryByProject(projectId)
  if (summary.isOverBudget) {
    if (!overrunAlertedProjects.has(projectId)) {
      overrunAlertedProjects.add(projectId)
      await createBudgetActivityAndNotification(
        projectId,
        'budget-overrun',
        'הפרויקט חרג מהתקציב המתוכנן',
        'designer',
        ['designer'],
        ['designer'],
      )
    }
    return
  }

  overrunAlertedProjects.delete(projectId)
}

function validateExpenseDraft(expense: {
  item: string
  supplier: string
  cost: number
  status: ExpenseStatus
  category: ExpenseCategory
  date: string
}): void {
  if (!expense.item.trim()) {
    throw new Error('Expense item is required')
  }
  if (!expense.supplier.trim()) {
    throw new Error('Expense supplier is required')
  }
  if (!expense.category) {
    throw new Error('Expense category is required')
  }
  if (!expense.date.trim()) {
    throw new Error('Expense date is required')
  }
  if (!Number.isFinite(expense.cost) || expense.cost <= 0) {
    throw new Error('Expense cost must be a positive number')
  }
  if (!expenseStatuses.includes(expense.status)) {
    throw new Error('Invalid expense status')
  }
}

interface MeetingDoc {
  projectId: string
  studioId: string
  clientIds?: string[]
  type: string
  date: string
  time: string
  durationMinutes: number
  status: Meeting['status']
  clientResponse: Meeting['clientResponse']
  location?: string
  notes?: string
  summary?: string
  followUps?: string[]
  clientResponseComment?: string
  clientResponseAt?: string | Timestamp
  proposedDate?: string
  proposedTime?: string
  timeChangeRequestComment?: string
  timeChangeRequestedAt?: string | Timestamp
  cancelReason?: string
  completedAt?: string | Timestamp
  createdAt?: string | Timestamp
  updatedAt?: string | Timestamp
  createdBy: Role
  updatedBy: Role
}

function mapMeetingDoc(snapshot: QueryDocumentSnapshot<DocumentData>): Meeting {
  const data = snapshot.data() as MeetingDoc
  const clientIds = Array.isArray(data.clientIds)
    ? Array.from(
        new Set(
          data.clientIds
            .map((value) => value?.trim())
            .filter((value): value is string => Boolean(value)),
        ),
      )
    : []

  return {
    id: snapshot.id,
    projectId: data.projectId,
    clientIds,
    type: data.type,
    date: data.date,
    time: data.time,
    durationMinutes: Number.isFinite(data.durationMinutes)
      ? data.durationMinutes
      : 0,
    status: data.status,
    clientResponse: data.clientResponse,
    location: normalizeOptionalText(data.location),
    notes: normalizeOptionalText(data.notes),
    summary: normalizeOptionalText(data.summary),
    followUps: data.followUps?.filter(Boolean),
    clientResponseComment: normalizeOptionalText(data.clientResponseComment),
    clientResponseAt: timestampToIsoString(data.clientResponseAt),
    proposedDate: normalizeOptionalText(data.proposedDate),
    proposedTime: normalizeOptionalText(data.proposedTime),
    timeChangeRequestComment: normalizeOptionalText(data.timeChangeRequestComment),
    timeChangeRequestedAt: timestampToIsoString(data.timeChangeRequestedAt),
    cancelReason: normalizeOptionalText(data.cancelReason),
    completedAt: timestampToIsoString(data.completedAt),
    createdAt: timestampToIsoString(data.createdAt) ?? new Date().toISOString(),
    updatedAt: timestampToIsoString(data.updatedAt) ?? new Date().toISOString(),
    createdBy: data.createdBy,
    updatedBy: data.updatedBy,
  }
}

async function getMeetingOrThrow(id: string): Promise<Meeting> {
  if (!db) {
    throw new Error('Firestore is not configured')
  }

  const snapshot = await getDoc(doc(db, 'meetings', id))
  if (!snapshot.exists()) {
    throw new Error('Meeting not found')
  }

  return mapMeetingDoc(snapshot as QueryDocumentSnapshot<DocumentData>)
}

async function ensurePlannedSlotAvailable(
  date: string,
  time: string,
  durationMinutes: number,
  studioId: string,
  excludeMeetingId?: string,
): Promise<void> {
  if (!db) {
    throw new Error('Firestore is not configured')
  }

  const nextStart = parseMeetingDateTime(date, time)
  if (nextStart == null) {
    throw new Error('Meeting date/time format is invalid')
  }
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    throw new Error('Meeting duration must be greater than zero')
  }
  if (!studioId.trim()) {
    throw new Error('Meeting studio is required')
  }

  const nextEnd = nextStart + durationMinutes * 60_000
  const snapshot = await getDocs(
    query(
      collection(db, 'meetings'),
      where('status', '==', 'מתוכננת'),
      where('studioId', '==', studioId),
    ),
  )

  const conflict = snapshot.docs
    .map((item) => mapMeetingDoc(item))
    .find((meeting) => {
      if (meeting.id === excludeMeetingId) {
        return false
      }

      const existingStart = parseMeetingDateTime(meeting.date, meeting.time)
      if (existingStart == null || meeting.durationMinutes <= 0) {
        return false
      }

      const existingEnd = existingStart + meeting.durationMinutes * 60_000
      return nextStart < existingEnd && existingStart < nextEnd
    })

  if (conflict) {
    throw new Error('A planned meeting overlaps with this time range')
  }
}

async function createMeetingActivityNotification(
  meeting: Meeting,
  type: Activity['type'],
  message: string,
  createdBy: Role,
  recipientRole: Role,
): Promise<void> {
  if (recipientRole === 'client') {
    await createMeetingNotificationForSelectedClients(
      meeting,
      type,
      message,
      createdBy,
    )
    return
  }

  const activity = await activityService.create({
    projectId: meeting.projectId,
    type,
    message,
    createdBy,
    visibleTo: [recipientRole],
  })
  await notificationService.createFromActivity({
    ...activity,
    visibleTo: [recipientRole],
  })
}

async function resolveMeetingRecipientUserUids(meeting: Meeting): Promise<string[]> {
  if (!db) {
    return []
  }
  const firestore = db

  const selectedClientIds = Array.from(
    new Set((meeting.clientIds ?? []).map((value) => value.trim()).filter(Boolean)),
  )
  if (selectedClientIds.length === 0) {
    return []
  }

  const snapshots = await Promise.all(
    selectedClientIds.map((clientId) => getDoc(doc(firestore, 'clients', clientId))),
  )

  return Array.from(
    new Set(
      snapshots
        .map((snapshot) => snapshot.data() as { linkedUserUid?: string } | undefined)
        .map((data) => data?.linkedUserUid?.trim())
        .filter((value): value is string => Boolean(value)),
    ),
  )
}

async function createMeetingNotificationForSelectedClients(
  meeting: Meeting,
  type: Activity['type'],
  message: string,
  createdBy: Role,
): Promise<void> {
  const recipientUserUids = await resolveMeetingRecipientUserUids(meeting)
  if (recipientUserUids.length === 0) {
    return
  }

  const createdAt = new Date().toISOString()
  await Promise.all(
    recipientUserUids.map(async (recipientUid) => {
      const activity = await activityService.create({
        projectId: meeting.projectId,
        type,
        message,
        createdBy,
        visibleTo: ['client'],
        recipientUid,
        createdAt,
      })

      await notificationService.createForUserRecipients(activity, 'client', [recipientUid])
    }),
  )
}

export const projectService = {
  createId(): string {
    if (!db) {
      return `project-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    }
    return doc(collection(db, 'projects')).id
  },
  async list(studioId?: string): Promise<Project[]> {
    if (!db) return []

    const projectsCollection = collection(db, 'projects')
    const projectsQuery = studioId
      ? query(
          projectsCollection,
          where('studioId', '==', studioId),
          orderBy('createdAt', 'desc'),
        )
      : query(projectsCollection, orderBy('createdAt', 'desc'))

    const snapshot = await getDocs(projectsQuery)
    return snapshot.docs.map(mapProjectDoc)
  },
  async getById(id: string): Promise<Project | undefined> {
    if (!db) return undefined

    const snapshot = await getDoc(doc(db, 'projects', id))
    if (!snapshot.exists()) return undefined

    return mapProjectDoc(snapshot as QueryDocumentSnapshot<DocumentData>)
  },
  async create(input: {
    id: string
    studioId: string
    name: string
    status: Project['status']
    coverImage?: string | null
    location?: string | null
    budgetPlanned: number
    budgetUsed: number
    phases: Project['phases']
    nextPhaseNote: string
    clientIds: string[]
    members: ReplaceProjectMemberInput[]
  }): Promise<void> {
    if (!db) throw new Error('Firestore is not configured')
    const firestore = db

    const uniqueClientIds = Array.from(new Set(input.clientIds))
    if (uniqueClientIds.length === 0) {
      throw new Error('At least one client must be selected')
    }

    const dedupedMembersByUser = new Map<string, ReplaceProjectMemberInput>()
    input.members.forEach((member) => {
      const existing = dedupedMembersByUser.get(member.userUid)
      if (!existing) {
        dedupedMembersByUser.set(member.userUid, member)
        return
      }
      if (existing.role !== 'designer' && member.role === 'designer') {
        dedupedMembersByUser.set(member.userUid, member)
      }
    })

    const batch = writeBatch(firestore)
    const now = serverTimestamp()
    const projectRef = doc(firestore, 'projects', input.id)
    const optionalFields = buildProjectOptionalFields({
      coverImage: input.coverImage,
      location: input.location,
    })

    batch.set(projectRef, removeUndefinedFields({
      studioId: input.studioId,
      name: input.name,
      status: input.status,
      budgetPlanned: input.budgetPlanned,
      budgetUsed: input.budgetUsed,
      phases: input.phases,
      nextPhaseNote: input.nextPhaseNote,
      createdAt: now,
      updatedAt: now,
      ...optionalFields,
    }))

    uniqueClientIds.forEach((clientId) => {
      const relationId = `${input.id}_${clientId}`
      batch.set(doc(firestore, 'projectClients', relationId), removeUndefinedFields({
        studioId: input.studioId,
        projectId: input.id,
        clientId,
        createdAt: now,
        updatedAt: now,
      }))
    })

    dedupedMembersByUser.forEach((member, userUid) => {
      const relationId = `${input.id}_${userUid}`
      batch.set(doc(firestore, 'projectMembers', relationId), removeUndefinedFields({
        studioId: member.studioId,
        projectId: input.id,
        userUid,
        role: member.role,
        clientId: member.clientId,
        isActive: member.isActive,
        createdAt: now,
        updatedAt: now,
      }))
    })

    await batch.commit()
  },
  async update(input: {
    id: string
    studioId: string
    name: string
    status: Project['status']
    coverImage?: string | null
    location?: string | null
    budgetPlanned: number
    budgetUsed: number
    phases: Project['phases']
    nextPhaseNote: string
  }): Promise<void> {
    if (!db) throw new Error('Firestore is not configured')

    const optionalFields = buildProjectOptionalFields({
      coverImage: input.coverImage,
      location: input.location,
    })

    await updateDoc(doc(db, 'projects', input.id), removeUndefinedFields({
      studioId: input.studioId,
      name: input.name,
      status: input.status,
      budgetPlanned: input.budgetPlanned,
      budgetUsed: input.budgetUsed,
      phases: input.phases,
      nextPhaseNote: input.nextPhaseNote,
      updatedAt: serverTimestamp(),
      ...optionalFields,
    }))
  },
  async deleteWithRelations(projectId: string): Promise<void> {
    if (!db) throw new Error('Firestore is not configured')
    const firestore = db

    const [projectClientsSnapshot, projectMembersSnapshot, meetingsSnapshot] =
      await Promise.all([
        getDocs(
          query(
            collection(firestore, 'projectClients'),
            where('projectId', '==', projectId),
          ),
        ),
        getDocs(
          query(
            collection(firestore, 'projectMembers'),
            where('projectId', '==', projectId),
          ),
        ),
        getDocs(
          query(
            collection(firestore, 'meetings'),
            where('projectId', '==', projectId),
          ),
        ),
      ])

    const allRelatedDocs = [
      ...projectClientsSnapshot.docs,
      ...projectMembersSnapshot.docs,
      ...meetingsSnapshot.docs,
    ]

    // Firestore batch is limited to 500 ops; chunk if needed.
    const BATCH_LIMIT = 499
    const chunks = chunkArray(allRelatedDocs, BATCH_LIMIT)

    if (chunks.length === 0) {
      // No related documents – just delete the project itself.
      const batch = writeBatch(firestore)
      batch.delete(doc(firestore, 'projects', projectId))
      await batch.commit()
      return
    }

    // First chunk: include the project document deletion.
    const firstBatch = writeBatch(firestore)
    firstBatch.delete(doc(firestore, 'projects', projectId))
    chunks[0].forEach((snapshot) => firstBatch.delete(snapshot.ref))
    await firstBatch.commit()

    // Remaining chunks (overflow, rare in practice).
    for (let i = 1; i < chunks.length; i++) {
      const overflowBatch = writeBatch(firestore)
      chunks[i].forEach((snapshot) => overflowBatch.delete(snapshot.ref))
      await overflowBatch.commit()
    }
  },
}

export const projectClientService = {
  async listByProject(projectId: string): Promise<ProjectClient[]> {
    if (!db) return []

    const relationsQuery = query(
      collection(db, 'projectClients'),
      where('projectId', '==', projectId),
      orderBy('createdAt', 'desc'),
    )
    const snapshot = await getDocs(relationsQuery)
    return snapshot.docs.map(mapProjectClientDoc)
  },
  async listByClient(clientId: string): Promise<ProjectClient[]> {
    if (!db) return []

    const relationsQuery = query(
      collection(db, 'projectClients'),
      where('clientId', '==', clientId),
      orderBy('createdAt', 'desc'),
    )
    const snapshot = await getDocs(relationsQuery)
    return snapshot.docs.map(mapProjectClientDoc)
  },
  async listByStudio(studioId: string): Promise<ProjectClient[]> {
    if (!db) return []

    const relationsQuery = query(
      collection(db, 'projectClients'),
      where('studioId', '==', studioId),
      orderBy('createdAt', 'desc'),
    )
    const snapshot = await getDocs(relationsQuery)
    return snapshot.docs.map(mapProjectClientDoc)
  },
  /**
   * Repair helper for local/demo data.
   * Detects projectClients records whose clientId does not exist in the clients
   * collection. If there is exactly one real client in the studio it re-links
   * the stale record(s) to that client; otherwise it skips.
   */
  async repairStaleClientIds(
    studioId: string,
  ): Promise<{ repaired: number; skipped: number }> {
    if (!db) return { repaired: 0, skipped: 0 }
    const firestore = db

    const [clientsSnapshot, projectClientsSnapshot] = await Promise.all([
      getDocs(
        query(collection(firestore, 'clients'), where('studioId', '==', studioId)),
      ),
      getDocs(
        query(
          collection(firestore, 'projectClients'),
          where('studioId', '==', studioId),
        ),
      ),
    ])

    const realClientIds = new Set(clientsSnapshot.docs.map((d) => d.id))
    const staleRelations = projectClientsSnapshot.docs.filter(
      (d) => !realClientIds.has((d.data() as ProjectClientDoc).clientId),
    )

    if (staleRelations.length === 0) return { repaired: 0, skipped: 0 }

    if (clientsSnapshot.docs.length !== 1) {
      return { repaired: 0, skipped: staleRelations.length }
    }

    const singleClientId = clientsSnapshot.docs[0].id
    const now = serverTimestamp()
    const batch = writeBatch(firestore)

    staleRelations.forEach((staleDoc) => {
      const data = staleDoc.data() as ProjectClientDoc
      const correctRelationId = `${data.projectId}_${singleClientId}`
      batch.delete(staleDoc.ref)
      batch.set(doc(firestore, 'projectClients', correctRelationId), {
        studioId: data.studioId,
        projectId: data.projectId,
        clientId: singleClientId,
        createdAt: data.createdAt ?? now,
        updatedAt: now,
      })
    })

    await batch.commit()
    return { repaired: staleRelations.length, skipped: 0 }
  },
  async replaceForProject(
    projectId: string,
    clientIds: string[],
    studioIdOverride?: string,
  ): Promise<ProjectClient[]> {
    if (!db) throw new Error('Firestore is not configured')
    const firestore = db

    const uniqueClientIds = Array.from(new Set(clientIds))
    if (uniqueClientIds.length === 0) {
      throw new Error('At least one client must be selected')
    }

    const existingQuery = query(
      collection(firestore, 'projectClients'),
      where('projectId', '==', projectId),
    )
    const existingSnapshot = await getDocs(existingQuery)

    const projectStudioId =
      studioIdOverride ??
      (await projectService.getById(projectId))?.studioId

    const studioId =
      projectStudioId ??
      (existingSnapshot.docs[0]?.data() as ProjectClientDoc | undefined)?.studioId

    if (!studioId) {
      throw new Error('Project studio not found')
    }

    const existingByClientId = new Map<string, QueryDocumentSnapshot<DocumentData>>()
    existingSnapshot.docs.forEach((snapshot) => {
      const data = snapshot.data() as ProjectClientDoc
      existingByClientId.set(data.clientId, snapshot)
    })

    const now = serverTimestamp()
    const batch = writeBatch(firestore)
    existingSnapshot.docs.forEach((snapshot) => {
      const data = snapshot.data() as ProjectClientDoc
      if (!uniqueClientIds.includes(data.clientId)) {
        batch.delete(snapshot.ref)
      }
    })

    uniqueClientIds.forEach((clientId) => {
      const relationId = `${projectId}_${clientId}`
      const existingRelation = existingByClientId.get(clientId)
      batch.set(doc(firestore, 'projectClients', relationId), {
        studioId,
        projectId,
        clientId,
        createdAt:
          (existingRelation?.data() as ProjectClientDoc | undefined)?.createdAt ?? now,
        updatedAt: now,
      })
    })

    await batch.commit()
    return projectClientService.listByProject(projectId)
  },
}

export const projectMemberService = {
  async listByProject(projectId: string): Promise<ProjectMember[]> {
    if (!db) return []

    const relationsQuery = query(
      collection(db, 'projectMembers'),
      where('projectId', '==', projectId),
      orderBy('createdAt', 'desc'),
    )
    const snapshot = await getDocs(relationsQuery)
    return snapshot.docs.map(mapProjectMemberDoc)
  },
  async listByUser(userUid: string): Promise<ProjectMember[]> {
    if (!db) return []

    const relationsQuery = query(
      collection(db, 'projectMembers'),
      where('userUid', '==', userUid),
      where('isActive', '==', true),
      orderBy('createdAt', 'desc'),
    )
    const snapshot = await getDocs(relationsQuery)
    return snapshot.docs.map(mapProjectMemberDoc)
  },
  async listByStudio(studioId: string): Promise<ProjectMember[]> {
    if (!db) return []

    const relationsQuery = query(
      collection(db, 'projectMembers'),
      where('studioId', '==', studioId),
      orderBy('createdAt', 'desc'),
    )
    const snapshot = await getDocs(relationsQuery)
    return snapshot.docs.map(mapProjectMemberDoc)
  },
  async replaceForProject(
    projectId: string,
    members: ReplaceProjectMemberInput[],
  ): Promise<ProjectMember[]> {
    if (!db) throw new Error('Firestore is not configured')
    const firestore = db

    const dedupedByUserUid = new Map<string, ReplaceProjectMemberInput>()
    members.forEach((member) => {
      const existing = dedupedByUserUid.get(member.userUid)
      if (!existing) {
        dedupedByUserUid.set(member.userUid, member)
        return
      }
      if (existing.role !== 'designer' && member.role === 'designer') {
        dedupedByUserUid.set(member.userUid, member)
      }
    })

    const nextMembers = Array.from(dedupedByUserUid.values())

    const existingQuery = query(
      collection(firestore, 'projectMembers'),
      where('projectId', '==', projectId),
    )
    const existingSnapshot = await getDocs(existingQuery)

    const projectStudioId = (await projectService.getById(projectId))?.studioId
    const studioId =
      nextMembers[0]?.studioId ??
      projectStudioId ??
      (existingSnapshot.docs[0]?.data() as ProjectMemberDoc | undefined)?.studioId

    if (!studioId) {
      throw new Error('Project studio not found')
    }

    const existingByUserUid = new Map<string, QueryDocumentSnapshot<DocumentData>>()
    existingSnapshot.docs.forEach((snapshot) => {
      const data = snapshot.data() as ProjectMemberDoc
      existingByUserUid.set(data.userUid, snapshot)
    })

    const nextUserUids = new Set(nextMembers.map((member) => member.userUid))
    const now = serverTimestamp()
    const batch = writeBatch(firestore)

    existingSnapshot.docs.forEach((snapshot) => {
      const data = snapshot.data() as ProjectMemberDoc
      if (!nextUserUids.has(data.userUid)) {
        batch.delete(snapshot.ref)
      }
    })

    nextMembers.forEach((member) => {
      const relationId = `${projectId}_${member.userUid}`
      const existingMember = existingByUserUid.get(member.userUid)
      batch.set(doc(firestore, 'projectMembers', relationId), removeUndefinedFields({
        studioId,
        projectId,
        userUid: member.userUid,
        role: member.role,
        clientId: member.clientId,
        isActive: member.isActive,
        createdAt:
          (existingMember?.data() as ProjectMemberDoc | undefined)?.createdAt ?? now,
        updatedAt: now,
      }))
    })

    await batch.commit()
    return projectMemberService.listByProject(projectId)
  },
}

export const visualizationService = {
  async listByProject(projectId: string): Promise<Visualization[]> {
    if (!db) return []

    const snapshot = await getDocs(
      query(collection(db, 'visualizations'), where('projectId', '==', projectId)),
    )

    return snapshot.docs
      .map(mapVisualizationDoc)
      .sort(
        (left, right) =>
          new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
      )
  },
  async create(input: CreateVisualizationInput): Promise<Visualization> {
    if (!db) {
      throw new Error('Firestore is not configured')
    }

    const project = await projectService.getById(input.projectId)
    if (!project) {
      throw new Error('Project not found')
    }

    const visibleTo = normalizeRoles([...input.visibleTo, input.uploadedBy])
    if (visibleTo.length === 0) {
      return Promise.reject(new Error('visibleTo must contain at least one role'))
    }

    let persistedFileUrl = normalizeOptionalText(input.fileUrl)
    let persistedStoragePath = normalizeOptionalText(input.storagePath)
    const persistedMimeType = normalizeOptionalText(input.mimeType)
    const persistedOriginalFileName = normalizeOptionalText(input.originalFileName)
    const persistedSizeBytes = input.sizeBytes

    if (input.rawFile && storage) {
      const baseFileName = sanitizeStorageFileName(
        input.originalFileName ?? input.rawFile.name,
      )
      const storagePath = `projects/${input.projectId}/visualizations/${Date.now()}_${baseFileName}`
      const fileRef = ref(storage, storagePath)

      await uploadBytes(fileRef, input.rawFile, {
        contentType: input.rawFile.type || persistedMimeType,
      })

      persistedFileUrl = await getDownloadURL(fileRef)
      persistedStoragePath = storagePath
    }

    const createdRef = await addDoc(
      collection(db, 'visualizations'),
      removeUndefinedFields({
        projectId: input.projectId,
        studioId: project.studioId,
        name: input.name.trim(),
        fileName: input.fileName.trim(),
        type: input.type,
        version: normalizeOptionalText(input.version) ?? '1',
        status: normalizeOptionalText(input.status) ?? 'חדש',
        viewerUrl: normalizeOptionalText(input.viewerUrl),
        previewImage:
          input.type === 'image'
            ? persistedFileUrl ?? normalizeOptionalText(input.previewImage)
            : normalizeOptionalText(input.previewImage),
        fileUrl: persistedFileUrl,
        storagePath: persistedStoragePath,
        mimeType: persistedMimeType,
        sizeBytes: persistedSizeBytes,
        originalFileName: persistedOriginalFileName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    )

    const createdSnapshot = await getDoc(doc(db, 'visualizations', createdRef.id))
    if (!createdSnapshot.exists()) {
      throw new Error('Visualization not found after creation')
    }

    const created = mapVisualizationDoc(
      createdSnapshot as QueryDocumentSnapshot<DocumentData>,
    )
    const activity = await activityService.create({
      projectId: created.projectId,
      type: 'file-uploaded',
      message: `הועלתה הדמיה חדשה: ${created.name}`,
      createdBy: input.uploadedBy,
      visibleTo,
    })
    const notificationRecipients = visibleTo.filter(
      (recipientRole) => recipientRole !== input.uploadedBy,
    )
    if (notificationRecipients.length > 0) {
      await notificationService.createFromActivity({
        ...activity,
        visibleTo: notificationRecipients,
      })
    }

    return created
  },
  async delete(id: string): Promise<void> {
    if (!db) {
      throw new Error('Firestore is not configured')
    }

    await deleteDoc(doc(db, 'visualizations', id))
    return resolve(undefined)
  },
}

export function getUpcomingPlannedMeetings(meetings: Meeting[]): Meeting[] {
  return meetings
    .filter((meeting) => meeting.status === 'מתוכננת' && !isMeetingInPast(meeting))
    .sort(
      (left, right) =>
        (parseMeetingDateTime(left.date, left.time) ?? Number.MAX_SAFE_INTEGER) -
        (parseMeetingDateTime(right.date, right.time) ?? Number.MAX_SAFE_INTEGER),
    )
    .map(cloneMeeting)
}

export function canClientAccessMeeting(
  meeting: Meeting,
  clientId: string | null | undefined,
  projectClientIds: string[],
): boolean {
  const normalizedClientId = clientId?.trim()
  if (!normalizedClientId) {
    return false
  }

  const normalizedMeetingClientIds = Array.from(
    new Set(
      (meeting.clientIds ?? [])
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  )

  if (normalizedMeetingClientIds.length > 0) {
    return normalizedMeetingClientIds.includes(normalizedClientId)
  }

  const normalizedProjectClientIds = Array.from(
    new Set(projectClientIds.map((value) => value.trim()).filter(Boolean)),
  )

  return (
    normalizedProjectClientIds.length === 1 &&
    normalizedProjectClientIds[0] === normalizedClientId
  )
}

export const meetingService = {
  async listByProject(projectId: string, studioId?: string): Promise<Meeting[]> {
    if (!db) return []

    const scopedStudioId =
      studioId?.trim() || (await projectService.getById(projectId))?.studioId
    if (!scopedStudioId) {
      return []
    }

    const snapshot = await getDocs(
      query(
        collection(db, 'meetings'),
        where('projectId', '==', projectId),
        where('studioId', '==', scopedStudioId),
        orderBy('createdAt', 'desc'),
      ),
    )

    return snapshot.docs.map(mapMeetingDoc)
  },
  async listUpcoming(studioId?: string): Promise<Meeting[]> {
    if (!db) return []

    const scopedStudioId = studioId?.trim()
    if (!scopedStudioId) {
      return []
    }

    const snapshot = await getDocs(
      query(
        collection(db, 'meetings'),
        where('status', '==', 'מתוכננת'),
        where('studioId', '==', scopedStudioId),
      ),
    )
    return getUpcomingPlannedMeetings(snapshot.docs.map(mapMeetingDoc))
  },
  async getById(id: string): Promise<Meeting | undefined> {
    if (!db) return undefined

    const snapshot = await getDoc(doc(db, 'meetings', id))
    if (!snapshot.exists()) return undefined

    return mapMeetingDoc(snapshot as QueryDocumentSnapshot<DocumentData>)
  },
  async create(input: CreateMeetingInput, actorRole: Role): Promise<Meeting> {
    if (!db) {
      throw new Error('Firestore is not configured')
    }

    ensureDesigner(actorRole, 'create meetings')

    const type = input.type.trim()
    if (!type) {
      return Promise.reject(new Error('Meeting type is required'))
    }
    if (!input.date.trim() || !input.time.trim()) {
      return Promise.reject(new Error('Meeting date and time are required'))
    }
    if (!Number.isFinite(input.durationMinutes) || input.durationMinutes <= 0) {
      return Promise.reject(new Error('Meeting duration must be greater than zero'))
    }

    const project = await projectService.getById(input.projectId)
    if (!project) {
      return Promise.reject(new Error('Project not found'))
    }

    const normalizedClientIds = Array.from(
      new Set(
        (input.clientIds ?? [])
          .map((value) => value.trim())
          .filter((value) => Boolean(value)),
      ),
    )
    const selectedClientIds =
      normalizedClientIds.length > 0
        ? normalizedClientIds
        : (await projectClientService.listByProject(input.projectId)).map(
            (relation) => relation.clientId,
          )
    if (selectedClientIds.length === 0) {
      return Promise.reject(new Error('At least one client must be selected'))
    }

    try {
      await ensurePlannedSlotAvailable(
        input.date.trim(),
        input.time.trim(),
        input.durationMinutes,
        project.studioId,
      )
    } catch (error) {
      return Promise.reject(error)
    }

    const meetingRef = await addDoc(
      collection(db, 'meetings'),
      removeUndefinedFields({
        projectId: input.projectId,
        studioId: project.studioId,
        clientIds: selectedClientIds,
        type,
        date: input.date.trim(),
        time: input.time.trim(),
        durationMinutes: input.durationMinutes,
        location: normalizeOptionalText(input.location),
        notes: normalizeOptionalText(input.notes),
        status: 'מתוכננת' as const,
        clientResponse: 'ממתין לאישור' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: actorRole,
        updatedBy: actorRole,
      }),
    )

    const created = await getMeetingOrThrow(meetingRef.id)
    await createMeetingNotificationForSelectedClients(
      created,
      'meeting-created',
      `נקבעה פגישה חדשה: ${created.type} (${created.date} ${created.time})`,
      actorRole,
    )

    return resolve(cloneMeeting(created))
  },
    async update(
      id: string,
      patch: UpdateMeetingInput,
      actorRole: Role,
    ): Promise<Meeting> {
      if (!db) {
        throw new Error('Firestore is not configured')
      }

      ensureDesigner(actorRole, 'update meetings')

      const current = await getMeetingOrThrow(id)
      if (current.status !== 'מתוכננת') {
        return Promise.reject(new Error('Only planned meetings can be edited'))
      }

      const nextType = patch.type.trim()
      const nextDate = patch.date.trim()
      const nextTime = patch.time.trim()
      const nextClientIds = patch.clientIds
        ? Array.from(
            new Set(
              patch.clientIds
                .map((value) => value.trim())
                .filter((value) => Boolean(value)),
            ),
          )
        : undefined
      if (!nextType || !nextDate || !nextTime) {
        return Promise.reject(new Error('Meeting type, date and time are required'))
      }
      if (!Number.isFinite(patch.durationMinutes) || patch.durationMinutes <= 0) {
        return Promise.reject(new Error('Meeting duration must be greater than zero'))
      }
      if (nextClientIds && nextClientIds.length === 0) {
        return Promise.reject(new Error('At least one client must be selected'))
      }

      const project = await projectService.getById(current.projectId)
      if (!project) {
        return Promise.reject(new Error('Project not found'))
      }

      try {
        await ensurePlannedSlotAvailable(
          nextDate,
          nextTime,
          patch.durationMinutes,
          project.studioId,
          id,
        )
      } catch (error) {
        return Promise.reject(error)
      }

      await updateDoc(
        doc(db, 'meetings', id),
        removeUndefinedFields({
          type: nextType,
          date: nextDate,
          time: nextTime,
          durationMinutes: patch.durationMinutes,
          clientIds: nextClientIds,
          location: normalizeOptionalText(patch.location),
          notes: normalizeOptionalText(patch.notes),
          updatedAt: serverTimestamp(),
          updatedBy: actorRole,
        }),
      )

      const updated = await getMeetingOrThrow(id)
      await createMeetingNotificationForSelectedClients(
        updated,
        'meeting-updated',
        `פרטי פגישה עודכנו: ${updated.type}`,
        actorRole,
      )

      return resolve(cloneMeeting(updated))
    },
    async cancel(id: string, actorRole: Role, reason?: string): Promise<Meeting> {
      if (!db) {
        throw new Error('Firestore is not configured')
      }

      ensureDesigner(actorRole, 'cancel meetings')

      const current = await getMeetingOrThrow(id)
      if (current.status !== 'מתוכננת') {
        return Promise.reject(new Error('Only planned meetings can be cancelled'))
      }

      await updateDoc(
        doc(db, 'meetings', id),
        removeUndefinedFields({
          status: 'בוטלה' as const,
          cancelReason: normalizeOptionalText(reason),
          updatedAt: serverTimestamp(),
          updatedBy: actorRole,
        }),
      )

      const updated = await getMeetingOrThrow(id)
      await createMeetingNotificationForSelectedClients(
        updated,
        'meeting-cancelled',
        `פגישה בוטלה: ${updated.type}`,
        actorRole,
      )

      return resolve(cloneMeeting(updated))
    },
    async markCompleted(id: string, actorRole: Role): Promise<Meeting> {
      if (!db) {
        throw new Error('Firestore is not configured')
      }

      ensureDesigner(actorRole, 'complete meetings')

      const current = await getMeetingOrThrow(id)
      if (current.status !== 'מתוכננת') {
        return Promise.reject(new Error('Only planned meetings can be marked completed'))
      }

      await updateDoc(
        doc(db, 'meetings', id),
        removeUndefinedFields({
          status: 'בוצעה' as const,
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          updatedBy: actorRole,
        }),
      )

      const updated = await getMeetingOrThrow(id)
      await createMeetingNotificationForSelectedClients(
        updated,
        'meeting-completed',
        `הפגישה הושלמה: ${updated.type}`,
        actorRole,
      )

      return resolve(cloneMeeting(updated))
    },
    async upsertOutcome(
      id: string,
      patch: UpsertMeetingOutcomeInput,
      actorRole: Role,
    ): Promise<Meeting> {
      if (!db) {
        throw new Error('Firestore is not configured')
      }

      ensureDesigner(actorRole, 'update meeting outcomes')

      const current = await getMeetingOrThrow(id)
      if (current.status !== 'בוצעה') {
        return Promise.reject(
          new Error('Meeting summary and follow-up tasks can be updated only after completion'),
        )
      }

      await updateDoc(
        doc(db, 'meetings', id),
        removeUndefinedFields({
          summary: normalizeOptionalText(patch.summary),
          followUps: patch.followUps?.map((item) => item.trim()).filter(Boolean),
          updatedAt: serverTimestamp(),
          updatedBy: actorRole,
        }),
      )

      const updated = await getMeetingOrThrow(id)
      await createMeetingActivityNotification(
        updated,
        'meeting-summary-updated',
        `עודכנו סיכום ומשימות המשך עבור: ${updated.type}`,
        actorRole,
        'client',
      )

      return resolve(cloneMeeting(updated))
    },
    async delete(id: string, actorRole: Role): Promise<void> {
      if (!db) {
        throw new Error('Firestore is not configured')
      }

      ensureDesigner(actorRole, 'delete meetings')

      const current = await getMeetingOrThrow(id)
      if (current.status === 'מתוכננת' && !isMeetingInPast(current)) {
        return Promise.reject(
          new Error('Planned meetings cannot be deleted. Cancel them instead.'),
        )
      }

      await deleteDoc(doc(db, 'meetings', id))
      return resolve(undefined)
    },
    async approveAttendance(
      id: string,
      actorRole: Role,
      comment?: string,
    ): Promise<Meeting> {
      if (!db) {
        throw new Error('Firestore is not configured')
      }

      ensureClient(actorRole, 'approve attendance')

      await getMeetingOrThrow(id)
      await updateDoc(
        doc(db, 'meetings', id),
        removeUndefinedFields({
          clientResponse: 'אושר' as const,
          clientResponseComment: normalizeOptionalText(comment),
          clientResponseAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          updatedBy: actorRole,
        }),
      )

      const updated = await getMeetingOrThrow(id)
      await createMeetingActivityNotification(
        updated,
        'meeting-attendance-approved',
        `הלקוח אישר הגעה לפגישה: ${updated.type}`,
        actorRole,
        'designer',
      )

      return resolve(cloneMeeting(updated))
    },
    async requestTimeChange(
      id: string,
      actorRole: Role,
      input: RequestMeetingTimeChangeInput,
    ): Promise<Meeting> {
      if (!db) {
        throw new Error('Firestore is not configured')
      }

      ensureClient(actorRole, 'request time changes')

      const comment = normalizeOptionalText(input.comment)
      const proposedDate = normalizeOptionalText(input.proposedDate)
      const proposedTime = normalizeOptionalText(input.proposedTime)
      const hasProposedSlot = Boolean(proposedDate || proposedTime)

      if (!comment && !hasProposedSlot) {
        return Promise.reject(
          new Error('Provide a comment or a proposed date/time for time change request'),
        )
      }
      if ((proposedDate && !proposedTime) || (!proposedDate && proposedTime)) {
        return Promise.reject(
          new Error('Proposed time change must include both date and time'),
        )
      }

      await getMeetingOrThrow(id)
      await updateDoc(
        doc(db, 'meetings', id),
        removeUndefinedFields({
          clientResponse: 'בקשת שינוי' as const,
          clientResponseComment: comment,
          clientResponseAt: serverTimestamp(),
          proposedDate,
          proposedTime,
          timeChangeRequestComment: comment,
          timeChangeRequestedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          updatedBy: actorRole,
        }),
      )

      const updated = await getMeetingOrThrow(id)
      await createMeetingActivityNotification(
        updated,
        'meeting-time-change-requested',
        `הלקוח ביקש שינוי מועד לפגישה: ${updated.type}`,
        actorRole,
        'designer',
      )

      return resolve(cloneMeeting(updated))
    },
    async approveProposedTime(id: string, actorRole: Role): Promise<Meeting> {
      if (!db) {
        throw new Error('Firestore is not configured')
      }

      ensureDesigner(actorRole, 'approve proposed meeting times')

      const current = await getMeetingOrThrow(id)
      if (current.clientResponse !== 'בקשת שינוי') {
        return Promise.reject(new Error('Meeting has no pending time change request'))
      }
      if (!current.proposedDate || !current.proposedTime) {
        return Promise.reject(new Error('No proposed date/time exists to approve'))
      }

      const project = await projectService.getById(current.projectId)
      if (!project) {
        return Promise.reject(new Error('Project not found'))
      }

      try {
        await ensurePlannedSlotAvailable(
          current.proposedDate,
          current.proposedTime,
          current.durationMinutes,
          project.studioId,
          id,
        )
      } catch (error) {
        return Promise.reject(error)
      }

      await updateDoc(
        doc(db, 'meetings', id),
        removeUndefinedFields({
          date: current.proposedDate,
          time: current.proposedTime,
          clientResponse: 'ממתין לאישור' as const,
          clientResponseAt: serverTimestamp(),
          proposedDate: null,
          proposedTime: null,
          clientResponseComment: null,
          timeChangeRequestComment: null,
          timeChangeRequestedAt: null,
          updatedAt: serverTimestamp(),
          updatedBy: actorRole,
        }),
      )

      const updated = await getMeetingOrThrow(id)
      await createMeetingActivityNotification(
        updated,
        'meeting-proposed-time-approved',
        `בקשת שינוי המועד אושרה עבור: ${updated.type}`,
        actorRole,
        'client',
      )

      return resolve(cloneMeeting(updated))
    },
    async rescheduleAfterRequest(
      id: string,
      actorRole: Role,
      input: ManualRescheduleMeetingInput,
    ): Promise<Meeting> {
      if (!db) {
        throw new Error('Firestore is not configured')
      }

      ensureDesigner(actorRole, 'reschedule meetings after change request')

      const nextDate = input.date.trim()
      const nextTime = input.time.trim()
      if (!nextDate || !nextTime) {
        return Promise.reject(new Error('Date and time are required for rescheduling'))
      }

      const current = await getMeetingOrThrow(id)
      if (current.clientResponse !== 'בקשת שינוי') {
        return Promise.reject(new Error('Meeting has no pending time change request'))
      }

      const nextDuration =
        input.durationMinutes != null && input.durationMinutes > 0
          ? input.durationMinutes
          : current.durationMinutes

      const project = await projectService.getById(current.projectId)
      if (!project) {
        return Promise.reject(new Error('Project not found'))
      }

      try {
        await ensurePlannedSlotAvailable(
          nextDate,
          nextTime,
          nextDuration,
          project.studioId,
          id,
        )
      } catch (error) {
        return Promise.reject(error)
      }

      await updateDoc(
        doc(db, 'meetings', id),
        removeUndefinedFields({
          date: nextDate,
          time: nextTime,
          durationMinutes: nextDuration,
          location:
            input.location == null
              ? current.location
              : normalizeOptionalText(input.location),
          notes:
            input.notes == null ? current.notes : normalizeOptionalText(input.notes),
          clientResponse: 'ממתין לאישור' as const,
          clientResponseAt: serverTimestamp(),
          proposedDate: null,
          proposedTime: null,
          clientResponseComment: null,
          timeChangeRequestComment: null,
          timeChangeRequestedAt: null,
          updatedAt: serverTimestamp(),
          updatedBy: actorRole,
        }),
      )

      const updated = await getMeetingOrThrow(id)
      await createMeetingActivityNotification(
        updated,
        'meeting-rescheduled',
        `מועד הפגישה עודכן לאחר בקשת שינוי: ${updated.type}`,
        actorRole,
        'client',
      )

      return resolve(cloneMeeting(updated))
    },
    subscribeByProject(
      projectId: string,
      studioIdOrListener: string | (() => void),
      maybeListener?: () => void,
    ): () => void {
      if (!db) {
        return () => undefined
      }
      const firestore = db

      const listener =
        typeof studioIdOrListener === 'function'
          ? studioIdOrListener
          : maybeListener
      const studioId =
        typeof studioIdOrListener === 'string'
          ? studioIdOrListener.trim()
          : undefined
      if (!listener || !studioId) {
        return () => undefined
      }

      if (!projectId.trim()) {
        return () => undefined
      }

      return onSnapshot(
        query(
          collection(firestore, 'meetings'),
          where('projectId', '==', projectId),
          where('studioId', '==', studioId),
        ),
        () => {
          listener()
        },
        (error) => {
          console.error('[meetingService.subscribeByProject] Firestore subscription error', {
            projectId,
            studioId,
            code: error.code,
            message: error.message,
          })
        },
      )
    },
    subscribeByProjects(
      projectIds: string[],
      studioIdOrListener: string | (() => void),
      maybeListener?: () => void,
    ): () => void {
      if (!db) {
        return () => undefined
      }
      const firestore = db

      const listener =
        typeof studioIdOrListener === 'function'
          ? studioIdOrListener
          : maybeListener
      const studioId =
        typeof studioIdOrListener === 'string'
          ? studioIdOrListener.trim()
          : undefined
      if (!listener || !studioId) {
        return () => undefined
      }

      const normalizedProjectIds = Array.from(
        new Set(projectIds.map((projectId) => projectId.trim()).filter(Boolean)),
      )
      if (normalizedProjectIds.length === 0) {
        return () => undefined
      }

      const unsubscribes = chunkArray(normalizedProjectIds, 10).map((chunk) =>
        onSnapshot(
          query(
            collection(firestore, 'meetings'),
            where('projectId', 'in', chunk),
            where('studioId', '==', studioId),
          ),
          () => {
            listener()
          },
          (error) => {
            console.error('[meetingService.subscribeByProjects] Firestore subscription error', {
              projectIds: chunk,
              studioId,
              code: error.code,
              message: error.message,
            })
          },
        ),
      )

      return () => {
        unsubscribes.forEach((unsubscribe) => unsubscribe())
      }
    },
    subscribe(listener: () => void): () => void {
      return this.subscribeByProjects([], listener)
    },
  }

export const fileService = {
  async listByProject(projectId: string, role?: Role): Promise<ProjectFile[]> {
    if (!db) return []

    const snapshot = await getDocs(
      query(collection(db, 'files'), where('projectId', '==', projectId)),
    )

    const projectFiles = snapshot.docs
      .map((snapshot) => {
        const file = mapFileDoc(snapshot)
        const data = snapshot.data() as FileDoc
        return {
          file,
          createdAt: timestampToIsoString(data.createdAt),
        }
      })
      .sort((left, right) => {
        const leftTime = new Date(left.createdAt ?? left.file.uploadDate).getTime()
        const rightTime = new Date(right.createdAt ?? right.file.uploadDate).getTime()
        return rightTime - leftTime
      })
      .map(({ file }) => file)
    const visibleFiles =
      role == null
        ? projectFiles
        : projectFiles.filter(
            (file) =>
              file.visibleTo.includes(role) && !file.deletedFor.includes(role),
          )
    return visibleFiles.map(cloneProjectFile)
  },
  async getById(id: string): Promise<ProjectFile | undefined> {
    if (!db) return undefined

    const snapshot = await getDoc(doc(db, 'files', id))
    if (!snapshot.exists()) return undefined

    return cloneProjectFile(
      mapFileDoc(snapshot as QueryDocumentSnapshot<DocumentData>),
    )
  },
  async create(input: CreateProjectFileInput): Promise<ProjectFile> {
    if (!db) {
      throw new Error('Firestore is not configured')
    }

    const visibleTo = normalizeRoles([...input.visibleTo, input.uploadedBy])
    if (visibleTo.length === 0) {
      return Promise.reject(new Error('visibleTo must contain at least one role'))
    }

    const project = await projectService.getById(input.projectId)
    if (!project) {
      throw new Error('Project not found')
    }

    const uploadDate = formatUploadDate(new Date())
    let persistedFileUrl = normalizeOptionalText(input.fileUrl)
    let persistedStoragePath = normalizeOptionalText(input.storagePath)

    if (input.rawFile && storage) {
      const baseFileName = sanitizeStorageFileName(
        input.originalFileName ?? input.rawFile.name,
      )
      const storagePath = `projects/${input.projectId}/files/${Date.now()}_${baseFileName}`
      const fileRef = ref(storage, storagePath)

      await uploadBytes(fileRef, input.rawFile, {
        contentType: input.rawFile.type || normalizeOptionalText(input.mimeType),
      })
      persistedFileUrl = await getDownloadURL(fileRef)
      persistedStoragePath = storagePath
    }

    const createdRef = await addDoc(
      collection(db, 'files'),
      removeUndefinedFields({
        projectId: input.projectId,
        studioId: project.studioId,
        name: input.name.trim(),
        kind: input.kind,
        uploadDate,
        status: input.status ?? 'חדש',
        uploadedBy: input.uploadedBy,
        uploadedByUid: normalizeOptionalText(input.uploadedByUid),
        uploadedByName: normalizeOptionalText(input.uploadedByName),
        visibleTo,
        deletedFor: [],
        fileUrl: persistedFileUrl,
        storagePath: persistedStoragePath,
        mimeType: normalizeOptionalText(input.mimeType),
        originalFileName: normalizeOptionalText(input.originalFileName),
        sizeBytes: input.sizeBytes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    )

    const created = {
      ...(await getFileOrThrow(createdRef.id)),
      localObjectUrl: persistedFileUrl ? undefined : input.localObjectUrl,
    } as ProjectFile
    const activity = await activityService.createFileUploadActivity({
      projectId: created.projectId,
      fileName: created.name,
      createdBy: created.uploadedBy,
      visibleTo: created.visibleTo,
    })
    const notificationRecipients = activity.visibleTo.filter(
      (recipientRole) => recipientRole !== created.uploadedBy,
    )
    if (notificationRecipients.length > 0) {
      await notificationService.createFromActivity({
        ...activity,
        visibleTo: notificationRecipients,
      })
    }
    return resolve(cloneProjectFile(created))
  },
  async updateVisibility(
    id: string,
    actorRole: Role,
    nextVisibleTo: Role[],
  ): Promise<ProjectFile> {
    if (!db) {
      throw new Error('Firestore is not configured')
    }

    const normalized = normalizeRoles([...nextVisibleTo, actorRole])
    if (normalized.length === 0) {
      return Promise.reject(new Error('visibleTo must contain at least one role'))
    }

    const current = await getFileOrThrow(id)
    const deletedFor = current.deletedFor.filter(
      (deletedRole) => !normalized.includes(deletedRole),
    )

    await updateDoc(
      doc(db, 'files', id),
      removeUndefinedFields({
        visibleTo: normalized,
        deletedFor,
        updatedAt: serverTimestamp(),
      }),
    )

    return getFileOrThrow(id)
  },
  async hideForRole(id: string, role: Role): Promise<void> {
    if (!db) {
      throw new Error('Firestore is not configured')
    }

    const file = await getFileOrThrow(id)
    if (file.deletedFor.includes(role)) {
      return resolve(undefined)
    }

    const deletedFor = normalizeRoles([...file.deletedFor, role])
    const permanentlyDeleted =
      deletedFor.includes('designer') && deletedFor.includes('client')

    if (permanentlyDeleted) {
      revokeLocalObjectUrl(file.localObjectUrl)
      await deleteDoc(doc(db, 'files', id))
      return resolve(undefined)
    }

    await updateDoc(
      doc(db, 'files', id),
      removeUndefinedFields({
        deletedFor,
        updatedAt: serverTimestamp(),
      }),
    )
    return resolve(undefined)
  },
}

export const activityService = {
  async create(input: CreateActivityInput): Promise<Activity> {
    const recipientUid = input.recipientUid?.trim()
    if (!db) {
      const created: Activity = {
        id: `activity-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        projectId: input.projectId,
        type: input.type,
        message: input.message,
        createdAt: input.createdAt ?? new Date().toISOString(),
        createdBy: input.createdBy,
        visibleTo: normalizeRoles(input.visibleTo),
        recipientUid: recipientUid && recipientUid.length > 0 ? recipientUid : undefined,
      }

      activityStore = [created, ...activityStore]
      emitActivityChange()
      return resolve(cloneActivity(created))
    }
    const firestore = db

    const createdRef = await addDoc(
      collection(firestore, 'activities'),
      {
        projectId: input.projectId,
        type: input.type,
        message: input.message,
        createdBy: input.createdBy,
        visibleTo: normalizeRoles(input.visibleTo),
        recipientUid: recipientUid && recipientUid.length > 0 ? recipientUid : null,
        createdAt: serverTimestamp(),
      },
    )

    const createdSnapshot = await getDoc(doc(firestore, 'activities', createdRef.id))
    if (!createdSnapshot.exists()) {
      throw new Error('Activity not found after creation')
    }

    return cloneActivity(
      mapActivityDoc(createdSnapshot as QueryDocumentSnapshot<DocumentData>),
    )
  },
  async listByProject(
    projectId: string,
    role?: Role,
    userUid?: string,
  ): Promise<Activity[]> {
    if (!db) {
      const projectActivities = activityStore.filter(
        (activity) => activity.projectId === projectId,
      )
      const visibleActivities =
        role == null
          ? projectActivities
          : projectActivities.filter((activity) => {
              if (!activity.visibleTo.includes(role)) {
                return false
              }

              if (role !== 'client') {
                return true
              }

              const normalizedUid = userUid?.trim()
              if (!normalizedUid) {
                return !activity.recipientUid
              }

              if (!activity.recipientUid) {
                return true
              }

              return activity.recipientUid === normalizedUid
            })
      return resolve(sortNewestFirst(visibleActivities).map(cloneActivity))
    }
    const firestore = db

    if (!role) {
      const snapshot = await getDocs(
        query(
          collection(firestore, 'activities'),
          where('projectId', '==', projectId),
          orderBy('createdAt', 'desc'),
        ),
      )

      return snapshot.docs.map((item) => cloneActivity(mapActivityDoc(item)))
    }

    const scopedSnapshot = await getDocs(
      query(
        collection(firestore, 'activities'),
        where('projectId', '==', projectId),
        where('visibleTo', 'array-contains', role),
        orderBy('createdAt', 'desc'),
      ),
    )
    const scopedActivities = scopedSnapshot.docs.map((item) => mapActivityDoc(item))

    if (role !== 'client') {
      return scopedActivities.map(cloneActivity)
    }

    const normalizedUid = userUid?.trim()
    if (!normalizedUid) {
      return scopedActivities
        .filter((activity) => !activity.recipientUid)
        .map(cloneActivity)
    }

    const userSpecificSnapshot = await getDocs(
      query(
        collection(firestore, 'activities'),
        where('projectId', '==', projectId),
        where('visibleTo', 'array-contains', role),
        where('recipientUid', '==', normalizedUid),
        orderBy('createdAt', 'desc'),
      ),
    )
    const userSpecific = userSpecificSnapshot.docs.map((item) => mapActivityDoc(item))
    const roleWide = scopedActivities.filter((activity) => !activity.recipientUid)

    const deduped = new Map<string, Activity>()
    ;[...roleWide, ...userSpecific].forEach((activity) => {
      deduped.set(activity.id, activity)
    })

    return sortNewestFirst(Array.from(deduped.values())).map(cloneActivity)
  },
  createFileUploadActivity(
    input: CreateFileUploadActivityInput,
  ): Promise<Activity> {
    return this.create({
      projectId: input.projectId,
      type: 'file-uploaded',
      message: `הועלה קובץ חדש: ${input.fileName}`,
      createdBy: input.createdBy,
      visibleTo: input.visibleTo,
    })
  },
  subscribe(listener: () => void): () => void {
    if (!db) {
      activityListeners.add(listener)
      return () => {
        activityListeners.delete(listener)
      }
    }
    const firestore = db

    const unsubscribe = onSnapshot(
      collection(firestore, 'activities'),
      () => {
        listener()
      },
      () => {
        // Keep listener resilient in environments with partial read access.
      },
    )

    return () => {
      unsubscribe()
    }
  },
}

export const notificationService = {
  async listUnreadByRole(role: Role): Promise<Notification[]> {
    if (!db) {
      const unread = notificationStore.filter(
        (notification) => notification.recipientRole === role && !notification.read,
      )
      return resolve(sortNewestFirst(unread).map(cloneNotification))
    }
    const firestore = db

    const snapshot = await getDocs(
      query(
        collection(firestore, 'notifications'),
        where('recipientRole', '==', role),
        where('read', '==', false),
        orderBy('createdAt', 'desc'),
      ),
    )

    return snapshot.docs.map((item) => cloneNotification(mapNotificationDoc(item)))
  },
  async listUnreadForUser(role: Role, userUid: string): Promise<Notification[]> {
    const normalizedUid = userUid.trim()
    if (!normalizedUid) {
      return this.listUnreadByRole(role)
    }

    if (!db) {
      const unread = notificationStore.filter((notification) => {
        if (notification.read || notification.recipientRole !== role) {
          return false
        }

        // Keep existing role-wide notifications and include user-specific ones.
        if (!notification.recipientUid) {
          return true
        }

        return notification.recipientUid === normalizedUid
      })

      return resolve(sortNewestFirst(unread).map(cloneNotification))
    }
    const firestore = db

    const scopedSnapshot = await getDocs(
      query(
        collection(firestore, 'notifications'),
        where('recipientRole', '==', role),
        where('read', '==', false),
        orderBy('createdAt', 'desc'),
      ),
    )
    const scopedNotifications = scopedSnapshot.docs.map((item) => mapNotificationDoc(item))

    const userSpecificSnapshot = await getDocs(
      query(
        collection(firestore, 'notifications'),
        where('recipientRole', '==', role),
        where('read', '==', false),
        where('recipientUid', '==', normalizedUid),
        orderBy('createdAt', 'desc'),
      ),
    )
    const userSpecific = userSpecificSnapshot.docs.map((item) => mapNotificationDoc(item))
    const roleWide = scopedNotifications.filter((notification) => !notification.recipientUid)

    const deduped = new Map<string, Notification>()
    ;[...roleWide, ...userSpecific].forEach((notification) => {
      deduped.set(notification.id, notification)
    })

    return sortNewestFirst(Array.from(deduped.values())).map(cloneNotification)
  },
  async markAsRead(id: string): Promise<void> {
    if (!db) {
      const index = notificationStore.findIndex((notification) => notification.id === id)
      if (index >= 0 && !notificationStore[index].read) {
        notificationStore[index] = {
          ...notificationStore[index],
          read: true,
        }
        emitNotificationChange()
      }
      return resolve(undefined)
    }
    const firestore = db

    await updateDoc(doc(firestore, 'notifications', id), { read: true })
    return resolve(undefined)
  },
  async createFromActivity(activity: Activity): Promise<Notification[]> {
    if (!db) {
      const created = normalizeRoles(activity.visibleTo).map((recipientRole) => ({
        id: `notification-${Date.now()}-${recipientRole}-${Math.random().toString(36).slice(2, 8)}`,
        projectId: activity.projectId,
        activityId: activity.id,
        type: activity.type,
        message: activity.message,
        createdAt: activity.createdAt,
        recipientRole,
        recipientUid: undefined,
        read: false,
      }))

      notificationStore = [...created, ...notificationStore]
      emitNotificationChange()
      return resolve(created.map(cloneNotification))
    }
    const firestore = db

    const createdRefs = await Promise.all(
      normalizeRoles(activity.visibleTo).map((recipientRole) =>
        addDoc(collection(firestore, 'notifications'), {
          projectId: activity.projectId,
          activityId: activity.id ?? null,
          type: activity.type,
          message: activity.message,
          createdAt: serverTimestamp(),
          recipientRole,
          recipientUid: null,
          read: false,
        }),
      ),
    )

    const createdSnapshots = await Promise.all(
      createdRefs.map((reference) => getDoc(doc(firestore, 'notifications', reference.id))),
    )

    return createdSnapshots
      .filter((snapshot): snapshot is QueryDocumentSnapshot<DocumentData> =>
        snapshot.exists(),
      )
      .map((snapshot) => cloneNotification(mapNotificationDoc(snapshot)))
  },
  async createForUserRecipients(
    activity: Activity,
    recipientRole: Role,
    recipientUids: string[],
  ): Promise<Notification[]> {
    const normalizedUids = Array.from(
      new Set(recipientUids.map((value) => value.trim()).filter(Boolean)),
    )
    if (normalizedUids.length === 0) {
      return resolve([])
    }

    if (!db) {
      const created = normalizedUids.map((recipientUid) => ({
        id: `notification-${Date.now()}-${recipientRole}-${Math.random().toString(36).slice(2, 8)}`,
        projectId: activity.projectId,
        activityId: activity.id,
        type: activity.type,
        message: activity.message,
        createdAt: activity.createdAt,
        recipientRole,
        recipientUid,
        read: false,
      }))

      notificationStore = [...created, ...notificationStore]
      emitNotificationChange()
      return resolve(created.map(cloneNotification))
    }
    const firestore = db

    const createdRefs = await Promise.all(
      normalizedUids.map((recipientUid) =>
        addDoc(collection(firestore, 'notifications'), {
          projectId: activity.projectId,
          activityId: activity.id ?? null,
          type: activity.type,
          message: activity.message,
          createdAt: serverTimestamp(),
          recipientRole,
          recipientUid,
          read: false,
        }),
      ),
    )

    const createdSnapshots = await Promise.all(
      createdRefs.map((reference) => getDoc(doc(firestore, 'notifications', reference.id))),
    )

    return createdSnapshots
      .filter((snapshot): snapshot is QueryDocumentSnapshot<DocumentData> =>
        snapshot.exists(),
      )
      .map((snapshot) => cloneNotification(mapNotificationDoc(snapshot)))
  },
  subscribe(listener: () => void): () => void {
    if (!db) {
      notificationListeners.add(listener)
      return () => {
        notificationListeners.delete(listener)
      }
    }
    const firestore = db

    const unsubscribe = onSnapshot(
      collection(firestore, 'notifications'),
      () => {
        listener()
      },
      () => {
        // Keep listener resilient in environments with partial read access.
      },
    )

    return () => {
      unsubscribe()
    }
  },
}

export const dashboardDismissalService = {
  async listForUser(userUid: string): Promise<DashboardDismissal[]> {
    const normalizedUid = userUid.trim()
    if (!normalizedUid) {
      return []
    }

    if (!db) {
      return resolve(
        dashboardDismissalStore
          .filter((dismissal) => dismissal.userUid === normalizedUid)
          .sort(
            (left, right) =>
              new Date(right.dismissedAt).getTime() -
              new Date(left.dismissedAt).getTime(),
          )
          .map(cloneDashboardDismissal),
      )
    }

    const firestore = db
    const snapshot = await getDocs(
      query(
        collection(firestore, 'dashboardDismissals'),
        where('userUid', '==', normalizedUid),
      ),
    )

    return snapshot.docs
      .map((item) => mapDashboardDismissalDoc(item))
      .sort(
        (left, right) =>
          new Date(right.dismissedAt).getTime() - new Date(left.dismissedAt).getTime(),
      )
      .map(cloneDashboardDismissal)
  },
  async dismissItem(input: {
    userUid: string
    itemType: DashboardDismissalItemType
    itemId: string
    projectId?: string
  }): Promise<void> {
    const normalizedUserUid = input.userUid.trim()
    const normalizedItemId = input.itemId.trim()
    const normalizedProjectId = normalizeOptionalText(input.projectId)
    if (!normalizedUserUid || !normalizedItemId) {
      return resolve(undefined)
    }

    const id = `${normalizedUserUid}:${input.itemType}:${normalizedItemId}`

    if (!db) {
      const nextDismissal: DashboardDismissal = {
        id,
        userUid: normalizedUserUid,
        itemType: input.itemType,
        itemId: normalizedItemId,
        projectId: normalizedProjectId,
        dismissedAt: new Date().toISOString(),
      }
      const existingIndex = dashboardDismissalStore.findIndex(
        (dismissal) => dismissal.id === id,
      )
      if (existingIndex >= 0) {
        dashboardDismissalStore[existingIndex] = nextDismissal
      } else {
        dashboardDismissalStore = [nextDismissal, ...dashboardDismissalStore]
      }
      return resolve(undefined)
    }

    const firestore = db
    await setDoc(
      doc(firestore, 'dashboardDismissals', id),
      removeUndefinedFields({
        userUid: normalizedUserUid,
        itemType: input.itemType,
        itemId: normalizedItemId,
        projectId: normalizedProjectId,
        dismissedAt: serverTimestamp(),
      }),
      { merge: true },
    )

    return resolve(undefined)
  },
}

export const budgetService = {
  async listByProject(projectId: string): Promise<Expense[]> {
    if (!db) return []

    const snapshot = await getDocs(
      query(collection(db, 'expenses'), where('projectId', '==', projectId)),
    )

    return snapshot.docs
      .map(mapExpenseDoc)
      .sort(
        (left, right) =>
          new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
      )
      .map(cloneExpenseWithStore)
  },
  async getById(id: string): Promise<Expense | undefined> {
    if (!db) return undefined

    const snapshot = await getDoc(doc(db, 'expenses', id))
    if (!snapshot.exists()) return undefined

    return cloneExpenseWithStore(
      mapExpenseDoc(snapshot as QueryDocumentSnapshot<DocumentData>),
    )
  },
  async getSummaryByProject(
    projectId: string,
    plannedBudget?: number,
  ): Promise<BudgetSummary> {
    const projectExpenses = await this.listByProject(projectId)
    return calculateBudgetSummary(projectExpenses, plannedBudget, projectId)
  },
  async listOverBudgetProjects(projects: Project[]): Promise<Project[]> {
    const summaries = await Promise.all(
      projects.map(async (project) => ({
        project,
        summary: await this.getSummaryByProject(project.id, project.budgetPlanned),
      })),
    )

    return summaries
      .filter(({ summary }) => summary.isOverBudget)
      .map(({ project }) => project)
  },
  async create(input: CreateExpenseInput, actorRole: Role): Promise<Expense> {
    if (!db) {
      throw new Error('Firestore is not configured')
    }

    ensureDesignerOrThrow(actorRole, 'create expenses')

    const nextExpense = {
      item: input.item.trim(),
      supplier: input.supplier.trim(),
      cost: input.cost,
      status: normalizeExpenseStatus(input.status),
      category: normalizeExpenseCategory(input.category),
      date: input.date.trim(),
    }
    validateExpenseDraft(nextExpense)

    const project = await projectService.getById(input.projectId)
    if (!project) {
      throw new Error('Project not found')
    }

    const createdRef = doc(collection(db, 'expenses'))
    let nextInvoiceFileName = normalizeExpenseText(input.invoiceFileName)
    let nextInvoiceUrl = normalizeExpenseText(input.invoiceUrl)
    let nextInvoiceMimeType = normalizeExpenseText(input.invoiceMimeType)

    if (input.rawInvoiceFile) {
      const uploadedInvoice = await uploadExpenseInvoiceFile({
        projectId: input.projectId,
        expenseId: createdRef.id,
        rawInvoiceFile: input.rawInvoiceFile,
        invoiceMimeType: input.invoiceMimeType,
      })
      nextInvoiceFileName = uploadedInvoice.invoiceFileName
      nextInvoiceUrl = uploadedInvoice.invoiceUrl
      nextInvoiceMimeType = uploadedInvoice.invoiceMimeType
    }

    await setDoc(
      createdRef,
      removeUndefinedFields({
        projectId: input.projectId,
        studioId: project.studioId,
        item: nextExpense.item,
        supplier: nextExpense.supplier,
        cost: nextExpense.cost,
        status: nextExpense.status,
        category: nextExpense.category,
        date: nextExpense.date,
        notes: normalizeExpenseText(input.notes),
        invoiceFileName: nextInvoiceFileName,
        invoiceUrl: nextInvoiceUrl,
        invoiceMimeType: nextInvoiceMimeType,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: actorRole,
        createdByUid: normalizeOptionalText(input.createdByUid),
        createdByName: normalizeOptionalText(input.createdByName),
        updatedBy: actorRole,
        updatedByUid: normalizeOptionalText(input.updatedByUid ?? input.createdByUid),
        updatedByName: normalizeOptionalText(input.updatedByName ?? input.createdByName),
      }),
    )

    const created = await getExpenseOrThrow(createdRef.id)
    emitBudgetChange()

    await createBudgetActivityAndNotification(
      created.projectId,
      'expense-created',
      `נוספה הוצאה חדשה: ${created.item}`,
      actorRole,
      ['designer', 'client'],
      ['client'],
    )

    if (created.status === 'שולם') {
      await createBudgetActivityAndNotification(
        created.projectId,
        'expense-paid',
        `ההוצאה ${created.item} סומנה כשולמה`,
        actorRole,
        ['designer', 'client'],
        ['client'],
      )
    }

    await syncBudgetOverrunState(created.projectId)

    return resolve(cloneExpenseWithStore(created))
  },
  async update(id: string, patch: UpdateExpenseInput, actorRole: Role): Promise<Expense> {
    if (!db) {
      throw new Error('Firestore is not configured')
    }

    ensureDesignerOrThrow(actorRole, 'update expenses')

    const current = await getExpenseOrThrow(id)
    const merged = {
      item: patch.item?.trim() ?? current.item,
      supplier: patch.supplier?.trim() ?? current.supplier,
      cost: patch.cost ?? current.cost,
      status: normalizeExpenseStatus(patch.status ?? current.status),
      category: normalizeExpenseCategory(patch.category ?? current.category),
      date: patch.date?.trim() ?? current.date,
    }

    validateExpenseDraft(merged)

    let nextInvoiceUrl =
      patch.invoiceUrl === null ? undefined : patch.invoiceUrl?.trim() || current.invoiceUrl
    let nextInvoiceFileName =
      patch.invoiceFileName === null ? undefined : patch.invoiceFileName?.trim() || current.invoiceFileName
    let nextInvoiceMimeType =
      patch.invoiceMimeType === null ? undefined : patch.invoiceMimeType?.trim() || current.invoiceMimeType

    if (patch.rawInvoiceFile) {
      const uploadedInvoice = await uploadExpenseInvoiceFile({
        projectId: current.projectId,
        expenseId: id,
        rawInvoiceFile: patch.rawInvoiceFile,
        invoiceMimeType: patch.invoiceMimeType ?? current.invoiceMimeType,
      })
      nextInvoiceUrl = uploadedInvoice.invoiceUrl
      nextInvoiceFileName = uploadedInvoice.invoiceFileName
      nextInvoiceMimeType = uploadedInvoice.invoiceMimeType
    }

    if (nextInvoiceUrl !== current.invoiceUrl) {
      revokeLocalObjectUrl(current.invoiceUrl)
    }

    const nextNotes =
      patch.notes === undefined
        ? current.notes
        : normalizeExpenseText(patch.notes)

    const updated: Expense = {
      ...current,
      item: merged.item,
      supplier: merged.supplier,
      cost: merged.cost,
      status: merged.status,
      category: merged.category,
      date: merged.date,
      notes: nextNotes,
      invoiceFileName: nextInvoiceFileName,
      invoiceUrl: nextInvoiceUrl,
      invoiceMimeType: nextInvoiceMimeType,
      updatedAt: new Date().toISOString(),
      updatedBy: actorRole,
      updatedByUid: normalizeOptionalText(patch.updatedByUid) ?? current.updatedByUid,
      updatedByName: normalizeOptionalText(patch.updatedByName) ?? current.updatedByName,
    }

    const updatePayload: Record<string, unknown> = {
      item: updated.item,
      supplier: updated.supplier,
      cost: updated.cost,
      status: updated.status,
      category: updated.category,
      date: updated.date,
      updatedAt: serverTimestamp(),
      updatedBy: actorRole,
    }

    const nextUpdatedByUid = normalizeOptionalText(patch.updatedByUid)
    if (nextUpdatedByUid !== undefined) {
      updatePayload.updatedByUid = nextUpdatedByUid
    }

    const nextUpdatedByName = normalizeOptionalText(patch.updatedByName)
    if (nextUpdatedByName !== undefined) {
      updatePayload.updatedByName = nextUpdatedByName
    }

    if (patch.notes !== undefined) {
      updatePayload.notes = updated.notes ?? deleteField()
    }
    if (patch.invoiceFileName !== undefined) {
      updatePayload.invoiceFileName = updated.invoiceFileName ?? deleteField()
    }
    if (patch.invoiceUrl !== undefined) {
      updatePayload.invoiceUrl = updated.invoiceUrl ?? deleteField()
    }
    if (patch.invoiceMimeType !== undefined) {
      updatePayload.invoiceMimeType = updated.invoiceMimeType ?? deleteField()
    }

    await updateDoc(doc(db, 'expenses', id), updatePayload)
    emitBudgetChange()

    await createBudgetActivityAndNotification(
      updated.projectId,
      'expense-updated',
      `עודכנה הוצאה: ${updated.item}`,
      actorRole,
      ['designer', 'client'],
      ['client'],
    )

    if (current.status !== 'שולם' && updated.status === 'שולם') {
      await createBudgetActivityAndNotification(
        updated.projectId,
        'expense-paid',
        `ההוצאה ${updated.item} סומנה כשולמה`,
        actorRole,
        ['designer', 'client'],
        ['client'],
      )
    }

    await syncBudgetOverrunState(updated.projectId)

    return getExpenseOrThrow(id)
  },
  async delete(id: string, actorRole: Role): Promise<void> {
    if (!db) {
      throw new Error('Firestore is not configured')
    }

    ensureDesignerOrThrow(actorRole, 'delete expenses')

    const current = await getExpenseOrThrow(id)
    revokeLocalObjectUrl(current.invoiceUrl)
    await deleteDoc(doc(db, 'expenses', id))
    emitBudgetChange()

    await createBudgetActivityAndNotification(
      current.projectId,
      'expense-deleted',
      `נמחקה הוצאה: ${current.item}`,
      actorRole,
      ['designer', 'client'],
      ['client'],
    )

    await syncBudgetOverrunState(current.projectId)
    return resolve(undefined)
  },
  subscribe(listener: () => void): () => void {
    budgetListeners.add(listener)
    return () => {
      budgetListeners.delete(listener)
    }
  },
}

export const decisionService = {
  async listByProject(projectId: string): Promise<Decision[]> {
    if (!db) throw new Error('Firestore is not configured')
    const firestore = db

    try {
      const snapshot = await getDocs(
        query(
          collection(firestore, 'decisions'),
          where('projectId', '==', projectId),
          orderBy('updatedAt', 'desc'),
        ),
      )
      return snapshot.docs.map(mapDecisionDoc)
    } catch (error) {
      console.error('[decisionService.listByProject] failed', {
        projectId,
        code:
          typeof error === 'object' && error !== null && 'code' in error
            ? (error as { code?: unknown }).code
            : undefined,
        message: error instanceof Error ? error.message : String(error),
      })
      throw error
    }
  },
  async create(input: CreateDecisionInput, actorRole: Role): Promise<Decision> {
    if (actorRole !== 'designer') {
      return Promise.reject(new Error('Only designers can create decisions'))
    }

    if (!db) {
      return Promise.reject(new Error('Firestore is not configured'))
    }

    const project = await projectService.getById(input.projectId)
    if (!project) {
      return Promise.reject(new Error('Project not found'))
    }

    const decisionRef = await addDoc(
      collection(db, 'decisions'),
      removeUndefinedFields({
        projectId: input.projectId,
        studioId: project.studioId,
        title: input.title.trim(),
        description: input.description.trim(),
        image: normalizeOptionalText(input.image),
        attachmentUrl: normalizeOptionalText(input.attachmentUrl),
        attachmentName: normalizeOptionalText(input.attachmentName),
        attachmentType: input.attachmentType,
        status: 'ממתין לאישור' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: actorRole,
        updatedBy: actorRole,
        revision: 1,
      }),
    )

    const created = await getDecisionOrThrow(decisionRef.id)
    emitDecisionChange()

    const activity = await activityService.create({
      projectId: created.projectId,
      type: 'decision-created',
      message: `נוצרה החלטה חדשה לאישור: ${created.title}`,
      createdBy: actorRole,
      visibleTo: ['client'],
    })
    await notificationService.createFromActivity({
      ...activity,
      visibleTo: ['client'],
    })

    return resolve(cloneDecision(created))
  },
  async update(
    id: string,
    patch: UpdateDecisionInput,
    actorRole: Role,
  ): Promise<Decision> {
    if (actorRole !== 'designer') {
      return Promise.reject(new Error('Only designers can update decisions'))
    }

    if (!db) {
      return Promise.reject(new Error('Firestore is not configured'))
    }
    const firestore = db

    const current = await getDecisionOrThrow(id)
    if (current.status === 'אושר') {
      return Promise.reject(
        new Error('Approved decisions cannot be edited. Delete and create a new one.'),
      )
    }

    const wasChangeRequested = current.status === 'נדרש שינוי'
    const nextImage = Object.prototype.hasOwnProperty.call(patch, 'image')
      ? normalizeOptionalText(patch.image)
      : current.image
    const nextAttachmentUrl = Object.prototype.hasOwnProperty.call(
      patch,
      'attachmentUrl',
    )
      ? normalizeOptionalText(patch.attachmentUrl)
      : current.attachmentUrl
    const nextAttachmentName = Object.prototype.hasOwnProperty.call(
      patch,
      'attachmentName',
    )
      ? normalizeOptionalText(patch.attachmentName)
      : current.attachmentName
    const nextAttachmentType = Object.prototype.hasOwnProperty.call(
      patch,
      'attachmentType',
    )
      ? patch.attachmentType ?? undefined
      : current.attachmentType

    const updated: Decision = {
      ...current,
      title: patch.title?.trim() || current.title,
      description: patch.description?.trim() || current.description,
      image: nextImage,
      attachmentUrl: nextAttachmentUrl,
      attachmentName: nextAttachmentName,
      attachmentType: nextAttachmentType,
      status: wasChangeRequested ? 'ממתין לאישור' : current.status,
      updatedAt: new Date().toISOString(),
      updatedBy: actorRole,
      revision: (current.revision ?? 1) + 1,
      changeRequestComment: wasChangeRequested
        ? undefined
        : current.changeRequestComment,
      changeRequestedAt: wasChangeRequested
        ? undefined
        : current.changeRequestedAt,
      changeRequestedBy: wasChangeRequested
        ? undefined
        : current.changeRequestedBy,
    }

    const mediaChanged =
      current.image !== updated.image ||
      current.attachmentUrl !== updated.attachmentUrl
    if (mediaChanged) {
      const preservedUrls = new Set([updated.image, updated.attachmentUrl])
      ;[current.image, current.attachmentUrl].forEach((url) => {
        if (!url || preservedUrls.has(url)) return
        revokeLocalObjectUrl(url)
      })
    }

    await updateDoc(
      doc(firestore, 'decisions', id),
      removeUndefinedFields({
        title: updated.title,
        description: updated.description,
        image: updated.image ?? null,
        attachmentUrl: updated.attachmentUrl ?? null,
        attachmentName: updated.attachmentName ?? null,
        attachmentType: updated.attachmentType ?? null,
        status: updated.status,
        updatedAt: serverTimestamp(),
        updatedBy: actorRole,
        revision: updated.revision,
        changeRequestComment: updated.changeRequestComment ?? null,
        changeRequestedAt: updated.changeRequestedAt ? serverTimestamp() : null,
        changeRequestedBy: updated.changeRequestedBy ?? null,
      }),
    )
    emitDecisionChange()

    if (wasChangeRequested) {
      const activity = await activityService.create({
        projectId: updated.projectId,
        type: 'decision-updated-for-approval',
        message: `המעצבת עדכנה החלטה לאישור מחדש: ${updated.title}`,
        createdBy: actorRole,
        visibleTo: ['designer', 'client'],
      })
      await notificationService.createFromActivity({
        ...activity,
        visibleTo: ['client'],
      })
    }

    return getDecisionOrThrow(id)
  },
  async delete(id: string, actorRole: Role): Promise<void> {
    if (actorRole !== 'designer') {
      return Promise.reject(new Error('Only designers can delete decisions'))
    }

    if (!db) {
      return Promise.reject(new Error('Firestore is not configured'))
    }
    const firestore = db

    const existing = await getDecisionOrThrow(id)

    revokeDecisionObjectUrls(existing)
    await deleteDoc(doc(firestore, 'decisions', id))

    emitDecisionChange()
    return resolve(undefined)
  },
  async approve(id: string, actorRole: Role): Promise<Decision> {
    if (actorRole !== 'client') {
      return Promise.reject(new Error('Only clients can approve decisions'))
    }

    if (!db) {
      return Promise.reject(new Error('Firestore is not configured'))
    }
    const firestore = db

    const current = await getDecisionOrThrow(id)
    if (current.status === 'אושר') {
      return resolve(cloneDecision(current))
    }

    await updateDoc(
      doc(firestore, 'decisions', id),
      {
        status: 'אושר',
        approvedAt: serverTimestamp(),
        approvedBy: actorRole,
        updatedAt: serverTimestamp(),
        updatedBy: actorRole,
        revision: (current.revision ?? 1) + 1,
        changeRequestComment: null,
        changeRequestedAt: null,
        changeRequestedBy: null,
      },
    )
    emitDecisionChange()

    const updated = await getDecisionOrThrow(id)

    const activity = await activityService.create({
      projectId: updated.projectId,
      type: 'decision-approved',
      message: `הלקוח אישר את ההחלטה: ${updated.title}`,
      createdBy: actorRole,
      visibleTo: ['designer'],
    })
    await notificationService.createFromActivity({
      ...activity,
      visibleTo: ['designer'],
    })

    return resolve(cloneDecision(updated))
  },
  async requestChanges(
    id: string,
    comment: string,
    actorRole: Role,
  ): Promise<Decision> {
    if (actorRole !== 'client') {
      return Promise.reject(
        new Error('Only clients can request decision changes'),
      )
    }

    if (!db) {
      return Promise.reject(new Error('Firestore is not configured'))
    }
    const firestore = db

    const trimmedComment = comment.trim()
    if (!trimmedComment) {
      return Promise.reject(new Error('Change request comment is required'))
    }

    const current = await getDecisionOrThrow(id)
    if (current.status !== 'ממתין לאישור') {
      return Promise.reject(
        new Error('Change requests can only be submitted while pending approval'),
      )
    }

    await updateDoc(
      doc(firestore, 'decisions', id),
      {
        status: 'נדרש שינוי',
        changeRequestComment: trimmedComment,
        changeRequestedAt: serverTimestamp(),
        changeRequestedBy: actorRole,
        updatedAt: serverTimestamp(),
        updatedBy: actorRole,
        revision: (current.revision ?? 1) + 1,
      },
    )

    const updated = await getDecisionOrThrow(id)
    emitDecisionChange()

    const activity = await activityService.create({
      projectId: updated.projectId,
      type: 'decision-change-requested',
      message: `הלקוח ביקש שינוי בהחלטה: ${updated.title}`,
      createdBy: actorRole,
      visibleTo: ['designer'],
    })
    await notificationService.createFromActivity({
      ...activity,
      visibleTo: ['designer'],
    })

    return resolve(cloneDecision(updated))
  },
  async updateChangeRequestComment(
    id: string,
    comment: string,
    actorRole: Role,
  ): Promise<Decision> {
    if (actorRole !== 'client') {
      return Promise.reject(
        new Error('Only clients can update change request comments'),
      )
    }

    if (!db) {
      return Promise.reject(new Error('Firestore is not configured'))
    }
    const firestore = db

    const trimmedComment = comment.trim()
    if (!trimmedComment) {
      return Promise.reject(new Error('Change request comment is required'))
    }

    const current = await getDecisionOrThrow(id)
    if (current.status === 'אושר') {
      return Promise.reject(
        new Error('Approved decisions cannot update change request comments'),
      )
    }
    if (current.status !== 'נדרש שינוי') {
      return Promise.reject(
        new Error('Change request comment can be edited only in change requested status'),
      )
    }

    await updateDoc(
      doc(firestore, 'decisions', id),
      {
        changeRequestComment: trimmedComment,
        changeRequestedAt: serverTimestamp(),
        changeRequestedBy: actorRole,
        updatedAt: serverTimestamp(),
        updatedBy: actorRole,
        revision: (current.revision ?? 1) + 1,
      },
    )

    const updated = await getDecisionOrThrow(id)
    emitDecisionChange()

    const activity = activityService.create({
      projectId: updated.projectId,
      type: 'decision-change-requested',
      message: `הלקוח עדכן את הערת השינוי בהחלטה: ${updated.title}`,
      createdBy: actorRole,
      visibleTo: ['designer'],
    })
    void activity.then((nextActivity) =>
      notificationService.createFromActivity({
        ...nextActivity,
        visibleTo: ['designer'],
      }),
    )

    return resolve(cloneDecision(updated))
  },
  async clearChangeRequestComment(
    id: string,
    actorRole: Role,
  ): Promise<Decision> {
    if (actorRole !== 'client') {
      return Promise.reject(
        new Error('Only clients can clear change request comments'),
      )
    }

    if (!db) {
      return Promise.reject(new Error('Firestore is not configured'))
    }
    const firestore = db

    const current = await getDecisionOrThrow(id)
    if (current.status === 'אושר') {
      return Promise.reject(
        new Error('Approved decisions cannot clear change request comments'),
      )
    }
    if (current.status !== 'נדרש שינוי') {
      return Promise.reject(
        new Error('Change request comment can be cleared only in change requested status'),
      )
    }

    await updateDoc(
      doc(firestore, 'decisions', id),
      {
        status: 'ממתין לאישור',
        changeRequestComment: null,
        changeRequestedAt: null,
        changeRequestedBy: null,
        updatedAt: serverTimestamp(),
        updatedBy: actorRole,
        revision: (current.revision ?? 1) + 1,
      },
    )

    const updated = await getDecisionOrThrow(id)
    emitDecisionChange()

    const activity = activityService.create({
      projectId: updated.projectId,
      type: 'decision-change-requested',
      message: `הלקוח ביטל את בקשת השינוי בהחלטה: ${updated.title}`,
      createdBy: actorRole,
      visibleTo: ['designer'],
    })
    void activity.then((nextActivity) =>
      notificationService.createFromActivity({
        ...nextActivity,
        visibleTo: ['designer'],
      }),
    )

    return resolve(cloneDecision(updated))
  },
  async listPendingCount(options: ListPendingCountOptions): Promise<number> {
    if (!db) throw new Error('Firestore is not configured')
    const firestore = db

    const scopedProjectIds = await resolveDecisionScopeProjectIds(options.projectIds)
    if (scopedProjectIds.length === 0) {
      return 0
    }

    try {
      const snapshots = scopedProjectIds.length
        ? await Promise.all(
            chunkArray(scopedProjectIds, 10).map((chunk) =>
              getDocs(
                query(
                  collection(firestore, 'decisions'),
                  where('projectId', 'in', chunk),
                ),
              ),
            ),
          )
        : [await getDocs(collection(firestore, 'decisions'))]

      const decisions = snapshots.flatMap((snapshot) =>
        snapshot.docs.map(mapDecisionDoc),
      )
      return decisions.filter((decision) => decision.status !== 'אושר').length
    } catch (error) {
      console.error('[decisionService.listPendingCount] failed', {
        projectIdsCount: scopedProjectIds.length,
        code:
          typeof error === 'object' && error !== null && 'code' in error
            ? (error as { code?: unknown }).code
            : undefined,
        message: error instanceof Error ? error.message : String(error),
      })
      throw error
    }
  },
  async listRecentClientRequests(
    limit = 5,
    projectIds?: string[],
  ): Promise<Decision[]> {
    if (!db) throw new Error('Firestore is not configured')
    const firestore = db

    const scopedProjectIds = await resolveDecisionScopeProjectIds(projectIds)
    if (scopedProjectIds.length === 0) {
      return []
    }

    try {
      const snapshots = await Promise.all(
        chunkArray(scopedProjectIds, 10).map((chunk) =>
          getDocs(
            query(
              collection(firestore, 'decisions'),
              where('projectId', 'in', chunk),
              where('status', '==', 'נדרש שינוי'),
            ),
          ),
        ),
      )

      return snapshots
        .flatMap((snapshot) => snapshot.docs.map(mapDecisionDoc))
        .filter((decision) => Boolean(decision.changeRequestComment))
        .sort((left, right) => {
          const leftTime = new Date(left.changeRequestedAt ?? left.updatedAt).getTime()
          const rightTime = new Date(right.changeRequestedAt ?? right.updatedAt).getTime()
          return rightTime - leftTime
        })
        .slice(0, limit)
    } catch (error) {
      console.error('[decisionService.listRecentClientRequests] failed', {
        projectIdsCount: scopedProjectIds.length,
        code:
          typeof error === 'object' && error !== null && 'code' in error
            ? (error as { code?: unknown }).code
            : undefined,
        message: error instanceof Error ? error.message : String(error),
      })
      throw error
    }
  },
  subscribeByProject(projectId: string, listener: () => void): () => void {
    if (!db) {
      return () => undefined
    }

    const firestore = db
    const normalizedProjectId = projectId.trim()
    if (!normalizedProjectId) {
      return () => undefined
    }

    return onSnapshot(
      query(
        collection(firestore, 'decisions'),
        where('projectId', '==', normalizedProjectId),
      ),
      () => {
        listener()
      },
      (error) => {
        console.error('[decisionService.subscribeByProject] Firestore subscription error', {
          projectId: normalizedProjectId,
          code: error.code,
          message: error.message,
        })
      },
    )
  },
  subscribeByProjects(projectIds: string[], listener: () => void): () => void {
    if (!db) {
      return () => undefined
    }

    const firestore = db
    const normalizedProjectIds = Array.from(
      new Set(projectIds.map((projectId) => projectId.trim()).filter(Boolean)),
    )
    if (normalizedProjectIds.length === 0) {
      return () => undefined
    }

    const unsubscribes = chunkArray(normalizedProjectIds, 10).map((chunk) =>
      onSnapshot(
        query(
          collection(firestore, 'decisions'),
          where('projectId', 'in', chunk),
        ),
        () => {
          listener()
        },
        (error) => {
          console.error('[decisionService.subscribeByProjects] Firestore subscription error', {
            projectIds: chunk,
            code: error.code,
            message: error.message,
          })
        },
      ),
    )

    return () => {
      unsubscribes.forEach((unsubscribe) => unsubscribe())
    }
  },
  subscribe(listener: () => void): () => void {
    decisionListeners.add(listener)

    if (!db) {
      return () => {
        decisionListeners.delete(listener)
      }
    }

    let cancelled = false
    let unsubscribeScoped: () => void = () => undefined

    void resolveDecisionScopeProjectIds()
      .then((projectIds) => {
        if (cancelled) {
          return
        }
        unsubscribeScoped = this.subscribeByProjects(projectIds, listener)
      })
      .catch((error) => {
        console.error('[decisionService.subscribe] failed to resolve project scope', {
          code:
            typeof error === 'object' && error !== null && 'code' in error
              ? (error as { code?: unknown }).code
              : undefined,
          message: error instanceof Error ? error.message : String(error),
        })
      })

    return () => {
      cancelled = true
      decisionListeners.delete(listener)
      unsubscribeScoped()
    }
  },
}

// Backend / APS Viewer configuration.
// The Flask server + APS Viewer run separately from this frontend.
export const BACKEND_URL = 'http://127.0.0.1:5000'
export const VIEWER_URL = `${BACKEND_URL}/viewer`
