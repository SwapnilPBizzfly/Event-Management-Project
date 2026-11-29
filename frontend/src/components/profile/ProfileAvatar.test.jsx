// @vitest-environment jsdom
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PHOTO_MAX_SIZE, ProfileAvatarUpload } from './ProfileAvatar';

const pngBytes = Uint8Array.from(
  Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64'),
);

function validFile() {
  return new File([pngBytes], 'avatar.png', { type: 'image/png' });
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});

describe('ProfileAvatarUpload', () => {
  it('previews a selected image and uploads it only when saving', async () => {
    const onUpload = vi.fn();
    const onRemove = vi.fn();
    const { container } = render(
      <ProfileAvatarUpload name="Pat Participant" url="" onUpload={onUpload} onRemove={onRemove}/>,
    );
    const file = validFile();
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file] } });

    expect(await screen.findByText('avatar.png')).toBeTruthy();
    expect(screen.getByText(/ready to save/i)).toBeTruthy();
    expect(onUpload).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /save picture/i }));
    expect(onUpload).toHaveBeenCalledWith(file);
  });

  it('rejects invalid types and oversized files before staging them', async () => {
    const onUpload = vi.fn();
    const { container } = render(
      <ProfileAvatarUpload name="Pat" url="" onUpload={onUpload} onRemove={vi.fn()}/>,
    );
    const input = container.querySelector('input[type="file"]');
    fireEvent.change(input, { target: { files: [new File([pngBytes], 'notes.txt', { type: 'text/plain' })] } });
    expect((await screen.findByRole('alert')).textContent).toMatch(/not an allowed file type/);

    fireEvent.change(input, { target: { files: [new File([new Uint8Array(PHOTO_MAX_SIZE + 1)], 'huge.png', { type: 'image/png' })] } });
    expect((await screen.findByRole('alert')).textContent).toMatch(/larger than 2 MB/);
    expect(onUpload).not.toHaveBeenCalled();
  });

  it('offers removal for an already saved picture', () => {
    const onRemove = vi.fn();
    render(<ProfileAvatarUpload name="Pat" url="blob:saved" onUpload={vi.fn()} onRemove={onRemove}/>);
    fireEvent.click(screen.getByRole('button', { name: /remove picture/i }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});
