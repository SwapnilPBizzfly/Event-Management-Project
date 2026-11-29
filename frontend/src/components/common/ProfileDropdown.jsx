import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, LogOut, Settings } from 'lucide-react';
import { isOrganizer } from '../../utils/roles';
import { useAccountAvatar } from '../../hooks/useAccountAvatar';

export default function ProfileDropdown({ user, roleLabel, open, onOpenChange, onSignOut }) {
  const panel = useRef(null);
  const privateAvatarUrl = useAccountAvatar(user);
  const avatarUrl = privateAvatarUrl || user.avatarUrl || user.profileImage || user.imageUrl;
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => { if (panel.current && !panel.current.contains(event.target)) onOpenChange(false); };
    const onKey = (event) => { if (event.key === 'Escape') onOpenChange(false); };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [open, onOpenChange]);
  if (!user) return null;
  const organizer = isOrganizer(user.role);
  const accountPath = organizer ? '/organizer/account' : '/participant/account';
  return <div className="topbar-action-wrap profile-menu" ref={panel}>
    <button className="profile-menu-trigger" onClick={() => onOpenChange(!open)} aria-expanded={open}><span className="avatar">{avatarUrl ? <img src={avatarUrl} alt=""/> : user.name?.[0]?.toUpperCase()}</span><span className="profile-trigger-copy"><strong>{user.name}</strong><small>{roleLabel}</small></span><ChevronDown size={15}/></button>
    {open && <div className="profile-popover">
      <div className="profile-popover-user"><span className="avatar">{avatarUrl ? <img src={avatarUrl} alt=""/> : user.name?.[0]?.toUpperCase()}</span><div><strong>{user.name}</strong><small>{user.email}</small><span>{roleLabel}</span></div></div>
      <Link to={accountPath} onClick={() => onOpenChange(false)}><Settings size={16}/> Account & Settings</Link>
      <button onClick={onSignOut}><LogOut size={16}/> Log out</button>
    </div>}
  </div>;
}
