import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CreditCard, ShieldCheck, Ticket } from 'lucide-react';
import { eventService } from '../../services/eventService';
import { paymentService, loadRazorpayCheckout } from '../../services/paymentService';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../context/ThemeContext';
import { FormField, LoadingState } from '../../components/common/ui';
import { CharacterCounter, PhoneInput } from '../../components/common/FormControls';
import { countryFromPhone, hasError, serverErrors, validateRegistration } from '../../utils/validation';

const blank = { firstName: '', lastName: '', email: '', mobile: '', country: 'US', gender: '', organization: '', designation: '', specialRequirements: '' };

function checkoutKeyName(eventId, userId, ticketCategoryId, quantity) {
  return `eventora.checkout.${eventId}.${userId || 'guest'}.${ticketCategoryId}.${quantity}`;
}

function idempotencyKey(eventId, userId, ticketCategoryId, quantity) {
  const key = checkoutKeyName(eventId, userId, ticketCategoryId, quantity);
  let value = sessionStorage.getItem(key);
  if (!value) {
    value = globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID().replaceAll('-', '')
      : `${Date.now()}${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem(key, value);
  }
  return value;
}

// Display-only estimate. The backend recomputes every amount from stored
// ticket rules; this preview is never sent to the server.
function estimate(ticket, quantity) {
  if (!ticket) return { unit: '0', subtotal: '0', discount: '0', tax: '0', total: '0' };
  const base = Number(ticket.price || 0);
  const qty = Number(quantity) || 1;
  const group = ticket.groupPrice != null && ticket.groupMinQuantity && qty >= ticket.groupMinQuantity;
  const early = !group && ticket.earlyBirdPrice != null && (!ticket.earlyBirdEndsAt || new Date(ticket.earlyBirdEndsAt) > new Date());
  const unit = group ? Number(ticket.groupPrice) : early ? Number(ticket.earlyBirdPrice) : base;
  const subtotal = unit * qty;
  const tax = Math.round(subtotal * Number(ticket.effectivePricing?.taxRate || 0)) / 100;
  return {
    unit: unit.toFixed(2),
    subtotal: subtotal.toFixed(2),
    discount: (Math.max(0, base - unit) * qty).toFixed(2),
    tax: tax.toFixed(2),
    total: (subtotal + tax).toFixed(2),
  };
}

export default function CheckoutPage() {
  const { eventId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { formatCurrency } = useTheme();
  const money = (value) => formatCurrency(value);
  const [event, setEvent] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [selectedId, setSelectedId] = useState(searchParams.get('ticket') || '');
  const [quantity, setQuantity] = useState(1);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [gatewayConfigured, setGatewayConfigured] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      eventService.get(eventId),
      paymentService.tickets(eventId),
      paymentService.gatewayConfig().catch(() => ({ configured: false })),
    ]).then(([savedEvent, ticketData, gateway]) => {
      if (!active) return;
      setEvent(savedEvent);
      setTickets(ticketData.tickets || []);
      setGatewayConfigured(Boolean(gateway.configured));
      const requested = ticketData.tickets.find((ticket) => ticket.id === searchParams.get('ticket'));
      setSelectedId(requested?.id || ticketData.tickets[0]?.id || '');
      const requestedQty = Number(searchParams.get('qty'));
      setQuantity(Number.isFinite(requestedQty) ? Math.max(1, Math.min(50, Math.trunc(requestedQty))) : 1);
      const [firstName = '', ...rest] = String(user?.name || '').trim().split(/\s+/);
      setForm({
        ...blank,
        firstName,
        lastName: rest.join(' ') || 'Participant',
        email: user?.email || '',
        mobile: user?.mobile || '',
        country: countryFromPhone(user?.mobile),
      });
    }).catch((issue) => { if (active) setError(issue.message); });
    return () => { active = false; };
  }, [eventId, user?.id, searchParams]);

  const selected = useMemo(() => tickets.find((ticket) => ticket.id === selectedId) || null, [tickets, selectedId]);
  const totals = useMemo(() => estimate(selected, quantity), [selected, quantity]);

  function setField(key) {
    return (change) => {
      const value = change.target.value;
      setForm((current) => ({ ...current, [key]: value }));
      setErrors((current) => ({ ...current, [key]: undefined }));
    };
  }
  function setValue(key) {
    return (value) => {
      setForm((current) => ({ ...current, [key]: value }));
      setErrors((current) => ({ ...current, [key]: undefined }));
    };
  }

  async function openGateway(result, cartKey) {
    if (!result.checkout) {
      sessionStorage.removeItem(cartKey);
      navigate(`/payments/result?orderId=${result.order.id}&status=success`);
      return;
    }
    const Razorpay = await loadRazorpayCheckout();
    await new Promise((resolve, reject) => {
      const options = {
        key: result.checkout.keyId,
        amount: result.checkout.amount,
        currency: result.checkout.currency,
        name: result.checkout.name,
        description: result.checkout.description,
        order_id: result.checkout.orderId,
        prefill: result.checkout.prefill,
        notes: { orderId: result.order.id, eventId },
        theme: { color: '#17243A' },
        handler: async (response) => {
          try {
            const verified = await paymentService.verify({
              orderId: result.order.id,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            sessionStorage.removeItem(cartKey);
            navigate(`/payments/result?orderId=${verified.order?.id || result.order.id}&status=success`);
            resolve();
          } catch (issue) {
            await paymentService.failure(result.order.id, { reason: issue.message, razorpayPaymentId: response.razorpay_payment_id }).catch(() => {});
            sessionStorage.removeItem(cartKey);
            setError(`Payment could not be verified: ${issue.message}`);
            reject(issue);
          }
        },
        modal: {
          ondismiss: async () => {
            await paymentService.failure(result.order.id, { reason: 'Checkout was closed before payment.' }).catch(() => {});
            sessionStorage.removeItem(cartKey);
            setError('Checkout was closed before payment. You can retry from Payments.');
            resolve();
          },
        },
      };
      const instance = new Razorpay(options);
      instance.on('payment.failed', async (response) => {
        await paymentService.failure(result.order.id, {
          reason: response?.error?.description || 'Payment failed at the gateway.',
          errorCode: response?.error?.code,
          razorpayPaymentId: response?.error?.metadata?.payment_id,
        }).catch(() => {});
        sessionStorage.removeItem(cartKey);
      });
      instance.open();
    });
  }

  async function submit(submitEvent) {
    submitEvent.preventDefault();
    setError('');
    const nextErrors = validateRegistration(form);
    setErrors(nextErrors);
    if (!selected) return setError('Choose a ticket category to continue.');
    if (hasError(nextErrors)) return setError('Please correct the highlighted fields.');
    setBusy(true);
    const cartKey = checkoutKeyName(eventId, user?.id, selected.id, Number(quantity));
    try {
      const result = await paymentService.createOrder({
        eventId,
        ticketCategoryId: selected.id,
        quantity: Number(quantity),
        idempotencyKey: idempotencyKey(eventId, user?.id, selected.id, Number(quantity)),
        ...form,
      });
      await openGateway(result, cartKey);
    } catch (issue) {
      setError(issue.message);
      setErrors(serverErrors(issue));
    } finally {
      setBusy(false);
    }
  }

  if (!event) return <main className="page-shell"><LoadingState label="Loading checkout…"/>{error && <div className="notice notice-error" role="alert">{error}</div>}</main>;

  return <main className="page-shell checkout-page">
    <Link className="text-link" to={`/events/${eventId}`}><ArrowLeft size={15}/> Back to event</Link>
    <div className="eyebrow dark-eyebrow">SECURE CHECKOUT</div>
    <h1>Complete your registration.</h1>
    <p className="muted-copy">Ticket prices are calculated by Eventora. Card details are entered directly with Razorpay and never pass through this site.</p>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    {!gatewayConfigured && Number(totals.total) > 0 && <div className="notice" role="status">Online payments are not configured for this deployment yet. Free tickets can still be confirmed; ask the organizer to add Razorpay keys to accept paid tickets.</div>}
    <form className="checkout-grid" onSubmit={submit} noValidate>
      <section className="dashboard-panel">
        <div className="panel-heading"><div><span className="eyebrow dark-eyebrow">1 · CHOOSE TICKETS</span><h2>{event.title}</h2></div><Ticket/></div>
        {tickets.length ? <div className="ticket-options">
          {tickets.map((ticket) => <label className={`ticket-option ${ticket.id === selectedId ? 'is-selected' : ''}`} key={ticket.id}>
            <input type="radio" name="ticket" value={ticket.id} checked={ticket.id === selectedId} onChange={() => setSelectedId(ticket.id)}/>
            <span className="ticket-option-copy"><strong>{ticket.name}</strong><small>{ticket.description || ticket.kind.toLowerCase()}</small>{ticket.available != null && <small>{ticket.available} available</small>}</span>
            <strong>{ticket.effectivePrice === '0.00' ? 'Free' : money(ticket.effectivePrice)}</strong>
          </label>)}
        </div> : <div className="notice">This event has no online ticket categories yet.</div>}
        <FormField label="Number of tickets" required>
          <select value={quantity} onChange={(change) => setQuantity(Math.max(1, Number(change.target.value)))}>
            {Array.from({ length: Math.min(selected?.maxPerOrder || 10, 20) }, (_, index) => index + 1).map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </FormField>
        <div className="panel-heading"><div><span className="eyebrow dark-eyebrow">2 · YOUR DETAILS</span><h2>Attendee information</h2></div></div>
        <div className="form-row">
          <FormField label="First name" required error={errors.firstName} counter={<CharacterCounter value={form.firstName} max={80}/>}><input required maxLength={80} value={form.firstName} onChange={setField('firstName')}/></FormField>
          <FormField label="Last name" required error={errors.lastName} counter={<CharacterCounter value={form.lastName} max={80}/>}><input required maxLength={80} value={form.lastName} onChange={setField('lastName')}/></FormField>
        </div>
        <FormField label="Email address" required error={errors.email}><input required type="email" maxLength={254} value={form.email} onChange={setField('email')}/></FormField>
        <PhoneInput label="Mobile number" required value={form.mobile} country={form.country} onChange={setValue('mobile')} onCountryChange={setValue('country')} error={errors.mobile}/>
        <FormField label="Organization (optional)" error={errors.organization}><input maxLength={160} value={form.organization} onChange={setField('organization')}/></FormField>
        <FormField label="Special requirements (optional)" error={errors.specialRequirements}><textarea maxLength={2000} rows="3" value={form.specialRequirements} onChange={setField('specialRequirements')}/></FormField>
      </section>
      <aside className="detail-card checkout-summary">
        <span className="eyebrow dark-eyebrow">ORDER SUMMARY</span>
        <h2>{selected ? `${selected.name} × ${quantity}` : 'Choose a ticket'}</h2>
        <dl className="event-detail-list">
          <div><dt>Unit price</dt><dd>{money(totals.unit)}</dd></div>
          <div><dt>Subtotal</dt><dd>{money(totals.subtotal)}</dd></div>
          {Number(totals.discount) > 0 && <div><dt>Discount</dt><dd>− {money(totals.discount)}</dd></div>}
          <div><dt>Tax</dt><dd>{money(totals.tax)}</dd></div>
          <div><dt>Total</dt><dd><strong>{money(totals.total)}</strong></dd></div>
        </dl>
        <p className="muted-copy">Final amount is calculated and verified on the server before your registration is confirmed.</p>
        <button className="btn btn-dark full" disabled={busy || !selected || !tickets.length || (!gatewayConfigured && Number(totals.total) > 0)}>{busy ? 'Opening secure checkout…' : Number(totals.total) === 0 ? 'Confirm free registration' : gatewayConfigured ? 'Pay securely' : 'Payments unavailable'} <ArrowRight size={16}/></button>
        <div className="checkout-security"><ShieldCheck size={16}/><CreditCard size={16}/><span>Payments are processed by Razorpay. Your card data never reaches Eventora.</span></div>
      </aside>
    </form>
  </main>;
}
