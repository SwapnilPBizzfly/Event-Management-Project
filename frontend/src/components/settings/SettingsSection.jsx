import React from 'react';
import { RotateCcw, Save } from 'lucide-react';

export function SettingsSection({
  title, description, icon: Icon, children,
  onSave, onCancel, busy = false, dirty = false, footerNote,
}) {
  const canSave = typeof onSave === 'function';
  return <section className="dashboard-panel settings-card">
    <div className="settings-card-head">
      <div className="settings-card-title">
        {Icon && <span className="settings-card-icon"><Icon size={18} aria-hidden="true"/></span>}
        <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
      </div>
      {dirty && <span className="settings-dirty-indicator">Unsaved changes</span>}
    </div>
    <div className="settings-card-body">{children}</div>
    {(canSave || footerNote) && <div className="settings-card-footer">
      {footerNote && <span className="settings-footer-note">{footerNote}</span>}
      {canSave && <div className="settings-actions">
        <button type="button" className="btn btn-outline btn-sm" onClick={onCancel} disabled={busy}><RotateCcw size={14}/> Cancel</button>
        <button type="button" className="btn btn-dark btn-sm" onClick={onSave} disabled={busy || !dirty}><Save size={14}/> {busy ? 'Saving…' : 'Save Changes'}</button>
      </div>}
    </div>}
  </section>;
}
