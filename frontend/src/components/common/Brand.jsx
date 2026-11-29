import React from 'react';
import { Link } from 'react-router-dom';
import { Ticket } from 'lucide-react';

const variants = {
  navbar: { link: 'brand', mark: 'brand-mark', dot: 'brand-dot', iconSize: 19, iconStroke: 2 },
  public: { link: 'public-brand', mark: 'public-brand-mark', dot: 'public-brand-dot', iconSize: 20, iconStroke: 2.2 },
  footer: { link: 'brand', mark: 'brand-mark', dot: 'brand-dot', iconSize: 17, iconStroke: 2 },
};

export default function Brand({ variant = 'navbar', to = '/', label = 'Eventora home' }) {
  const { link, mark, dot, iconSize, iconStroke } = variants[variant] || variants.navbar;
  return <Link className={link} to={to} aria-label={label}>
    <span className={mark}><Ticket size={iconSize} strokeWidth={iconStroke}/></span>
    <span>Eventora<span className={dot}>.</span></span>
  </Link>;
}
