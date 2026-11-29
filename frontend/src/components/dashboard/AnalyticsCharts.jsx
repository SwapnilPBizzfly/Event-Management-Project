import React, { useId } from 'react';
import { BarChart3, PieChart } from 'lucide-react';
import { EmptyState } from '../common/ui';

const STATUS_LABELS = {
  UPCOMING: 'Upcoming', RUNNING: 'Running', ENDED: 'Ended', CANCELLED: 'Cancelled',
};
// Chart colours resolve from the active theme's design tokens.
const STATUS_COLORS = {
  UPCOMING: 'var(--chart-series-1)',
  RUNNING: 'var(--chart-series-3)',
  ENDED: 'var(--chart-series-2)',
  CANCELLED: 'var(--chart-series-4)',
};

// Dependency-free, accessible charts. Every value comes from the dashboard
// API; the aria label and visually hidden table make them screen-reader safe.
export function BarChart({ title, data, valueLabel = 'records' }) {
  const headingId = useId();
  const max = Math.max(1, ...data.map((item) => item.count));
  const barWidth = Math.min(34, 320 / data.length * 0.55);
  const step = 320 / data.length;
  return <article className="chart-card">
    <div className="chart-heading"><div><span className="eyebrow dark-eyebrow">LAST SIX MONTHS</span><h3>{title}</h3></div><div className="chart-heading-meta"><span className="chart-metric-chip">{valueLabel}</span><BarChart3 size={18} aria-hidden="true"/></div></div>
    {data.length === 0 && <p className="chart-empty">No registrations in this period.</p>}
    <svg className="chart-svg" viewBox="0 0 320 150" role="img" aria-labelledby={headingId} preserveAspectRatio="xMidYMid meet" hidden={data.length === 0}>
      <title id={headingId}>{`${title}: ${data.map((item) => `${item.label} ${item.count} ${valueLabel}`).join(', ')}`}</title>
      {[30, 65, 100].map((y) => <line key={y} x1="0" x2="320" y1={y} y2={y} className="chart-grid-line"/>)}
      {data.map((item, index) => {
        const height = Math.max(item.count ? 3 : 0, Math.round(item.count / max * 100));
        const x = index * step + (step - barWidth) / 2;
        return <rect key={item.key || item.label} x={x} y={115 - height} width={barWidth} height={height} rx="4" className="chart-bar"><title>{`${item.label}: ${item.count} ${valueLabel}`}</title></rect>;
      })}
      {data.map((item, index) => <text key={`${item.key || item.label}-label`} x={index * step + step / 2} y="137" textAnchor="middle" className="chart-axis-label">{item.label}</text>)}
    </svg>
    <table className="sr-only"><caption>{title}</caption><thead><tr><th scope="col">Month</th><th scope="col">{valueLabel}</th></tr></thead><tbody>{data.map((item) => <tr key={item.key || item.label}><th scope="row">{item.label}</th><td>{item.count}</td></tr>)}</tbody></table>
  </article>;
}

export function DonutChart({ title, segments, valueLabel = 'events' }) {
  const headingId = useId();
  const visible = segments.filter((segment) => segment.value > 0);
  const total = visible.reduce((sum, segment) => sum + segment.value, 0);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return <article className="chart-card">
    <div className="chart-heading"><div><span className="eyebrow dark-eyebrow">CURRENT MIX</span><h3>{title}</h3></div><div className="chart-heading-meta"><span className="chart-metric-chip">{valueLabel}</span><PieChart size={18} aria-hidden="true"/></div></div>
    <div className="donut-layout">
      <svg className="donut-svg" viewBox="0 0 120 120" role="img" aria-labelledby={headingId}>
        <title id={headingId}>{`${title}: ${visible.map((segment) => `${segment.label} ${segment.value}`).join(', ') || `No ${valueLabel} yet`}`}</title>
        <circle cx="60" cy="60" r={radius} className="donut-track" fill="none" strokeWidth="16"/>
        {visible.map((segment) => {
          const length = segment.value / total * circumference;
          const dashOffset = -offset;
          offset += length;
          return <circle key={segment.label} cx="60" cy="60" r={radius} fill="none" stroke={segment.color} strokeWidth="16" strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={dashOffset} transform="rotate(-90 60 60)"><title>{`${segment.label}: ${segment.value} ${valueLabel}`}</title></circle>;
        })}
        <text x="60" y="57" textAnchor="middle" className="donut-total">{total}</text>
        <text x="60" y="72" textAnchor="middle" className="donut-caption">{valueLabel}</text>
      </svg>
      <ul className="donut-legend">{visible.length
        ? visible.map((segment) => <li key={segment.label}><span className="donut-dot" style={{ background: segment.color }} aria-hidden="true"/><span>{segment.label}</span><strong>{segment.value}</strong></li>)
        : <li className="chart-empty">No {valueLabel} yet</li>}</ul>
    </div>
  </article>;
}

export function AnalyticsPanels({ analytics }) {
  if (!analytics) return null;
  const { monthlyRegistrations = [], statusBreakdown = {}, topEvents = [] } = analytics;
  if (!monthlyRegistrations.length && !topEvents.length && !Object.values(statusBreakdown).some((value) => Number(value) > 0)) {
    return <EmptyState title="No analytics yet." body="Create an event and collect registrations to see live trends here."/>;
  }
  const segments = Object.entries(STATUS_LABELS).map(([status, label]) => ({
    label, value: Number(statusBreakdown[status]) || 0, color: STATUS_COLORS[status],
  }));
  return <section className="analytics-grid" aria-label="Event analytics">
    <BarChart title="Registrations over time" data={monthlyRegistrations} valueLabel="registrations"/>
    <DonutChart title="Events by status" segments={segments}/>
    {topEvents.length > 0 && <article className="chart-card chart-card-wide">
      <div className="chart-heading"><div><span className="eyebrow dark-eyebrow">TOP EVENTS</span><h3>Where interest is highest</h3></div></div>
      <ul className="chart-top-events">{topEvents.map((event) => {
        const percent = event.capacity ? Math.min(100, Math.round(event.registered / event.capacity * 100)) : 0;
        return <li key={event.id}><div><strong>{event.title}</strong><span>{event.registered} of {event.capacity} seats</span></div><div className="chart-progress"><span style={{ width: `${percent}%` }}/></div><small>{percent}% full</small></li>;
      })}</ul>
    </article>}
  </section>;
}
