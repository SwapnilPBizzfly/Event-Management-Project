import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Ticket as TicketIcon,
  UserRound,
  Users,
} from 'lucide-react';
import { eventService } from '../../services/eventService';
import { registrationService } from '../../services/registrationService';
import { paymentService } from '../../services/paymentService';
import { feedbackService } from '../../services/feedbackService';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import Footer from '../../components/common/Footer';
import Modal from '../../components/common/Modal';
import EventImage from '../../components/common/EventImage';
import { ConfirmationModal, FormField, LoadingState } from '../../components/common/ui';
import { CharacterCounter, PhoneInput } from '../../components/common/FormControls';
import { countryFromPhone, hasError, serverErrors, validateFeedback, validateRegistration } from '../../utils/validation';
import { isOrganizer } from '../../utils/roles';

const blank = { firstName: '', lastName: '', email: '', mobile: '', country: 'US', gender: '', organization: '', designation: '', specialRequirements: '' };
const activeStatuses = new Set(['APPROVED', 'PUBLISHED']);

function durationLabel(event) {
  if (!event?.endAt) return 'Not specified';
  const minutes = Math.max(0, Math.round((new Date(event.endAt) - new Date(event.eventDate)) / 60000));
  if (!minutes) return 'Not specified';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours}h` : '', rest ? `${rest}m` : ''].filter(Boolean).join(' ');
}

function deriveEligibility(event, availability) {
  if (availability) return { open: availability.registrationOpen, reason: availability.reason };
  if (!event) return { open: false, reason: '' };
  const now = new Date();
  if (event.status === 'CANCELLED') return { open: false, reason: 'This event has been cancelled.' };
  if (!activeStatuses.has(event.status)) return { open: false, reason: 'This event is not open for registration yet.' };
  if (event.eventDate && new Date(event.eventDate) <= now) return { open: false, reason: 'This event has ended.' };
  if (event.registrationDeadline && new Date(event.registrationDeadline) <= now) return { open: false, reason: 'Registration is closed.' };
  if (Number(event.availableCapacity ?? event.capacity) <= 0) return { open: false, reason: 'This event is full.' };
  return { open: true, reason: 'Registration is open.' };
}

// Display-only estimate. Checkout and the API recompute every amount from the
// stored ticket rules; this preview is never sent to the server.
function estimateTicket(ticket, seats) {
  const base = Number(ticket?.price || 0);
  const qty = Number(seats) || 1;
  const group = ticket?.groupPrice != null && ticket.groupMinQuantity && qty >= ticket.groupMinQuantity;
  const early = !group && ticket?.earlyBirdPrice != null && (!ticket.earlyBirdEndsAt || new Date(ticket.earlyBirdEndsAt) > new Date());
  const unit = group ? Number(ticket.groupPrice) : early ? Number(ticket.earlyBirdPrice) : base;
  return { unit, total: unit * qty };
}

export default function ParticipantEventDetails() {
  const { id } = useParams();
  const { user } = useAuth();
  const { formatDateTime: date, formatCurrency, formatTime } = useTheme();
  const toast = useToast();
  const [event, setEvent] = useState(null);
  const [availability, setAvailability] = useState(null);
  const [registration, setRegistration] = useState(null);
  const [success, setSuccess] = useState(null);
  const [successPlan, setSuccessPlan] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [selectedTicketId, setSelectedTicketId] = useState('');
  const [quantity, setQuantity] = useState(1);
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
      eventService.availability(id).catch(() => null),
      user?.role === 'PARTICIPANT' ? registrationService.mine() : Promise.resolve([]),
      paymentService.tickets(id).catch(() => ({ tickets: [] })),
    ])
      .then(([savedEvent, availabilityData, registrations, ticketData]) => {
        if (!active) return;
        setEvent(savedEvent);
        setAvailability(availabilityData);
        const availableTickets = ticketData.tickets || [];
        setTickets(availableTickets);
        setSelectedTicketId(availableTickets.find((ticket) => Number(ticket.available ?? 1) > 0)?.id || availableTickets[0]?.id || '');
        const existing = registrations.find((row) => row.eventId === id || row.event?.id === id) || null;
        setRegistration(existing);
        if (existing?.status === 'REGISTERED') setSuccess(existing);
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

  const eligibility = useMemo(() => deriveEligibility(event, availability), [event, availability]);
  const payment = availability?.payment || null;
  const registeredSeats = availability?.registeredSeats ?? event?.registrationCount ?? 0;
  const availableSeats = availability?.availableSeats ?? event?.availableCapacity ?? event?.capacity ?? 0;
  const maxSeats = Math.max(1, Math.min(10, Number(availableSeats) || 1));
  const currency = payment?.currency;

  useEffect(() => {
    setQuantity((current) => Math.min(current, maxSeats));
  }, [maxSeats]);

  const hasTickets = tickets.length > 0;
  const selectedTicket = tickets.find((ticket) => ticket.id === selectedTicketId) || null;
  const ticketSeatLimit = selectedTicket
    ? Math.max(1, Math.min(Number(selectedTicket.maxPerOrder) || 10, Number(selectedTicket.available ?? maxSeats) || maxSeats, maxSeats))
    : maxSeats;
  const paidTicket = hasTickets && tickets.some((ticket) => Number(ticket.effectivePrice) > 0);
  const checkoutReady = !paidTicket || payment?.gatewayConfigured !== false;
  const ticketType = event?.eventTicket?.ticketType || event?.ticketType;
  const ticketPrice = Number(event?.eventTicket?.price ?? event?.ticketPrice ?? 0);
  const fallbackMode = event?.collectMoney || Number(event?.amountPerPerson) > 0
    ? 'AT_VENUE'
    : ticketType === 'PAID' || ticketPrice > 0 ? 'ONLINE' : 'FREE';
  const paymentMode = hasTickets ? 'ONLINE' : payment?.mode || fallbackMode;
  const amountPerSeat = paymentMode === 'AT_VENUE'
    ? Number(payment?.amountPerPerson ?? event?.amountPerPerson ?? 0)
    : selectedTicket ? estimateTicket(selectedTicket, quantity).unit : 0;
  const totalAmount = hasTickets ? estimateTicket(selectedTicket, quantity).total : amountPerSeat * quantity;

  useEffect(() => {
    setQuantity((current) => Math.min(current, ticketSeatLimit));
  }, [ticketSeatLimit]);

  const paymentLabel = paymentMode === 'ONLINE'
    ? (paidTicket ? 'Online payment at checkout' : 'Free online ticket')
    : paymentMode === 'AT_VENUE' ? 'Pay at the venue' : 'Free — no payment needed';

  const canReview = useMemo(() => {
    if (!event || user?.role !== 'PARTICIPANT' || registration?.status !== 'REGISTERED' || event.status === 'CANCELLED') return false;
    return new Date(event.endAt || event.eventDate) <= new Date();
  }, [event, user?.role, registration?.status]);

  const statusLabel = event?.status === 'CANCELLED'
    ? 'Cancelled'
    : event && new Date(event.eventDate) <= new Date()
      ? 'Ended'
      : event && new Date(event.eventDate) - new Date() < 3_600_000
        ? 'Starting soon'
        : 'Upcoming';

  const mapQuery = [event?.venueName, event?.address, event?.city, event?.location]
    .filter(Boolean).join(', ');
  const showMap = event?.eventVenue?.venueType !== 'ONLINE' && Boolean(mapQuery);
  const mapUrl = showMap
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`
    : '';

  const infoCards = event ? [
    { icon: CalendarDays, label: 'Date', value: date(event.eventDate) },
    { icon: Clock, label: 'Start time', value: formatTime(event.eventDate) },
    { icon: Clock, label: 'End time', value: event.endAt ? formatTime(event.endAt) : 'Not specified' },
    { icon: Clock, label: 'Duration', value: durationLabel(event) },
    { icon: CalendarDays, label: 'Registration deadline', value: event.registrationDeadline ? date(event.registrationDeadline) : 'Until the event starts' },
    { icon: MapPin, label: 'Location', value: event.location },
    { icon: Building2, label: 'Venue', value: event.venueName || event.eventVenue?.venueName || 'Not specified' },
    { icon: Users, label: 'Capacity', value: `${event.capacity} seats` },
    { icon: TicketIcon, label: 'Available seats', value: `${availableSeats} left` },
    { icon: UserRound, label: 'Registered participants', value: `${registeredSeats} registered` },
  ] : [];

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
    setMessage('');
    try {
      const result = await registrationService.register(id, { ...form, quantity });
      const saved = result.registration || result;
      setSuccess(saved);
      setSuccessPlan(result.paymentPlan || null);
      setRegistration(saved);
      setOpen(false);
      setErrors({});
      toast(saved.paymentStatus === 'PENDING'
        ? 'Seats reserved. Pay at the venue when you arrive.'
        : 'Registration confirmed. You are on the list!');
      const [freshEvent, freshAvailability] = await Promise.all([
        eventService.get(id),
        eventService.availability(id).catch(() => null),
      ]);
      setEvent(freshEvent);
      setAvailability(freshAvailability);
    } catch (error) {
      setMessage(error.message);
      setErrors(serverErrors(error));
      if (error.status === 409) {
        eventService.availability(id).then(setAvailability).catch(() => {});
      }
    } finally {
      setSaving(false);
    }
  }

  if (busy) return <main className="page-shell"><LoadingState label="Loading event details…"/></main>;
  if (!event) return <main className="page-shell"><div className="notice notice-error" role="alert">{message || 'Event not found.'}</div><Footer/></main>;

  const category = event.category?.name || event.eventType || 'Event';
  const registered = success?.status === 'REGISTERED' || registration?.status === 'REGISTERED';

  return <main className="page-shell event-details-page">
    <div className="detail-layout event-details-grid">
      <section className="event-details-main">
        <div className="event-cover">
          <EventImage src={event.imageUrl} alt={`Cover for ${event.title}`} fallbackLabel={category} eager/>
          <div className="event-cover-shade"/>
          <div className="event-cover-labels">
            <span className="category-badge">{category}</span>
            <span className={`status ${event.status === 'CANCELLED' ? 'status-cancel' : eligibility.open ? 'status-live' : ''}`}>{statusLabel}</span>
          </div>
        </div>

        <header className="event-details-header">
          <div className="eyebrow dark-eyebrow">EVENT DETAILS</div>
          <h1>{event.title}</h1>
          <p className="detail-desc">{event.description}</p>
          <div className="organizer-line">
            <span className="organizer-avatar" aria-hidden="true">{(event.organizer?.name || 'E').trim().slice(0, 1).toUpperCase()}</span>
            <span><small>ORGANIZED BY</small><strong>{event.organizer?.name || 'Eventora organizer'}</strong></span>
            {event.category?.name && <span className="category-pill">{event.category.name}</span>}
          </div>
        </header>

        <section className="event-info-grid" aria-label="Event information">
          {infoCards.map(({ icon: Icon, label, value }) => <article className="event-info-card" key={label}>
            <Icon size={18} aria-hidden="true"/>
            <small>{label.toUpperCase()}</small>
            <strong>{value}</strong>
          </article>)}
        </section>

        <section className="dashboard-panel event-schedule">
          <div className="section-heading">
            <div><div className="eyebrow dark-eyebrow">PLAN YOUR VISIT</div><h2>Schedule and location</h2></div>
            {showMap && <a className="btn btn-outline btn-sm" href={mapUrl} target="_blank" rel="noreferrer"><Navigation size={14}/> Open in maps</a>}
          </div>
          <dl className="event-detail-list">
            <div><dt>Start</dt><dd>{date(event.eventDate)}</dd></div>
            <div><dt>End</dt><dd>{event.endAt ? date(event.endAt) : 'Not specified'}</dd></div>
            <div><dt>Duration</dt><dd>{durationLabel(event)}</dd></div>
            <div><dt>Registration deadline</dt><dd>{event.registrationDeadline ? date(event.registrationDeadline) : 'Until the event starts'}</dd></div>
            <div><dt>Location</dt><dd>{event.location}</dd></div>
            <div><dt>Venue</dt><dd>{event.venueName || event.eventVenue?.venueName || 'Not specified'}</dd></div>
            <div><dt>Address</dt><dd>{event.address || event.eventVenue?.address || 'Not specified'}</dd></div>
            <div><dt>City</dt><dd>{event.city || event.eventVenue?.city || 'Not specified'}</dd></div>
            <div><dt>Capacity</dt><dd>{event.capacity} seats</dd></div>
            <div><dt>Available seats</dt><dd>{availableSeats}</dd></div>
          </dl>
          {event.reminderEnabled && <p className="event-reminder">A reminder will be sent 24 hours before the event.</p>}
        </section>
      </section>

      <aside className="detail-card event-registration-card">
        <div className="registration-card-head">
          <span className="eyebrow dark-eyebrow">{eligibility.open ? 'REGISTRATION OPEN' : 'REGISTRATION STATUS'}</span>
          <span className={`status ${eligibility.open ? 'status-live' : 'status-cancel'}`}>{eligibility.open ? 'Open' : 'Closed'}</span>
        </div>
        <h2>{paymentMode === 'AT_VENUE' ? 'Reserve your seat.' : paymentMode === 'ONLINE' ? 'Get your ticket.' : 'Save your spot.'}</h2>
        <p className="registration-reason">{eligibility.reason}</p>

        <dl className="registration-summary">
          <div><dt>Status</dt><dd>{eligibility.open ? 'Registration open' : 'Registration closed'}</dd></div>
          <div><dt>Price per seat</dt><dd>{amountPerSeat > 0 ? formatCurrency(amountPerSeat, currency) : 'Free'}</dd></div>
          <div><dt>Seats available</dt><dd>{availableSeats}</dd></div>
          <div><dt>Deadline</dt><dd>{event.registrationDeadline ? date(event.registrationDeadline) : 'Until start'}</dd></div>
          <div><dt>Payment method</dt><dd>{paymentLabel}</dd></div>
        </dl>

        {hasTickets && <fieldset className="event-ticket-list event-ticket-picker">
          <legend className="sr-only">Choose a ticket category</legend>
          {tickets.map((ticket) => {
            const soldOut = Number(ticket.available ?? 1) <= 0;
            return <label key={ticket.id} className={`ticket-choice ${selectedTicketId === ticket.id ? 'is-selected' : ''} ${soldOut ? 'is-sold-out' : ''}`}>
              <input
                type="radio"
                name="ticket-category"
                value={ticket.id}
                checked={selectedTicketId === ticket.id}
                disabled={soldOut || !eligibility.open}
                onChange={() => { setSelectedTicketId(ticket.id); setQuantity(1); }}
              />
              <span className="ticket-choice-copy">
                <strong>{ticket.ticketName || ticket.name}</strong>
                <small>{ticket.description || (ticket.ticketType || ticket.kind || 'ticket').toLowerCase()}</small>
                {ticket.available != null && <small>{soldOut ? 'Sold out' : `${ticket.available} available`}</small>}
              </span>
              <strong>{Number(ticket.effectivePrice) === 0 ? 'Free' : formatCurrency(ticket.effectivePrice, ticket.currency || currency)}</strong>
            </label>;
          })}
        </fieldset>}

        {hasTickets && selectedTicket && eligibility.open && (
          <div className="quantity-field">
            <label htmlFor="registration-quantity">Number of tickets</label>
            <div className="quantity-stepper">
              <button type="button" aria-label="Remove one ticket" disabled={quantity <= 1} onClick={() => setQuantity((value) => Math.max(1, value - 1))}>−</button>
              <input id="registration-quantity" type="number" min="1" max={ticketSeatLimit} value={quantity} onChange={(e) => {
                const next = Number(e.target.value);
                setQuantity(Number.isFinite(next) ? Math.min(ticketSeatLimit, Math.max(1, Math.trunc(next))) : 1);
              }}/>
              <button type="button" aria-label="Add one ticket" disabled={quantity >= ticketSeatLimit} onClick={() => setQuantity((value) => Math.min(ticketSeatLimit, value + 1))}>+</button>
            </div>
            <small>Estimated total: <strong>{formatCurrency(totalAmount, currency)}</strong> — the final amount is calculated securely at checkout.</small>
          </div>
        )}

        {registered ? (
          success ? <RegistrationSuccess
            registration={success}
            event={event}
            plan={successPlan}
            date={date}
            formatCurrency={formatCurrency}
            currency={currency}
          /> : <div className="notice">You are registered. <Link to="/participant/registrations">View your registrations <ArrowRight size={14}/></Link>{hasTickets && <> <Link to="/participant/tickets">View tickets</Link></>}</div>
        ) : user?.role === 'PARTICIPANT' ? (
          <>
            {!hasTickets && eligibility.open && (
              <div className="quantity-field">
                <label htmlFor="registration-quantity">Number of seats</label>
                <div className="quantity-stepper">
                  <button type="button" aria-label="Remove one seat" disabled={quantity <= 1} onClick={() => setQuantity((value) => Math.max(1, value - 1))}>−</button>
                  <input id="registration-quantity" type="number" min="1" max={maxSeats} value={quantity} onChange={(e) => {
                    const next = Number(e.target.value);
                    setQuantity(Number.isFinite(next) ? Math.min(maxSeats, Math.max(1, Math.trunc(next))) : 1);
                  }}/>
                  <button type="button" aria-label="Add one seat" disabled={quantity >= maxSeats} onClick={() => setQuantity((value) => Math.min(maxSeats, value + 1))}>+</button>
                </div>
                {totalAmount > 0 && <small>Total due: <strong>{formatCurrency(totalAmount, currency)}</strong></small>}
              </div>
            )}
            {paymentMode === 'AT_VENUE' && <div className="notice notice-warning"><strong>Pay at the venue.</strong> Your {quantity} seat(s) are reserved now; the organizer will collect {formatCurrency(totalAmount, currency)} when you arrive.</div>}
            {paymentMode === 'ONLINE' && !checkoutReady && <div className="notice notice-error">Online payments are not configured yet. Ask the organizer to enable a payment gateway.</div>}
            {paymentMode === 'UNAVAILABLE' && <div className="notice notice-error">{payment?.message || 'This event is not configured for registration. Contact the organizer.'}</div>}
            {paymentMode === 'ONLINE' && !hasTickets && <div className="notice notice-error">{payment?.message || 'Online tickets have not been configured for this paid event. Contact the organizer.'}</div>}
            {hasTickets ? (
              <Link
                className="btn btn-dark full"
                to={eligibility.open && checkoutReady && selectedTicketId ? `/checkout/${id}?ticket=${selectedTicketId}&qty=${quantity}` : '#'}
                aria-disabled={!eligibility.open || !checkoutReady || !selectedTicketId}
                onClick={(event) => { if (!eligibility.open || !checkoutReady || !selectedTicketId) event.preventDefault(); }}
              >
                Choose tickets & register <ArrowRight size={16}/>
              </Link>
            ) : (
              <button
                type="button"
                className="btn btn-dark full"
                disabled={!eligibility.open || paymentMode === 'UNAVAILABLE' || paymentMode === 'ONLINE'}
                onClick={() => { setErrors({}); setMessage(''); setOpen(true); }}
              >
                {paymentMode === 'AT_VENUE' ? `Reserve ${quantity} seat${quantity === 1 ? '' : 's'}` : 'Register'} <ArrowRight size={16}/>
              </button>
            )}
          </>
        ) : isOrganizer(user?.role) ? (
          <div className="inline-actions">
            <Link className="btn btn-dark full" to={`/organizer/events/edit/${id}`}>Manage event <ArrowRight size={16}/></Link>
            <Link className="btn btn-outline full" to={`/organizer/events/${id}/tickets`}>Manage tickets</Link>
            <Link className="btn btn-outline full" to="/organizer/finance">View payments</Link>
          </div>
        ) : (
          <Link className="btn btn-dark full" to="/login" state={{ from: `/events/${id}` }}>Log in to register <ArrowRight size={16}/></Link>
        )}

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
      description="Confirm your details below. Your place is reserved once the server capacity check succeeds."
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
      description={`${event.title} · ${date(event.eventDate)}. ${quantity} seat(s) for ${form.email}. ${totalAmount > 0 ? `${formatCurrency(totalAmount, currency)} ${paymentMode === 'AT_VENUE' ? 'payable at the venue' : 'due at checkout'}.` : 'No payment is required.'}`}
      confirmLabel="Confirm registration"
      busy={saving}
      onConfirm={completeRegistration}
      onCancel={() => setConfirmOpen(false)}
    />
    <Footer/>
  </main>;
}

