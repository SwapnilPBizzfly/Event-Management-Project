import React from 'react';
import AdminDashboard from './AdminDashboard';
import AdminManagement from './AdminManagement';
import AdminReports from './AdminReports';
import AdminSettings from './AdminSettings';
import AdminPayments from './AdminPayments';

// Named wrappers keep the lazy route table readable while preserving the
// existing screen modules.
export const AdminDashboardPage = () => <AdminDashboard/>;
export const AdminManagementPage = (props) => <AdminManagement {...props}/>;
export const AdminReportsPage = () => <AdminReports/>;
export const AdminSettingsPage = () => <AdminSettings/>;
export const AdminPaymentsPage = () => <AdminPayments/>;
