import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Download, RefreshCw, Search } from 'lucide-react';
import { organizerService } from '../../services/organizerService';
import { downloadBlob } from '../../services/paymentService';
import { EmptyState, LoadingState, Pagination } from '../../components/common/ui';
import Modal from '../../components/common/Modal';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';

const REGISTRATION_STATUSES = [
  ['', 'All registration statuses'],
  ['REGISTERED', 'Registered'],
  ['CANCELLED', 'Cancelled'],
];

const PAYMENT_STATUSES = [
  ['', 'All payment statuses'],
  ['PENDING', 'Payment pending'],
  ['PAID', 'Paid'],
  ['NOT_REQUIRED', 'Free / no payment'],
  ['FAILED', 'Failed'],
  ['REFUNDED', 'Refunded'],
];

const PAYMENT_METHODS = {
  AT_VENUE: 'Pay at venue',
  ONLINE: 'Online',
  FREE: 'Free',
};

export default function OrganizerParticipants() {
  const { formatDateTime, formatCurrency } = useTheme();
  const toast = useToast();
  const { id: routeId } = useParams();
  const [searchParams] = useSearchParams();
  const focusedRegistrationId = searchParams.get('registrationId') || '';
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState(routeId || '');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [attendance, setAttendance] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [detailTarget, setDetailTarget] = useState(null);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    organizerService.events({ limit: 100 })
      .then((rows) => {
        setEvents(rows);
        if (!eventId && rows[0]) setEventId(rows[0].id);
      })
      .catch((issue) => setError(issue.message || 'Could not load your events.'));
  }, []);

  useEffect(() => {
    if (routeId && routeId !== eventId) {
      setEventId(routeId);
      setPage(1);
    }
  }, [routeId, eventId]);

  const load = useCallback(async (nextPage = page) => {
    setLoading(true);
    setError('');
    try {
      const result = await organizerService.participants({
        q: query,
        page: nextPage,
        limit: 10,
        eventId,
        status,
        paymentStatus,
        attendance,
        registrationId: focusedRegistrationId,
      });
      setData(result);
      if (focusedRegistrationId && result.registrations?.length) {
        setDetailTarget(result.registrations[0]);
      }
    } catch (issue) {
      setData(null);
      setError(issue.message || 'Could not load participants.');
    } finally {
      setLoading(false);
    }
  }, [page, query, eventId, status, paymentStatus, attendance, focusedRegistrationId]);

  useEffect(() => {
    const timer = setTimeout(() => load(page), 200);
    return () => clearTimeout(timer);
  }, [load, page]);

  useEffect(() => {
    if (!focusedRegistrationId || loading) return;
    document.getElementById(`registration-${focusedRegistrationId}`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [focusedRegistrationId, loading, data]);

  async function updateAttendance(row, nextAttendance) {
    setError('');
    setBusyId(row.id);
    try {
      await organizerService.setAttendance(row.eventId, row.id, nextAttendance);
      toast('Attendance updated.');
      await load(page);
    } catch (issue) {
      setError(issue.message || 'Could not update attendance.');
    } finally {
      setBusyId('');
    }
  }

  async function collectPayment(row) {
    setError('');
    setBusyId(row.id);
    try {
      await organizerService.collectVenuePayment(row.id);
      toast('Venue payment marked as collected.');
      setDetailTarget(null);
      await load(page);
    } catch (issue) {
      setError(issue.message || 'Could not mark the payment as collected.');
    } finally {
      setBusyId('');
    }
  }

  async function exportCsv() {
    setError('');
    setExportOpen(true);
    try {
      const url = await organizerService.participantsExport({
        q: query,
        eventId,
        status,
        paymentStatus,
        attendance,
      });
      downloadBlob(url, `eventora-participants-${new Date().toISOString().slice(0, 10)}.csv`);
      toast('Participant list exported.');
    } catch (issue) {
      setError(issue.message || 'Could not export participants.');
    } finally {
      setExportOpen(false);
    }
  }

  const rows = data?.registrations || [];
  const pagination = data?.pagination;
  const canCollect = (row) => row.status === 'REGISTERED'
    && row.paymentMethod === 'AT_VENUE'
    && row.paymentStatus === 'PENDING';

  return <main className="page-shell organizer-page"><section className="organizer-content">
    <div className="dash-head">
      <div>
        <div className="eyebrow dark-eyebrow">REGISTRATION SNAPSHOTS AND PAYMENTS</div>
        <h1>Event <em>participants.</em></h1>
      </div>
      <div className="inline-actions">
        <button type="button" className="btn btn-outline" disabled={loading} onClick={() => load(page)}><RefreshCw size={14} /> Refresh</button>
        <button type="button" className="btn btn-dark" disabled={exportOpen} onClick={exportCsv}><Download size={14} /> {exportOpen ? 'Preparing…' : 'Export CSV'}</button>
      </div>
    </div>

    {error && <div className="notice notice-error" role="alert">{error}</div>}

    <div className="attendee-toolbar">
      <label>Event
        <select value={eventId} onChange={(event) => { setEventId(event.target.value); setPage(1); }}>
          <option value="">All events</option>
          {events.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </label>
      <label>Registration
        <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          {REGISTRATION_STATUSES.map(([value, label]) => <option key={value || 'all'} value={value}>{label}</option>)}
        </select>
      </label>
      <label>Payment
        <select value={paymentStatus} onChange={(event) => { setPaymentStatus(event.target.value); setPage(1); }}>
          {PAYMENT_STATUSES.map(([value, label]) => <option key={value || 'all'} value={value}>{label}</option>)}
        </select>
      </label>
      <label>Attendance
        <select value={attendance} onChange={(event) => { setAttendance(event.target.value); setPage(1); }}>
          <option value="">All attendance</option>
          <option value="ATTENDED">Attended</option>
          <option value="NOT_ATTENDED">Not attended</option>
        </select>
      </label>
      <label className="attendee-search"><span>Search participants</span><div><Search size={16}/><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Name, email, phone, event, or ticket"/></div></label>
    </div>

    {data && <div className="attendance-summary">
      <span><CheckCircle2 size={16}/> Total registered <strong>{data.count}</strong></span>
      <span>Attended <strong>{data.attended}</strong></span>
      <span>Not attended <strong>{data.notAttended}</strong></span>
    </div>}

    {loading ? <LoadingState label="Loading participants…"/> : rows.length ? (
      <div className="table-wrap" role="region" aria-label="Event participants" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th>PARTICIPANT DETAILS</th><th>EMAIL</th><th>PHONE</th><th>EVENT</th>
              <th>TICKET</th><th>QTY</th><th>REGISTERED</th><th>STATUS</th>
              <th>PAYMENT</th><th>ATTENDANCE</th><th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => <tr id={`registration-${row.id}`} className={focusedRegistrationId === row.id ? 'is-focused' : ''} key={row.id}>
              <td>
                <button type="button" className="link-button" onClick={() => setDetailTarget(row)}>
                  {`${row.firstName || ''} ${row.lastName || ''}`.trim() || row.participantName || 'Registration'}
                </button>
                <small className="muted-copy">{row.registrationNumber || row.id}</small>
              </td>
              <td>{row.participantEmail || row.emailSnapshot || '—'}</td>
              <td>{row.mobile || '—'}</td>
              <td>{row.event?.title || '—'}</td>
              <td>{row.ticketCategoryName || 'Ticket'}</td>
              <td>{row.quantity || 1}</td>
              <td>{formatDateTime(row.registeredAt)}</td>
              <td>{row.status}</td>
              <td>
                <div>{PAYMENT_METHODS[row.paymentMethod] || row.paymentMethod || '—'}</div>
                <small className="muted-copy">{row.paymentStatus || '—'}</small>
              </td>
              <td>
                {row.status === 'REGISTERED'
                  ? <select aria-label="Attendance status" value={row.attendance || 'NOT_ATTENDED'} disabled={busyId === row.id} onChange={(event) => updateAttendance(row, event.target.value)}><option value="NOT_ATTENDED">Not attended</option><option value="ATTENDED">Attended</option></select>
                  : '—'}
              </td>
              <td>
                <div className="inline-actions">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setDetailTarget(row)}>Details</button>
                  {canCollect(row) && <button type="button" className="btn btn-dark btn-sm" disabled={busyId === row.id} onClick={() => collectPayment(row)}>Mark collected</button>}
                </div>
              </td>
            </tr>)}
          </tbody>
        </table>
      </div>
    ) : <EmptyState icon={Search} title={query || status || paymentStatus || attendance ? 'No matching participants.' : 'No participants yet.'} body="Adjust the filters or select a different event." />}

    {pagination && <Pagination page={pagination.page} pages={Math.max(1, Math.ceil(pagination.total / pagination.limit))} total={pagination.total} limit={pagination.limit} onPage={setPage}/>}

    <Modal
      open={Boolean(detailTarget)}
      onClose={() => setDetailTarget(null)}
      title="Participant details"
      description={detailTarget?.event?.title || ''}
      size="medium"
    >
      {detailTarget && (
        <div className="participant-detail-grid">
          <dl>
            <div><dt>Name</dt><dd>{detailTarget.participantName || `${detailTarget.firstName || ''} ${detailTarget.lastName || ''}`.trim() || '—'}</dd></div>
            <div><dt>Email</dt><dd>{detailTarget.participantEmail || detailTarget.emailSnapshot || '—'}</dd></div>
            <div><dt>Phone</dt><dd>{detailTarget.mobile || '—'}</dd></div>
            <div><dt>Registration ID</dt><dd>{detailTarget.registrationNumber || detailTarget.id}</dd></div>
            <div><dt>Event</dt><dd>{detailTarget.event?.title || '—'}</dd></div>
            <div><dt>Event date</dt><dd>{detailTarget.event?.eventDate ? formatDateTime(detailTarget.event.eventDate) : '—'}</dd></div>
            <div><dt>Ticket category</dt><dd>{detailTarget.ticketCategoryName || 'Ticket'}</dd></div>
            <div><dt>Quantity</dt><dd>{detailTarget.quantity || 1}</dd></div>
            <div><dt>Total</dt><dd>{Number(detailTarget.totalAmount) > 0 ? formatCurrency(detailTarget.totalAmount) : 'Free'}</dd></div>
            <div><dt>Payment method</dt><dd>{PAYMENT_METHODS[detailTarget.paymentMethod] || detailTarget.paymentMethod || '—'}</dd></div>
            <div><dt>Payment status</dt><dd>{detailTarget.paymentStatus || '—'}</dd></div>
            <div><dt>Registered</dt><dd>{formatDateTime(detailTarget.registeredAt)}</dd></div>
            <div><dt>Registration status</dt><dd>{detailTarget.status}</dd></div>
            <div><dt>Attendance</dt><dd>{detailTarget.attendance || 'NOT_ATTENDED'}</dd></div>
          </dl>
          {detailTarget.organization && <p><strong>Organization:</strong> {detailTarget.organization}</p>}
          {detailTarget.specialRequirements && <p><strong>Special requirements:</strong> {detailTarget.specialRequirements}</p>}
          {detailTarget.tickets?.length > 0 && <div className="detail-tickets">
            <strong>Tickets</strong>
            <ul>{detailTarget.tickets.map((ticket) => <li key={ticket.id}>{ticket.ticketNumber} · Seat {ticket.seatNumber || '—'} · {ticket.status}</li>)}</ul>
          </div>}
          <div className="inline-actions">
            {canCollect(detailTarget) && <button type="button" className="btn btn-dark" disabled={busyId === detailTarget.id} onClick={() => collectPayment(detailTarget)}>Mark payment collected</button>}
            <button type="button" className="btn btn-outline" onClick={() => setDetailTarget(null)}>Close</button>
          </div>
        </div>
      )}
    </Modal>

  </section></main>;
}
