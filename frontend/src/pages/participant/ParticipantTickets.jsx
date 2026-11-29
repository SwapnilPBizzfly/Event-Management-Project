import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, QrCode, Ticket as TicketIcon } from 'lucide-react';
import { paymentService, safeDownload } from '../../services/paymentService';
import { LoadingState } from '../../components/common/ui';

const format = (value) => value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export default function ParticipantTickets() {
  const [params] = useSearchParams();
  const highlight = params.get('highlight');
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    paymentService.ticketsMine()
      .then((result) => setTickets(result.tickets))
      .catch((issue) => setError(issue.message))
      .finally(() => setLoading(false));
  }, []);

  return <main className="page-shell participant-tickets">
    <header className="dash-head"><div><div className="eyebrow dark-eyebrow">DIGITAL ENTRY PASSES</div><h1>My tickets</h1><p>Show the QR code at the venue. A photo ID may be required.</p></div><Link className="btn btn-outline" to="/participant/payments">View payments</Link></header>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    {loading ? <LoadingState label="Loading tickets…"/> : tickets.length ? <div className="ticket-grid">
      {tickets.map((ticket) => <article className={`dashboard-panel digital-ticket ${highlight === ticket.id ? 'is-highlighted' : ''}`} key={ticket.id}>
        <div className="ticket-head"><span className="eyebrow dark-eyebrow">{ticket.ticketType || 'TICKET'}</span><span className={`status ${ticket.status === 'VALID' ? 'status-live' : ''}`}>{ticket.status.toLowerCase()}</span></div>
        <h2>{ticket.event?.title}</h2>
        <p className="muted-copy">{format(ticket.event?.eventDate)} · {ticket.event?.venueName || ticket.event?.location}</p>
        <TicketQr ticket={ticket}/>
        <dl className="event-detail-list">
          <div><dt>Ticket number</dt><dd>{ticket.ticketNumber}</dd></div>
          <div><dt>Registration ID</dt><dd>{ticket.registrationNumber}</dd></div>
          <div><dt>Attendee</dt><dd>{ticket.attendeeName}</dd></div>
          {ticket.checkedInAt && <div><dt>Checked in</dt><dd>{format(ticket.checkedInAt)}</dd></div>}
        </dl>
        <TicketDownload ticket={ticket}/>
      </article>)}
    </div> : <div className="empty"><div className="empty-icon"><TicketIcon/></div><h3>No tickets yet.</h3><p>Tickets are issued after your registration is confirmed.</p><Link className="btn btn-dark" to="/participant/events">Browse events</Link></div>}
    <p className="muted-copy"><QrCode size={14}/> QR codes are signed and unique to your registration. Screenshots remain valid until checked in.</p>
  </main>;
}

function TicketDownload({ ticket }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <div>
    <button
      className="btn btn-outline full"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        setError('');
        await safeDownload(() => paymentService.ticketPdfBlob(ticket.id), `${ticket.ticketNumber}.pdf`, setError);
        setBusy(false);
      }}
    >
      <Download size={15}/> {busy ? 'Preparing…' : 'Download PDF'}
    </button>
    {error && <small className="muted-copy" role="alert">{error}</small>}
  </div>;
}

function TicketQr({ ticket }) {
  const [source, setSource] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    paymentService.ticketQrBlob(ticket.id)
      .then((url) => { objectUrl = url; if (active) setSource(url); })
      .catch((issue) => { if (active) setError(issue.message); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [ticket.id]);
  if (error) return <div className="notice notice-error" role="alert">{error}</div>;
  return <div className="ticket-qr">{source ? <img src={source} alt={`QR code for ticket ${ticket.ticketNumber}`}/> : <LoadingState label="Loading QR code…"/>}</div>;
}
