import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ImagePlus, RotateCcw, Trash2, UploadCloud, X } from 'lucide-react';
import { validateFiles, validateImageContent } from '../../utils/validation';

export const PHOTO_MAX_SIZE = 2 * 1024 * 1024;
export const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export function initialsOf(name) {
  return String(name || '?').trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
}

export function ProfileAvatar({ name, url, size = 'large', label = 'Profile photo' }) {
  return <span
    className={`profile-avatar profile-avatar-${size}`}
    role="img"
    aria-label={`${label} for ${name || 'your account'}`}
  >
    {url ? <img src={url} alt=""/> : initialsOf(name)}
  </span>;
}

function formatBytes(bytes) {
  if (!Number(bytes)) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ProfileAvatarUpload({
  name, url, onUpload, onRemove, uploading = false, progress = null, error = '',
  success = '', label = 'Profile picture',
  hint = 'PNG, JPEG or WebP · Maximum 2 MB. Preview your image before saving.',
}) {
  const generatedId = useId();
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [localError, setLocalError] = useState('');
  const [dragging, setDragging] = useState(false);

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
    if (success && !uploading) {
      setFile(null);
      setLocalError('');
    }
  }, [success, uploading]);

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
    if (!uploading) inputRef.current?.click();
  }

  const message = error || localError;
  const displayUrl = preview || url;

  return <div className="avatar-upload" aria-busy={uploading}>
    <div
      className={`avatar-upload-dropzone${dragging ? ' is-dragging' : ''}${message ? ' has-error' : ''}`}
      onDragOver={(event) => { event.preventDefault(); if (!uploading) setDragging(true); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!uploading) stageFile(event.dataTransfer.files);
      }}
    >
      <button
        type="button"
        className="avatar-upload-target"
        onClick={openPicker}
        disabled={uploading}
        aria-label={`${label} drop area`}
        aria-describedby={`${generatedId}-hint`}
      >
        <UploadCloud size={22} aria-hidden="true"/>
        <strong>{dragging ? 'Drop your image here' : 'Drag and drop your image here'}</strong>
        <span>or click to browse · PNG, JPEG or WebP · max 2 MB</span>
      </button>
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

    <div className="avatar-upload-body">
      <ProfileAvatar name={name} url={displayUrl} size="large"/>

      {file ? <div className="avatar-upload-file">
        <strong title={file.name}>{file.name}</strong>
        <small>{formatBytes(file.size)} · {file.type || 'Image'} · Ready to save</small>
        {uploading && <div className="avatar-upload-progress">
          <span
            role="progressbar"
            aria-label={`Uploading ${file.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress == null ? undefined : Math.round(progress)}
          >
            <i style={{ width: `${Math.max(3, Math.min(100, progress || 0))}%` }}/>
          </span>
          <small>{progress == null ? 'Uploading…' : `${Math.round(progress)}%`}</small>
        </div>}
        <div className="avatar-upload-actions">
          <button type="button" className="btn btn-dark btn-sm" onClick={() => onUpload(file)} disabled={uploading}>
            {uploading ? 'Saving…' : 'Save picture'} <Check size={14}/>
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={openPicker} disabled={uploading}>
            <RotateCcw size={14}/> Replace
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setFile(null); setLocalError(''); }} disabled={uploading}>
            <X size={14}/> Cancel
          </button>
        </div>
      </div> : <div className="avatar-upload-file">
        <strong>{url ? 'Current profile picture' : 'No profile picture yet'}</strong>
        <small>{url ? 'Replace or remove your uploaded picture at any time.' : 'Add a picture so other attendees can recognise you.'}</small>
        <div className="avatar-upload-actions">
          <button type="button" className="btn btn-outline btn-sm" onClick={openPicker} disabled={uploading}>
            <ImagePlus size={14}/> {url ? 'Replace picture' : 'Choose picture'}
          </button>
          {url && <button type="button" className="btn btn-ghost btn-sm is-danger" onClick={onRemove} disabled={uploading}>
            <Trash2 size={14}/> Remove picture
          </button>}
        </div>
      </div>}
    </div>

    <div className="avatar-upload-feedback" id={`${generatedId}-hint`}>
      {message ? <p className="field-error" role="alert">{message}</p>
        : success ? <p className="form-success" role="status">{success}</p>
          : <p className="form-hint">{hint}</p>}
    </div>
  </div>;
}
