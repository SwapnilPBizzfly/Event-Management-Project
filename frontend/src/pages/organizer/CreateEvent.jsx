import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  Eye,
  Image as ImageIcon,
  Info,
  MapPin,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import Input from '../../components/common/Input';
import Select from '../../components/common/Select';
import Checkbox from '../../components/common/Checkbox';
import DatePicker from '../../components/common/DatePicker';
import Textarea from '../../components/common/Textarea';
import FileUpload from '../../components/common/FileUpload';
import Loader from '../../components/common/Loader';
import { ConfirmationModal } from '../../components/common/ui';
import { useToast } from '../../context/ToastContext';
import { eventService } from '../../services/eventService';
import { hasError, serverErrors } from '../../utils/validation';
import {
  CURRENCIES,
  EVENT_CATEGORIES,
  MEETING_PLATFORMS,
  REGISTRATION_SETTINGS,
  TICKET_TYPES,
  VENUE_TYPES,
  VISIBILITIES,
  buildCreateEventPayload,
  createEmptyEventForm,
  validateCreateEvent,
} from '../../utils/createEvent';
import '../../styles/create-event.css';

const localToday = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function Section({ step, icon: Icon, title, description, children }) {
  return (
    <section className="ce-card ce-section" aria-labelledby={`ce-section-${step}`}>
      <header className="ce-section-header">
        <span className="ce-step" aria-hidden="true">{String(step).padStart(2, '0')}</span>
        <span className="ce-section-icon" aria-hidden="true"><Icon size={19} /></span>
        <div>
          <h2 id={`ce-section-${step}`}>{title}</h2>
          <p>{description}</p>
        </div>
      </header>
      <div className="ce-section-body">{children}</div>
    </section>
  );
}

const labelOf = (options, value) => options.find((option) => option.value === value)?.label || '—';

