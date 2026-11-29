import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export default function BottomCta({ authenticated, browsePath }) {
  const target = authenticated ? browsePath : '/register';
  const label = authenticated ? 'Browse events' : 'Join the gathering';

  return <section className="bottom-cta" aria-labelledby="bottom-cta-title">
    <span className="eyebrow">YOUR PEOPLE ARE OUT THERE</span>
    <h2 id="bottom-cta-title">Make it a date.</h2>
    <Link className="btn btn-dark" to={target}>{label} <ArrowRight size={16}/></Link>
    <span className="cta-star" aria-hidden="true">✳</span>
  </section>;
}
