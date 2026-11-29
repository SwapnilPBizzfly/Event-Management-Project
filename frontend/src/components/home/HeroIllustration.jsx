import React from 'react';
import { ArrowUpRight, MapPin, TicketCheck } from 'lucide-react';
import FloatingBadge from './FloatingBadge';

export default function HeroIllustration() {
  return <div className="gather-illustration" role="img" aria-label="A floating Eventora event invitation with rings, badges, and location labels">
    <span className="gather-ring gather-ring-one" />
    <span className="gather-ring gather-ring-two" />
    <span className="gather-ring gather-ring-three" />
    <span className="gather-orbit-dot" />

    <FloatingBadge className="gather-badge-position" />

    <article className="gather-invite-card">
      <div className="gather-invite-top">
        <span>EVENTORA / EVENTS</span>
        <span>OPEN INVITE</span>
      </div>
      <div className="gather-invite-symbol"><TicketCheck size={58} strokeWidth={1.6} /></div>
      <h2>The good<br />kind of busy.</h2>
      <div className="gather-invite-bottom">
        <span>PEOPLE. IDEAS. JOY</span>
        <strong>EVENTORA</strong>
      </div>
    </article>

    <span className="gather-float-label gather-location-label"><MapPin size={15} /> Find your people</span>
    <span className="gather-float-label gather-energy-label">Good energy only <ArrowUpRight size={14} /></span>
    <p className="gather-illustration-caption">A little more living,<br />a little less scrolling.</p>
  </div>;
}
