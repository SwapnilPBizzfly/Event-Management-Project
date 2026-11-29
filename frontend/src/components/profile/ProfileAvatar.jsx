import React from 'react';
import { FileUpload } from '../common/FormControls';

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

export function ProfileAvatarUpload({
  name, url, onUpload, onRemove, uploading = false, progress = null, error = '',
  label = 'Profile photo', hint = 'PNG, JPEG or WebP up to 2 MB. Images are checked on the server before saving.',
}) {
  const [file, setFile] = React.useState(null);

  function handleFiles(files) {
    const next = files[0] || null;
    setFile(next);
    if (next) onUpload(next);
    else if (url) onRemove();
  }

  return <div className="profile-photo-row">
    <ProfileAvatar name={name} url={url}/>
    <FileUpload
      label={label}
      files={file ? [file] : []}
      onChange={handleFiles}
      onError={() => {}}
      accept={PHOTO_TYPES}
      maxSize={PHOTO_MAX_SIZE}
      maxFiles={1}
      uploading={uploading}
      progress={progress}
      verifyContent
      error={error}
      hint={hint}
    />
  </div>;
}
