import { ArrowRight, CalendarDays, ClipboardList, LogOut, Plus, Users } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

export default function Sidebar() {
  const { logout } = useAuth();
  return (
    <aside className="organizer-sidebar" aria-label="Organizer navigation">
      <div className="sidebar-label">WORKSPACE</div>
      <NavLink end to="/organizer/dashboard"><ClipboardList size={17} />Dashboard</NavLink>
      <NavLink to="/organizer/events"><CalendarDays size={17} />Manage events</NavLink>
      <NavLink to="/organizer/events/create"><Plus size={17} />Create event</NavLink>
      <NavLink to="/organizer/attendees"><Users size={17} />Attendee management</NavLink>
      <div className="sidebar-bottom">
        <NavLink to="/events"><ArrowRight size={16} />Browse public events</NavLink>
        <button type="button" onClick={logout}><LogOut size={16} />Log out</button>
      </div>
    </aside>
  );
}
