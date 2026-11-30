import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CreditCard, Download, Receipt, RefreshCw, Search, Ticket as TicketIcon } from 'lucide-react';
import { paymentService, safeDownload } from '../../services/paymentService';
import { EmptyState, FormField, LoadingState, Pagination } from '../../components/common/ui';
import Modal from '../../components/common/Modal';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All statuses' },
  { value: 'CREATED', label: 'Created' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'PAID', label: 'Successful' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'REFUNDED', label: 'Refunded' },
];

const STATUS_LABELS = {
  CREATED: 'Pending',
  PENDING: 'Pending',
  PAID: 'Successful',
  CAPTURED: 'Successful',
  PARTIALLY_REFUNDED: 'Partially refunded',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
  REFUNDED: 'Refunded',
};

function statusClass(status) {
  if (status === 'PAID' || status === 'CAPTURED') return 'status-live';
  if (['FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED'].includes(status)) return 'status-cancel';
  return 'status-pending';
}

export default function ParticipantPayments() {
  const { formatCurrency, formatDateTime } = useTheme();
  const money = (value) => formatCurrency(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const notify = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('orderId') || params.get('q') || '');
  const [search, setSearch] = useState(params.get('orderId') || params.get('q') || '');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ orders: [], pagination: { page: 1, limit: 10, total: 0 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refundOrder, setRefundOrder] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const requestRef = useRef(0);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    const orderId = params.get('orderId');
    const q = params.get('q');
    const next = orderId || q || '';
    if (next) {
      setQuery(next);
      setSearch(next);
      setPage(1);
    }
  }, [params]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(query.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const load = useCallback(async (nextPage = page, nextStatus = status, nextSearch = search) => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError('');
    try {
      const response = await paymentService.orders({
        page: nextPage,
        limit: 10,
        status: nextStatus === 'ALL' ? '' : nextStatus,
        q: nextSearch || undefined,
      });
      if (!mountedRef.current || requestId !== requestRef.current) return;
      setData({
        orders: Array.isArray(response?.orders) ? response.orders : [],
        pagination: response?.pagination || { page: nextPage, limit: 10, total: 0 },
      });
    } catch (issue) {
      if (!mountedRef.current || requestId !== requestRef.current) return;
      if (issue?.status === 401) {
        setError('Your session has expired. Please log in again to view your payments.');
      } else {
        setError(issue?.message || 'Unable to load your payments. Please try again.');
      }
      setData((current) => ({ ...current, orders: [] }));
    } finally {
      if (mountedRef.current && requestId === requestRef.current) setLoading(false);
    }
  }, [page, status, search]);

  useEffect(() => { load(page, status, search); }, [load, page, status, search]);

  async function cancel(order) {
    setBusy(true);
    try {
      await paymentService.cancelOrder(order.id);
      notify('Payment order cancelled. The seat has been released.');
      await load(page, status, search);
    } catch (issue) {
      notify(issue.message || 'Unable to cancel this order.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function submitRefund(submitEvent) {
    submitEvent.preventDefault();
    if (!refundOrder) return;
    setBusy(true);
    try {
      await paymentService.requestRefund({ orderId: refundOrder.id, reason: reason.trim() });
      notify('Refund requested. You will be notified when it is processed.');
      setRefundOrder(null);
      setReason('');
      await load(page, status, search);
    } catch (issue) {
      notify(issue.message || 'Unable to submit refund request.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const rows = Array.isArray(data.orders) ? data.orders : [];
  const total = Number(data.pagination?.total || 0);
  const pages = Math.max(1, Math.ceil(total / Number(data.pagination?.limit || 10)));
  const hasFilters = status !== 'ALL' || Boolean(search);
  const showEmpty = !loading && !error && rows.length === 0;

  return <main className="page-shell participant-payments">
    <header className="dash-head">
      <div>
        <div className="eyebrow dark-eyebrow">PAYMENTS & ORDERS</div>
        <h1>My payments</h1>
        <p>Track orders, retry pending payments, and request refunds.</p>
      </div>
      <Link className="btn btn-dark" to="/participant/events"><TicketIcon size={16}/> Browse events</Link>
    </header>

    <section className="dashboard-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow dark-eyebrow">ORDER HISTORY</span>
          <h2>Your orders</h2>
        </div>
        <label className="search-filter">
          <Search size={15}/>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by order ID, event, or transaction"
            aria-label="Search payments"
          />
        </label>
      </div>

      <div className="filter-row">
        <label>Status
          <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} aria-label="Filter payment status">
            {STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => load(page, status, search)} disabled={loading}>
          <RefreshCw size={14}/> Refresh
        </button>
      </div>

      {loading && <LoadingState label="Loading your payments…"/>}

      {!loading && error && <div className="notice notice-error" role="alert" aria-live="polite">
        <AlertCircle size={17}/>
        <span>{error}</span>
        <div className="inline-actions">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => load(page, status, search)}>Retry</button>
          {error.toLowerCase().includes('log in') && <button type="button" className="btn btn-dark btn-sm" onClick={() => navigate('/login')}>Log in</button>}
        </div>
      </div>}

      {showEmpty && !hasFilters && <EmptyState
        icon={CreditCard}
        title="No payments yet."
        body="Your completed and pending orders will appear here."
        action={<Link className="btn btn-dark" to="/participant/events"><TicketIcon size={16}/> Browse Events</Link>}
      />}

      {showEmpty && hasFilters && <EmptyState
        icon={Search}
        title="No payments match your filters."
        body="Try a different status, order ID, event name, or transaction reference."
        action={<button type="button" className="btn btn-outline" onClick={() => { setStatus('ALL'); setQuery(''); setSearch(''); setPage(1); }}>Clear filters</button>}
      />}

      {!loading && !error && rows.length > 0 && <div className="table-wrap" role="region" aria-label="Payment orders" tabIndex={0}>
        <table>
          <caption className="sr-only">Payment orders</caption>
          <thead>
            <tr>
              <th scope="col">Order ID</th>
              <th scope="col">Event name</th>
              <th scope="col">Registration date</th>
              <th scope="col">Payment date</th>
              <th scope="col">Ticket quantity</th>
              <th scope="col">Total amount</th>
              <th scope="col">Payment method</th>
              <th scope="col">Payment status</th>
              <th scope="col">Transaction reference</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const method = row.paymentMethod || (Number(row.total) === 0 ? 'Free' : '—');
              const paymentDate = row.paymentDate || (row.status === 'PAID' ? row.createdAt : null);
              return <tr key={row.id}>
                <td data-label="Order ID">
                  <div>
                    <strong>{row.orderNumber}</strong>
                    <small className="muted-copy">{row.ticketType || 'Ticket'}</small>
                  </div>
                </td>
                <td data-label="Event name">{row.eventTitle || '—'}</td>
                <td data-label="Registration date">{row.createdAt ? formatDateTime(row.createdAt) : '—'}</td>
                <td data-label="Payment date">{paymentDate ? formatDateTime(paymentDate) : '—'}</td>
                <td data-label="Ticket quantity">{row.quantity ?? '—'}</td>
                <td data-label="Total amount">{money(row.total)}</td>
                <td data-label="Payment method">{method}</td>
                <td data-label="Payment status">
                  <span className={`status ${statusClass(row.status)}`}>{STATUS_LABELS[row.status] || row.status?.toLowerCase() || 'Unknown'}</span>
                </td>
                <td data-label="Transaction reference">{row.transactionReference || '—'}</td>
                <td data-label="Actions">
                  <div className="inline-actions">
                    <Link className="btn btn-outline btn-sm" to={`/payments/result?orderId=${row.id}&status=${row.status === 'PAID' ? 'success' : String(row.status || '').toLowerCase()}`}>View order details</Link>
                    {['CREATED', 'PENDING', 'FAILED'].includes(row.status) && row.eventId && <Link className="btn btn-dark btn-sm" to={`/checkout/${row.eventId}?ticket=${row.ticketCategoryId || ''}`}>Retry payment</Link>}
                    {['CREATED', 'PENDING'].includes(row.status) && <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => cancel(row)}>Cancel</button>}
                    {row.status === 'PAID' && <button type="button" className="btn btn-outline btn-sm" onClick={() => { setRefundOrder(row); setReason(''); }}>Request refund</button>}
                  </div>
                </td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>}

      {!loading && !error && total > 0 && <Pagination
        page={Number(data.pagination?.page || 1)}
        pages={pages}
        total={total}
        limit={Number(data.pagination?.limit || 10)}
        onPage={setPage}
      />}
    </section>

    <section className="dashboard-panel">
      <div className="panel-heading">
        <div><span className="eyebrow dark-eyebrow">DOCUMENTS</span><h2>Receipts and tax invoices</h2></div>
        <Link className="text-link" to="/participant/tickets"><Receipt size={15}/> My tickets</Link>
      </div>
      <Documents/>
    </section>

    <Modal open={Boolean(refundOrder)} onClose={busy ? undefined : () => setRefundOrder(null)} title="Request a refund" description={refundOrder ? `Order ${refundOrder.orderNumber} · ${money(refundOrder.total)}` : ''} size="small">
      <form className="event-form" onSubmit={submitRefund}>
        <FormField label="Reason for refund" required>
          <textarea required minLength="5" maxLength="500" rows="4" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Explain why you are requesting a refund."/>
        </FormField>
        <button className="btn btn-dark" disabled={busy}>{busy ? 'Submitting…' : 'Submit request'}</button>
      </form>
    </Modal>
  </main>;
}

function Documents() {
  const { formatCurrency } = useTheme();
  const money = (value) => formatCurrency(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const [documents, setDocuments] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    paymentService.documents()
      .then((result) => { if (active) setDocuments(Array.isArray(result?.documents) ? result.documents : []); })
      .catch((issue) => { if (active) setError(issue.message || 'Unable to load documents.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <LoadingState label="Loading documents…"/>;
  if (error) return <div className="notice notice-error" role="alert">{error}</div>;
  if (!documents.length) return <p className="muted-copy">Receipts appear here after a verified payment.</p>;
  return <div className="recent-list">{documents.map((document) => <DocumentDownload key={document.id} document={document} money={money}/>)}</div>;
}

function DocumentDownload({ document, money }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <div className="recent-row">
    <span className="recent-avatar"><Receipt size={16}/></span>
    <div>
      <strong>{document.type === 'TAX_INVOICE' ? 'Tax invoice' : 'Receipt'} {document.number}</strong>
      <small>{document.eventTitle} · {money(document.total)}</small>
      {error && <small className="muted-copy" role="alert">{error}</small>}
    </div>
    <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={async () => {
      setBusy(true);
      setError('');
      await safeDownload(() => paymentService.documentBlob(document.id), `${document.number}.pdf`, setError);
      setBusy(false);
    }}><Download size={14}/> {busy ? 'Preparing…' : 'PDF'}</button>
  </div>;
}