export default function CreateEvent() {
  const navigate = useNavigate();
  const notify = useToast();
  const initialForm = useMemo(() => createEmptyEventForm(), []);
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(initialForm), [form, initialForm]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const clearError = (name) => setErrors((current) => {
    if (!current[name]) return current;
    const next = { ...current };
    delete next[name];
    return next;
  });

  const setField = (name) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setForm((current) => ({ ...current, [name]: value }));
    clearError(name);
  };

  const setCheckbox = (name, checked) => {
    setForm((current) => ({ ...current, [name]: Boolean(checked) }));
    clearError(name);
  };

  const setImage = (file) => {
    setForm((current) => ({ ...current, image: file, removeImage: file ? false : Boolean(current.image || current.imageUrl) }));
    clearError('image');
  };

  const focusFirstError = (nextErrors) => {
    const first = Object.keys(nextErrors)[0];
    if (!first) return;
    const node = document.getElementById(`ce-${first}`) || document.querySelector(`[name="${first}"]`);
    node?.focus?.();
    node?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };

  async function save() {
    setBusy(true);
    setNotice('');
    try {
      const created = await eventService.createDetailed(buildCreateEventPayload(form));
      notify('Event created successfully.', 'success');
      navigate('/organizer/events', { state: { createdEventId: created?.id } });
    } catch (error) {
      const fields = serverErrors(error);
      setNotice(error?.message || 'The event could not be saved. Check your connection and try again.');
      if (hasError(fields)) {
        setErrors(fields);
        focusFirstError(fields);
      }
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    const nextErrors = validateCreateEvent(form);
    setErrors(nextErrors);
    if (hasError(nextErrors)) {
      setNotice('Please correct the highlighted fields before publishing.');
      focusFirstError(nextErrors);
      return;
    }
    save();
  }

  function resetForm() {
    setForm(initialForm);
    setErrors({});
    setNotice('');
  }

  function askToDiscard(title, description, confirmLabel, action) {
    if (!dirty) {
      action();
      return;
    }
    setConfirmation({ title, description, confirmLabel, action, danger: true });
  }

  const physical = form.venueType === 'PHYSICAL' || form.venueType === 'HYBRID';
  const online = form.venueType === 'ONLINE' || form.venueType === 'HYBRID';
  const paid = form.ticketType === 'PAID';
  const selectedVisibility = VISIBILITIES.find((option) => option.value === form.visibility) || VISIBILITIES[0];
  const minDate = localToday();

  const summaryRows = [
    ['Event', form.title.trim() || 'Untitled event'],
    ['Category', labelOf(EVENT_CATEGORIES, form.category)],
    ['Starts', form.startDate && form.startTime ? `${form.startDate} · ${form.startTime}` : 'Not set'],
    ['Capacity', form.capacity || '—'],
    ['Venue', physical ? (form.venueName.trim() || 'Venue to be confirmed') : labelOf(MEETING_PLATFORMS, form.meetingPlatform)],
    ['Tickets', paid ? `${form.currency} ${form.price || '0'} · up to ${form.maxQuantity}` : 'Free ticket'],
    ['Visibility', selectedVisibility.label],
  ];

  const checklist = [
    { label: 'Basic information complete', done: Boolean(form.title.trim() && form.description.trim() && form.category) },
    { label: 'Cover image added', done: Boolean(form.image) },
    { label: 'Schedule and capacity set', done: Boolean(form.startDate && form.endDate && form.capacity) },
    { label: 'Venue details complete', done: physical ? Boolean(form.venueName && form.address && form.city && form.state && form.postalCode) : Boolean(form.meetingUrl) },
    { label: 'Terms accepted', done: Boolean(form.acceptTermsAndConditions) },
  ];

  return (
    <main className="ce-page">
      <div className="ce-shell">
        <header className="ce-page-header">
          <div>
            <button
              type="button"
              className="ce-back"
              onClick={() => askToDiscard(
                'Leave without saving?',
                'Your event details have not been published yet. Discard the changes and return to events?',
                'Discard and leave',
                () => navigate('/organizer/events'),
              )}
            >
              <ArrowLeft size={15} /> Back to events
            </button>
            <p className="ce-eyebrow"><Sparkles size={13} /> Event studio</p>
            <h1>Create an event</h1>
            <p className="ce-lede">Set the details, choose how people join, and publish when everything looks right.</p>
          </div>
          <div className="ce-header-badge" aria-label="Draft event">
            <span className="ce-header-badge-dot" aria-hidden="true" />
            Draft
          </div>
        </header>

        {notice && <div className="ce-notice" role="alert"><Info size={16} /> {notice}</div>}

        <form className="ce-grid" onSubmit={submit} noValidate>
          <div className="ce-main">
            <Section step={1} icon={Settings2} title="Basic information" description="Give your event a clear identity and a cover image.">
              <Input
                name="title" label="Event title" required counter maxLength={160}
                value={form.title} onChange={setField('title')} error={errors.title}
                placeholder="e.g. Product Design Workshop 2026"
              />
              <Textarea
                name="description" label="Event description" required counter maxLength={5000} rows={6}
                value={form.description} onChange={setField('description')} error={errors.description}
                hint="Tell attendees what to expect, who should attend and what they will take away."
                placeholder="Describe your event in detail…"
              />
              <div className="ce-row">
                <Select
                  name="category" label="Event category" required placeholder="Select a category"
                  options={EVENT_CATEGORIES} value={form.category} onChange={setField('category')} error={errors.category}
                />
                <div className="ce-helper-card">
                  <ShieldCheck size={18} aria-hidden="true" />
                  <p><strong>Verified organizer</strong></p>
                  <span>Events are associated with your organizer account and can be edited until they start.</span>
                </div>
              </div>
              <FileUpload
                name="image" value={form.image} previewUrl={form.imageUrl} onChange={setImage}
                onError={(message) => setErrors((current) => ({ ...current, image: message }))}
                error={errors.image}
              />
            </Section>

            <Section step={2} icon={CalendarClock} title="Capacity and schedule" description="Set the schedule in your local timezone. Times are converted for attendees.">
              <div className="ce-row">
                <Input
                  name="capacity" label="Event capacity" required type="number" min="1" step="1" inputMode="numeric"
                  value={form.capacity} onChange={setField('capacity')} error={errors.capacity}
                  hint="Maximum number of participants who can register."
                />
                <div className="ce-helper-card">
                  <Users size={18} aria-hidden="true" />
                  <p><strong>Seat management</strong></p>
                  <span>Registrations stop automatically when capacity is reached.</span>
                </div>
              </div>
              <div className="ce-row">
                <DatePicker name="startDate" label="Start date" value={form.startDate} onChange={setField('startDate')} min={minDate} error={errors.startDate} />
                <Input name="startTime" label="Start time" required type="time" value={form.startTime} onChange={setField('startTime')} error={errors.startTime} />
              </div>
              <div className="ce-row">
                <DatePicker name="endDate" label="End date" value={form.endDate} onChange={setField('endDate')} min={form.startDate || minDate} error={errors.endDate} />
                <Input name="endTime" label="End time" required type="time" value={form.endTime} onChange={setField('endTime')} error={errors.endTime} />
              </div>
              <div className="ce-row">
                <DatePicker
                  name="registrationDeadlineDate" label="Registration deadline" value={form.registrationDeadlineDate}
                  onChange={setField('registrationDeadlineDate')} min={minDate} max={form.startDate || undefined}
                  error={errors.registrationDeadlineDate}
                />
                <Input
                  name="registrationDeadlineTime" label="Deadline time" required type="time"
                  value={form.registrationDeadlineTime} onChange={setField('registrationDeadlineTime')}
                  error={errors.registrationDeadlineTime}
                />
              </div>
            </Section>

            <Section step={3} icon={MapPin} title="Event location" description="Choose how attendees will join. Only fields for the selected venue type are validated.">
              <Select
                name="venueType" label="Venue type" required options={VENUE_TYPES} value={form.venueType}
                onChange={setField('venueType')} error={errors.venueType}
                hint={VENUE_TYPES.find((option) => option.value === form.venueType)?.description}
              />
              {physical && (
                <div className="ce-subgroup">
                  <h3><MapPin size={15} /> Physical venue</h3>
                  <div className="ce-row">
                    <Input name="venueName" label="Venue name" required value={form.venueName} onChange={setField('venueName')} error={errors.venueName} placeholder="e.g. Grand Convention Hall" />
                    <Input name="city" label="City" required value={form.city} onChange={setField('city')} error={errors.city} />
                    <Input name="state" label="State / region" required value={form.state} onChange={setField('state')} error={errors.state} />
                    <Input name="postalCode" label="Postal code" required value={form.postalCode} onChange={setField('postalCode')} error={errors.postalCode} />
                  </div>
                  <Input name="address" label="Complete address" required value={form.address} onChange={setField('address')} error={errors.address} placeholder="Street, building, landmark" />
                </div>
              )}
              {online && (
                <div className="ce-subgroup">
                  <h3><Eye size={15} /> Online meeting</h3>
                  <div className="ce-row">
                    <Select
                      name="meetingPlatform" label="Meeting platform" required options={MEETING_PLATFORMS}
                      value={form.meetingPlatform} onChange={setField('meetingPlatform')} error={errors.meetingPlatform}
                    />
                    <Input
                      name="meetingUrl" label="Meeting URL" required type="url" value={form.meetingUrl}
                      onChange={setField('meetingUrl')} error={errors.meetingUrl} placeholder="https://meet.example.com/event"
                    />
                  </div>
                  <Textarea
                    name="meetingInstructions" label="Meeting instructions" rows={3}
                    value={form.meetingInstructions} onChange={setField('meetingInstructions')} error={errors.meetingInstructions}
                    hint="Optional: joining password, waiting room details or dial-in numbers."
                  />
                </div>
              )}
            </Section>

            <Section step={4} icon={CircleDollarSign} title="Ticket configuration" description="Decide whether attendance is free or paid and set quantity limits.">
              <Select
                name="ticketType" label="Ticket type" required options={TICKET_TYPES} value={form.ticketType}
                onChange={setField('ticketType')} error={errors.ticketType}
                hint={TICKET_TYPES.find((option) => option.value === form.ticketType)?.description}
              />
              {paid ? (
                <div className="ce-row">
                  <Input name="price" label="Ticket price" required type="number" min="0" step="0.01" inputMode="decimal" value={form.price} onChange={setField('price')} error={errors.price} />
                  <Select name="currency" label="Currency" required options={CURRENCIES} value={form.currency} onChange={setField('currency')} error={errors.currency} />
                  <Input name="minQuantity" label="Minimum ticket quantity" required type="number" min="1" step="1" value={form.minQuantity} onChange={setField('minQuantity')} error={errors.minQuantity} />
                  <Input name="maxQuantity" label="Maximum ticket quantity" required type="number" min="1" step="1" value={form.maxQuantity} onChange={setField('maxQuantity')} error={errors.maxQuantity} />
                </div>
              ) : (
                <div className="ce-info-panel">
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <div>
                    <strong>Free ticket enabled</strong>
                    <p>Price is set to zero and stored as a free ticket. No payment details are required from participants.</p>
                  </div>
                </div>
              )}
            </Section>

            <Section step={5} icon={Users} title="Registration settings" description="Control how people register and what happens after they do.">
              <div className="ce-check-grid" role="group" aria-label="Registration settings">
                {REGISTRATION_SETTINGS.map((setting) => (
                  <Checkbox
                    key={setting.name}
                    name={setting.name}
                    label={setting.label}
                    description={setting.description}
                    checked={form[setting.name]}
                    onChange={setCheckbox}
                    error={errors[setting.name]}
                  />
                ))}
              </div>
            </Section>

            <Section step={6} icon={Eye} title="Event visibility" description="Choose who can discover your event.">
              <Select
                name="visibility" label="Visibility" required options={VISIBILITIES} value={form.visibility}
                onChange={setField('visibility')} error={errors.visibility}
              />
              <div className="ce-visibility-help">
                <div className="ce-info-panel ce-info-panel-soft">
                  <Eye size={18} aria-hidden="true" />
                  <div><strong>{selectedVisibility.label}</strong><p>{selectedVisibility.description}</p></div>
                </div>
                <ul>
                  {VISIBILITIES.map((option) => (
                    <li key={option.value}>
                      <span className={option.value === form.visibility ? 'is-selected' : ''}>{option.label}</span>
                      {option.description}
                    </li>
                  ))}
                </ul>
              </div>
            </Section>

            <div className="ce-form-footer">
              <button
                type="button"
                className="ce-btn ce-btn-outline"
                disabled={busy}
                onClick={() => askToDiscard(
                  'Reset this form?',
                  'All entered event details will be cleared. This cannot be undone.',
                  'Reset form',
                  resetForm,
                )}
              >
                <RotateCcw size={16} /> Reset form
              </button>
              <button type="submit" className="ce-btn ce-btn-primary ce-btn-lg" disabled={busy}>
                {busy ? <Loader label="Publishing…" /> : <><Save size={17} /> Publish event</>}
              </button>
            </div>
          </div>

          <aside className="ce-aside" aria-label="Event summary">
            <section className="ce-card ce-summary">
              <div className="ce-summary-head">
                <ImageIcon size={18} aria-hidden="true" />
                <h2>Event snapshot</h2>
              </div>
              <dl>
                {summaryRows.map(([label, value]) => (
                  <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            </section>
            <section className="ce-card ce-checklist">
              <div className="ce-summary-head">
                <CalendarDays size={18} aria-hidden="true" />
                <h2>Publish checklist</h2>
              </div>
              <ul>
                {checklist.map((item) => (
                  <li key={item.label} className={item.done ? 'is-done' : ''}>
                    <CheckCircle2 size={15} aria-hidden="true" /> {item.label}
                  </li>
                ))}
              </ul>
            </section>
            <p className="ce-aside-note">You can edit schedules, venue and ticket details later from the Events page.</p>
          </aside>
        </form>
      </div>

      <ConfirmationModal
        open={Boolean(confirmation)}
        title={confirmation?.title || ''}
        description={confirmation?.description || ''}
        confirmLabel={confirmation?.confirmLabel || 'Confirm'}
        danger={confirmation?.danger}
        onCancel={() => setConfirmation(null)}
        onConfirm={() => {
          const action = confirmation?.action;
          setConfirmation(null);
          action?.();
        }}
      />
    </main>
  );
}
