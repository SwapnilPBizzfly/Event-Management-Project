import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import SocialProof from './SocialProof';
import HeroIllustration from './HeroIllustration';

export default function HeroSection() {
  return <section className="gather-hero" aria-labelledby="gather-hero-title">
    <div className="gather-hero-decoration" aria-hidden="true"><span /><span /><span /></div>
    <div className="gather-hero-inner">
      <div className="gather-hero-copy">
        <p className="gather-eyebrow"><span className="gather-eyebrow-dot" /> GOOD PEOPLE. GREAT PLANS.</p>
        <h1 id="gather-hero-title">Discover Events.<br /><em>Connect.</em> Experience.</h1>
        <p className="gather-hero-description">Find the moments, the ideas, the people worth showing up for. Your next favorite event starts here.</p>
        <div className="gather-hero-actions">
          <Link className="gather-button gather-button-primary" to="/events">Explore events <ArrowRight size={18} /></Link>
          <Link className="gather-button gather-button-secondary" to="/register">Create your free account <ArrowRight size={17} /></Link>
        </div>
        <SocialProof />
      </div>
      <HeroIllustration />
    </div>
  </section>;
}
