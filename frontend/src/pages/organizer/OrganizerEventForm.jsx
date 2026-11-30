import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { eventService } from '../../services/eventService';
import { useToast } from '../../context/ToastContext';
import FileUpload from '../../components/common/FileUpload';
import { ConfirmationModal, FormField, LoadingState } from '../../components/common/ui';
import { CharacterCounter } from '../../components/common/FormControls';
import Checkbox from '../../components/common/Checkbox';
import { hasError, serverErrors, validateEvent } from '../../utils/validation';

const empty = { title: '', description: '', eventType: '', eventDate: '', endAt: '', registrationDeadline: '', location: '', venueName: '', address: '', city: '', capacity: '50', reminderEnabled: false, collectMoney: false, amountPerPerson: '', image: null, imageUrl: null, removeImage: false };
const asLocal = (value) => { if (!value) return ''; const date = new Date(value); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0, 16); };
const messageOf = (error) => error?.message || 'Please check the details and try again.';

export default function OrganizerEventForm({ edit = false }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useToast();
  const [form, setForm] = useState(empty);
  const [loading, setLoading] = useState(edit);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!edit) return;
    eventService.get(id)
      .then((event) => setForm({
        title: event.title || '', description: event.description || '', eventType: event.eventType || '',
        eventDate: asLocal(event.eventDate), endAt: asLocal(event.endAt), registrationDeadline: asLocal(event.registrationDeadline),
        location: event.location || '', venueName: event.venueName || '', address: event.address || '', city: event.city || '',
        capacity: String(event.capacity), reminderEnabled: Boolean(event.reminderEnabled), collectMoney: Boolean(event.collectMoney),
        amountPerPerson: event.amountPerPerson ?? '',
        image: null,
        imageUrl: event.imageUrl || null,
        removeImage: false,
      }))
      .catch((e) => setError(messageOf(e)))
      .finally(() => setLoading(false));
  }, [edit, id]);

  function set(key) {
    return (event) => {
      const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
      setForm((current) => ({ ...current, [key]: value }));
      setErrors((current) => ({ ...current, [key]: undefined }));
    };
  }

  function setImage(file) {
    setForm((current) => ({
      ...current,
      image: file,
      removeImage: file ? false : Boolean(current.image || current.imageUrl),
    }));
    setErrors((current) => ({ ...current, image: undefined }));
  }

  function buildInput() {
    const data = new FormData();
    const fields = {
      ...form,
      eventDate: new Date(form.eventDate).toISOString(),
      endAt: new Date(form.endAt).toISOString(),
      registrationDeadline: new Date(form.registrationDeadline).toISOString(),
      capacity: String(Number(form.capacity)),
      amountPerPerson: form.collectMoney ? String(Number(form.amountPerPerson)) : null,
      removeImage: String(Boolean(form.removeImage)),
    };
    Object.entries(fields).forEach(([key, value]) => {
      if (['image', 'imageUrl'].includes(key) || value == null) return;
      data.append(key, String(value));
    });
    if (form.image) data.append('image', form.image, form.image.name || 'event-image');
    return data;
  }

  async function save() {
    setConfirmOpen(false);
    setBusy(true);
    setError('');
    try {
      if (edit) await eventService.update(id, buildInput());
      else await eventService.create(buildInput());
      notify(edit ? 'Event changes saved.' : 'Event published.');
      navigate(edit ? `/organizer/events/${id}` : '/organizer/events');
    } catch (e) {
      setError(messageOf(e));
      setErrors(serverErrors(e));
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    setError('');
    const nextErrors = validateEvent(form);
    setErrors(nextErrors);
    if (hasError(nextErrors)) return setError('Please correct the highlighted fields and try again.');
    if (edit) return setConfirmOpen(true);
    return save();
  }

  if (loading) return <main className="page-shell"><LoadingState label="Loading event…"/></main>;
  return <main className="form-page">
    <Link className="text-link" to="/organizer/events"><ArrowLeft size={15}/> Back to events</Link>
    <div className="eyebrow dark-eyebrow">{edit ? 'UPDATE THE DETAILS' : 'PUT IT ON THE CALENDAR'}</div>
    <h1>{edit ? 'Edit your event.' : 'Create an event.'}</h1>
    <p>Events are published as soon as you save them.</p>
    <form className="event-form" onSubmit={submit} noValidate>
      <FormField label="Event title" required error={errors.title} counter={<CharacterCounter value={form.title} max={160}/>}>
        <input required maxLength={160} value={form.title} onChange={set('title')} placeholder="Something worth showing up for"/>
      </FormField>
      <FormField label="Description" required error={errors.description} counter={<CharacterCounter value={form.description} max={5000}/>}>
        <textarea required maxLength={5000} rows="5" value={form.description} onChange={set('description')} placeholder="Set the scene. What should people know?"/>
      </FormField>
      <FileUpload
        name="image"
        label="Cover image"
        value={form.image}
        previewUrl={form.imageUrl}
        onChange={setImage}
        onError={(message) => setErrors((current) => ({ ...current, image: message }))}
        error={errors.image}
      />
      <div className="form-row">
        <FormField label="Event type" error={errors.eventType} counter={<CharacterCounter value={form.eventType} max={100}/>}>
          <input maxLength={100} value={form.eventType} onChange={set('eventType')} placeholder="Workshop, meetup, concert"/>
        </FormField>
        <FormField label="Capacity" required error={errors.capacity}>
          <input required type="number" min="1" step="1" value={form.capacity} onChange={set('capacity')}/>
        </FormField>
      </div>
      <div className="form-row">
        <FormField label="Event starts" required error={errors.eventDate}>
          <input required type="datetime-local" value={form.eventDate} onChange={set('eventDate')}/>
        </FormField>
        <FormField label="Event ends" required error={errors.endAt}>
          <input required type="datetime-local" value={form.endAt} onChange={set('endAt')}/>
        </FormField>
      </div>
      <FormField label="Registration deadline" required error={errors.registrationDeadline}>
        <input required type="datetime-local" value={form.registrationDeadline} onChange={set('registrationDeadline')}/>
      </FormField>
      <div className="form-row">
        <FormField label="Location" required error={errors.location} counter={<CharacterCounter value={form.location} max={250}/>}>
          <input required maxLength={250} value={form.location} onChange={set('location')} placeholder="Neighborhood or area"/>
        </FormField>
        <FormField label="Venue name" error={errors.venueName} counter={<CharacterCounter value={form.venueName} max={200}/>}>
          <input maxLength={200} value={form.venueName} onChange={set('venueName')}/>
        </FormField>
      </div>
      <FormField label="Complete address" error={errors.address} counter={<CharacterCounter value={form.address} max={500}/>}>
        <input maxLength={500} value={form.address} onChange={set('address')}/>
      </FormField>
      <FormField label="City" error={errors.city} counter={<CharacterCounter value={form.city} max={120}/>}>
        <input maxLength={120} value={form.city} onChange={set('city')}/>
      </FormField>
      <Checkbox
        name="reminderEnabled"
        label="Send registered participants a 24-hour reminder"
        checked={form.reminderEnabled}
        onChange={(name, checked) => {
          setForm((current) => ({ ...current, [name]: checked }));
          setErrors((current) => ({ ...current, [name]: undefined }));
        }}
      />
      <Checkbox
        name="collectMoney"
        label="Collect payment at the venue"
        description="Participants reserve online and pay this amount when they arrive."
        checked={form.collectMoney}
        onChange={(name, checked) => {
          setForm((current) => ({ ...current, [name]: checked }));
          setErrors((current) => ({ ...current, [name]: undefined }));
        }}
      />
      {form.collectMoney && <FormField label="Amount per person (₹)" required error={errors.amountPerPerson}>
        <input required type="number" min="0" step="0.01" value={form.amountPerPerson} onChange={set('amountPerPerson')}/>
      </FormField>}
      {error && <div className="notice notice-error" role="alert">{error}</div>}
      <button className="btn btn-dark" disabled={busy}>{busy ? 'Saving…' : edit ? 'Save changes' : 'Publish event'} <ArrowRight size={16}/></button>
    </form>
    <ConfirmationModal open={confirmOpen} title="Save event changes?" description="Registered participants will be notified about the updated event details." confirmLabel="Save changes" onConfirm={save} onCancel={() => setConfirmOpen(false)}/>
  </main>;
}
