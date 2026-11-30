import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarDays, Download } from 'lucide-react';
import Footer from '../../components/common/Footer';
import EventCard from '../../components/common/EventCard';
import EventImage from '../../components/common/EventImage';
import ProfileCard from '../../components/dashboard/ProfileCard';
import ParticipantStats from '../../components/dashboard/participant/ParticipantStats';
import AttendanceOverview from '../../components/dashboard/participant/AttendanceOverview';
import RecentNotifications from '../../components/dashboard/participant/RecentNotifications';
import UpcomingRegistrations from '../../components/dashboard/participant/UpcomingRegistrations';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { eventService } from '../../services/eventService';
import { registrationService } from '../../services/registrationService';
import { downloadBlob } from '../../services/paymentService';
import {
  ConfirmationModal,
  DashboardHeader,
  EmptyState,
  ErrorState,
  LoadingState,
  Pagination,
  SearchFilter,
  Skeleton,
} from '../../components/common/ui';
import Modal from '../../components/common/Modal';
import { subscribeToNotifications } from '../../utils/notificationEvents';

const ended = (row) => new Date(row.event.endAt || row.event.eventDate) <= new Date();
function kind(row) {
  if (row.status === 'CANCELLED') return 'cancelled';
  if (row.event.status === 'CANCELLED') return 'event-cancelled';
  if (ended(row)) return row.attendance === 'ATTENDED' ? 'completed' : 'missed';
  return 'upcoming';
}
const canCancel = (row) => row.status === 'REGISTERED'
  && row.event.status !== 'CANCELLED'
  && new Date(row.event.eventDate) > new Date()
  && new Date(row.event.eventDate).getTime() - Date.now() >= 86400000
  && (!row.event.registrationDeadline || new Date(row.event.registrationDeadline) > new Date());

const FILTERS = [
  ['all', 'All registrations'],
  ['upcoming', 'Upcoming'],
  ['completed', 'Completed'],
  ['cancelled', 'Cancelled'],
  ['missed', 'Missed'],
  ['event-cancelled', 'Event cancelled'],
];

const PAYMENT_FILTERS = [
  ['', 'All payment statuses'],
  ['PENDING', 'Payment pending'],
  ['PAID', 'Paid'],
  ['NOT_REQUIRED', 'Free'],
  ['FAILED', 'Failed'],
  ['REFUNDED', 'Refunded'],
];

