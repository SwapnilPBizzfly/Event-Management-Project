import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CreditCard, Download, RefreshCw, Search, ShieldAlert, TrendingUp, Wallet } from 'lucide-react';
import { paymentService, safeDownload, downloadBlob } from '../../services/paymentService';
import { useToast } from '../../context/ToastContext';
import { EmptyState, FormField, LoadingState, Pagination } from '../../components/common/ui';
import Modal from '../../components/common/Modal';
import { useTheme } from '../../context/ThemeContext';

const ORDER_STATUSES = ['ALL', 'CREATED', 'PENDING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED'];
const PAYMENT_STATUSES = ['ALL', 'CREATED', 'CAPTURED', 'FAILED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED'];

function StatCard({ label, value, note, icon: Icon, tone = '' }) {
  return (
    <article className={`dashboard-panel finance-stat ${tone}`}>
      <span className="finance-stat-icon"><Icon size={19} /></span>
      <div><span>{label}</span><strong>{value ?? '—'}</strong><small>{note}</small></div>
    </article>
  );
}

function statusClass(status) {
  if (['PAID', 'CAPTURED'].includes(status)) return 'status-live';
  if (['FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED'].includes(status)) return 'status-cancel';
  return 'status-pending';
}

function formatStatus(status) {
  if (!status) return '—';
  return String(status).replace(/_/g, ' ').toLowerCase();
}

