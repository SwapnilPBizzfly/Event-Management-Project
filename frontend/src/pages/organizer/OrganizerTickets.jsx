import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { paymentService } from '../../services/paymentService';
import { organizerService } from '../../services/organizerService';
import { useToast } from '../../context/ToastContext';
import { FormField, LoadingState } from '../../components/common/ui';
import Modal from '../../components/common/Modal';

const blank = {
  name: '', code: '', description: '', kind: 'STANDARD', price: '0', earlyBirdPrice: '', earlyBirdEndsAt: '',
  groupMinQuantity: '', groupPrice: '', quantity: '', maxPerOrder: '10', salesStartAt: '', salesEndAt: '', status: 'ACTIVE', sortOrder: '0',
};
const asLocal = (value) => { if (!value) return ''; const date = new Date(value); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 16); };
const money = (value) => Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 });

export default function OrganizerTickets() {
  const { id: routeId } = useParams();
  const notify = useToast();
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState(routeId || '');
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (routeId) return;
    organizerService.eventsPage({ page: 1, limit: 100 }).then((result) => {
      const list = result.events || [];
      setEvents(list);
      if (!eventId && list.length) setEventId(list[0].id);
    }).catch((issue) => setError(issue.message));
  }, [routeId]);

  const load = useCallback(async () => {
    if (!eventId) { setLoading(false); return; }
    setLoading(true);
    setError('');
    try { setTickets((await paymentService.organizerTickets(eventId)).tickets); }
    catch (issue) { setError(issue.message); }
    finally { setLoading(false); }
  }, [eventId]);
  useEffect(() => { load(); }, [load]);

  function openEditor(ticket) {
    setForm(ticket ? {
      ...blank,
      ...ticket,
      price: String(ticket.price ?? 0),
      earlyBirdPrice: ticket.earlyBirdPrice == null ? '' : String(ticket.earlyBirdPrice),
      earlyBirdEndsAt: asLocal(ticket.earlyBirdEndsAt),
      groupMinQuantity: ticket.groupMinQuantity == null ? '' : String(ticket.groupMinQuantity),
      groupPrice: ticket.groupPrice == null ? '' : String(ticket.groupPrice),
      quantity: ticket.quantity == null ? '' : String(ticket.quantity),
      salesStartAt: asLocal(ticket.salesStartAt),
      salesEndAt: asLocal(ticket.salesEndAt),
      sortOrder: String(ticket.sortOrder || 0),
      maxPerOrder: String(ticket.maxPerOrder || 10),
    } : blank);
    setDialog({ mode: ticket ? 'edit' : 'create', id: ticket?.id });
  }

  function payload() {
    const cleaned = (value) => (value === '' ? null : value);
    return {
      ...form,
      price: Number(form.price) || 0,
      earlyBirdPrice: cleaned(form.earlyBirdPrice),
      earlyBirdEndsAt: cleaned(form.earlyBirdEndsAt),
      groupMinQuantity: cleaned(form.groupMinQuantity),
      groupPrice: cleaned(form.groupPrice),
      quantity: cleaned(form.quantity),
      maxPerOrder: Number(form.maxPerOrder) || 10,
      salesStartAt: cleaned(form.salesStartAt),
      salesEndAt: cleaned(form.salesEndAt),
      sortOrder: Number(form.sortOrder) || 0,
    };
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    try {
      if (dialog.mode === 'edit') await paymentService.updateTicket(eventId, dialog.id, payload());
      else await paymentService.createTicket(eventId, payload());
      notify(dialog.mode === 'edit' ? 'Ticket category updated.' : 'Ticket category created.');
      setDialog(null);
      await load();
    } catch (issue) { notify(issue.message, 'error'); }
    finally { setBusy(false); }
  }

  async function remove(ticket) {
    setBusy(true);
    try {
      await paymentService.deleteTicket(eventId, ticket.id);
      notify('Ticket category removed.');
      await load();
    } catch (issue) { notify(issue.message, 'error'); }
    finally { setBusy(false); }
  }

  return <main className="page-shell organizer-tickets">
    <Link className="text-link" to={routeId ? `/organizer/events/${routeId}` : '/organizer/events'}><ArrowLeft size={15}/> Back to event</Link>
    <header className="dash-head"><div><div className="eyebrow dark-eyebrow">TICKET CATALOG</div><h1>Tickets & pricing</h1><p>Set free and paid categories, early-bird rates, group prices, and sales windows. Pricing is always recalculated by the server at checkout.</p></div><button className="btn btn-dark" disabled={!eventId} onClick={() => openEditor(null)}><Plus size={16}/> Add ticket</button></header>
    {!routeId && <section className="dashboard-panel"><FormField label="Event"><select value={eventId} onChange={(event) => setEventId(event.target.value)}><option value="">Choose an event</option>{events.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></FormField></section>}
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    <section className="dashboard-panel"><div className="panel-heading"><div><span className="eyebrow dark-eyebrow">CATEGORIES</span><h2>Tickets for this event</h2></div><button className="btn btn-outline btn-sm" onClick={load}><RefreshCw size={14}/> Refresh</button></div>
      {loading && eventId ? <LoadingState label="Loading ticket categories…"/> : <div className="table-scroll"><table className="data-table"><thead><tr><th>Ticket</th><th>Type</th><th>Price</th><th>Early bird</th><th>Group</th><th>Available</th><th>Status</th><th>Actions</th></tr></thead><tbody>{tickets.map((ticket) => <tr key={ticket.id}>
        <td><strong>{ticket.name}</strong><small className="muted-copy">{ticket.code}</small></td>
        <td>{ticket.kind.toLowerCase()}</td>
        <td>₹{money(ticket.price)}</td>
        <td>{ticket.earlyBirdPrice == null ? '—' : `₹${money(ticket.earlyBirdPrice)}`}</td>
        <td>{ticket.groupPrice == null ? '—' : `₹${money(ticket.groupPrice)} (${ticket.groupMinQuantity}+)`}</td>
        <td>{ticket.available == null ? 'Unlimited' : ticket.available}</td>
        <td><span className="status">{ticket.status.toLowerCase()}</span></td>
        <td><div className="inline-actions"><button className="btn btn-outline btn-sm" onClick={() => openEditor(ticket)}>Edit</button><button className="btn btn-outline btn-sm" disabled={busy} onClick={() => remove(ticket)}><Trash2 size={14}/> Remove</button></div></td>
      </tr>)}</tbody></table>{!tickets.length && <p className="muted-copy">No ticket categories yet. Add one to open online registration for this event.</p>}</div>}
    </section>
    <Modal open={Boolean(dialog)} onClose={busy ? undefined : () => setDialog(null)} title={dialog?.mode === 'edit' ? 'Edit ticket category' : 'New ticket category'} size="large">
      {dialog && <form className="event-form ticket-form" onSubmit={save}>
        <div className="form-row"><FormField label="Name" required><input required minLength="2" maxLength="100" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })}/></FormField><FormField label="Code" required hint="Letters, numbers, hyphens, underscores"><input required minLength="2" maxLength="40" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })}/></FormField></div>
        <FormField label="Description"><textarea maxLength="1000" rows="2" value={form.description || ''} onChange={(event) => setForm({ ...form, description: event.target.value })}/></FormField>
        <div className="form-row"><FormField label="Type"><select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}>{['FREE','STANDARD','PREMIUM','VIP'].map((item) => <option key={item} value={item}>{item.toLowerCase()}</option>)}</select></FormField><FormField label="Status"><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>{['ACTIVE','DRAFT','DISABLED'].map((item) => <option key={item} value={item}>{item.toLowerCase()}</option>)}</select></FormField></div>
        <div className="form-row"><FormField label="Standard price (₹)" required><input required type="number" min="0" step="0.01" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })}/></FormField><FormField label="Quantity limit (optional)"><input type="number" min="1" value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} placeholder="Unlimited"/></FormField></div>
        <div className="form-row"><FormField label="Early-bird price (₹)"><input type="number" min="0" step="0.01" value={form.earlyBirdPrice} onChange={(event) => setForm({ ...form, earlyBirdPrice: event.target.value })}/></FormField><FormField label="Early-bird ends"><input type="datetime-local" value={form.earlyBirdEndsAt} onChange={(event) => setForm({ ...form, earlyBirdEndsAt: event.target.value })}/></FormField></div>
        <div className="form-row"><FormField label="Group minimum (tickets)"><input type="number" min="2" value={form.groupMinQuantity} onChange={(event) => setForm({ ...form, groupMinQuantity: event.target.value })}/></FormField><FormField label="Group price per ticket (₹)"><input type="number" min="0" step="0.01" value={form.groupPrice} onChange={(event) => setForm({ ...form, groupPrice: event.target.value })}/></FormField></div>
        <div className="form-row"><FormField label="Sales start"><input type="datetime-local" value={form.salesStartAt} onChange={(event) => setForm({ ...form, salesStartAt: event.target.value })}/></FormField><FormField label="Sales end"><input type="datetime-local" value={form.salesEndAt} onChange={(event) => setForm({ ...form, salesEndAt: event.target.value })}/></FormField></div>
        <div className="form-row"><FormField label="Max per order"><input type="number" min="1" max="50" value={form.maxPerOrder} onChange={(event) => setForm({ ...form, maxPerOrder: event.target.value })}/></FormField><FormField label="Display order"><input type="number" min="0" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: event.target.value })}/></FormField></div>
        <div className="inline-actions"><button className="btn btn-dark" disabled={busy}>{busy ? 'Saving…' : 'Save ticket'}</button><button type="button" className="btn btn-outline" onClick={() => setDialog(null)}>Cancel</button></div>
      </form>}
    </Modal>
  </main>;
}
