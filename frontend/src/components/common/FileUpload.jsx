import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2, UploadCloud } from 'lucide-react';
import EventImage from './EventImage';
import { ACCEPTED_IMAGE_TYPES, MAX_IMAGE_SIZE, validateImageFile } from '../../utils/createEvent';

// Single-image upload with drag/drop, preview, replacement and removal.
// Type and size are checked here as well as on the server.
export default function FileUpload({
  name = 'image',
  label = 'Event image',
  value = null,
  onChange,
  onError,
  previewUrl = null,
  error,
  hint = 'JPG, PNG or WebP up to 5 MB.',
}) {
  const inputRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [localError, setLocalError] = useState('');
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!value) {
      setPreview(previewUrl || null);
      return undefined;
    }
    const objectUrl = URL.createObjectURL(value);
    setPreview(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [value, previewUrl]);

  const acceptFile = (file) => {
    if (!file) return;
    const issue = validateImageFile(file);
    setLocalError(issue);
    onError?.(issue);
    if (issue) return;
    onChange?.(file);
  };

  const onDrop = (event) => {
    event.preventDefault();
    setDragging(false);
    acceptFile(event.dataTransfer?.files?.[0]);
  };

  const message = localError || error;
  return (
    <div className={`ce-field ce-upload ${message ? 'ce-field-invalid' : ''}`}>
      <span className="ce-upload-label" id={`${name}-label`}>{label}</span>
      <div
        className={`ce-dropzone ${dragging ? 'is-dragging' : ''} ${preview ? 'has-preview' : ''}`}
        onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        {preview ? (
          <div className="ce-preview">
            <EventImage src={preview} alt="Selected event cover preview" fallbackLabel="Event cover" eager/>
            <div className="ce-preview-actions">
              <button type="button" className="ce-btn ce-btn-ghost ce-btn-sm" onClick={() => inputRef.current?.click()}>
                <ImagePlus size={15} /> Replace image
              </button>
              <button
                type="button"
                className="ce-btn ce-btn-danger ce-btn-sm"
                onClick={() => {
                  setLocalError('');
                  onError?.('');
                  onChange?.(null);
                }}
              >
                <Trash2 size={15} /> Remove
              </button>
            </div>
          </div>
        ) : (
          <div className="ce-dropzone-empty">
            <UploadCloud size={26} aria-hidden="true" />
            <p>Drag and drop your event image here</p>
            <button type="button" className="ce-btn ce-btn-outline ce-btn-sm" onClick={() => inputRef.current?.click()}>
              Choose an image
            </button>
            <small>{hint}</small>
          </div>
        )}
        <input
          ref={inputRef}
          className="sr-only"
          type="file"
          name={name}
          accept={[...ACCEPTED_IMAGE_TYPES, '.jpg', '.jpeg', '.png', '.webp'].join(',')}
          aria-labelledby={`${name}-label`}
          aria-invalid={message ? 'true' : undefined}
          onChange={(event) => {
            acceptFile(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>
      <div className="ce-field-meta">
        <small>Maximum {Math.round(MAX_IMAGE_SIZE / (1024 * 1024))} MB</small>
      </div>
      {message && <p className="ce-error" role="alert">{message}</p>}
    </div>
  );
}
