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
  Settings,
  Ticket,
  UserRound,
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
        { label: 'Ticket Types', to: '/organizer/tickets', icon: Ticket },
        { label: 'Ticket Check-in', to: '/organizer/tickets/verify', icon: QrCode },
        { label: 'Profile', to: '/organizer/profile', icon: UserRound },
        { label: 'Feedback', to: '/organizer/feedback', icon: MessageSquareText },
        { label: 'Settings', to: '/organizer/settings', icon: Settings },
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

export function getProfilePath(role) {
  return isOrganizer(role) ? '/organizer/profile' : '/participant/profile';
}

export function getSettingsPath(role) {
  return isOrganizer(role) ? '/organizer/settings' : '/participant/settings';
}

export function getRoleMeta(role) {
  return ROLE_LABELS[role] || { label: 'Member', workspace: 'Eventora workspace' };
}

/* Alias routes render the same screens as their canonical navigation paths.
 * Normalising them keeps the sidebar indicator accurate on every page. */
const PATH_ALIASES = [
  [/^\/organizer\/(attendance|attendees)$/, '/organizer/participants'],
  [/^\/organizer\/events\/[^/]+\/(participants|attendance|attendees)$/, '/organizer/participants'],
  [/^\/organizer\/events\/[^/]+\/edit$/, '/organizer/events'],
  [/^\/organizer\/events\/(?!create$)[^/]+$/, '/organizer/events'],
  [/^\/participant\/(history|completed|cancelled|missed)$/, '/participant/registrations'],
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
