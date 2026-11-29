import React from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';

export function StatCard({ label, value, note, icon: Icon, tone = 'blue' }) {
  return <article className="admin-stat"><span className={`admin-stat-icon ${tone}`}><Icon size={19}/></span><div className="admin-stat-copy"><span>{label}</span><strong>{value ?? '—'}</strong><small>{note}</small></div></article>;
}

export function StatusBadge({ value }) {
  const label = String(value || 'unknown').toLowerCase().replaceAll('_', ' ');
  return <span className={`admin-badge ${label.replaceAll(' ', '-')}`}>{label}</span>;
}

export function AdminTable({ columns, rows, loading, empty = 'No matching records', page = 1, pages = 1, onPage }) {
  if (loading) return <div className="admin-state"><span className="admin-spinner"/>Loading records…</div>;
  return <div className="admin-table-wrap"><table className="admin-table"><thead><tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead><tbody>{rows.length ? rows.map((row) => <tr key={row.id}>{columns.map((column) => <td key={column.key}>{column.render ? column.render(row) : row[column.key] ?? '—'}</td>)}</tr>) : <tr><td colSpan={columns.length} className="admin-empty">{empty}</td></tr>}</tbody></table><div className="admin-pagination"><span>Page {page} of {Math.max(pages, 1)}</span><div><button disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft size={16}/></button><button disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight size={16}/></button></div></div></div>;
}

export function SearchFilter({ search, onSearch, filters = [] }) {
  return <div className="admin-toolbar"><label className="admin-search"><Search size={17}/><input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search by name, email or title…" aria-label="Search records"/></label>{filters.map((filter) => <label className="admin-filter" key={filter.label}><span>{filter.label}</span><select value={filter.value} onChange={(event) => filter.onChange(event.target.value)}>{filter.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>)}</div>;
}

export function AdminPageHeading({ eyebrow, title, description, action }) {
  return <div className="admin-page-heading"><div><div className="admin-eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

export function AdminModal({ title, children, onClose, footer }) {
  return <div className="admin-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="admin-modal" role="dialog" aria-modal="true" aria-label={title}><header><h2>{title}</h2><button className="admin-modal-close" onClick={onClose} aria-label="Close dialog">×</button></header><div className="admin-modal-body">{children}</div>{footer && <footer>{footer}</footer>}</section></div>;
}

export function AdminNotice({ error, retry }) {
  return error ? <div className="admin-error" role="alert"><span>{error}</span>{retry && <button onClick={retry}>Try again</button>}</div> : null;
}
