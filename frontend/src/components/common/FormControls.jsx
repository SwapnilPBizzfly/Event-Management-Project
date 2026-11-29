import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Eye, EyeOff, FileText, Search, UploadCloud, X } from 'lucide-react';
import { COUNTRIES, passwordStrength, validateFiles, validateImageContent } from '../../utils/validation';
import { FieldError } from './ui';

const EMPTY_FILES = [];
const EMPTY_ACCEPT = [];

export function RequiredMark() {
  return <><span className="required-mark" aria-hidden="true"> *</span><span className="sr-only"> (required)</span></>;
}

export function CharacterCounter({ value, max, id }) {
  const length = String(value ?? '').length;
  return <small id={id} className={`char-counter${length > max ? ' is-over' : ''}`} aria-live="polite">{length}/{max} characters</small>;
}

export function PasswordStrengthMeter({ value }) {
  const { score, label, checks } = useMemo(() => passwordStrength(value), [value]);
  if (!String(value ?? '')) return null;
  return <div className="password-strength-meter" aria-live="polite">
    <div className="password-strength-bars" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((step) => <span key={step} className={step <= score ? `strength-${label.toLowerCase()}` : ''}/>)}
    </div>
    <span className="password-strength-label">{label || 'Weak'}</span>
    <ul className="password-checks">
      {[
        ['length', '8–100 characters'],
        ['lowercase', 'Lowercase letter'],
        ['uppercase', 'Uppercase letter'],
        ['number', 'Number'],
        ['special', 'Special character (recommended)'],
      ].map(([key, text]) => <li key={key} className={checks[key] ? 'is-met' : ''}><span aria-hidden="true">{checks[key] ? <Check size={11}/> : '•'}</span>{text}</li>)}
    </ul>
  </div>;
}