function csvEscape(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export default function OrganizerFinance() {
  const notify = useToast();
  const { formatCurrency, formatDateTime } = useTheme();
  const money = useCallback((value) => formatCurrency(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }), [formatCurrency]);
  const [searchParams] = useSearchParams();
  const focusedOrderId = searchParams.get('orderId') || '';

  const [analytics, setAnalytics] = useState(null);
  const [orders, setOrders] = useState({ orders: [], pagination: { page: 1, limit: 10, total: 0 } });
  const [payments, setPayments] = useState({ payments: [], pagination: { page: 1, limit: 10, total: 0 } });
  const [refunds, setRefunds] = useState({ refunds: [], pagination: { page: 1, limit: 10, total: 0 } });
  const [status, setStatus] = useState('ALL');
  const [paymentStatus, setPaymentStatus] = useState('ALL');
  const [query, setQuery] = useState(focusedOrderId);
  const [search, setSearch] = useState(focusedOrderId);
  const [eventId, setEventId] = useState('ALL');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [paymentPage, setPaymentPage] = useState(1);
  const [refundPage, setRefundPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refundTarget, setRefundTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => { setPage(1); setPaymentPage(1); setRefundPage(1); setSearch(query.trim()); }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => { if (focusedOrderId) { setQuery(focusedOrderId); setSearch(focusedOrderId); } }, [focusedOrderId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const queryStatus = status === 'ALL' ? '' : status;
      const queryPaymentStatus = paymentStatus === 'ALL' ? '' : paymentStatus;
      const params = {
        status: queryStatus,
        q: search || undefined,
        eventId: eventId === 'ALL' ? '' : eventId,
        from: from ? new Date(`${from}T00:00:00`).toISOString() : '',
        to: to ? new Date(`${to}T23:59:59.999`).toISOString() : '',
      };
      const [summary, orderData, paymentData, refundData] = await Promise.all([
        paymentService.organizerAnalytics(),
        paymentService.organizerOrders({ ...params, page, limit: 10 }),
        paymentService.organizerPayments({ ...params, status: queryPaymentStatus, page: paymentPage, limit: 10 }),
        paymentService.organizerRefunds({ ...params, status: '', page: refundPage, limit: 10 }).catch(() => ({ refunds: [], pagination: { page: 1, limit: 10, total: 0 } })),
      ]);
      setAnalytics(summary);
      setOrders(orderData || { orders: [], pagination: { page: 1, limit: 10, total: 0 } });
      setPayments(Array.isArray(paymentData?.payments) ? { payments: paymentData.payments, pagination: paymentData.pagination || { page: paymentPage, limit: 10, total: paymentData.payments.length } } : { payments: [], pagination: { page: 1, limit: 10, total: 0 } });
      setRefunds(refundData || { refunds: [], pagination: { page: 1, limit: 10, total: 0 } });
    } catch (issue) {
      setError(issue?.message || 'Unable to load finance data.');
    } finally {
      setLoading(false);
    }
  }, [status, paymentStatus, search, eventId, from, to, page, paymentPage, refundPage]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!focusedOrderId || loading) return;
    document.getElementById(`order-${focusedOrderId}`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [focusedOrderId, loading, orders]);

  const eventOptions = useMemo(() => {
    const map = new Map();
    (orders.orders || []).forEach((order) => { if (order.eventId && order.eventTitle) map.set(order.eventId, order.eventTitle); });
    (payments.payments || []).forEach((payment) => { if (payment.eventId && payment.eventTitle) map.set(payment.eventId, payment.eventTitle); });
    return [{ value: 'ALL', label: 'All events' }, ...Array.from(map.entries()).map(([value, label]) => ({ value, label }))];
  }, [orders.orders, payments.payments]);

  async function openOrder(orderId) {
    setDetailLoading(true);
    try {
      const detail = await paymentService.organizerOrder(orderId).catch(() => paymentService.order(orderId));
      setSelectedOrder(detail?.order || detail);
    } catch (issue) {
      notify(issue?.message || 'Unable to load order details.', 'error');
    } finally {
      setDetailLoading(false);
    }
  }

  async function submitRefund(event) {
    event.preventDefault();
    if (!refundTarget) return;
    setBusy(true);
    try {
      const payload = { orderId: refundTarget.id, reason };
      const amount = Number(refundAmount);
      if (Number.isFinite(amount) && amount > 0) payload.amount = amount;
      const result = await paymentService.requestRefund(payload);
      notify(result.pendingApproval ? 'Refund requested and awaiting approval.' : 'Refund processed successfully.');
      setRefundTarget(null);
      setReason('');
      setRefundAmount('');
      await load();
    } catch (issue) {
      notify(issue?.message || 'Unable to process refund.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function approveRefund(refund) {
    setBusy(true);
    try {
      await paymentService.processRefund(refund.id);
      notify('Refund processed successfully.');
      await load();
    } catch (issue) {
      notify(issue?.message || 'Unable to process refund.', 'error');
    } finally { setBusy(false); }
  }

  async function rejectRefund(refund) {
    setBusy(true);
    try {
      await paymentService.rejectRefund(refund.id);
      notify('Refund request rejected.');
      await load();
    } catch (issue) {
      notify(issue?.message || 'Unable to reject refund.', 'error');
    } finally { setBusy(false); }
  }

  async function exportCsv() {
    try {
      const params = {
        status: status === 'ALL' ? '' : status,
        q: search || undefined,
        eventId: eventId === 'ALL' ? '' : eventId,
        from: from ? new Date(`${from}T00:00:00`).toISOString() : '',
        to: to ? new Date(`${to}T23:59:59.999`).toISOString() : '',
      };
      try {
        const url = await paymentService.organizerExportBlob(params);
        downloadBlob(url, 'eventora-payments-export.csv');
        return;
      } catch {
        // Fallback to client-side export from loaded payments.
      }
      const rows = (payments.payments || []).map((p) => ({
        order: p.orderNumber, event: p.eventTitle, participant: p.participantName, email: p.participantEmail,
        amount: p.amount, currency: p.currency, status: p.status, method: p.method, transaction: p.transactionId, date: p.createdAt,
      }));
      const header = Object.keys(rows[0] || { order: '', event: '', participant: '', email: '', amount: '', currency: '', status: '', method: '', transaction: '', date: '' });
      const csv = [header.join(','), ...rows.map((row) => header.map((key) => csvEscape(row[key])).join(','))].join('\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
      downloadBlob(url, 'eventora-payments-export.csv');
    } catch (issue) {
      notify(issue?.message || 'Unable to export payments.', 'error');
    }
  }

  const visibleOrders = focusedOrderId
    ? (orders.orders || []).filter((row) => row.id === focusedOrderId || row.orderNumber === focusedOrderId)
    : (orders.orders || []);

  if (loading && !analytics) return <main className="page-shell finance-page"><LoadingState label="Loading finance overview…" /></main>;

  return (
    <main className="page-shell finance-page">
      <header className="dash-head">
        <div>
          <div className="eyebrow dark-eyebrow">ORGANIZER FINANCE</div>
          <h1>Payments &amp; Orders</h1>
          <p>Track collections, refunds, transactions, and order status across your events.</p>
        </div>
        <div className="inline-actions">
          <button className="btn btn-outline" onClick={exportCsv}><Download size={15} /> Export CSV</button>
          <button className="btn btn-outline" onClick={load}><RefreshCw size={15} /> Refresh</button>
        </div>
      </header>

      {error && <div className="notice notice-error" role="alert">{error}</div>}

      <section className="admin-stat-grid finance-stats">
        <StatCard label="Total collected" value={money(analytics?.totalCollection)} note="Verified captured payments" icon={TrendingUp} />
        <StatCard label="Gross revenue" value={money(analytics?.grossRevenue ?? analytics?.totalCollection)} note="Before refunds" icon={Wallet} tone="mint" />
        <StatCard label="Net revenue" value={money(analytics?.netRevenue)} note="Gross minus processed refunds" icon={CreditCard} tone="mint" />
        <StatCard label="Paid orders" value={analytics?.paidOrders ?? analytics?.paidRegistrations ?? 0} note={`${analytics?.freeRegistrations ?? 0} free registrations`} icon={CreditCard} tone="violet" />
        <StatCard label="Pending payments" value={analytics?.pendingPayments ?? 0} note="Created or awaiting confirmation" icon={RefreshCw} tone="amber" />
        <StatCard label="Failed payments" value={analytics?.failedPayments ?? 0} note="Failed orders / checkout failures" icon={ShieldAlert} tone="amber" />
        <StatCard label="Total refunded" value={money(analytics?.totalRefundedAmount ?? analytics?.refundAmount)} note="Processed refunds only" icon={CreditCard} />
        <StatCard label="Successful transactions" value={analytics?.successfulTransactions ?? 0} note={`${analytics?.pendingRefunds ?? 0} refund(s) pending`} icon={TrendingUp} />
      </section>

      <section className="dashboard-panel">
        <div className="panel-heading">
          <div><span className="eyebrow dark-eyebrow">ORDERS</span><h2>Registration orders</h2></div>
          <label className="search-filter"><Search size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search order, participant, event, transaction" aria-label="Search orders" /></label>
        </div>
        <div className="filter-row">
          <label>Status<select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>{ORDER_STATUSES.map((item) => <option key={item} value={item}>{item === 'ALL' ? 'All statuses' : formatStatus(item)}</option>)}</select></label>
          <label>Event<select value={eventId} onChange={(e) => { setEventId(e.target.value); setPage(1); }}>{eventOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          <label>From<input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label>
          <label>To<input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></label>
        </div>
        {loading ? <LoadingState label="Loading orders…" /> : visibleOrders.length ? (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Order</th><th>Participant</th><th>Event</th><th>Ticket</th><th>Qty</th><th>Amount</th><th>Payment</th><th>Transaction</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead>
                <tbody>{visibleOrders.map((row) => (
                  <tr id={`order-${row.id}`} className={focusedOrderId === row.id ? 'is-focused' : ''} key={row.id}>
                    <td><strong>{row.orderNumber}</strong></td>
                    <td>{row.participantName || '—'}<small className="muted-copy">{row.participantEmail || ''}</small></td>
                    <td>{row.eventTitle || '—'}</td>
                    <td>{row.ticketType || 'Ticket'}</td>
                    <td>{row.quantity ?? '—'}</td>
                    <td>{money(row.total)}</td>
                    <td>{row.paymentMethod || (Number(row.total) === 0 ? 'Free' : '—')}</td>
                    <td>{row.transactionId || '—'}</td>
                    <td><span className={`status ${statusClass(row.status)}`}>{formatStatus(row.status)}</span></td>
                    <td>{formatDateTime(row.createdAt || row.paidAt || row.expiresAt)}</td>
                    <td>
                      <div className="inline-actions">
                        <button className="btn btn-outline btn-sm" onClick={() => openOrder(row.id)}>View</button>
                        {row.status === 'PAID' && <button className="btn btn-outline btn-sm" onClick={() => { setRefundTarget(row); setReason(''); setRefundAmount(''); }}>Refund</button>}
                      </div>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <Pagination page={orders.pagination.page} pages={Math.ceil((orders.pagination.total || 0) / (orders.pagination.limit || 10))} total={orders.pagination.total} limit={orders.pagination.limit} onPage={setPage} />
          </>
        ) : <EmptyState icon={CreditCard} title="No orders found" body="Orders matching your filters will appear here." />}
      </section>

      <section className="dashboard-panel">
        <div className="panel-heading"><div><span className="eyebrow dark-eyebrow">GATEWAY TRANSACTIONS</span><h2>Payment attempts</h2></div>
          <label>Status<select value={paymentStatus} onChange={(e) => { setPaymentStatus(e.target.value); setPaymentPage(1); }}>{PAYMENT_STATUSES.map((item) => <option key={item} value={item}>{item === 'ALL' ? 'All statuses' : formatStatus(item)}</option>)}</select></label>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Transaction</th><th>Order</th><th>Participant</th><th>Amount</th><th>Method</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>{(payments.payments || []).map((row) => (
              <tr key={row.id}>
                <td><strong>{row.transactionId || row.gatewayPaymentId || '—'}</strong></td>
                <td>{row.orderNumber || row.order?.orderNumber || '—'}</td>
                <td>{row.participantName || row.order?.participant?.name || '—'}<small className="muted-copy">{row.participantEmail || row.order?.participant?.email || ''}</small></td>
                <td>{money(row.amount)}</td>
                <td>{row.method || '—'}</td>
                <td><span className={`status ${statusClass(row.status)}`}>{formatStatus(row.status)}</span></td>
                <td>{formatDateTime(row.createdAt)}</td>
              </tr>
            ))}</tbody>
          </table>
          {!payments.payments?.length && <p className="muted-copy">No gateway transactions match this filter.</p>}
        </div>
        <Pagination page={payments.pagination?.page || 1} pages={Math.ceil((payments.pagination?.total || 0) / (payments.pagination?.limit || 10))} total={payments.pagination?.total || 0} limit={payments.pagination?.limit || 10} onPage={setPaymentPage} />
        <p className="muted-copy"><Download size={14} /> Export includes verified payment records. Sensitive card details are never stored.</p>
      </section>

      <section className="dashboard-panel">
        <div className="panel-heading"><div><span className="eyebrow dark-eyebrow">REFUNDS</span><h2>Refund requests &amp; history</h2></div></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Refund</th><th>Order</th><th>Participant</th><th>Amount</th><th>Status</th><th>Reason</th><th>Date</th><th>Actions</th></tr></thead>
            <tbody>{(refunds.refunds || []).map((refund) => (
              <tr key={refund.id}>
                <td><strong>{refund.gatewayRefundId || refund.id.slice(0, 8)}</strong></td>
                <td>{refund.orderNumber || '—'}<small className="muted-copy">{refund.eventTitle || ''}</small></td>
                <td>{refund.participantName || '—'}<small className="muted-copy">{refund.participantEmail || ''}</small></td>
                <td>{money(refund.amount)}</td>
                <td><span className={`status ${statusClass(refund.status === 'PROCESSED' ? 'PAID' : refund.status === 'FAILED' ? 'FAILED' : 'PENDING')}`}>{formatStatus(refund.status)}</span></td>
                <td>{refund.reason || '—'}</td>
                <td>{formatDateTime(refund.processedAt || refund.createdAt)}</td>
                <td>{refund.status === 'PENDING' ? <div className="inline-actions"><button className="btn btn-dark btn-sm" disabled={busy} onClick={() => approveRefund(refund)}>Approve</button><button className="btn btn-outline btn-sm" disabled={busy} onClick={() => rejectRefund(refund)}>Reject</button></div> : '—'}</td>
              </tr>
            ))}</tbody>
          </table>
          {!refunds.refunds?.length && <p className="muted-copy">No refund requests yet.</p>}
        </div>
        <Pagination page={refunds.pagination?.page || 1} pages={Math.ceil((refunds.pagination?.total || 0) / (refunds.pagination?.limit || 10))} total={refunds.pagination?.total || 0} limit={refunds.pagination?.limit || 10} onPage={setRefundPage} />
      </section>

      <Modal open={Boolean(refundTarget)} onClose={busy ? undefined : () => setRefundTarget(null)} title="Process refund" description={refundTarget ? `Order ${refundTarget.orderNumber} · ${money(refundTarget.total)}` : ''} size="small">
        <form className="event-form" onSubmit={submitRefund}>
          <FormField label="Refund amount (optional)" hint="Leave blank for full refundable amount. Partial refunds are supported when enabled by the captured payment.">
            <input type="number" min="0.01" step="0.01" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} placeholder="Full amount" />
          </FormField>
          <FormField label="Reason" required><textarea required minLength="5" maxLength="500" rows="4" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain why this order should be refunded." /></FormField>
          <button className="btn btn-dark" disabled={busy}>{busy ? 'Submitting…' : 'Submit refund'}</button>
        </form>
      </Modal>

      <Modal open={Boolean(selectedOrder) || detailLoading} onClose={detailLoading ? undefined : () => setSelectedOrder(null)} title="Order details" description={selectedOrder ? selectedOrder.orderNumber : ''} size="medium">
        {detailLoading && <LoadingState label="Loading order details…" />}
        {selectedOrder && !detailLoading && <div className="event-form">
          <dl className="event-detail-list">
            <div><dt>Event</dt><dd>{selectedOrder.eventTitle}</dd></div>
            <div><dt>Status</dt><dd><span className={`status ${statusClass(selectedOrder.status)}`}>{formatStatus(selectedOrder.status)}</span></dd></div>
            <div><dt>Total</dt><dd>{money(selectedOrder.total)}</dd></div>
            <div><dt>Refunded</dt><dd>{money(selectedOrder.refundedAmount || 0)}</dd></div>
            <div><dt>Refundable</dt><dd>{money(selectedOrder.refundableAmount || 0)}</dd></div>
            <div><dt>Gateway order</dt><dd>{selectedOrder.gatewayOrderId || '—'}</dd></div>
          </dl>
          <h3>Payments</h3>
          {(selectedOrder.payments || []).length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Transaction</th><th>Status</th><th>Method</th><th>Amount</th><th>Date</th></tr></thead><tbody>{selectedOrder.payments.map((p) => <tr key={p.id}><td>{p.transactionId || '—'}</td><td>{formatStatus(p.status)}</td><td>{p.method || '—'}</td><td>{money(p.amount)}</td><td>{formatDateTime(p.paidAt || p.createdAt)}</td></tr>)}</tbody></table></div> : <p className="muted-copy">No payment transactions.</p>}
          <h3>Refunds</h3>
          {(selectedOrder.refunds || []).length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Refund</th><th>Status</th><th>Amount</th><th>Date</th></tr></thead><tbody>{selectedOrder.refunds.map((r) => <tr key={r.id}><td>{r.transactionId || r.id.slice(0, 8)}</td><td>{formatStatus(r.status)}</td><td>{money(r.amount)}</td><td>{formatDateTime(r.processedAt || r.createdAt)}</td></tr>)}</tbody></table></div> : <p className="muted-copy">No refunds for this order.</p>}
        </div>}
      </Modal>
    </main>
  );
}
