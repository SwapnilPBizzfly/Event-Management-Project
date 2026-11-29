import React from 'react';
import { Compass, HeartHandshake, TicketCheck } from 'lucide-react';

const benefits = [
  {
    icon: Compass,
    title: 'Find your people',
    body: 'Explore real events hosted by organizers in your community.',
  },
  {
    icon: TicketCheck,
    title: 'Save your spot',
    body: 'Register securely and keep all your event details in one place.',
  },
  {
    icon: HeartHandshake,
    title: 'Show up together',
    body: 'Get timely updates and make the most of the plans you choose.',
  },
];

export default function WhyGather() {
  return <section className="home-why-section" aria-labelledby="why-gather-title">
    <div className="home-section-inner">
      <div className="eyebrow">WHY EVENTORA</div>
      <h2 id="why-gather-title">Make room for the <em>moments.</em></h2>
      <div className="home-benefit-grid">
        {benefits.map(({ icon: Icon, title, body }) => (
          <article key={title}>
            <span><Icon size={20}/></span>
            <h3>{title}</h3>
            <p>{body}</p>
          </article>
        ))}
      </div>
    </div>
  </section>;
}
