import React, { useId } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Inbox, LoaderCircle, Moon, Search, Sun, X } from 'lucide-react';
import Modal from './Modal';

export function LoadingState({ label = 'Loading…' }) {
  return <div className="loading" role="status"><LoaderCircle size={17} className="spin"/> {label}</div>;
}

export function Skeleton({ rows = 3, className = '' }) {
  return <div className={`skeleton ${className}`} role="status" aria-label="Loading content">{Array.from({ length: rows }, (_, index) => <span key={index}/>)}</div>;
}

export function FieldError({ message, id }) {
  if (!message) return null;
  return <small id={id} className="field-error" role="alert"><AlertCircle size={13}/>{message}</small>;
}

export function FormField({ label, error, hint, children, className = '', required = false, counter = null }) {
  const generatedId = useId();
  const describedBy = [error ? `${generatedId}-error` : hint ? `${generatedId}-hint` : null, counter ? `${generatedId}-counter` : null].filter(Boolean).join(' ') || undefined;
  const control = React.isValidElement(children)
    ? React.cloneElement(children, {
      id: children.props.id || generatedId,
      required: required || children.props.required || undefined,
      'aria-required': required ? 'true' : undefined,
      'aria-invalid': error ? 'true' : undefined,
      'aria-describedby': describedBy,
    })
    : children;
  return <label className={`form-field ${error ? 'has-error' : ''} ${className}`.trim()}>
    {label && <span className="form-label">{label}{required && <><span className="required-mark" aria-hidden="true"> *</span><span className="sr-only"> (required)</span></>}</span>}
    {control}
    {error ? <FieldError id={`${generatedId}-error`} message={error}/> : hint ? <small className="form-hint" id={`${generatedId}-hint`}>{hint}</small> : null}
    {counter && React.isValidElement(counter) ? React.cloneElement(counter, { id: `${generatedId}-counter` }) : counter}
  </label>;
}

export function ErrorState({ message, onRetry }) {
  return <div className="notice notice-error" role="alert"><AlertCircle size={17}/><span>{message || 'Something went wrong. Please try again.'}</span>{onRetry && <button className="btn btn-outline btn-sm" onClick={onRetry}>Try again</button>}</div>;
}

export function EmptyState({ icon: Icon = Inbox, title = 'Nothing here yet.', body, action }) {
  return <div className="empty"><div className="empty-icon"><Icon/></div><h3>{title}</h3>{body && <p>{body}</p>}{action}</div>;
}

export function DashboardHeader({ eyebrow, title, description, breadcrumbs = [], actions }) {
  return <header className="dashboard-heading dashboard-header-component">
    <div>
      {breadcrumbs.length > 0 && <nav className="breadcrumbs" aria-label="Breadcrumb">{breadcrumbs.map((crumb, index) => <React.Fragment key={`${crumb.label}-${index}`}>{crumb.to ? <Link to={crumb.to}>{crumb.label}</Link> : <span>{crumb.label}</span>}{index < breadcrumbs.length - 1 && <span className="breadcrumb-divider">/</span>}</React.Fragment>)}</nav>}
      {eyebrow && <span className="eyebrow dark-eyebrow">{eyebrow}</span>}
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {actions && <div className="dashboard-header-actions">{actions}</div>}
  </header>;
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'indigo', to }) {
  const content = <><div className="stat-card-top"><span>{label}</span>{Icon && <span className={`stat-icon stat-icon-${tone}`}><Icon size={17}/></span>}</div><strong>{value ?? 0}</strong>{hint && <small>{hint}</small>}</>;
  return to ? <Link className="stat-card stat-card-link" to={to}>{content}</Link> : <article className="stat-card">{content}</article>;
}

export function SearchFilter({ value, onChange, placeholder = 'Search…', label }) {
  return <label className="search-filter">{label && <span>{label}</span>}<span className="search-filter-input"><Search size={15}/><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} aria-label={placeholder}/>{value && <button type="button" aria-label="Clear search" onClick={() => onChange('')}><X size={14}/></button>}</span></label>;
}

