import { Calendar, Folder, LayoutDashboard, type LucideIcon, Settings, Users } from 'lucide-react'
import type { Role } from './types'

export interface NavItem {
  key: string
  label: string
  icon: LucideIcon
}

export const designerNav: NavItem[] = [
  { key: 'dashboard', label: 'דשבורד', icon: LayoutDashboard },
  { key: 'projects', label: 'פרויקטים', icon: Folder },
  { key: 'calendar', label: 'יומן', icon: Calendar },
  { key: 'clients', label: 'לקוחות', icon: Users },
  { key: 'settings', label: 'הגדרות', icon: Settings },
]

export const clientNav: NavItem[] = [
  { key: 'dashboard', label: 'הדשבורד שלי', icon: LayoutDashboard },
  { key: 'project', label: 'הפרויקטים שלי', icon: Folder },
]

export function navForRole(role: Role): NavItem[] {
  return role === 'designer' ? designerNav : clientNav
}
