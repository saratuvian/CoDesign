// ============================================================================
// CoDesign - Domain Types
// Shared types used across mock data, services, and UI components.
// ============================================================================

export type UserRole = 'designer' | 'client'

export type Role = UserRole

export interface UserProfile {
  uid: string
  email: string
  displayName: string
  phone?: string
  role: UserRole
  studioId: string
  createdAt?: string
  updatedAt?: string
}

export type ProjectStatus =
  | 'אפיון'
  | 'בעיצוב'
  | 'בביצוע'
  | 'הדמיות'
  | 'מסירה'
  | 'הושלם'

export interface Client {
  id: string
  studioId: string
  fullName: string
  phone: string
  email?: string
  companyName?: string
  notes?: string
  linkedUserUid?: string
  createdAt: string
  updatedAt?: string
}

export type PhaseKey =
  | 'characterization'
  | 'moodboard'
  | 'visualization'
  | 'decisions'
  | 'delivery'

export interface Phase {
  key: PhaseKey
  label: string
  progress: number // 0-100
}

export interface Project {
  id: string
  studioId: string
  name: string
  status: ProjectStatus
  updatedAt: string
  coverImage?: string
  location?: string
  budgetPlanned: number
  budgetUsed: number
  phases: Phase[]
  nextPhaseNote: string
}

export interface ProjectClient {
  id: string
  studioId: string
  projectId: string
  clientId: string
  createdAt: string
  updatedAt?: string
}

export interface ProjectMember {
  id: string
  studioId: string
  projectId: string
  userUid: string
  role: UserRole
  clientId?: string
  isActive: boolean
  createdAt: string
  updatedAt?: string
}

export type ExpenseStatus = 'ממתין' | 'הוזמן' | 'שולם'

export type ExpenseCategory =
  | 'ריהוט'
  | 'תאורה'
  | 'חומרי גמר'
  | 'עבודה / קבלן'
  | 'טקסטיל'
  | 'סטיילינג'
  | 'שונות'

export interface Meeting {
  id: string
  projectId: string
  clientIds?: string[]
  date: string
  time: string
  type: string
  durationMinutes: number
  status: 'מתוכננת' | 'בוצעה' | 'בוטלה'
  clientResponse: 'ממתין לאישור' | 'אושר' | 'בקשת שינוי'
  location?: string
  notes?: string
  summary?: string
  followUps?: string[]
  clientResponseComment?: string
  clientResponseAt?: string
  proposedDate?: string
  proposedTime?: string
  timeChangeRequestComment?: string
  timeChangeRequestedAt?: string
  cancelReason?: string
  completedAt?: string
  createdAt: string
  updatedAt: string
  createdBy: Role
  updatedBy: Role
}

export type FileKind = 'תוכניות' | 'Moodboard' | 'חשבוניות' | 'חוזים' | 'מסמכים'

export interface ProjectFile {
  id: string
  projectId: string
  name: string
  kind: FileKind
  uploadDate: string
  status: 'חדש' | 'נצפה' | 'מאושר'
  uploadedBy: Role
  visibleTo: Role[]
  deletedFor: Role[]
  fileUrl?: string
  storagePath?: string
  localObjectUrl?: string
  mimeType?: string
  originalFileName?: string
  sizeBytes?: number
}

export type ActivityEventType =
  | 'file-uploaded'
  | 'visualization-uploaded'
  | 'meeting-created'
  | 'meeting-updated'
  | 'meeting-cancelled'
  | 'meeting-completed'
  | 'meeting-summary-updated'
  | 'meeting-attendance-approved'
  | 'meeting-time-change-requested'
  | 'meeting-proposed-time-approved'
  | 'meeting-rescheduled'
  | 'meeting-deleted'
  | 'decision-change-requested'
  | 'decision-updated-for-approval'
  | 'decision-created'
  | 'decision-approved'
  | 'decision-deleted'
  | 'expense-created'
  | 'expense-updated'
  | 'expense-deleted'
  | 'expense-paid'
  | 'budget-overrun'

export interface Activity {
  id: string
  projectId: string
  type: ActivityEventType
  message: string
  createdAt: string
  createdBy: Role
  visibleTo: Role[]
  recipientUid?: string
}

export type NotificationEventType = ActivityEventType

export interface Notification {
  id: string
  projectId: string
  activityId?: string
  type: NotificationEventType
  message: string
  createdAt: string
  recipientRole: Role
  recipientUid?: string
  read: boolean
}

export type DashboardDismissalItemType =
  | 'upcoming-meeting'
  | 'pending-decision'
  | 'budget-overrun-project'
  | 'dashboard-activity-update'

export interface DashboardDismissal {
  id: string
  userUid: string
  itemType: DashboardDismissalItemType
  itemId: string
  projectId?: string
  dismissedAt: string
}

export interface Visualization {
  id: string
  projectId: string
  name: string
  fileName: string
  type: 'DWG' | 'image' | 'pdf'
  version: string
  status: string
  createdAt: string
  viewerUrl?: string
  previewImage?: string
  fileUrl?: string
  storagePath?: string
  mimeType?: string
  sizeBytes?: number
  originalFileName?: string
}

export interface Expense {
  id: string
  projectId: string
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
  createdAt: string
  updatedAt: string
  createdBy: Role
  createdByUid?: string
  createdByName?: string
  updatedBy?: Role
  updatedByUid?: string
  updatedByName?: string
}

export type DecisionStatus = 'ממתין לאישור' | 'אושר' | 'נדרש שינוי'
export type DecisionAttachmentType = 'image' | 'pdf' | 'document'

export interface Decision {
  id: string
  projectId: string
  studioId?: string
  title: string
  description: string
  image?: string
  attachmentUrl?: string
  attachmentName?: string
  attachmentType?: DecisionAttachmentType
  status: DecisionStatus
  createdAt: string
  updatedAt: string
  createdBy: Role
  updatedBy: Role
  approvedAt?: string
  approvedBy?: Role
  changeRequestComment?: string
  changeRequestedAt?: string
  changeRequestedBy?: Role
  revision?: number
}

export interface ChatMessage {
  id: string
  author: 'client' | 'assistant'
  text: string
}