export default function ParticipantDashboard({ historyOnly = false, initialFilter = 'all' }) {
  const { user } = useAuth();
  const { formatDateTime, formatDateParts, formatCurrency } = useTheme();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState('');
  const [historyRows, setHistoryRows] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [pagination, setPagination] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const filter = historyOnly ? (params.get('filter') || initialFilter) : 'all';
  const focusedRegistrationId = historyOnly ? (params.get('registrationId') || '') : '';
  const [filterEvents, setFilterEvents] = useState([]);
  const [eventFilter, setEventFilter] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('');
  const [detail, setDetail] = useState(null);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError('');
    try {
      const [dashboard, browse, allEvents] = await Promise.all([
        api.get('/participant/dashboard'),
        eventService.list({ availableOnly: true, limit: 3 }).catch(() => ({ events: [] })),
        eventService.list({ limit: 100 }).catch(() => ({ events: [] })),
      ]);
      setOverview(dashboard.data.data);
      setRecommendations(browse.events || []);
      setFilterEvents(allEvents.events || []);
    } catch (error) {
      setOverviewError(error.message || 'Could not load your dashboard.');
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => subscribeToNotifications(() => loadOverview()), [loadOverview]);

  useEffect(() => {
    if (!historyOnly) return undefined;
    const timer = setTimeout(async () => {
      setHistoryLoading(true);
      setHistoryError('');
      try {
        const registrationStatus = filter === 'cancelled' ? 'CANCELLED' : '';
        const data = await registrationService.minePage({
          q: query,
          page,
          limit: 10,
          registrationId: focusedRegistrationId,
          eventId: eventFilter,
          paymentStatus: paymentStatusFilter,
          status: registrationStatus,
        });
        setHistoryRows(data.registrations);
        setPagination(data.pagination);
      } catch (error) {
        setHistoryError(error.message || 'Could not load your registrations.');
      } finally {
        setHistoryLoading(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [historyOnly, query, page, refresh, focusedRegistrationId, filter, eventFilter, paymentStatusFilter]);

  useEffect(() => {
    if (!historyOnly || !focusedRegistrationId || historyLoading) return;
    document.getElementById(`registration-${focusedRegistrationId}`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [historyOnly, focusedRegistrationId, historyLoading, historyRows]);

  async function cancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await registrationService.cancel(cancelTarget.id);
      toast('Registration cancelled and the seat released.');
      setCancelTarget(null);
      setDetail(null);
      setRefresh((value) => value + 1);
      await loadOverview();
    } catch (error) {
      setHistoryError(error.message || 'Could not cancel this registration.');
    } finally {
      setCancelling(false);
    }
  }

  async function openDetails(row) {
    setDetail({ loading: true, error: '' });
    try {
      const data = await registrationService.detail(row.id);
      setDetail({ loading: false, data });
    } catch (error) {
      setDetail({ loading: false, error: error.message || 'Could not load registration details.' });
    }
  }

  async function downloadConfirmation(row) {
    try {
      const url = await registrationService.confirmationBlob(row.id);
      downloadBlob(url, `${row.registrationNumber || 'registration'}-confirmation.pdf`);
      toast('Confirmation downloaded.');
    } catch (error) {
      toast(error.message || 'Could not download the confirmation.', 'error');
    }
  }

  const rows = historyOnly ? historyRows : (overview?.recentRegistrations || []);
  const visible = useMemo(() => rows.filter((row) => {
    if (!row?.event) return false;
    const matchesFilter = filter === 'all' || filter === kind(row);
    const text = `${row.event.title} ${row.event.eventType || ''} ${row.event.venueName || ''} ${row.event.location || ''} ${row.event.city || ''}`.toLowerCase();
    return matchesFilter && text.includes(query.toLowerCase());
  }), [rows, filter, query]);

  const profileUser = overview?.profile || user;
  const listLoading = historyOnly ? historyLoading : overviewLoading;

  return (
    <main className="page-shell participant-dashboard">
      <DashboardHeader
        eyebrow={historyOnly ? 'YOUR GATHERING HISTORY' : 'YOUR PLANS, ALL TOGETHER'}
        title={historyOnly ? 'Registration history' : 'My Dashboard'}
        description={!historyOnly && user?.name ? `Welcome back, ${user.name}.` : undefined}
        actions={<Link className="btn btn-primary" to="/participant/events">Browse events <CalendarDays size={16} aria-hidden="true" /></Link>}
      />

      {!historyOnly && (
        <>
          {overviewError && <ErrorState message={overviewError} onRetry={loadOverview} />}
          {overviewLoading && !overview ? (
            <div className="dashboard-profile-card participant-profile-skeleton" aria-busy="true"><Skeleton rows={2} /></div>
          ) : (
            <ProfileCard user={profileUser} />
          )}
          <ParticipantStats counts={overview?.counts} loading={overviewLoading} />
          <div className="participant-dashboard-grid">
            <AttendanceOverview attendance={overview?.attendance} loading={overviewLoading} />
            <RecentNotifications
              notifications={overview?.notifications || []}
              unreadCount={overview?.unreadCount || 0}
              loading={overviewLoading}
            />
          </div>
          <UpcomingRegistrations registrations={overview?.upcomingRegistrations || []} loading={overviewLoading} />
          <section className="participant-recommendations" aria-labelledby="participant-recommendations-title">
            <div className="section-heading">
              <div>
                <span className="eyebrow dark-eyebrow">DISCOVER</span>
                <h2 id="participant-recommendations-title">Events you might like.</h2>
              </div>
              <Link className="text-link" to="/participant/events">Browse all <ArrowRight size={14} /></Link>
            </div>
            {overviewLoading && !recommendations.length ? (
              <Skeleton rows={2} />
            ) : recommendations.length ? (
              <div className="event-grid">{recommendations.map((event) => <EventCard key={event.id} event={event} />)}</div>
            ) : (
              <EmptyState
                icon={CalendarDays}
                title="No open events right now."
                body="Check back soon for new Eventora events."
              />
            )}
          </section>
        </>
      )}

      {historyOnly && (
        <div className="participant-filter-tabs" role="tablist" aria-label="Registration filters">
          {FILTERS.map(([value, label]) => (
            <button
              type="button"
              role="tab"
              aria-selected={filter === value}
              className={filter === value ? 'active' : ''}
              key={value}
              onClick={() => { setParams({ filter: value }); setPage(1); }}
            >{label}</button>
          ))}
        </div>
      )}

      {historyOnly && (
        <div className="registration-filters">
          <label>
            Event
            <select value={eventFilter} onChange={(event) => { setEventFilter(event.target.value); setPage(1); }}>
              <option value="">All events</option>
              {filterEvents.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </label>
          <label>
            Payment status
            <select value={paymentStatusFilter} onChange={(event) => { setPaymentStatusFilter(event.target.value); setPage(1); }}>
              {PAYMENT_FILTERS.map(([value, label]) => <option key={value || 'all'} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
      )}

      {historyError && <ErrorState message={historyError} onRetry={() => setRefresh((value) => value + 1)} />}

      <div className="dash-subhead">
        <h2>{historyOnly ? 'Registration history' : 'Recent registrations'}</h2>
        <Link to="/participant/account?section=profile">Account & settings <span aria-hidden="true">→</span></Link>
      </div>
      <SearchFilter
        value={query}
        onChange={(value) => { setQuery(value); setPage(1); }}
        placeholder="Search events, venue, or city"
      />

      {listLoading ? (
        <LoadingState label="Loading registrations…" />
      ) : visible.length ? (
        <div className="reg-list">
          {visible.map((row) => {
            const status = kind(row);
            const labels = {
              upcoming: 'Registered',
              completed: 'Attended',
              missed: 'Missed',
              cancelled: 'Cancelled',
              'event-cancelled': 'Event cancelled',
            };
            const parts = formatDateParts(row.event.eventDate);
            const paymentMethodLabels = { AT_VENUE: 'Pay at venue', ONLINE: 'Online', FREE: 'Free' };
            const paymentStatusLabels = {
              NOT_REQUIRED: 'No payment required', PENDING: 'Payment pending', PAID: 'Paid',
              FAILED: 'Payment failed', REFUNDED: 'Refunded',
            };
            return (
              <article id={`registration-${row.id}`} className={`reg-row ${focusedRegistrationId === row.id ? 'is-focused' : ''}`} key={row.id}>
                <div className="reg-art">
                  <EventImage
                    src={row.event.imageUrl || `/api/events/${row.event.id}/image`}
                    alt={`Cover for ${row.event.title}`}
                    fallbackLabel={row.event.eventType || 'Event'}
                  />
                </div>
                <div className="reg-date">
                  <strong>{parts.day}</strong>
                  <span>{parts.month}</span>
                </div>
                <div className="reg-info">
                  <h3>{row.event.title}</h3>
                  <span><CalendarDays size={14} aria-hidden="true" />{formatDateTime(row.event.eventDate)}</span>
                  <span>{row.event.venueName || row.event.location}{row.event.city ? ` · ${row.event.city}` : ''}</span>
                  <small>Registered {formatDateTime(row.registeredAt)} · {row.participantName || `${row.firstName || ''} ${row.lastName || ''}`.trim() || row.emailSnapshot}</small>
                  <small>Registration ID: {row.registrationNumber || row.id}</small>
                  <small>
                    {row.ticketCategoryName || row.ticketCategory || 'Ticket'} · {row.quantity || 1} seat{(row.quantity || 1) === 1 ? '' : 's'} · {Number(row.totalAmount) > 0 ? formatCurrency(row.totalAmount) : 'Free'}
                  </small>
                  <small>{paymentMethodLabels[row.paymentMethod] || row.paymentMethod || '—'} · {paymentStatusLabels[row.paymentStatus] || row.paymentStatus || '—'}</small>
                </div>
                <span className={`status ${status === 'upcoming' ? 'status-live' : status === 'cancelled' ? 'status-cancel' : ''}`}>{labels[status]}</span>
                <div className="reg-actions">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => openDetails(row)}>Details</button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => downloadConfirmation(row)}><Download size={14} aria-hidden="true" /> Confirmation</button>
                  {canCancel(row) && <button type="button" className="btn btn-outline btn-sm" onClick={() => setCancelTarget(row)}>Cancel</button>}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState
          icon={CalendarDays}
          title={query ? 'No matching registrations.' : 'Nothing in this view yet.'}
          body={query ? 'Try another search.' : 'Browse events to find your next gathering.'}
          action={<Link className="btn btn-primary" to="/participant/events">Browse events</Link>}
        />
      )}

      {historyOnly && pagination && (
        <Pagination
          page={pagination.page}
          pages={Math.max(1, Math.ceil(pagination.total / pagination.limit))}
          total={pagination.total}
          limit={pagination.limit}
          onPage={setPage}
        />
      )}

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title="Registration details"
        description={detail?.data?.registration?.event?.title || ''}
        size="medium"
      >
        {detail?.loading && <LoadingState label="Loading registration details…" />}
        {detail?.error && <ErrorState message={detail.error} onRetry={() => detail?.data && openDetails(detail.data.registration)} />}
        {detail?.data && !detail.loading && (
          <div className="registration-details">
            <dl>
              <div><dt>Registration ID</dt><dd>{detail.data.registration.registrationNumber || detail.data.registration.id}</dd></div>
              <div><dt>Status</dt><dd>{detail.data.registration.status}</dd></div>
              <div><dt>Ticket category</dt><dd>{detail.data.registration.ticketCategoryName || 'Ticket'}</dd></div>
              <div><dt>Quantity</dt><dd>{detail.data.registration.quantity || 1}</dd></div>
              <div><dt>Total</dt><dd>{Number(detail.data.registration.totalAmount) > 0 ? formatCurrency(detail.data.registration.totalAmount) : 'Free'}</dd></div>
              <div><dt>Payment method</dt><dd>{detail.data.registration.paymentMethod || '—'}</dd></div>
              <div><dt>Payment status</dt><dd>{detail.data.registration.paymentStatus || '—'}</dd></div>
              <div><dt>Registered</dt><dd>{formatDateTime(detail.data.registration.registeredAt)}</dd></div>
              {detail.data.registration.orderId && <div><dt>Order</dt><dd><Link to={`/participant/payments?orderId=${detail.data.registration.orderId}`}>View payment details</Link></dd></div>}
            </dl>
            {detail.data.tickets?.length > 0 && (
              <div className="detail-tickets">
                <strong>Tickets</strong>
                <ul>{detail.data.tickets.map((ticket) => <li key={ticket.id}>{ticket.ticketNumber} · Seat {ticket.seatNumber || '—'} · {ticket.status}</li>)}</ul>
              </div>
            )}
            <div className="inline-actions">
              <button type="button" className="btn btn-dark" onClick={() => downloadConfirmation(detail.data.registration)}><Download size={14} aria-hidden="true" /> Download confirmation</button>
              <button type="button" className="btn btn-outline" onClick={() => setDetail(null)}>Close</button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmationModal
        open={Boolean(cancelTarget)}
        title="Cancel this registration?"
        description={cancelTarget ? `${cancelTarget.event.title} · ${formatDateTime(cancelTarget.event.eventDate)}. Your seat will be released to other attendees.` : ''}
        confirmLabel="Cancel registration"
        danger
        busy={cancelling}
        onConfirm={cancel}
        onCancel={() => setCancelTarget(null)}
      />
      <Footer />
    </main>
  );
}
