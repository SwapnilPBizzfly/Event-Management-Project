import React from 'react';

const steps = [
  {
    number: '01',
    title: 'Find your thing',
    body: 'Browse real upcoming events and find the people, ideas, and places that feel right.',
  },
  {
    number: '02',
    title: 'Save your spot',
    body: 'Register in a moment. Your place is held by the event organizer.',
  },
  {
    number: '03',
    title: 'Show up',
    body: 'Check your plans any time in your dashboard and enjoy being there.',
  },
];

export default function HowItWorks() {
  return <section className="how-section" aria-labelledby="how-it-works-title">
    <div className="eyebrow dark-eyebrow">HOW IT WORKS</div>
    <h2 id="how-it-works-title">Three steps to a <em>good day.</em></h2>
    <div className="how-grid">
      {steps.map((step) => (
        <article key={step.number}>
          <span>{step.number}</span>
          <h3>{step.title}</h3>
          <p>{step.body}</p>
        </article>
      ))}
    </div>
  </section>;
}
