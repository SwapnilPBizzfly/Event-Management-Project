import React, { Suspense, lazy } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import DashboardLayout from '../components/dashboard/DashboardLayout';
import MainNavigation from '../components/layout/MainNavigation';
import { ProtectedRoute, RoleBasedRoute } from '../components/common/ProtectedRoute';
import { LoadingState } from '../components/common/ui';
import { useAuth } from '../hooks/useAuth';
import { isOrganizer } from '../utils/roles';
import HomePage from '../pages/participant/HomePage';
import BrowseEvents from '../pages/participant/BrowseEvents';
import { Empty, Unauthorized } from '../pages/auth/PlatformPages';

// Route-level chunks: the public homepage stays in the initial bundle for a
// fast first paint; dashboards, forms and settings load only when requested.
const OrganizerProfile = lazy(() => import('../pages/profile/OrganizerProfile'));
const ParticipantProfile = lazy(() => import('../pages/profile/ParticipantProfile'));
const ProfilePage = lazy(() => import('../pages/profile/ProfilePage'));
const OrganizerSettings = lazy(() => import('../pages/settings/OrganizerSettings'));
const ParticipantSettings = lazy(() => import('../pages/settings/ParticipantSettings'));
const AuthPage = lazy(() => import('../pages/auth/AuthPage'));
const NotificationsPage = lazy(() => import('../pages/participant/NotificationsPage'));
const ParticipantDashboard = lazy(() => import('../pages/participant/ParticipantDashboard'));
const ParticipantEventDetails = lazy(() => import('../pages/participant/ParticipantEventDetails'));
const CheckoutPage = lazy(() => import('../pages/participant/CheckoutPage'));
const PaymentResultPage = lazy(() => import('../pages/participant/PaymentResultPage'));
const ParticipantPayments = lazy(() => import('../pages/participant/ParticipantPayments'));
const ParticipantTickets = lazy(() => import('../pages/participant/ParticipantTickets'));
const OrganizerEventForm = lazy(() => import('../pages/organizer/OrganizerEventForm'));
const OrganizerParticipants = lazy(() => import('../pages/organizer/OrganizerParticipants'));
const OrganizerFinance = lazy(() => import('../pages/organizer/OrganizerFinance'));
const OrganizerTickets = lazy(() => import('../pages/organizer/OrganizerTickets'));
const OrganizerTicketVerification = lazy(() => import('../pages/organizer/OrganizerTicketVerification'));
const organizerPage = (name) => lazy(() => import('../pages/organizer/OrganizerPages')
  .then((module) => ({ default: module[name] })));
const Organizer = organizerPage('Organizer');
const ManageEvents = organizerPage('ManageEvents');
const OrganizerHistory = organizerPage('OrganizerHistory');
const OrganizerFeedback = organizerPage('OrganizerFeedback');

function DashboardRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading">Checking your session…</div>;
  return <Navigate to={isOrganizer(user?.role) ? '/organizer/dashboard' : '/participant/dashboard'} replace/>;
}

function DashboardRedirectSettings() {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading">Checking your session…</div>;
  return <Navigate to={isOrganizer(user?.role) ? '/organizer/settings' : '/participant/settings'} replace/>;
}

const organizerShell = <ProtectedRoute><RoleBasedRoute roles={['ORGANIZER']}><DashboardLayout/></RoleBasedRoute></ProtectedRoute>;
const participantShell = <ProtectedRoute><RoleBasedRoute roles={['PARTICIPANT']}><DashboardLayout/></RoleBasedRoute></ProtectedRoute>;

