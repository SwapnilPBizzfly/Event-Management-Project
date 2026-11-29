import React from 'react';

/**
 * Mobile drawer behavior is applied by DashboardLayout + Sidebar CSS classes.
 * This component provides the semantic overlay hook for the mobile drawer.
 */
export default function MobileSidebarDrawer({ open, onClose }) {
  if (!open) return null;
  return (
    <button
      type="button"
      className="dashboard-scrim"
      aria-label="Close navigation"
      onClick={onClose}
    />
  );
}
