import React, { useState } from 'react';
import { CheckCircle2, QrCode, ScanLine, XCircle } from 'lucide-react';
import { paymentService } from '../../services/paymentService';
import { FormField } from '../../components/common/ui';
import { useTheme } from '../../context/ThemeContext';

export default function OrganizerTicketVerification() {
  const { formatDateTime } = useTheme();
  const format = (value) => (value ? formatDateTime(value) : '—');
  const [token, setToken] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function verify(event) {
    event.preventDefault();
    setError('');
    setResult(null);
    setBusy(true);
    try { setResult(await paymentService.verifyTicket(token.trim())); }
    catch (issue) { setError(issue.message); }
    finally { setBusy(false); }
  }

  return <main className="page-shell ticket-verification">
    <div className="eyebrow dark-eyebrow">ENTRY CONTROL</div>
    <h1>Verify a digital ticket.</h1>
    <p className="muted-copy">Scan with a QR reader or paste the signed code. Each successful check-in is recorded once and cannot be reused.</p>
    <section className="dashboard-panel verification-panel">
      <form onSubmit={verify} className="event-form">
        <FormField label="Signed QR token" required hint="The QR code contains this token. You can also type it manually." error={error}>
          <input required value={token} onChange={(event) => setToken(event.target.value)} placeholder="Paste the QR token here" autoComplete="off"/>
        </FormField>
        <button className="btn btn-dark" disabled={busy || !token.trim()}>{busy ? 'Verifying…' : <><ScanLine size={16}/> Verify & check in</>}</button>
      </form>
      {result && <div className={`verification-result ${result.valid ? 'is-valid' : 'is-invalid'}`} role="status">
        {result.valid ? <CheckCircle2 size={28}/> : <XCircle size={28}/>}
        <div><strong>{result.valid ? 'Valid ticket — checked in.' : 'Already checked in.'}</strong>
          <dl className="event-detail-list">
            <div><dt>Ticket</dt><dd>{result.ticket?.ticketNumber}</dd></div>
            <div><dt>Attendee</dt><dd>{result.ticket?.attendeeName}</dd></div>
            <div><dt>Event</dt><dd>{result.ticket?.eventTitle}</dd></div>
            {result.checkedInAt && <div><dt>Checked in</dt><dd>{format(result.checkedInAt)}</dd></div>}
          </dl>
        </div>
      </div>}
      {!result && !error && <div className="verification-placeholder"><QrCode size={32}/><p>Verification result will appear here.</p></div>}
    </section>
  </main>;
}
