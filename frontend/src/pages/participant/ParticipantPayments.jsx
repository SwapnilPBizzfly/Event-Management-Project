import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Receipt, RefreshCw, Search, Ticket as TicketIcon } from 'lucide-react';
import { paymentService, safeDownload } from '../../services/paymentService';
import { DataTable, FormField, LoadingState, Pagination } from '../../components/common/ui';
import Modal from '../../components/common/Modal';
import { useToast } from '../../context/ToastContext';

const money = (value) => `INR ${Number(value || 0).toFixed(2)}`;
const format = (value) => value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export default function ParticipantPayments() {
  const notify = useToast();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ orders: [], pagination: { page: 1, limit: 10, total: 0 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refundOrder, setRefundOrder] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setData(await paymentService.orders({ page, limit: 10, status })); }
    catch (issue) { setError(issue.message); }
    finally { setLoading(false); }
  }, [page, status]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [status]);

  async function cancel(order) {
    setBusy(true);
    try {
      await paymentService.cancelOrder(order.id);
      notify('Payment order cancelled. The seat has been released.');
      await load();
    } catch (issue) { notify(issue.message, 'error'); }
    finally { setBusy(false); }
  }

  async function submitRefund(submitEvent) {
    submitEvent.preventDefault();
    if (!refundOrder) return;
    setBusy(true);
    try {
      await paymentService.requestRefund({ orderId: refundOrder.id, reason });
      notify('Refund requested. You will be notified when it is processed.');
      setRefundOrder(null);
      setReason('');
      await load();
    } catch (issue) { notify(issue.message, 'error'); }
    finally { setBusy(false); }
  }

  const rows = data.orders.filter((order) => `${order.orderNumber} ${order.eventTitle || ''} ${order.ticketType || ''}`.toLowerCase().includes(query.toLowerCase()));
  const columns = [
    { key: 'orderNumber', label: 'Order', render: (row) => <div><strong>{row.orderNumber}</strong><small className="muted-copy">{format(row.createdAt)}{row.expiresAt ? ` · expires ${format(row.expiresAt)}` : ''}</small></div> },
    { key: 'eventTitle', label: 'Event' },
    { key: 'ticketType', label: 'Ticket', render: (row) => `${row.ticketType || 'Ticket'} × ${row.quantity}` },
    { key: 'total', label: 'Amount', render: (row) => money(row.total) },
    { key: 'status', label: 'Status', render: (row) => <span className={`status ${row.status === 'PAID' ? 'status-live' : ['FAILED', 'EXPIRED', 'CANCELLED', 'REFUNDED'].includes(row.status) ? 'status-cancel' : ''}`}>{row.status.toLowerCase()}</span> },
    { key: 'actions', label: 'Actions', render: (row) => <div className="inline-actions">
      <Link className="btn btn-outline btn-sm" to={`/payments/result?orderId=${row.id}&status=${row.status === 'PAID' ? 'success' : row.status.toLowerCase()}`}>Details</Link>
      {['CREATED', 'PENDING'].includes(row.status) && <>
        {row.eventId && <Link className="btn btn-dark btn-sm" to={`/checkout/${row.eventId}?ticket=${row.ticketCategoryId || ''}`}>Retry</Link>}
        <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => cancel(row)}>Cancel</button>
      </>}
      {row.status === 'PAID' && <button className="btn btn-outline btn-sm" onClick={() => { setRefundOrder(row); setReason(''); }}>Request refund</button>}
    </div> },
  ];

  return <main className="page-shell participant-payments">
    <header className="dash-head"><div><div className="eyebrow dark-eyebrow">PAYMENTS & ORDERS</div><h1>My payments</h1><p>Track orders, retry pending payments, and request refunds.</p></div><Link className="btn btn-dark" to="/participant/events"><TicketIcon size={16}/> Browse events</Link></header>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    <section className="dashboard-panel">
      <div className="panel-heading"><div><span className="eyebrow dark-eyebrow">ORDER HISTORY</span><h2>Your orders</h2></div><label className="search-filter"><Search size={15}/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search orders…" aria-label="Search orders"/></label></div>
      <div className="filter-row"><label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option>{['CREATED','PENDING','PAID','FAILED','CANCELLED','EXPIRED','REFUNDED'].map((value) => <option key={value} value={value}>{value.toLowerCase()}</option>)}</select></label></div>
      {loading ? <LoadingState label="Loading orders…"/> : <DataTable columns={columns} rows={rows} empty="No orders match your filters." caption="Payment orders" />}
      <Pagination page={data.pagination.page} pages={Math.ceil((data.pagination.total || 0) / (data.pagination.limit || 10))} total={data.pagination.total} limit={data.pagination.limit} onPage={setPage}/>
    </section>
    <section className="dashboard-panel"><div className="panel-heading"><div><span className="eyebrow dark-eyebrow">DOCUMENTS</span><h2>Receipts and tax invoices</h2></div><Link className="text-link" to="/participant/tickets"><Receipt size={15}/> My tickets</Link></div><Documents/></section>
    <Modal open={Boolean(refundOrder)} onClose={busy ? undefined : () => setRefundOrder(null)} title="Request a refund" description={refundOrder ? `Order ${refundOrder.orderNumber} · ${money(refundOrder.total)}` : ''} size="small">
      <form className="event-form" onSubmit={submitRefund}>
        <FormField label="Reason for refund" required><textarea required minLength="5" maxLength="500" rows="4" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Explain why you are requesting a refund."/></FormField>
        <button className="btn btn-dark" disabled={busy}>{busy ? 'Submitting…' : 'Submit request'}</button>
      </form>
    </Modal>
  </main>;
}

function Documents() {
  const [documents, setDocuments] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => { paymentService.documents().then((result) => setDocuments(result.documents)).catch((issue) => setError(issue.message)); }, []);
  if (error) return <div className="notice notice-error" role="alert">{error}</div>;
  if (!documents.length) return <p className="muted-copy">Receipts appear here after a verified payment.</p>;
  return <div className="recent-list">{documents.map((document) => <DocumentDownload key={document.id} document={document}/>)}</div>;
}

function DocumentDownload({ document }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <div className="recent-row">
    <span className="recent-avatar"><Receipt size={16}/></span>
    <div>
      <strong>{document.type === 'TAX_INVOICE' ? 'Tax invoice' : 'Receipt'} {document.number}</strong>
      <small>{document.eventTitle} · {money(document.total)}</small>
      {error && <small className="muted-copy" role="alert">{error}</small>}
    </div>
    <button className="btn btn-outline btn-sm" disabled={busy} onClick={async () => {
      setBusy(true);
      setError('');
      await safeDownload(() => paymentService.documentBlob(document.id), `${document.number}.pdf`, setError);
      setBusy(false);
    }}><Download size={14}/> {busy ? 'Preparing…' : 'PDF'}</button>
  </div>;
}
