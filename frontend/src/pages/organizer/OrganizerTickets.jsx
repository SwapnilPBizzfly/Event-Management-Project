import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, RefreshCw, Trash2, Power } from 'lucide-react';
import { paymentService } from '../../services/paymentService';
import { organizerService } from '../../services/organizerService';
import { useToast } from '../../context/ToastContext';
import {
  ConfirmationModal, EmptyState, ErrorState, FormField, Pagination, SearchFilter, Skeleton,
} from '../../components/common/ui';
import Modal from '../../components/common/Modal';
import { useTheme } from '../../context/ThemeContext';
import '../../styles/ticket-management.css';

const blank = {
  ticketName: '',
  ticketDescription: '',
  ticketType: 'FREE',
  ticketPrice: '0',
  totalQuantity: '',
  maxPerParticipant: '10',
  salesStartDate: '',
  salesEndDate: '',
  earlyBirdDiscount: '',
  earlyBirdEndDate: '',
  groupDiscount: '',
  groupMinTickets: '2',
  status: 'ACTIVE',
};

const asLocal = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
};

const asNumber = (value) => {
  if (value === '' || value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : NaN;
};

// Older categories stored absolute early-bird/group prices. Show their
// percentage equivalent so editing one does not silently drop its discount.
const percentFromPrice = (price, discounted) => {
  const base = Number(price);
  const reduced = Number(discounted);
  if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(reduced) || reduced >= base) return '';
  return (((base - reduced) / base) * 100).toFixed(2);
};

