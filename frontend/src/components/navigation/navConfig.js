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

export const SIDEBAR_STORAGE_KEY = 'eventora.sidebar.collapsed';

export const ROLE_LABELS = {
  ADMIN: { label: 'Organizer', workspace: 'Organizer workspace' },
  PARTICIPANT: { label: 'Participant', workspace: 'Participant workspace' },
  SUPER_ADMIN: { label: 'Super admin', workspace: 'Platform administration' },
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
        { label: 'Ticket types', to: '/organizer/tickets', icon: Ticket },
        { label: 'Ticket check-in', to: '/organizer/tickets/verify', icon: QrCode },
        { label: 'Feedback', to: '/organizer/feedback', icon: MessageSquareText },
      ],
    },
    {
      id: 'finance',
      label: 'Finance',
      items: [
        { label: 'Payments & orders', to: '/organizer/finance', icon: CreditCard, end: true },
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

function superAdminNav() {
  return [
    {
      id: 'overview',
      label: 'Overview',
      items: [{ label: 'Platform overview', to: '/admin/dashboard', icon: LayoutDashboard, end: true }],
    },
    {
      id: 'platform',
      label: 'Platform',
      items: [
        { label: 'Users', to: '/admin/users', icon: Users },
        { label: 'Organizers', to: '/admin/organizers', icon: Users },
        { label: 'Organizer applications', to: '/admin/organizer-applications', icon: ClipboardList },
        { label: 'Participants', to: '/admin/participants', icon: UserRound },
        { label: 'Events', to: '/admin/events', icon: CalendarDays },
        { label: 'Categories', to: '/admin/categories', icon: Ticket },
        { label: 'Registrations', to: '/admin/registrations', icon: ClipboardList },
      ],
    },
    {
      id: 'finance',
      label: 'Finance',
      items: [
        { label: 'Payments & refunds', to: '/admin/payments', icon: CreditCard, end: true },
      ],
    },
    {
      id: 'activity',
      label: 'Activity',
      items: [
        { label: 'Reports & analytics', to: '/admin/reports', icon: Activity },
      ],
    },
  ];
}

export function getNavigationForRole(role) {
  if (role === 'SUPER_ADMIN') return superAdminNav();
  if (role === 'ADMIN') return organizerNav();
  return participantNav();
}

export function getProfilePath(role) {
  if (role === 'SUPER_ADMIN') return '/admin/profile';
  return role === 'ADMIN' ? '/organizer/profile' : '/participant/profile';
}

export function getSettingsPath(role) {
  if (role === 'SUPER_ADMIN') return '/admin/settings';
  return role === 'ADMIN' ? '/organizer/settings' : '/participant/settings';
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
