import React, { useEffect, useId, useRef, useState } from 'react';
import { Camera, LoaderCircle, Trash2, UploadCloud, X } from 'lucide-react';
import { ProfileAvatar, PHOTO_MAX_SIZE, PHOTO_TYPES } from './ProfileAvatar';
import { validateFiles, validateImageContent } from '../../utils/validation';

function formatBytes(bytes) {
  if (!Number(bytes)) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Clickable profile avatar shared by participant and organizer headers.
 * The file is only uploaded after the staged preview is confirmed with
 * "Save picture". Upload, validation and storage stay in the caller so both
 * roles use the same profile photo API and authenticated account.
 */
export function ProfileAvatarControl({
  name,
  url = '',
  size = 'large',
  label = 'Profile photo',
  onPhotoUpload,
  onPhotoRemove,
  photoUploading = false,
  photoProgress = null,
  photoError = '',
  photoSuccess = '',
}) {
  const canEditPhoto = typeof onPhotoUpload === 'function';
  const messageId = useId();
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!file || typeof URL === 'undefined' || !URL.createObjectURL) {
      setPreview('');
      return undefined;
    }
    const next = URL.createObjectURL(file);
    setPreview(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  useEffect(() => {
    if (photoSuccess && !photoUploading) {
      setFile(null);
      setLocalError('');
    }
  }, [photoSuccess, photoUploading]);

  async function stageFile(selectedFiles) {
    const selected = Array.from(selectedFiles || []);
    if (!selected.length) return;
    let message = validateFiles(selected, { accept: PHOTO_TYPES, maxSize: PHOTO_MAX_SIZE, maxFiles: 1 });
    if (!message) message = await validateImageContent(selected[0], PHOTO_TYPES);
    if (message) {
      setLocalError(message);
      return;
    }
    setLocalError('');
    setFile(selected[0]);
  }

  function openPicker() {
    if (!photoUploading) inputRef.current?.click();
  }

  const displayUrl = preview || url;
  const message = photoError || localError;
  const busyLabel = photoProgress == null ? 'Uploading photo…' : `Uploading photo ${Math.round(photoProgress)}%`;

  return <div className="profile-header-avatar-block">
    <div className="profile-header-avatar-wrap">
      {canEditPhoto ? <button
        type="button"
        className="profile-header-avatar-button"
        onClick={openPicker}
        disabled={photoUploading}
        aria-label={displayUrl ? `Change profile picture for ${name || 'your account'}` : `Upload profile picture for ${name || 'your account'}`}
        aria-describedby={`${messageId}-hint`}
      >
        <ProfileAvatar name={name} url={displayUrl} size={size} label={label}/>
        <span className="profile-header-avatar-overlay" aria-hidden="true">
          {photoUploading ? <LoaderCircle size={18} className="spin"/> : <Camera size={18}/>}
        </span>
      </button> : <ProfileAvatar name={name} url={displayUrl} size={size} label={label}/>}
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        accept={PHOTO_TYPES.join(',')}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          stageFile(event.target.files);
          event.target.value = '';
        }}
      />
    </div>

    {canEditPhoto && <div className="profile-header-photo-controls">
      {file ? <div className="profile-header-photo-file">
        <strong title={file.name}>{file.name}</strong>
        <small>{formatBytes(file.size)} · Ready to save</small>
        {photoUploading && <div className="avatar-upload-progress">
          <span role="progressbar" aria-label={busyLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={photoProgress == null ? undefined : Math.round(photoProgress)}>
            <i style={{ width: `${Math.max(6, Math.min(100, photoProgress || 0))}%` }}/>
          </span>
          <small>{photoProgress == null ? 'Uploading…' : `${Math.round(photoProgress)}%`}</small>
        </div>}
        <div className="profile-header-photo-actions">
          <button type="button" className="btn btn-dark btn-sm" onClick={() => onPhotoUpload(file)} disabled={photoUploading}>
            {photoUploading ? 'Saving…' : 'Save picture'} <UploadCloud size={14}/>
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={openPicker} disabled={photoUploading}>Replace</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setFile(null); setLocalError(''); }} disabled={photoUploading}><X size={14}/> Cancel</button>
        </div>
      </div> : <div className="profile-header-photo-actions">
        <button type="button" className="btn btn-outline btn-sm" onClick={openPicker} disabled={photoUploading}>
          <Camera size={14}/> {url ? 'Change picture' : 'Upload picture'}
        </button>
        {url && typeof onPhotoRemove === 'function' && <button type="button" className="btn btn-ghost btn-sm is-danger" onClick={onPhotoRemove} disabled={photoUploading}>
          <Trash2 size={14}/> Remove
        </button>}
      </div>}
      <div id={`${messageId}-hint`} className="profile-header-photo-feedback" aria-live="polite">
        {message ? <p className="field-error" role="alert">{message}</p>
          : photoSuccess ? <p className="form-success" role="status">{photoSuccess}</p>
            : <p className="form-hint">Click the avatar to upload, replace, or remove your profile picture.</p>}
      </div>
    </div>}
  </div>;
}