export function PasswordInput({
  label = 'Password', value = '', onChange, error, hint, name = 'password',
  autoComplete = 'current-password', required = false, showStrength = false,
  placeholder, id, disabled = false,
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const [visible, setVisible] = useState(false);
  return <div className={`form-field${error ? ' has-error' : ''}`}>
    <label className="form-label" htmlFor={inputId}>{label}{required && <RequiredMark/>}</label>
    <div className="input-with-suffix">
      <input
        id={inputId}
        name={name}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        disabled={disabled}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
      />
      <button
        type="button"
        className="input-suffix-btn"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        aria-controls={inputId}
        title={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? <EyeOff size={16}/> : <Eye size={16}/>}
      </button>
    </div>
    {error ? <FieldError id={`${inputId}-error`} message={error}/> : hint ? <small className="form-hint" id={`${inputId}-hint`}>{hint}</small> : null}
    {showStrength && <PasswordStrengthMeter value={value}/>}
  </div>;
}

function nationalNumber(value, country) {
  const raw = String(value ?? '').trim();
  if (!raw || !country?.dial) return raw;
  const dial = country.dial.replace(/[^\d]/g, '');
  if (!String(raw).replace(/[^\d]/g, '').startsWith(dial)) return raw;
  const compacted = raw.replace(/^\s*\+?\s*/, '');
  let consumed = 0;
  let index = 0;
  for (; index < compacted.length && consumed < dial.length; index += 1) {
    if (/\d/.test(compacted[index])) consumed += 1;
  }
  return compacted.slice(index).replace(/^[\s()-]+/, '');
}

export function PhoneInput({
  label = 'Mobile number', value = '', onChange, country = 'US', onCountryChange,
  error, required = false, hint, id, disabled = false,
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const selected = COUNTRIES.find((item) => item.code === country) || COUNTRIES.find((item) => item.code === 'US');
  const [national, setNational] = useState(() => nationalNumber(value, selected));

  useEffect(() => {
    setNational(nationalNumber(value, selected));
  }, [value, selected.code]);

  function emit(nextNational) {
    setNational(nextNational);
    const digits = nextNational.replace(/[^\d]/g, '');
    onChange?.(digits ? `${selected.dial} ${nextNational.trim()}` : '');
  }

  function changeCountry(nextCode) {
    const next = COUNTRIES.find((item) => item.code === nextCode);
    if (!next) return;
    const current = national.trim();
    setNational(current);
    onCountryChange?.(nextCode);
    onChange?.(current.replace(/[^\d]/g, '') ? `${next.dial} ${current}` : '');
  }

  const hintId = error ? `${inputId}-error` : hint ? `${inputId}-hint` : `${inputId}-country`;
  return <div className={`form-field${error ? ' has-error' : ''}`}>
    <label className="form-label" htmlFor={inputId}>{label}{required && <RequiredMark/>}</label>
    <div className="phone-control">
      <label className="phone-country">
        <span className="sr-only">Country dialing code</span>
        <select
          value={selected.code}
          onChange={(event) => changeCountry(event.target.value)}
          disabled={disabled}
          aria-label="Country dialing code"
        >
          {COUNTRIES.map((item) => <option key={item.code} value={item.code}>{item.name} ({item.dial})</option>)}
        </select>
      </label>
      <input
        id={inputId}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        value={national}
        onChange={(event) => emit(event.target.value)}
        placeholder={'0'.repeat(Math.min(selected.min, 10))}
        required={required}
        disabled={disabled}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={hintId}
      />
    </div>
    {error
      ? <FieldError id={hintId} message={error}/>
      : <small className="form-hint" id={hintId}>{hint || `${selected.name}: ${selected.dial} · ${selected.min}–${selected.max} digits`}</small>}
  </div>;
}

function formatBytes(bytes) {
  if (!Number(bytes)) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FileUpload({
  label = 'Upload files', files = EMPTY_FILES, onChange, onError, accept = EMPTY_ACCEPT, maxSize = 5 * 1024 * 1024,
  maxFiles = 1, error, hint, uploading = false, id, progress = null, verifyContent = false,
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const inputRef = useRef(null);
  const replaceModeRef = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState('');
  const [previews, setPreviews] = useState([]);

  useEffect(() => {
    const next = files.map((file) => ({
      name: file.name,
      url: file.type?.startsWith('image/') && typeof URL !== 'undefined' ? URL.createObjectURL(file) : null,
    }));
    setPreviews(next);
    return () => next.forEach((preview) => {
      if (preview.url) URL.revokeObjectURL(preview.url);
    });
  }, [files]);

  async function addFiles(list, replace = false) {
    const selected = Array.from(list || []);
    if (!selected.length) return;
    let message = validateFiles(selected, { accept, maxSize, maxFiles, existing: replace ? [] : files });
    if (!message && verifyContent) {
      for (const file of selected) {
        message = await validateImageContent(file, accept);
        if (message) break;
      }
    }
    setLocalError(message);
    onError?.(message);
    if (message) return;
    onChange(replace ? selected : [...files, ...selected]);
  }

  return <div className={`form-field file-upload-field${error || localError ? ' has-error' : ''}`}>
    <span className="form-label">{label}</span>
    <button
      type="button"
      id={inputId}
      className={`file-dropzone${dragging ? ' is-dragging' : ''}`}
      disabled={uploading}
      onClick={() => inputRef.current?.click()}
      onDragOver={(event) => { event.preventDefault(); if (!uploading) setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!uploading) addFiles(event.dataTransfer.files);
      }}
      aria-describedby={error || localError ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
    >
      <UploadCloud size={22}/>
      <strong>{uploading ? progress == null ? 'Uploading…' : `Uploading… ${Math.round(progress)}%` : 'Drag and drop a file here'}</strong>
      <span>or click to browse · {maxFiles === 1 ? 'one file' : `up to ${maxFiles} files`} · max {formatBytes(maxSize)}</span>
      {accept.length > 0 && <small>Accepted: {accept.join(', ')}</small>}
    </button>
    <input
      ref={inputRef}
      className="sr-only"
      type="file"
      accept={accept.join(',')}
      multiple={maxFiles > 1}
      tabIndex={-1}
      aria-hidden="true"
      onChange={(event) => { addFiles(event.target.files, replaceModeRef.current); replaceModeRef.current = false; event.target.value = ''; }}
    />
    {error || localError
      ? <FieldError id={`${inputId}-error`} message={error || localError}/>
      : hint ? <small className="form-hint" id={`${inputId}-hint`}>{hint}</small> : null}
    {files.length > 0 && <ul className="file-list">
      {files.map((file, index) => <li key={`${file.name}-${file.size}-${index}`} className="file-list-item">
        <span className="file-thumb">
          {previews[index]?.url ? <img src={previews[index].url} alt={`Preview of ${file.name}`}/> : <FileText size={18}/>}
        </span>
        <span className="file-info">
          <strong title={file.name}>{file.name}</strong>
          <small>{formatBytes(file.size)} · {file.type || 'Unknown type'}</small>
          {uploading && <span
            className="file-progress"
            role="progressbar"
            aria-label={`Uploading ${file.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress == null ? undefined : Math.round(progress)}
          >
            <i style={progress == null ? undefined : { width: `${Math.max(3, Math.min(100, progress))}%`, animation: 'none' }}/>
          </span>}
        </span>
        {maxFiles === 1 && <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => { replaceModeRef.current = true; inputRef.current?.click(); }}
          aria-label={`Replace ${file.name}`}
          disabled={uploading}
        >
          Replace
        </button>}
        <button
          type="button"
          className="icon-button"
          onClick={() => { onChange(files.filter((_, fileIndex) => fileIndex !== index)); setLocalError(''); onError?.(''); }}
          aria-label={`Remove ${file.name}`}
          title="Remove file"
          disabled={uploading}
        >
          <X size={15}/>
        </button>
      </li>)}
    </ul>}
  </div>;
}

export function DateRangePicker({
  startDate = '', endDate = '', onChange, onClear, startLabel = 'From', endLabel = 'To', error, id,
}) {
  const generatedId = useId();
  const startId = id ? `${id}-start` : `${generatedId}-start`;
  const endId = id ? `${id}-end` : `${generatedId}-end`;
  const rangeError = error || (startDate && endDate && new Date(endDate) < new Date(startDate)
    ? 'End date must be on or after start date.' : '');
  return <fieldset className={`date-range${rangeError ? ' has-error' : ''}`}>
    <legend className="sr-only">Date range</legend>
    <label htmlFor={startId}>{startLabel}
      <input
        id={startId}
        type="date"
        value={startDate}
        max={endDate || undefined}
        onChange={(event) => onChange?.({ startDate: event.target.value, endDate })}
      />
    </label>
    <label htmlFor={endId}>{endLabel}
      <input
        id={endId}
        type="date"
        value={endDate}
        min={startDate || undefined}
        onChange={(event) => onChange?.({ startDate, endDate: event.target.value })}
      />
    </label>
    {(startDate || endDate) && <button type="button" className="btn btn-outline btn-sm" onClick={onClear}>Clear dates</button>}
    {rangeError && <FieldError message={rangeError}/>}
  </fieldset>;
}

export function SearchableDropdown({
  options = [], value = '', onChange, label, placeholder = 'Select an option', error, required = false, id,
}) {
  const generatedId = useId();
  const controlId = id || generatedId;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const normalized = options.map((option) => (typeof option === 'string' ? { value: option, label: option } : option));
  const filtered = normalized.filter((option) => option.label.toLowerCase().includes(query.toLowerCase()));
  const selected = normalized.find((option) => String(option.value) === String(value));

  useEffect(() => {
    function onPointerDown(event) {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  function choose(option) {
    onChange?.(option.value);
    setOpen(false);
    setQuery('');
    setActive(0);
    triggerRef.current?.focus();
  }

  // Keep the active option visible when navigating a long list by keyboard.
  useEffect(() => {
    if (open) rootRef.current?.querySelector('.combobox-panel li.is-active')?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active]);

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) { setOpen(true); return; }
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => (current + delta + filtered.length) % Math.max(filtered.length, 1));
    }
    if (event.key === 'Enter' && open && filtered[active]) {
      event.preventDefault();
      choose(filtered[active]);
    }
  }

  return <div className={`form-field combobox${error ? ' has-error' : ''}`} ref={rootRef}>
    {label && <label className="form-label" htmlFor={controlId}>{label}{required && <RequiredMark/>}</label>}
    <button
      type="button"
      ref={triggerRef}
      id={controlId}
      className="combobox-trigger"
      role="combobox"
      aria-expanded={open}
      aria-controls={`${controlId}-listbox`}
      aria-haspopup="listbox"
      aria-activedescendant={open && filtered[active] ? `${controlId}-option-${active}` : undefined}
      aria-invalid={error ? 'true' : undefined}
      onClick={() => setOpen((current) => !current)}
      onKeyDown={onKeyDown}
    >
      <span className={selected ? '' : 'is-placeholder'}>{selected?.label || placeholder}</span>
      <ChevronDown size={15} aria-hidden="true"/>
    </button>
    {value && <button type="button" className="combobox-clear" onClick={() => onChange?.('')} aria-label={`Clear ${label || 'selection'}`}><X size={13}/></button>}
    {open && <div className="combobox-panel">
      <label className="combobox-search"><Search size={14}/><input autoFocus value={query} onChange={(event) => { setQuery(event.target.value); setActive(0); }} onKeyDown={onKeyDown} placeholder="Search options…" aria-label={`Search ${label || 'options'}`} aria-activedescendant={filtered[active] ? `${controlId}-option-${active}` : undefined}/></label>
      <ul id={`${controlId}-listbox`} role="listbox" aria-label={label}>
        {filtered.length === 0 && <li className="combobox-empty">No matching options</li>}
        {filtered.map((option, index) => <li
          key={String(option.value)}
          id={`${controlId}-option-${index}`}
          role="option"
          aria-selected={String(option.value) === String(value)}
          className={index === active ? 'is-active' : ''}
          onMouseEnter={() => setActive(index)}
        >
          <button type="button" tabIndex={-1} onClick={() => choose(option)}>{option.label}</button>
        </li>)}
      </ul>
    </div>}
    {error && <FieldError message={error}/>}
  </div>;
}

export function DebouncedSearchInput({ value, onChange, delay = 250, placeholder = 'Search…', label, onClear }) {
  const [local, setLocal] = useState(value || '');
  useEffect(() => setLocal(value || ''), [value]);
  useEffect(() => {
    if (local === (value || '')) return undefined;
    const timer = setTimeout(() => onChange(local), delay);
    return () => clearTimeout(timer);
  }, [local, delay, onChange, value]);
  return <label className="search-filter">
    {label && <span>{label}</span>}
    <span className="search-filter-input">
      <Search size={15} aria-hidden="true"/>
      <input value={local} onChange={(event) => setLocal(event.target.value)} placeholder={placeholder} aria-label={placeholder}/>
      {local && <button type="button" aria-label="Clear search" onClick={() => { setLocal(''); onClear?.(); onChange(''); }}><X size={14}/></button>}
    </span>
  </label>;
}

const badgeTone = {
  PUBLISHED: 'success', APPROVED: 'success', ATTENDED: 'success', REGISTERED: 'success', READ: 'success',
  CANCELLED: 'danger', REJECTED: 'danger', MISSED: 'danger',
  PENDING: 'warning', COMPLETED: 'info', RUNNING: 'info', NOT_ATTENDED: 'neutral', UNREAD: 'info',
};

export function StatusBadge({ status }) {
  if (!status) return <span className="status-badge status-neutral">—</span>;
  return <span className={`status-badge status-${badgeTone[status] || 'neutral'}`}>{String(status).replaceAll('_', ' ').toLowerCase()}</span>;
}
