import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, CalendarDays, MapPin, Users } from 'lucide-react';
import { eventService } from '../../services/eventService';
import { registrationService } from '../../services/registrationService';
import { paymentService } from '../../services/paymentService';
import { feedbackService } from '../../services/feedbackService';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../context/ToastContext';
import Footer from '../../components/common/Footer';
import Modal from '../../components/common/Modal';
import { ConfirmationModal, FormField, LoadingState } from '../../components/common/ui';
import { CharacterCounter, PhoneInput } from '../../components/common/FormControls';
import { countryFromPhone, hasError, serverErrors, validateFeedback, validateRegistration } from '../../utils/validation';
import { isOrganizer } from '../../utils/roles';

const date = (value) => value ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Not specified';
const blank = { firstName: '', lastName: '', email: '', mobile: '', country: 'US', gender: '', organization: '', designation: '', specialRequirements: '' };

export default function ParticipantEventDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [event, setEvent] = useState(null);
  const [registration, setRegistration] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [feedbackForm, setFeedbackForm] = useState({ rating: '', content: '' });
  const [feedbackErrors, setFeedbackErrors] = useState({});
  const [feedbackSaving, setFeedbackSaving] = useState(false);
  const [feedbackDone, setFeedbackDone] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [open, setOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      eventService.get(id),
      user?.role === 'PARTICIPANT' ? registrationService.mine() : Promise.resolve([]),
      paymentService.tickets(id).catch(() => ({ tickets: [] })),
    ])
      .then(([savedEvent, registrations, ticketData]) => {
        if (!active) return;
        setEvent(savedEvent);
        setTickets(ticketData.tickets || []);
        setRegistration(registrations.find((row) => row.eventId === id || row.event?.id === id) || null);
        const [firstName = '', ...rest] = (user?.name || '').trim().split(/\s+/);
        setForm({
          ...blank,
          firstName,
          lastName: rest.join(' '),
          email: user?.email || '',
          mobile: user?.mobile || '',
          country: countryFromPhone(user?.mobile),
        });
      })
      .catch((error) => { if (active) setMessage(error.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [id, user?.id]);

  const eligibility = useMemo(() => {
    if (!event) return { open: false, reason: '' };
    const now = new Date();
    if (event.status === 'CANCELLED') return { open: false, reason: 'This event has been cancelled.' };
    if (event.eventDate && new Date(event.eventDate) <= now) return { open: false, reason: 'This event has ended.' };
    if (event.registrationDeadline && new Date(event.registrationDeadline) <= now) return { open: false, reason: 'Registration is closed.' };
    if (Number(event.availableCapacity ?? event.capacity) <= 0) return { open: false, reason: 'This event is full.' };
    return { open: true, reason: 'Registration is open.' };
  }, [event]);

  const canReview = useMemo(() => {
    if (!event || user?.role !== 'PARTICIPANT' || registration?.status !== 'REGISTERED' || event.status === 'CANCELLED') return false;
    return new Date(event.endAt || event.eventDate) <= new Date();
  }, [event, user?.role, registration?.status]);

  const setFeedbackField = (key) => (e) => {
    const value = e.target.value;
    setFeedbackForm((current) => ({ ...current, [key]: value }));
    setFeedbackErrors((current) => ({ ...current, [key]: undefined }));
  };

  async function submitFeedback(e) {
    e.preventDefault();
    setFeedbackMessage('');
    const nextErrors = validateFeedback(feedbackForm);
    setFeedbackErrors(nextErrors);
    if (hasError(nextErrors)) return setFeedbackMessage('Please correct the highlighted fields.');
    setFeedbackSaving(true);
    try {
      await feedbackService.submit({ eventId: id, content: feedbackForm.content, rating: feedbackForm.rating ? Number(feedbackForm.rating) : undefined });
      setFeedbackDone(true);
      toast('Thanks for sharing your feedback!');
    } catch (error) {
      setFeedbackMessage(error.message);
      setFeedbackErrors(serverErrors(error));
    } finally {
      setFeedbackSaving(false);
    }
  }

  const setField = (key) => (e) => {
    const value = e.target.value;
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const setFormValue = (key) => (value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  function submit(e) {
    e.preventDefault();
    setMessage('');
    const nextErrors = validateRegistration(form);
    setErrors(nextErrors);
    if (hasError(nextErrors)) return setMessage('Please correct the highlighted fields.');
    setConfirmOpen(true);
  }

  async function completeRegistration() {
    setConfirmOpen(false);
    setSaving(true);
    try {
      const saved = await registrationService.register(id, form);
      setRegistration(saved);
      setOpen(false);
      setErrors({});
      toast('Registration confirmed. You are on the list!');
      setEvent(await eventService.get(id));
    } catch (error) {
      setMessage(error.message);
      setErrors(serverErrors(error));
    } finally {
      setSaving(false);
    }
  }

  if (busy) return <main className="page-shell"><LoadingState label="Loading event details…"/></main>;
  if (!event) return <main className="page-shell"><div className="notice notice-error" role="alert">{message || 'Event not found.'}</div><Footer/></main>;
  const duration = event.endAt ? Math.max(0, Math.round((new Date(event.endAt) - new Date(event.eventDate)) / 60000)) : null;

  return <main className="page-shell">
    <div className="detail-layout">
      <section>
        <div className="eyebrow dark-eyebrow">EVENT DETAILS</div>
        <h1>{event.title}</h1>
        {event.eventType && <span className="status">{event.eventType}</span>}
        <p className="detail-desc">{event.description}</p>
        <div className="detail-facts">
          <div><CalendarDays/><span><small>DATE AND TIME</small>{date(event.eventDate)}{event.endAt && <> – {new Date(event.endAt).toLocaleTimeString(undefined, { timeStyle: 'short' })}</>}</span></div>
          <div><MapPin/><span><small>VENUE</small>{event.venueName || event.location}{event.city ? `, ${event.city}` : ''}</span></div>
          <div><Users/><span><small>CAPACITY</small>{event.registrationCount ?? 0} registered · {event.availableCapacity ?? event.capacity} seats available</span></div>
        </div>
        <section className="dashboard-panel"><h2>Schedule and location</h2><dl className="event-detail-list">
          <div><dt>Start</dt><dd>{date(event.eventDate)}</dd></div>
          <div><dt>End</dt><dd>{date(event.endAt)}</dd></div>
          <div><dt>Duration</dt><dd>{duration == null ? 'Not specified' : `${Math.floor(duration / 60)}h ${duration % 60}m`}</dd></div>
          <div><dt>Registration deadline</dt><dd>{date(event.registrationDeadline)}</dd></div>
          <div><dt>Location</dt><dd>{event.location}</dd></div>
          <div><dt>Venue</dt><dd>{event.venueName || 'Not specified'}</dd></div>
          <div><dt>Address</dt><dd>{event.address || 'Not specified'}</dd></div>
          <div><dt>City</dt><dd>{event.city || 'Not specified'}</dd></div>
          <div><dt>Capacity</dt><dd>{event.capacity}</dd></div>
        </dl></section>
      </section>
      <aside className="detail-card">
        <span className="eyebrow dark-eyebrow">{eligibility.open ? 'REGISTRATION OPEN' : 'EVENT STATUS'}</span>
        <h2>{event.status === 'CANCELLED' ? 'Cancelled' : 'Save your spot.'}</h2>
        <p>{eligibility.reason}</p>
        {tickets.length > 0 && <div className="event-ticket-list">
          {tickets.map((ticket) => <div key={ticket.id}><span>{ticket.name}{ticket.description && <small>{ticket.description}</small>}</span><strong>{Number(ticket.effectivePrice) === 0 ? 'Free' : `₹${Number(ticket.effectivePrice).toFixed(2)}`}</strong></div>)}
        </div>}
        {event.collectMoney && !tickets.length && <div className="notice"><strong>Amount per person: {event.amountPerPerson}</strong><br/>Payment is collected at the event venue.</div>}
        {event.reminderEnabled && <p>A reminder will be sent 24 hours before the event.</p>}
        {user?.role === 'PARTICIPANT' && registration?.status === 'REGISTERED'
          ? <div className="notice">You are registered. <Link to="/participant/registrations">View your registrations <ArrowRight size={14}/></Link>{tickets.length > 0 && <> <Link to="/participant/tickets">View tickets</Link></>}</div>
          : user?.role === 'PARTICIPANT'
            ? tickets.length > 0
              ? <Link className="btn btn-dark full" to={eligibility.open ? `/checkout/${id}` : '#'} aria-disabled={!eligibility.open} onClick={(event) => { if (!eligibility.open) event.preventDefault(); }}>Choose tickets & register <ArrowRight size={16}/></Link>
              : event.collectMoney || Number(event.amountPerPerson) > 0
                ? <div className="notice">Online tickets have not been configured for this paid event. Contact the organizer to purchase a ticket; direct registration is disabled.</div>
                : <button type="button" className="btn btn-dark full" disabled={!eligibility.open} onClick={() => { setErrors({}); setMessage(''); setOpen(true); }}>Register <ArrowRight size={16}/></button>
            : isOrganizer(user?.role)
              ? <div className="inline-actions"><Link className="btn btn-dark full" to={`/organizer/events/edit/${id}`}>Manage event <ArrowRight size={16}/></Link><Link className="btn btn-outline full" to={`/organizer/events/${id}/tickets`}>Manage tickets</Link><Link className="btn btn-outline full" to="/organizer/finance">View payments</Link></div>
              : <Link className="btn btn-dark full" to="/login">Log in to register <ArrowRight size={16}/></Link>}
        {message && !open && <div className="notice notice-error" role="alert">{message}</div>}
        {canReview && <section className="dashboard-panel feedback-panel"><h3>Share your feedback</h3>{feedbackDone ? <div className="notice">Thanks — your feedback has been sent to the organizer.</div> : <form className="event-form" onSubmit={submitFeedback} noValidate>
          <FormField label="Rating (optional)" error={feedbackErrors.rating}>
            <select value={feedbackForm.rating} onChange={setFeedbackField('rating')}><option value="">Choose a rating</option>{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value} {value === 1 ? 'star' : 'stars'}</option>)}</select>
          </FormField>
          <FormField label="Your feedback" required error={feedbackErrors.content} counter={<CharacterCounter value={feedbackForm.content} max={2000}/>}>
            <textarea maxLength={2000} rows="4" value={feedbackForm.content} onChange={setFeedbackField('content')} placeholder="What did you enjoy? What could be better?"/>
          </FormField>
          {feedbackMessage && <div className="notice notice-error" role="alert">{feedbackMessage}</div>}
          <button className="btn btn-dark full" disabled={feedbackSaving}>{feedbackSaving ? 'Sending…' : 'Submit feedback'} <ArrowRight size={16}/></button>
        </form>}</section>}
      </aside>
    </div>
    <Modal
      open={open && !confirmOpen}
      onClose={saving ? undefined : () => { setOpen(false); setErrors({}); setMessage(''); }}
      title={`Register for ${event.title}`}
      description="Confirm your details below. Your place is reserved once the organizer's capacity check succeeds."
      size="large"
      className="registration-dialog"
    >
      <form className="event-form" onSubmit={submit} noValidate>
        <div className="form-row">
          <FormField label="First name" required error={errors.firstName} counter={<CharacterCounter value={form.firstName} max={80}/>}>
            <input required maxLength={80} value={form.firstName} onChange={setField('firstName')} data-autofocus/>
          </FormField>
          <FormField label="Last name" required error={errors.lastName} counter={<CharacterCounter value={form.lastName} max={80}/>}>
            <input required maxLength={80} value={form.lastName} onChange={setField('lastName')}/>
          </FormField>
        </div>
        <FormField label="Email address" required error={errors.email}>
          <input required type="email" maxLength={254} value={form.email} onChange={setField('email')}/>
        </FormField>
        <PhoneInput
          label="Mobile number"
          required
          value={form.mobile}
          country={form.country}
          onChange={setFormValue('mobile')}
          onCountryChange={setFormValue('country')}
          error={errors.mobile}
        />
        <div className="form-row">
          <FormField label="Gender (optional)" error={errors.gender} counter={<CharacterCounter value={form.gender} max={40}/>}>
            <input maxLength={40} value={form.gender} onChange={setField('gender')}/>
          </FormField>
          <FormField label="Organization (optional)" error={errors.organization} counter={<CharacterCounter value={form.organization} max={160}/>}>
            <input maxLength={160} value={form.organization} onChange={setField('organization')}/>
          </FormField>
        </div>
        <FormField label="Designation or course (optional)" error={errors.designation} counter={<CharacterCounter value={form.designation} max={160}/>}>
          <input maxLength={160} value={form.designation} onChange={setField('designation')}/>
        </FormField>
        <FormField label="Special requirements (optional)" error={errors.specialRequirements} counter={<CharacterCounter value={form.specialRequirements} max={2000}/>}>
          <textarea maxLength={2000} rows="3" value={form.specialRequirements} onChange={setField('specialRequirements')}/>
        </FormField>
        {message && <div className="notice notice-error" role="alert">{message}</div>}
        <button className="btn btn-dark" disabled={saving}>{saving ? 'Registering…' : 'Continue'} <ArrowRight size={16}/></button>
      </form>
    </Modal>
    <ConfirmationModal
      open={confirmOpen}
      title="Confirm your registration?"
      description={`${event.title} · ${date(event.eventDate)}. We will reserve one seat for ${form.email}.`}
      confirmLabel="Confirm registration"
      busy={saving}
      onConfirm={completeRegistration}
      onCancel={() => setConfirmOpen(false)}
    />
    <Footer/>
  </main>;
}
