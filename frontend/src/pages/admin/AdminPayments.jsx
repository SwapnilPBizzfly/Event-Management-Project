import React, { useCallback, useEffect, useState } from 'react';
import { CreditCard, Download, RefreshCw, ShieldCheck, TrendingUp } from 'lucide-react';
import { paymentService, safeDownload } from '../../services/paymentService';
import { useToast } from '../../context/ToastContext';
import { LoadingState } from '../../components/common/ui';
import { AdminNotice, AdminPageHeading, StatCard, StatusBadge } from '../../components/admin/AdminPrimitives';

const money = (value) => `INR ${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
const format = (value) => value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export default function AdminPayments() {
  const notify = useToast();
  const [analytics, setAnalytics] = useState(null);
  const [payments, setPayments] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [status, setStatus] = useState('ALL');
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [summary, gatewayPayments, pending] = await Promise.all([
        paymentService.adminAnalytics(),
        paymentService.adminPayments({ status, limit: 100 }),
        paymentService.pendingRefunds(),
      ]);
      setAnalytics(summary);
      setPayments(gatewayPayments.payments);
      setRefunds(pending.refunds);
    } catch (issue) { setError(issue.message); }
    finally { setLoading(false); }
  }, [status]);

  useEffect(() => { load(); }, [load]);

  async function processRefund(refund) {
    setBusy(refund.id);
    try {
      const result = await paymentService.processRefund(refund.id);
      notify(result.message || `Refund ${result.refund?.gatewayRefundId || ''} processed.`);
      await load();
    } catch (issue) { notify(issue.message, 'error'); }
    finally { setBusy(''); }
  }

  async function rejectRefund(refund) {
    setBusy(refund.id);
    try {
      const result = await paymentService.rejectRefund(refund.id);
      notify(result.message || 'Refund request rejected.');
      await load();
    } catch (issue) { notify(issue.message, 'error'); }
    finally { setBusy(''); }
  }

  async function exportPayments() {
    setBusy('export');
    const done = await safeDownload(
      () => paymentService.adminPaymentsExport({ status }),
      `eventora-payments-${status.toLowerCase()}.csv`,
      (message) => notify(message, 'error'),
    );
    if (done) notify('Payment report exported.');
    setBusy('');
  }

  return <>
    <AdminPageHeading eyebrow="PLATFORM FINANCE" title="Payments & refunds" description="Verified gateway transactions and refund approvals across every event." action={<>
      <button className="admin-secondary-button" onClick={load}><RefreshCw size={15}/> Refresh</button>
      <button className="admin-secondary-button" disabled={busy === 'export'} onClick={exportPayments}><Download size={15}/> {busy === 'export' ? 'Exporting…' : 'Export CSV'}</button>
    </>}/>
    <AdminNotice error={error} retry={load}/>
    {loading && !analytics ? <div className="admin-state"><span className="admin-spinner"/>Loading payment data…</div> : analytics && <>
      <section className="admin-stat-grid">
        <StatCard label="Platform collection" value={money(analytics.totalCollection)} note="Verified paid orders" icon={TrendingUp}/>
        <StatCard label="Net revenue" value={money(analytics.netRevenue)} note="After refunds" icon={CreditCard} tone="mint"/>
        <StatCard label="Orders" value={analytics.totalOrders} note={`${analytics.paidRegistrations} paid · ${analytics.freeRegistrations} free`} icon={CreditCard} tone="violet"/>
        <StatCard label="Pending" value={analytics.pendingPayments} note="Unconfirmed orders" icon={RefreshCw} tone="amber"/>
        <StatCard label="Failures" value={analytics.failedPayments} note="Failed payment attempts" icon={CreditCard} tone="amber"/>
        <StatCard label="Refunds" value={money(analytics.refundAmount)} note="Processed to participants" icon={ShieldCheck} tone="mint"/>
      </section>
      <section className="admin-panel admin-payments-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">REFUND APPROVALS</span><h2>Pending refund requests</h2></div></div>
        {refunds.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Order</th><th>Event</th><th>Requested by</th><th>Amount</th><th>Reason</th><th>Date</th><th>Action</th></tr></thead><tbody>{refunds.map((refund) => <tr key={refund.id}>
          <td>{refund.order?.orderNumber}</td>
          <td>{refund.order?.event?.title}</td>
          <td>{refund.requestedBy?.name}<small className="admin-cell-sub">{refund.requestedBy?.email}</small></td>
          <td>{money(refund.amount)}</td>
          <td>{refund.reason}</td>
          <td>{format(refund.createdAt)}</td>
          <td><div className="inline-actions">
            <button className="admin-primary-button" disabled={busy === refund.id} onClick={() => processRefund(refund)}>{busy === refund.id ? 'Processing…' : 'Process refund'}</button>
            <button className="admin-secondary-button" disabled={busy === refund.id} onClick={() => rejectRefund(refund)}>Reject</button>
          </div></td>
        </tr>)}</tbody></table></div> : <p className="admin-muted">No refunds are waiting for approval.</p>}
      </section>
      <section className="admin-panel admin-payments-panel"><div className="admin-panel-heading"><div><span className="admin-eyebrow">GATEWAY RECORDS</span><h2>All payment attempts</h2></div><label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="ALL">All statuses</option>{['CAPTURED','AUTHORIZED','FAILED','REFUNDED'].map((item) => <option key={item} value={item}>{item.toLowerCase()}</option>)}</select></label></div>
        {loading ? <LoadingState label="Loading payments…"/> : <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Transaction</th><th>Order</th><th>Event</th><th>Participant</th><th>Amount</th><th>Method</th><th>Status</th><th>Date</th></tr></thead><tbody>{payments.map((payment) => <tr key={payment.id}>
          <td>{payment.gatewayPaymentId || '—'}</td>
          <td>{payment.order?.orderNumber}</td>
          <td>{payment.order?.event?.title}</td>
          <td>{payment.order?.participant?.name}<small className="admin-cell-sub">{payment.order?.participant?.email}</small></td>
          <td>{money(payment.amount)}</td>
          <td>{payment.method || '—'}</td>
          <td><StatusBadge value={payment.status}/></td>
          <td>{format(payment.createdAt)}</td>
        </tr>)}</tbody></table>{!payments.length && <p className="admin-muted">No payment attempts match this filter.</p>}{payments.length >= 100 && <p className="admin-muted">Showing the first 100 results. Use Export CSV for a larger report.</p>}</div>}
      </section>
    </>}
  </>;
}