export default function AppRoutes() {
  return <><MainNavigation/><Suspense fallback={<div className="page-shell route-loading"><LoadingState label="Loading page…"/></div>}><Routes>
    <Route path="/" element={<HomePage/>}/>
    <Route path="/events" element={<BrowseEvents/>}/>
    <Route path="/events/:id" element={<ParticipantEventDetails/>}/>
    <Route path="/login" element={<AuthPage mode="login"/>}/>
    <Route path="/register" element={<AuthPage mode="register"/>}/>
    <Route path="/register-organizer" element={<AuthPage mode="organizer"/>}/>
    <Route path="/dashboard" element={<DashboardRedirect/>}/>
    <Route path="/organizer" element={<Navigate to="/organizer/dashboard" replace/>}/>

    <Route element={organizerShell}>
      <Route path="/organizer/dashboard" element={<Organizer/>}/>
      <Route path="/organizer/events" element={<ManageEvents/>}/>
      <Route path="/organizer/events/create" element={<OrganizerEventForm/>}/>
      <Route path="/organizer/events/edit/:id" element={<OrganizerEventForm edit/>}/>
      <Route path="/organizer/events/:id/edit" element={<OrganizerEventForm edit/>}/>
      <Route path="/organizer/events/:id" element={<ParticipantEventDetails/>}/>
      <Route path="/organizer/participants" element={<OrganizerParticipants/>}/>
      <Route path="/organizer/attendance" element={<OrganizerParticipants/>}/>
      <Route path="/organizer/events/:id/participants" element={<OrganizerParticipants/>}/>
      <Route path="/organizer/events/:id/attendance" element={<OrganizerParticipants/>}/>
      <Route path="/organizer/attendees" element={<OrganizerParticipants/>}/>
      <Route path="/organizer/events/:id/attendees" element={<OrganizerParticipants/>}/>
      <Route path="/organizer/tickets" element={<OrganizerTickets/>}/>
      <Route path="/organizer/events/:id/tickets" element={<OrganizerTickets/>}/>
      <Route path="/organizer/history" element={<OrganizerHistory/>}/>
      <Route path="/organizer/feedback" element={<OrganizerFeedback/>}/>
      <Route path="/organizer/finance" element={<OrganizerFinance/>}/>
      <Route path="/organizer/tickets/verify" element={<OrganizerTicketVerification/>}/>
      <Route path="/organizer/notifications" element={<NotificationsPage/>}/>
      <Route path="/organizer/profile" element={<OrganizerProfile/>}/>
      <Route path="/organizer/settings" element={<OrganizerSettings/>}/>
    </Route>

    <Route element={participantShell}>
      <Route path="/participant/dashboard" element={<ParticipantDashboard/>}/>
      <Route path="/participant/events" element={<BrowseEvents/>}/>
      <Route path="/participant/events/:id" element={<ParticipantEventDetails/>}/>
      <Route path="/checkout/:eventId" element={<CheckoutPage/>}/>
      <Route path="/payments/result" element={<PaymentResultPage/>}/>
      <Route path="/participant/payments" element={<ParticipantPayments/>}/>
      <Route path="/participant/tickets" element={<ParticipantTickets/>}/>
      <Route path="/participant/registrations" element={<ParticipantDashboard historyOnly/>}/>
      <Route path="/participant/history" element={<ParticipantDashboard historyOnly/>}/>
      <Route path="/participant/completed" element={<ParticipantDashboard historyOnly initialFilter="completed"/>}/>
      <Route path="/participant/cancelled" element={<ParticipantDashboard historyOnly initialFilter="cancelled"/>}/>
      <Route path="/participant/missed" element={<ParticipantDashboard historyOnly initialFilter="missed"/>}/>
      <Route path="/participant/profile" element={<ParticipantProfile/>}/>
      <Route path="/participant/settings" element={<ParticipantSettings/>}/>
      <Route path="/participant/notifications" element={<NotificationsPage/>}/>
    </Route>

    <Route path="/notifications" element={<ProtectedRoute><NotificationsPage/></ProtectedRoute>}/>
    <Route path="/profile" element={<ProtectedRoute><ProfilePage/></ProtectedRoute>}/>
    <Route path="/settings" element={<ProtectedRoute><DashboardRedirectSettings/></ProtectedRoute>}/>
    <Route path="/events/new" element={<Navigate to="/organizer/events/create" replace/>}/>
    <Route path="/events/:id/edit" element={<Navigate to="/organizer/events" replace/>}/>
    <Route path="/events/:id/attendees" element={<Navigate to="/organizer/participants" replace/>}/>
    <Route path="/unauthorized" element={<Unauthorized/>}/>
    <Route path="*" element={<Empty title="No event here." body="That address seems to have wandered off." action={<Link className="btn btn-dark" to="/">Back home</Link>}/>}/>
  </Routes></Suspense></>;
}
