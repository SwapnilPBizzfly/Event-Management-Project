import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CreditCard, Download, RefreshCw, ShieldAlert, TrendingUp } from 'lucide-react';
import { paymentService } from '../../services/paymentService';
import { useToast } from '../../context/ToastContext';
import { FormField, LoadingState, Pagination } from '../../components/common/ui';
import Modal from '../../components/common/Modal';
import { useTheme } from '../../context/ThemeContext';

function StatCard({ label, value, note, icon: Icon, tone = '' }) {
  return <article className={`dashboard-panel finance-stat ${tone}`}><span className="finance-stat-icon"><Icon size={19}/></span><div><span>{label}</span><strong>{value ?? '—'}</strong><small>{note}</small></div></article>;
}

export default function OrganizerFinance() {
  const notify = useToast();
  const { formatCurrency: money, formatDateTime: format } = useTheme();
  const [searchParams] = useSearchParams();
  const focusedOrderId = searchParams.get('orderId') || '';
  const [analytics, setAnalytics] = useState(null);
  const [orders, setOrders] = useState({ orders: [], pagination: { page: 1, limit: 10, total: 0 } });
  const [payments, setPayments] = useState([]);
  const [refundTarget, setRefundTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      // The UI's "All statuses" option is represented by an empty string in
      // the payments API validator; sending the literal "ALL" returns HTTP 400.
      const queryStatus = status === 'ALL' ? '' : status;
      const [summary, orderData, paymentData] = await Promise.all([
        paymentService.organizerAnalytics(),
        paymentService.organizerOrders({ page, limit: 10, status: queryStatus }),
        paymentService.organizerPayments({ status: queryStatus, limit: 100 }),
      ]);
      setAnalytics(summary);
      setOrders(orderData);
      setPayments(paymentData.payments);
    } catch (issue) { setError(issue.message); }
    finally { setLoading(false); }
  }, [page, status]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [status]);
  useEffect(() => {
    if (!focusedOrderId || loading) return;
    document.getElementById(`order-${focusedOrderId}`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [focusedOrderId, loading, orders]);

  async function submitRefund(event) {
    event.preventDefault();
    if (!refundTarget) return;
    setBusy(true);
    try {
      const result = await paymentService.requestRefund({ orderId: refundTarget.id, reason });
      notify(result.pendingApproval ? 'Refund requested and awaiting platform approval.' : 'Refund processed.');
      setRefundTarget(null);
      setReason('');
      await load();
    } catch (issue) { notify(issue.message, 'error'); }
    finally { setBusy(false); }
  }

  if (loading && !analytics) return <main className="page-shell"><LoadingState label="Loading finance overview…"/></main>;

  const visibleOrders = focusedOrderId
    ? orders.orders.filter((row) => row.id === focusedOrderId || row.orderNumber === focusedOrderId)
    : orders.orders;

  return <main className="page-shell finance-page">
    <header className="dash-head"><div><div className="eyebrow dark-eyebrow">ORGANIZER FINANCE</div><h1>Payments & orders</h1><p>Live collection, payment status, and refunds across your events.</p></div><button className="btn btn-outline" onClick={load}><RefreshCw size={15}/> Refresh</button></header>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    <section className="admin-stat-grid finance-stats">
      <StatCard label="Collected" value={money(analytics?.totalCollection)} note="Verified paid orders" icon={TrendingUp}/>
      <StatCard label="Net revenue" value={money(analytics?.netRevenue)} note="After processed refunds" icon={CreditCard} tone="mint"/>
      <StatCard label="Paid orders" value={analytics?.paidRegistrations ?? 0} note={`${analytics?.freeRegistrations ?? 0} free tickets`} icon={CreditCard} tone="violet"/>
      <StatCard label="Pending payments" value={analytics?.pendingPayments ?? 0} note="Awaiting confirmation" icon={RefreshCw} tone="amber"/>
      <StatCard label="Failed payments" value={analytics?.failedPayments ?? 0} note="Gateway or checkout failures" icon={ShieldAlert} tone="amber"/>
      <StatCard label="Refunded" value={money(analytics?.refundAmount)} note="Processed refunds" icon={CreditCard} tone="mint"/>
    </section>
    <section className="dashboard-panel"><div className="panel-heading"><div><span className="eyebrow dark-eyebrow">ORDERS</span><h2>Registration orders</h2></div><label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="ALL">All statuses</option>{['CREATED','PENDING','PAID','FAILED','CANCELLED','EXPIRED','REFUNDED'].map((item) => <option key={item} value={item}>{item.toLowerCase()}</option>)}</select></label></div>
      {loading ? <LoadingState label="Loading orders…"/> : <div className="table-scroll"><table className="data-table"><thead><tr><th>Order</th><th>Event</th><th>Ticket</th><th>Amount</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead><tbody>{visibleOrders.map((row) => <tr id={`order-${row.id}`} className={focusedOrderId === row.id ? 'is-focused' : ''} key={row.id}>
        <td><strong>{row.orderNumber}</strong></td>
        <td>{row.eventTitle}</td>
        <td>{row.ticketType || 'Ticket'} × {row.quantity}</td>
        <td>{money(row.total)}</td>
        <td><span className="status">{row.status.toLowerCase()}</span></td>
        <td>{format(row.expiresAt)}</td>
        <td>{row.status === 'PAID' && <button className="btn btn-outline btn-sm" onClick={() => { setRefundTarget(row); setReason(''); }}>Refund</button>}</td>
      </tr>)}</tbody></table>{!visibleOrders.length && <p className="muted-copy">No orders match this filter.</p>}</div>}
      <Pagination page={orders.pagination.page} pages={Math.ceil((orders.pagination.total || 0) / (orders.pagination.limit || 10))} total={orders.pagination.total} limit={orders.pagination.limit} onPage={setPage}/>
    </section>
    <section className="dashboard-panel"><div className="panel-heading"><div><span className="eyebrow dark-eyebrow">GATEWAY TRANSACTIONS</span><h2>Payment attempts</h2></div></div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>Transaction</th><th>Order</th><th>Participant</th><th>Amount</th><th>Method</th><th>Status</th><th>Date</th></tr></thead><tbody>{payments.map((row) => <tr key={row.id}>
        <td><strong>{row.gatewayPaymentId || '—'}</strong></td>
        <td>{row.order?.orderNumber}</td>
        <td>{row.order?.participant?.name || '—'}<small className="muted-copy">{row.order?.participant?.email}</small></td>
        <td>{money(row.amount)}</td>
        <td>{row.method || '—'}</td>
        <td><span className="status">{row.status.toLowerCase()}</span></td>
        <td>{format(row.createdAt)}</td>
      </tr>)}</tbody></table>{!payments.length && <p className="muted-copy">No gateway transactions yet.</p>}</div>
      <p className="muted-copy"><Download size={14}/> Payment records are read from the verified gateway data. Sensitive card details are never stored.</p>
      <Link className="text-link" to="/organizer/tickets/verify">Verify a ticket QR code →</Link>
    </section>
    <Modal open={Boolean(refundTarget)} onClose={busy ? undefined : () => setRefundTarget(null)} title="Request a refund" description={refundTarget ? `Order ${refundTarget.orderNumber} · ${money(refundTarget.total)}` : ''} size="small">
      <form className="event-form" onSubmit={submitRefund}>
        <FormField label="Reason" required><textarea required minLength="5" maxLength="500" rows="4" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Explain why this order should be refunded."/></FormField>
        <p className="muted-copy">Refund requests are reviewed before processing when approval is required.</p>
        <button className="btn btn-dark" disabled={busy}>{busy ? 'Submitting…' : 'Submit request'}</button>
      </form>
    </Modal>
  </main>;
}
