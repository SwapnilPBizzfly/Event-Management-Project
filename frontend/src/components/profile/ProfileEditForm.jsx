import React from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { FormField } from '../common/ui';
import { CharacterCounter, PhoneInput } from '../common/FormControls';
import { COUNTRY_NAMES } from '../../utils/profileSettings';

export function ProfileEditForm({ role, values, errors = {}, onChange, onSubmit, onCancel, busy = false }) {
  const set = (key) => (event) => onChange(key, event.target.value);
  const today = new Date().toISOString().slice(0, 10);

  return <form className="dashboard-panel event-form profile-edit-form" onSubmit={onSubmit} noValidate>
    <div className="panel-heading">
      <h2>Personal information</h2>
      <p>Only your own details can be edited here. Your role and account status are managed by Eventora.</p>
    </div>
    <div className="profile-form-grid">
      <FormField label="Full name" required error={errors.name} counter={<CharacterCounter value={values.name} max={100}/>}>
        <input value={values.name} onChange={set('name')} maxLength={100} autoComplete="name"/>
      </FormField>
      <FormField label="Email address" hint="Your verified email is managed by Eventora and cannot be changed here.">
        <input value={values.email || ''} disabled readOnly autoComplete="email"/>
      </FormField>
      <PhoneInput
        label="Phone number"
        value={values.mobile || ''}
        country={values.country}
        onChange={(value) => onChange('mobile', value)}
        onCountryChange={(value) => onChange('country', value)}
        error={errors.mobile}
      />
      <FormField label="Account role">
        <input value={role === 'ORGANIZER' ? 'Organizer' : 'Participant'} disabled readOnly/>
      </FormField>
      {role === 'ORGANIZER' ? <>
        <FormField label="Designation" error={errors.designation}>
          <input value={values.designation || ''} onChange={set('designation')} maxLength={120} placeholder="e.g. Founder / Event Manager"/>
        </FormField>
        <FormField label="Location" error={errors.location}>
          <input value={values.location || ''} onChange={set('location')} maxLength={160} placeholder="City, Country"/>
        </FormField>
      </> : <>
        <FormField label="Date of birth" error={errors.dateOfBirth}>
          <input type="date" value={values.dateOfBirth || ''} onChange={set('dateOfBirth')} max={today}/>
        </FormField>
        <FormField label="City" error={errors.city}>
          <input value={values.city || ''} onChange={set('city')} maxLength={120}/>
        </FormField>
        <FormField label="State" error={errors.state}>
          <input value={values.state || ''} onChange={set('state')} maxLength={120}/>
        </FormField>
        <FormField label="Country" error={errors.countryName}>
          <select value={values.countryName || ''} onChange={set('countryName')}>
            <option value="">Select a country</option>
            {COUNTRY_NAMES.map((country) => <option key={country} value={country}>{country}</option>)}
          </select>
        </FormField>
        <FormField label="About you" error={errors.bio} counter={<CharacterCounter value={values.bio} max={500}/>} className="profile-form-full">
          <textarea value={values.bio || ''} onChange={set('bio')} maxLength={500} rows={3} placeholder="A short introduction for your account"/>
        </FormField>
      </>}
    </div>
    <div className="profile-form-actions">
      <button type="submit" className="btn btn-dark" disabled={busy}>{busy ? 'Saving…' : 'Save Changes'} <ArrowRight size={16}/></button>
      <button type="button" className="btn btn-outline" onClick={onCancel} disabled={busy}><RotateCcw size={15}/> Cancel Changes</button>
    </div>
  </form>;
}
