import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Download, LoaderCircle, XCircle } from 'lucide-react';
import { paymentService, safeDownload } from '../../services/paymentService';
import { LoadingState } from '../../components/common/ui';

const SUCCESS_STATES = ['PAID'];
const FAILED_STATES = ['FAILED', 'EXPIRED', 'CANCELLED'];
const RETRY_STATES = ['CREATED', 'PENDING', 'FAILED', 'EXPIRED', 'CANCELLED'];

function DownloadButton({ label, request, filename }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <span className="download-action">
    <button
      className="btn btn-outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        setError('');
        await safeDownload(request, filename, setError);
        setBusy(false);
      }}
    >
      <Download size={15}/> {busy ? 'Preparing…' : label}
    </button>
    {error && <small className="muted-copy" role="alert">{error}</small>}
  </span>;
}

export default function PaymentResultPage() {
  const [params] = useSearchParams();
  const orderId = params.get('orderId');
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!orderId) { setError('No order reference was provided.'); return; }
    paymentService.order(orderId).then(setOrder).catch((issue) => setError(issue.message));
  }, [orderId]);

  if (error) return <main className="page-shell"><div className="notice notice-error" role="alert">{error}</div><Link className="btn btn-outline" to="/participant/payments">View my payments</Link></main>;
  if (!order) return <main className="page-shell"><LoadingState label="Checking your payment…"/></main>;

  // The URL query is only a hint. The backend-verified order status is the
  // single source of truth for what the user is allowed to see and download.
  const state = order.status;
  const paid = SUCCESS_STATES.includes(state);
  const failed = FAILED_STATES.includes(state);
  const refunded = state === 'REFUNDED';
  const pending = !paid && !failed && !refunded;
  const tickets = order.registrations?.flatMap((row) => row.tickets || []) || [];
  const receipt = order.documents?.find((document) => document.type === 'RECEIPT');
  const canRetry = RETRY_STATES.includes(state) && order.eventId;

  return <main className="page-shell payment-result">
    <div className={`payment-result-icon ${paid ? 'is-success' : failed || refunded ? 'is-failed' : ''}`}>
      {paid ? <CheckCircle2 size={34}/> : failed || refunded ? <XCircle size={34}/> : <LoaderCircle size={34}/>}
    </div>
    <div className="eyebrow dark-eyebrow">PAYMENT STATUS</div>
    <h1>{paid ? 'You’re registered.' : refunded ? 'This order was refunded.' : failed ? 'Payment not completed.' : 'Payment is being confirmed.'}</h1>
    <p>{paid
      ? `Your place at ${order.eventTitle} is confirmed. Your ticket and receipt are available below.`
      : refunded
        ? `Order ${order.orderNumber} was refunded. Its tickets are no longer valid.`
        : failed
          ? `Order ${order.orderNumber} did not complete. Your seat has been released; you can start again from your payments page.`
          : `We are still verifying order ${order.orderNumber}. If you just paid, refresh this page in a moment.`}</p>
    <section className="dashboard-panel result-panel">
      <dl className="event-detail-list">
        <div><dt>Order</dt><dd>{order.orderNumber}</dd></div>
        <div><dt>Event</dt><dd>{order.eventTitle}</dd></div>
        <div><dt>Tickets</dt><dd>{order.quantity}</dd></div>
        <div><dt>Amount</dt><dd>{order.currency || 'INR'} {Number(order.total || 0).toFixed(2)}</dd></div>
        <div><dt>Status</dt><dd><span className="status">{state}</span></dd></div>
        {order.failureReason && <div><dt>Reason</dt><dd>{order.failureReason}</dd></div>}
        {Number(order.refundedAmount || 0) > 0 && <div><dt>Refunded</dt><dd>{order.currency || 'INR'} {Number(order.refundedAmount).toFixed(2)}</dd></div>}
      </dl>
      {Array.isArray(order.refunds) && order.refunds.length > 0 && <section className="result-panel" aria-label="Refund history"><h2>Refund history</h2><div className="table-scroll"><table className="data-table"><thead><tr><th>Refund</th><th>Status</th><th>Amount</th><th>Date</th></tr></thead><tbody>{order.refunds.map((refund) => <tr key={refund.id}><td>{refund.transactionId || refund.id.slice(0, 8)}</td><td><span className="status">{String(refund.status || '').toLowerCase()}</span></td><td>{order.currency || 'INR'} {Number(refund.amount || 0).toFixed(2)}</td><td>{refund.processedAt || refund.createdAt ? new Date(refund.processedAt || refund.createdAt).toLocaleString() : '—'}</td></tr>)}</tbody></table></div></section>}
      {paid && <div className="result-actions">
        {tickets.map((ticket) => <React.Fragment key={ticket.id}>
          <Link className="btn btn-dark" to={`/participant/tickets?highlight=${ticket.id}`}>View ticket {ticket.ticketNumber}</Link>
          <DownloadButton label="Download ticket" request={() => paymentService.ticketPdfBlob(ticket.id)} filename={`${ticket.ticketNumber}.pdf`}/>
        </React.Fragment>)}
        {receipt && <DownloadButton label="Download receipt" request={() => paymentService.documentBlob(receipt.id)} filename={`${receipt.number}.pdf`}/>}
      </div>}
      {!paid && <div className="result-actions">
        <Link className="btn btn-dark" to="/participant/payments">View payments</Link>
        {canRetry && <Link className="btn btn-outline" to={`/checkout/${order.eventId}?ticket=${order.ticketCategoryId || ''}`}>{pending ? 'Continue payment' : 'Try again'}</Link>}
      </div>}
    </section>
    <Link className="text-link" to="/participant/dashboard">Back to dashboard</Link>
  </main>;
}
