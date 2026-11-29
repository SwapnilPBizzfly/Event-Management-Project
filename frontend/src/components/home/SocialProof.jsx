import React from 'react';

const PEOPLE = ['AM', 'JS', 'RK', 'TL'];

export default function SocialProof() {
  return <div className="gather-social-proof">
    <div className="gather-avatar-stack" aria-hidden="true">
      {PEOPLE.map((initials) => <span key={initials}>{initials}</span>)}
      <span className="gather-avatar-more">+</span>
    </div>
    <p><strong>Good things happen</strong><br />when we get together.</p>
  </div>;
}
