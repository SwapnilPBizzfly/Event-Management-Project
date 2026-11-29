import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, LogOut, Settings, UserRound } from 'lucide-react';

export default function ProfileDropdown({ user, roleLabel, open, onOpenChange, onSignOut }) {
  const panel = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => { if (panel.current && !panel.current.contains(event.target)) onOpenChange(false); };
    const onKey = (event) => { if (event.key === 'Escape') onOpenChange(false); };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [open, onOpenChange]);
  if (!user) return null;
  const superAdmin = user.role === 'SUPER_ADMIN';
  const organizer = user.role === 'ADMIN';
  const profilePath = superAdmin ? '/admin/profile' : organizer ? '/organizer/profile' : '/participant/profile';
  const settingsPath = superAdmin ? '/admin/settings' : organizer ? '/organizer/settings' : '/participant/settings';
  return <div className="topbar-action-wrap profile-menu" ref={panel}>
    <button className="profile-menu-trigger" onClick={() => onOpenChange(!open)} aria-expanded={open}><span className="avatar">{(user.avatarUrl || user.profileImage || user.imageUrl) ? <img src={user.avatarUrl || user.profileImage || user.imageUrl} alt=""/> : user.name?.[0]?.toUpperCase()}</span><span className="profile-trigger-copy"><strong>{user.name}</strong><small>{roleLabel}</small></span><ChevronDown size={15}/></button>
    {open && <div className="profile-popover">
      <div className="profile-popover-user"><span className="avatar">{user.name?.[0]?.toUpperCase()}</span><div><strong>{user.name}</strong><small>{user.email}</small><span>{roleLabel}</span></div></div>
      <Link to={profilePath} onClick={() => onOpenChange(false)}><UserRound size={16}/> My profile</Link>
      <Link to={settingsPath} onClick={() => onOpenChange(false)}><Settings size={16}/> Settings</Link>
      <button onClick={onSignOut}><LogOut size={16}/> Log out</button>
    </div>}
  </div>;
}
