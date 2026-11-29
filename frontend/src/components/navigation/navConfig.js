import {
  Activity,
  Bell,
  CalendarDays,
  CalendarPlus,
  ClipboardList,
  Compass,
  CreditCard,
  LayoutDashboard,
  MessageSquareText,
  QrCode,
  Ticket,
  Users,
} from 'lucide-react';
import { isOrganizer } from '../../utils/roles';

export const SIDEBAR_STORAGE_KEY = 'eventora.sidebar.collapsed';

export const ROLE_LABELS = {
  ORGANIZER: { label: 'Organizer', workspace: 'Organizer workspace' },
  PARTICIPANT: { label: 'Participant', workspace: 'Participant workspace' },
};

function organizerNav() {
  return [
    {
      id: 'overview',
      label: 'Overview',
      items: [
        { label: 'Dashboard', to: '/organizer/dashboard', icon: LayoutDashboard, end: true },
      ],
    },
    {
      id: 'events',
      label: 'Event Management',
      items: [
        { label: 'Events', to: '/organizer/events', icon: CalendarDays, end: true },
        { label: 'Create Event', to: '/organizer/events/create', icon: CalendarPlus, end: true },
        { label: 'Participants', to: '/organizer/participants', icon: Users },
        { label: 'Ticket Types', to: '/organizer/tickets', icon: Ticket, end: true },
        { label: 'Ticket Check-in', to: '/organizer/tickets/verify', icon: QrCode, end: true },
      ],
    },
    {
      id: 'finance',
      label: 'Finance',
      items: [
        { label: 'Payments & Orders', to: '/organizer/finance', icon: CreditCard, end: true },
      ],
    },
    {
      id: 'activity',
      label: 'Activity',
      items: [
        { label: 'History', to: '/organizer/history', icon: Activity },
        { label: 'Notifications', to: '/organizer/notifications', icon: Bell },
        { label: 'Feedback', to: '/organizer/feedback', icon: MessageSquareText },
      ],
    },
  ];
}

function participantNav() {
  return [
    {
      id: 'overview',
      label: 'Overview',
      items: [
        { label: 'Dashboard', to: '/participant/dashboard', icon: LayoutDashboard, end: true },
      ],
    },
    {
      id: 'events',
      label: 'Events',
      items: [
        { label: 'Browse Events', to: '/participant/events', icon: Compass, end: true },
        { label: 'My Registrations', to: '/participant/registrations', icon: ClipboardList },
        { label: 'My Tickets', to: '/participant/tickets', icon: Ticket },
      ],
    },
    {
      id: 'finance',
      label: 'Finance',
      items: [
        { label: 'Payments', to: '/participant/payments', icon: CreditCard },
      ],
    },
    {
      id: 'activity',
      label: 'Activity',
      items: [
        { label: 'Notifications', to: '/participant/notifications', icon: Bell },
      ],
    },
  ];
}

export function getNavigationForRole(role) {
  if (isOrganizer(role)) return organizerNav();
  return participantNav();
}

export const ORGANIZER_ACCOUNT_PATH = '/organizer/account';

export function getAccountPath(role) {
  return isOrganizer(role) ? ORGANIZER_ACCOUNT_PATH : '/participant/account';
}

export function getProfilePath(role) {
  return isOrganizer(role) ? ORGANIZER_ACCOUNT_PATH : '/participant/account?section=profile';
}

export function getSettingsPath(role) {
  return isOrganizer(role) ? ORGANIZER_ACCOUNT_PATH : '/participant/account';
}

export function getRoleMeta(role) {
  return ROLE_LABELS[role] || { label: 'Member', workspace: 'Eventora workspace' };
}

/* Alias routes render the same screens as their canonical navigation paths.
 * Normalising them keeps the sidebar indicator accurate on every page. */
const PATH_ALIASES = [
  [/^\/organizer\/(attendance|attendees)$/, '/organizer/participants'],
  [/^\/organizer\/events\/[^/]+\/(participants|attendance|attendees)$/, '/organizer/participants'],
  [/^\/organizer\/events\/edit\/[^/]+$/, '/organizer/events'],
  [/^\/organizer\/events\/[^/]+\/edit$/, '/organizer/events'],
  [/^\/organizer\/events\/(?!create$)[^/]+$/, '/organizer/events'],
  [/^\/participant\/(history|completed|cancelled|missed)$/, '/participant/registrations'],
  [/^\/organizer\/(profile|settings)$/, '/organizer/account'],
  [/^\/participant\/(profile|settings)$/, '/participant/account'],
  [/^\/participant\/events\/[^/]+$/, '/participant/events'],
];

function canonicalPath(pathname) {
  const match = PATH_ALIASES.find(([pattern]) => pattern.test(pathname));
  return match ? match[1] : pathname;
}

export function isNavItemActive(pathname, item) {
  const current = canonicalPath(pathname);
  if (item.end) return current === item.to;
  if (current === item.to) return true;
  return current.startsWith(`${item.to}/`);
}

export function isGroupActive(pathname, group) {
  return group.items.some((item) => isNavItemActive(pathname, item));
}
