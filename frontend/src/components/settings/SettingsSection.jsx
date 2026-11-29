import React, { useState } from 'react';
import { RotateCcw, Save } from 'lucide-react';
import { ConfirmationModal } from '../common/ui';

export function SettingsSection({
  title, description, icon: Icon, children,
  onSave, onCancel, busy = false, dirty = false, footerNote,
}) {
  const canSave = typeof onSave === 'function';
  const [discardOpen, setDiscardOpen] = useState(false);

  function requestCancel() {
    if (dirty) setDiscardOpen(true);
    else onCancel?.();
  }

  function discard() {
    setDiscardOpen(false);
    onCancel?.();
  }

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
        <button type="button" className="btn btn-outline btn-sm" onClick={requestCancel} disabled={busy}><RotateCcw size={14}/> Cancel</button>
        <button type="button" className="btn btn-dark btn-sm" onClick={onSave} disabled={busy || !dirty}><Save size={14}/> {busy ? 'Saving…' : 'Save Changes'}</button>
      </div>}
    </div>}
    <ConfirmationModal
      open={discardOpen}
      title="Discard unsaved changes?"
      description="Your edits in this section have not been saved yet."
      confirmLabel="Discard changes"
      cancelLabel="Keep editing"
      danger
      onConfirm={discard}
      onCancel={() => setDiscardOpen(false)}
    />
  </section>;
}
