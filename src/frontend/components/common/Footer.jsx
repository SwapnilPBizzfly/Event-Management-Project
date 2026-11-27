import { Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer>
      <Link className="brand" to="/">
        <span className="brand-mark"><Ticket size={17} /></span> gather<span className="brand-dot">.</span>
      </Link>
      <span>For the love of getting together.</span>
      <span>© {new Date().getFullYear()} Gather events</span>
    </footer>
  );
}