export function Pagination({ page = 1, pages = 1, total = 0, limit = 10, onPage, onLimit, pageSizes = [10, 20, 50] }) {
  if (!total && pages <= 1) return null;
  const visiblePages = Array.from({ length: Math.min(pages, 5) }, (_, index) => {
    const start = Math.max(1, Math.min(page - 2, pages - 4));
    return start + index;
  }).filter((value) => value >= 1 && value <= pages);
  return <nav className="pagination" aria-label="Pagination">
    <span className="pagination-summary">Page <strong>{page}</strong> of <strong>{pages}</strong> · <strong>{total}</strong> total</span>
    <div className="pagination-controls">
      {onLimit && <label className="pagination-size"><span className="sr-only">Rows per page</span><select value={limit} onChange={(event) => onLimit(Number(event.target.value))}>{pageSizes.map((size) => <option key={size} value={size}>{size} / page</option>)}</select></label>}
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft size={16}/></button>
      {visiblePages.map((value) => <button type="button" key={value} className={value === page ? 'is-active' : ''} aria-current={value === page ? 'page' : undefined} onClick={() => onPage(value)}>{value}</button>)}
      <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight size={16}/></button>
    </div>
  </nav>;
}

export function DataTable({ columns = [], rows = [], loading = false, empty = 'No records found.', caption }) {
  if (loading) return <LoadingState label="Loading records…"/>;
  if (!rows.length) return <EmptyState title="No records found." body={empty}/>;
  return <div className="table-wrap" role="region" aria-label={caption || 'Records table'} tabIndex={0}>
    <table>
      {caption && <caption className="sr-only">{caption}</caption>}
      <thead><tr>{columns.map((column) => <th key={column.key} scope="col" aria-sort={column.sortDirection ? (column.sortDirection === 'asc' ? 'ascending' : 'descending') : undefined}>{column.sortLabel ? <button type="button" className="table-sort" onClick={() => column.onSort?.(column.key)} aria-label={`Sort by ${column.label}`}>{column.label}<span aria-hidden="true">{column.sortDirection === 'asc' ? ' ↑' : column.sortDirection === 'desc' ? ' ↓' : ' ↕'}</span></button> : column.label}</th>)}</tr></thead>
      <tbody>{rows.map((row, index) => <tr key={row.id || index}>{columns.map((column) => <td key={column.key} data-label={column.label}>{column.render ? column.render(row) : row[column.key] ?? '—'}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

export function ConfirmationModal({ open, title, description, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, busy = false, onConfirm, onCancel }) {
  return <Modal
    open={open}
    onClose={busy ? undefined : onCancel}
    title={title}
    description={description}
    size="small"
    className="confirmation-dialog"
    showClose={!busy}
  >
    <div className="confirmation-body-note">
      {danger ? <AlertCircle size={19}/> : <CheckCircle2 size={19}/>}
      <span>{danger ? 'This action cannot be undone.' : 'Please review before continuing.'}</span>
    </div>
    <div className="confirmation-actions">
      <button type="button" className="btn btn-outline" onClick={onCancel} disabled={busy} data-autofocus>{cancelLabel}</button>
      <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-dark'}`} onClick={onConfirm} disabled={busy}>
        {busy ? 'Working…' : confirmLabel}<ArrowRight size={15}/>
      </button>
    </div>
  </Modal>;
}

export function ThemeToggle({ theme = 'light', onToggle, className = '', ...buttonProps }) {
  const next = theme === 'dark' ? 'light' : 'dark';
  return <button type="button" className={`icon-button theme-toggle ${className}`} onClick={onToggle} aria-label={`Switch to ${next} mode`} title={`Switch to ${next} mode`} {...buttonProps}>{theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}</button>;
}

export function ToastNotification({ item, onDismiss }) {
  const urgent = item.type === 'error' || item.type === 'warning';
  return <div className={`toast toast-${item.type}`} role={urgent ? 'alert' : 'status'}>
    <span>{item.message}</span>
    <button type="button" onClick={() => onDismiss(item.id)} aria-label="Dismiss notification"><X size={16}/></button>
  </div>;
}