function RegistrationSuccess({ registration, event, plan, date, formatCurrency, currency }) {
  const atVenue = registration.paymentMethod === 'AT_VENUE' || plan?.mode === 'AT_VENUE';
  const pending = registration.paymentStatus === 'PENDING';
  const method = atVenue
    ? 'Pay at the venue'
    : registration.paymentMethod === 'ONLINE' ? 'Online payment' : 'Free';
  return <section className="registration-success" role="status">
    <div className="success-icon"><CheckCircle2 size={28}/></div>
    <h3>{atVenue ? 'Your seats are reserved!' : pending ? 'Complete your payment' : 'You are registered!'}</h3>
    <p>{atVenue
      ? `Pay ${formatCurrency(registration.totalAmount || 0, currency)} at the venue when you arrive.`
      : pending
        ? `Finish the online payment for ${event.title} at checkout.`
        : `Your place at ${event.title} is confirmed.`}</p>
    <dl className="registration-summary">
      <div><dt>Registration number</dt><dd>{registration.registrationNumber || 'Confirmed'}</dd></div>
      <div><dt>Seats</dt><dd>{registration.quantity || 1}</dd></div>
      <div><dt>Amount</dt><dd>{Number(registration.totalAmount) > 0 ? formatCurrency(registration.totalAmount, currency) : 'Free'}</dd></div>
      <div><dt>Payment</dt><dd>{method}</dd></div>
      <div><dt>Status</dt><dd>{pending ? 'Payment pending' : 'Confirmed'}</dd></div>
      <div><dt>Event date</dt><dd>{date(event.eventDate)}</dd></div>
    </dl>
    <div className="inline-actions">
      {pending && !atVenue && <Link className="btn btn-dark full" to="/participant/payments">Complete payment <ArrowRight size={15}/></Link>}
      <Link className={pending && !atVenue ? 'btn btn-outline full' : 'btn btn-dark full'} to="/participant/registrations">My registrations <ArrowRight size={15}/></Link>
      <Link className="btn btn-outline full" to="/participant/tickets">My tickets</Link>
    </div>
  </section>;
}