function validate(form, tickets, editingId) {
  const errors = {};
  const name = String(form.ticketName || '').trim();
  if (name.length < 2) errors.ticketName = 'Ticket name is required (at least 2 characters).';
  else if (!/^[\p{L}\p{N}][\p{L}\p{N} .,'&()/_-]*$/u.test(name)) errors.ticketName = 'Use letters, numbers and common punctuation only.';
  else if (tickets.some((item) => item.id !== editingId && String(item.name || item.ticketName).trim().toLowerCase() === name.toLowerCase())) {
    errors.ticketName = 'A ticket category with this name already exists for the event.';
  }

  const priceRaw = form.ticketPrice;
  const price = asNumber(priceRaw);
  if (priceRaw === '' || price == null || !Number.isFinite(price)) errors.ticketPrice = 'Enter a valid ticket price.';
  else if (price < 0) errors.ticketPrice = 'Ticket price cannot be negative.';
  else if (form.ticketType === 'FREE' && price !== 0) errors.ticketPrice = 'Free tickets must be zero.';
  else if (form.ticketType === 'PAID' && price <= 0) errors.ticketPrice = 'A paid ticket must have a positive price.';

  const quantity = asNumber(form.totalQuantity);
  if (quantity == null || !Number.isInteger(quantity) || quantity <= 0) errors.totalQuantity = 'Total quantity must be greater than zero.';

  const max = asNumber(form.maxPerParticipant);
  if (max == null || !Number.isInteger(max) || max < 1) errors.maxPerParticipant = 'Enter at least 1 ticket per participant.';
  else if (quantity != null && Number.isInteger(quantity) && max > quantity) errors.maxPerParticipant = 'Maximum tickets per participant cannot exceed the total quantity.';

  if (!form.salesStartDate) errors.salesStartDate = 'Sales start date is required.';
  if (!form.salesEndDate) errors.salesEndDate = 'Sales end date is required.';
  if (form.salesStartDate && form.salesEndDate && new Date(form.salesStartDate) >= new Date(form.salesEndDate)) {
    errors.salesEndDate = 'Sales end date must be after the sales start date.';
  }

  const early = asNumber(form.earlyBirdDiscount);
  if (early != null && (!Number.isFinite(early) || early < 0 || early >= 100)) errors.earlyBirdDiscount = 'Discount must be between 0 and 99.99.';
  if (early != null && early > 0 && form.ticketType === 'FREE') errors.earlyBirdDiscount = 'A free ticket cannot have a discount.';

  if (form.earlyBirdEndDate && form.salesStartDate && new Date(form.earlyBirdEndDate) < new Date(form.salesStartDate)) {
    errors.earlyBirdEndDate = 'Early bird end date must be inside the sales period.';
  }
  if (form.earlyBirdEndDate && form.salesEndDate && new Date(form.earlyBirdEndDate) > new Date(form.salesEndDate)) {
    errors.earlyBirdEndDate = 'Early bird end date must be inside the sales period.';
  }

  const group = asNumber(form.groupDiscount);
  if (group != null && (!Number.isFinite(group) || group < 0 || group >= 100)) errors.groupDiscount = 'Discount must be between 0 and 99.99.';
  if (group != null && group > 0 && form.ticketType === 'FREE') errors.groupDiscount = 'A free ticket cannot have a discount.';
  if (group != null && group > 0 && (!Number.isInteger(asNumber(form.groupMinTickets)) || asNumber(form.groupMinTickets) < 2)) {
    errors.groupMinTickets = 'Group pricing starts at 2 tickets.';
  }
  if (form.ticketDescription && form.ticketDescription.length > 1000) errors.ticketDescription = 'Description must be 1000 characters or fewer.';
  return errors;
}

const serverFieldMap = {
  name: 'ticketName',
  code: 'ticketCode',
  description: 'ticketDescription',
  price: 'ticketPrice',
  quantity: 'totalQuantity',
  maxPerOrder: 'maxPerParticipant',
  salesStartAt: 'salesStartDate',
  salesEndAt: 'salesEndDate',
  earlyBirdPrice: 'earlyBirdDiscount',
  earlyBirdDiscount: 'earlyBirdDiscount',
  earlyBirdEndsAt: 'earlyBirdEndDate',
  groupPrice: 'groupDiscount',
  groupDiscount: 'groupDiscount',
  groupMinQuantity: 'groupMinTickets',
  status: 'status',
};

export default function OrganizerTickets() {
  const { formatCurrency: money } = useTheme();
  const { id: routeId } = useParams();
  const notify = useToast();

  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState(routeId || '');
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState(blank);
  const [formErrors, setFormErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);

  useEffect(() => {
    let active = true;
    setEventId(routeId || '');
    setTickets([]);
    if (routeId) return () => { active = false; };
    organizerService.eventsPage({ page: 1, limit: 100 }).then((result) => {
      if (!active) return;
      const list = result.events || [];
      setEvents(list);
      setEventId((current) => current || list[0]?.id || '');
    }).catch((issue) => { if (active) setError(issue.message || 'Unable to load your events.'); });
    return () => { active = false; };
  }, [routeId]);

  const load = useCallback(async () => {
    if (!eventId) { setTickets([]); setLoading(false); return; }
    setLoading(true);
    setError('');
    setTickets([]);
    try {
      const result = await paymentService.organizerTickets(eventId);
      setTickets(result.tickets || []);
    } catch (issue) {
      setError(issue.message || 'Unable to load ticket categories.');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [eventId, search, statusFilter, pageSize]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return tickets.filter((ticket) => {
      const matchesStatus = statusFilter === 'ALL'
        || (statusFilter === 'ACTIVE' ? ticket.status === 'ACTIVE' : ticket.status !== 'ACTIVE');
      const matchesTerm = !term
        || [ticket.name, ticket.ticketName, ticket.code, ticket.description].some((value) => String(value || '').toLowerCase().includes(term));
      return matchesStatus && matchesTerm;
    });
  }, [tickets, search, statusFilter]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  const rows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  function openEditor(ticket) {
    setFormErrors({});
    const defaultStart = new Date();
    const defaultEnd = new Date(Date.now() + 7 * 86400000);
    setForm(ticket ? {
      ticketName: ticket.ticketName || ticket.name || '',
      ticketDescription: ticket.description || '',
      ticketType: ticket.ticketType || (ticket.kind === 'FREE' ? 'FREE' : 'PAID'),
      ticketPrice: String(ticket.price ?? 0),
      totalQuantity: ticket.quantity == null ? '' : String(ticket.quantity),
      maxPerParticipant: String(ticket.maxPerParticipant ?? ticket.maxPerOrder ?? 10),
      salesStartDate: asLocal(ticket.salesStartDate || ticket.salesStartAt) || asLocal(defaultStart.toISOString()),
      salesEndDate: asLocal(ticket.salesEndDate || ticket.salesEndAt) || asLocal(defaultEnd.toISOString()),
      earlyBirdDiscount: ticket.earlyBirdDiscount == null
        ? percentFromPrice(ticket.price, ticket.earlyBirdPrice) : String(ticket.earlyBirdDiscount),
      earlyBirdEndDate: asLocal(ticket.earlyBirdEndDate || ticket.earlyBirdEndsAt),
      groupDiscount: ticket.groupDiscount == null
        ? percentFromPrice(ticket.price, ticket.groupPrice) : String(ticket.groupDiscount),
      groupMinTickets: ticket.groupMinQuantity == null ? '2' : String(ticket.groupMinQuantity),
      status: ticket.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE',
    } : { ...blank, salesStartDate: asLocal(defaultStart.toISOString()), salesEndDate: asLocal(defaultEnd.toISOString()) });
    setDialog({ mode: ticket ? 'edit' : 'create', id: ticket?.id });
  }

  function payload() {
    const cleaned = (value) => (value === '' || value == null ? null : value);
    return {
      ticketName: form.ticketName.trim(),
      ticketDescription: cleaned(form.ticketDescription),
      ticketType: form.ticketType,
      ticketPrice: asNumber(form.ticketPrice) ?? 0,
      totalQuantity: asNumber(form.totalQuantity),
      maxPerParticipant: asNumber(form.maxPerParticipant),
      salesStartDate: cleaned(form.salesStartDate),
      salesEndDate: cleaned(form.salesEndDate),
      earlyBirdDiscount: cleaned(form.earlyBirdDiscount),
      earlyBirdEndDate: cleaned(form.earlyBirdEndDate),
      groupDiscount: cleaned(form.groupDiscount),
      groupMinTickets: cleaned(form.groupMinTickets),
      status: form.status,
      displayOrder: 0,
    };
  }

  async function save(event) {
    event.preventDefault();
    const nextErrors = validate(form, tickets, dialog?.id);
    setFormErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      notify('Please correct the highlighted fields.', 'error');
      return;
    }
    setBusy(true);
    try {
      if (dialog.mode === 'edit') await paymentService.updateTicketById(dialog.id, payload());
      else await paymentService.createTicket(eventId, payload());
      notify(dialog.mode === 'edit' ? 'Ticket category updated.' : 'Ticket category created.');
      setDialog(null);
      await load();
    } catch (issue) {
      if (issue.fields) {
        const mapped = {};
        Object.entries(issue.fields).forEach(([field, message]) => {
          const target = serverFieldMap[field];
          if (target && !mapped[target]) mapped[target] = message;
        });
        setFormErrors((current) => ({ ...current, ...mapped }));
      }
      notify(issue.message || 'Unable to save this ticket category.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setBusy(true);
    try {
      await paymentService.deleteTicketById(pendingDelete.id);
      notify('Ticket category removed.');
      setPendingDelete(null);
      await load();
    } catch (issue) {
      notify(issue.message || 'Unable to delete this ticket category.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(ticket) {
    const next = ticket.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setBusy(true);
    try {
      await paymentService.setTicketStatus(ticket.id, next);
      notify(next === 'ACTIVE' ? 'Ticket category activated.' : 'Ticket category deactivated.');
      await load();
    } catch (issue) {
      notify(issue.message || 'Unable to change ticket status.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const setField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFormErrors((current) => ({ ...current, [field]: undefined }));
  };

  return <main className="page-shell organizer-tickets">
    <Link className="text-link" to={routeId ? `/organizer/events/${routeId}` : '/organizer/events'}><ArrowLeft size={15}/> Back to event</Link>
    <header className="dash-head">
      <div>
        <div className="eyebrow dark-eyebrow">TICKET TYPES</div>
        <h1>Tickets &amp; pricing</h1>
        <p>Create free and paid categories, discounts and sales windows for each event. Prices are always recalculated by the server at checkout.</p>
      </div>
      <button type="button" className="btn btn-dark" disabled={!eventId || busy} onClick={() => openEditor(null)}><Plus size={16}/> Add Ticket</button>
    </header>

    {!routeId && <section className="dashboard-panel ticket-event-filter">
      <FormField label="Event" hint="Ticket categories belong to one event. Changing the event loads its own catalog.">
        <select value={eventId} disabled={busy} onChange={(event) => setEventId(event.target.value)}>
          <option value="">Choose an event</option>
          {events.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </FormField>
    </section>}

    {error && <ErrorState message={error} onRetry={load}/>}

    <section className="dashboard-panel">
      <div className="panel-heading ticket-toolbar">
        <div><span className="eyebrow dark-eyebrow">CATEGORIES</span><h2>Tickets for this event</h2></div>
        <div className="ticket-toolbar-actions">
          <SearchFilter value={search} onChange={setSearch} placeholder="Search tickets…"/>
          <label className="ticket-status-filter"><span className="sr-only">Filter by status</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </label>
          <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={load}><RefreshCw size={14}/> Refresh</button>
        </div>
      </div>

      {loading && eventId ? <Skeleton rows={6}/> : !tickets.length ? (
        <EmptyState
          title="No ticket categories yet."
          body={eventId ? 'Add a ticket category to open ticketed registration for this event.' : 'Choose an event to see its ticket categories.'}
          action={eventId ? <button type="button" className="btn btn-dark" disabled={busy} onClick={() => openEditor(null)}><Plus size={15}/> Add Ticket</button> : null}
        />
      ) : !filtered.length ? (
        <p className="muted-copy">No ticket categories match your search or status filter.</p>
      ) : <>
        <div className="table-scroll">
          <table className="data-table ticket-table">
            <thead><tr>
              <th>Ticket</th><th>Type</th><th>Price</th><th>Early Bird</th><th>Group</th>
              <th>Available</th><th>Status</th><th>Actions</th>
            </tr></thead>
            <tbody>{rows.map((ticket) => <tr key={ticket.id}>
              <td><strong>{ticket.ticketName || ticket.name}</strong><small className="muted-copy">{ticket.code}</small></td>
              <td>{ticket.ticketType || (ticket.kind === 'FREE' ? 'FREE' : 'PAID')}</td>
              <td>{Number(ticket.price) === 0 ? 'Free' : money(ticket.price)}</td>
              <td>{ticket.earlyBirdDiscount == null ? '—' : `${ticket.earlyBirdDiscount}%`}</td>
              <td>{ticket.groupDiscount == null ? '—' : `${ticket.groupDiscount}% (${ticket.groupMinQuantity ?? 2}+)`}</td>
              <td>{ticket.available == null ? 'Unlimited' : ticket.available}</td>
              <td><span className={`status ${ticket.status === 'ACTIVE' ? 'status-live' : ''}`}>{ticket.status === 'ACTIVE' ? 'Active' : 'Inactive'}</span></td>
              <td><div className="inline-actions">
                <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => openEditor(ticket)}>Edit</button>
                <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => toggleStatus(ticket)} aria-label={`${ticket.status === 'ACTIVE' ? 'Deactivate' : 'Activate'} ${ticket.ticketName || ticket.name}`}>
                  <Power size={14}/> {ticket.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                </button>
                <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setPendingDelete(ticket)}><Trash2 size={14}/> Delete</button>
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>
        <Pagination page={currentPage} pages={pages} total={filtered.length} limit={pageSize} onPage={setPage} onLimit={setPageSize}/>
      </>}
    </section>

    <Modal open={Boolean(dialog)} onClose={busy ? undefined : () => setDialog(null)} title={dialog?.mode === 'edit' ? 'Edit ticket category' : 'Add ticket'} description="Ticket rules are enforced by the server when participants register." size="large">
      {dialog && <form className="event-form ticket-form" onSubmit={save} noValidate>
        <div className="form-row">
          <FormField label="Ticket Name" required error={formErrors.ticketName}>
            <input required maxLength="100" disabled={busy} value={form.ticketName} onChange={(event) => setField('ticketName', event.target.value)} placeholder="e.g. General Admission"/>
          </FormField>
          <FormField label="Ticket Type" required>
            <select disabled={busy} value={form.ticketType} onChange={(event) => {
              const type = event.target.value;
              setForm((current) => ({
                ...current,
                ticketType: type,
                ticketPrice: type === 'FREE' ? '0' : current.ticketPrice === '0' ? '' : current.ticketPrice,
                earlyBirdDiscount: type === 'FREE' ? '' : current.earlyBirdDiscount,
                groupDiscount: type === 'FREE' ? '' : current.groupDiscount,
              }));
              setFormErrors((current) => {
                const next = { ...current };
                delete next.ticketPrice;
                if (type === 'FREE') { delete next.earlyBirdDiscount; delete next.groupDiscount; delete next.earlyBirdEndDate; delete next.groupMinTickets; }
                return next;
              });
            }}>
              <option value="FREE">Free</option><option value="PAID">Paid</option>
            </select>
          </FormField>
        </div>
        <FormField label="Ticket Description" required error={formErrors.ticketDescription} hint="Shown to participants during checkout.">
          <textarea required maxLength="1000" rows="3" disabled={busy} value={form.ticketDescription} onChange={(event) => setField('ticketDescription', event.target.value)} placeholder="Describe what this ticket includes"/>
        </FormField>
        <div className="form-row">
          <FormField label="Ticket Price" required error={formErrors.ticketPrice} hint={form.ticketType === 'FREE' ? 'Free tickets must be zero.' : 'Paid tickets must have a positive price in INR.'}>
            <div className="ticket-price-input"><span className="ticket-currency" aria-hidden="true">₹</span><input type="number" min={form.ticketType === 'PAID' ? '0.01' : '0'} step="0.01" disabled={busy || form.ticketType === 'FREE'} readOnly={form.ticketType === 'FREE'} value={form.ticketPrice} onChange={(event) => setField('ticketPrice', event.target.value)} placeholder={form.ticketType === 'PAID' ? '0.00' : '0'}/></div>
          </FormField>
          <FormField label="Total Quantity" required error={formErrors.totalQuantity}>
            <input type="number" min="1" step="1" disabled={busy} value={form.totalQuantity} onChange={(event) => setField('totalQuantity', event.target.value)} placeholder="Number of tickets available"/>
          </FormField>
        </div>
        <div className="form-row">
          <FormField label="Maximum Tickets Per Participant" required error={formErrors.maxPerParticipant}>
            <input type="number" min="1" step="1" disabled={busy} value={form.maxPerParticipant} onChange={(event) => setField('maxPerParticipant', event.target.value)}/>
          </FormField>
          <FormField label="Ticket Status" required>
            <select disabled={busy} value={form.status} onChange={(event) => setField('status', event.target.value)}>
              <option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option>
            </select>
          </FormField>
        </div>
        <div className="form-section-label">Sales window</div>
        <div className="form-row">
          <FormField label="Sales Start Date" required error={formErrors.salesStartDate} hint="Participants can buy tickets only within this window.">
            <input type="datetime-local" required disabled={busy} value={form.salesStartDate} onChange={(event) => setField('salesStartDate', event.target.value)}/>
          </FormField>
          <FormField label="Sales End Date" required error={formErrors.salesEndDate}>
            <input type="datetime-local" required disabled={busy} value={form.salesEndDate} onChange={(event) => setField('salesEndDate', event.target.value)}/>
          </FormField>
        </div>
        <div className="form-section-label">Optional discounts</div>
        <div className="form-row">
          <FormField label="Early Bird Discount (%)" error={formErrors.earlyBirdDiscount} hint="A percentage of the standard price.">
            <input type="number" min="0" max="99.99" step="0.01" disabled={busy} value={form.earlyBirdDiscount} onChange={(event) => setField('earlyBirdDiscount', event.target.value)} placeholder="e.g. 10"/>
          </FormField>
          <FormField label="Early Bird End Date" error={formErrors.earlyBirdEndDate}>
            <input type="datetime-local" disabled={busy} value={form.earlyBirdEndDate} onChange={(event) => setField('earlyBirdEndDate', event.target.value)}/>
          </FormField>
        </div>
        <div className="form-row">
          <FormField label="Group Discount (%)" error={formErrors.groupDiscount} hint="Applied when a participant buys the minimum number of tickets together.">
            <input type="number" min="0" max="99.99" step="0.01" disabled={busy} value={form.groupDiscount} onChange={(event) => setField('groupDiscount', event.target.value)} placeholder="e.g. 15"/>
          </FormField>
          <FormField label="Group Minimum Tickets" error={formErrors.groupMinTickets}>
            <input type="number" min="2" step="1" disabled={busy} value={form.groupMinTickets} onChange={(event) => setField('groupMinTickets', event.target.value)}/>
          </FormField>
        </div>
        <div className="inline-actions ticket-form-actions">
          <button type="submit" className="btn btn-dark" disabled={busy}>{busy ? 'Saving…' : dialog.mode === 'edit' ? 'Save changes' : 'Save Ticket'}</button>
          <button type="button" className="btn btn-outline" disabled={busy} onClick={() => setDialog(null)}>Cancel</button>
        </div>
      </form>}
    </Modal>

    <ConfirmationModal
      open={Boolean(pendingDelete)}
      title="Delete ticket category?"
      description={`“${pendingDelete?.ticketName || pendingDelete?.name || ''}” will be removed from ${pendingDelete?.eventId === eventId ? 'this event' : 'the event'}. Tickets already used by registrations cannot be deleted.`}
      confirmLabel="Delete ticket"
      danger
      busy={busy}
      onConfirm={confirmDelete}
      onCancel={() => setPendingDelete(null)}
    />
  </main>;
}
