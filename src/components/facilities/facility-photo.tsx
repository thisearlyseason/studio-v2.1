'use client';

import { useEffect, useState } from 'react';

export async function prepareFacilityPhoto(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error('Choose a JPEG, PNG or WebP photo under 12 MB.');
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This device could not prepare the photo.');
    for (const longestSide of [960, 720, 480, 320]) {
      const scale = Math.min(1, longestSide / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const photo = canvas.toDataURL('image/jpeg', 0.72);
      if (photo.startsWith('data:image/jpeg;base64,') && photo.length <= 128000) return photo;
    }
    throw new Error('Choose a smaller facility photo.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function FacilityPhotoInput({ file, onChange, disabled, currentPhoto }: {
  file: File | null; onChange: (file: File | null) => void; disabled: boolean; currentPhoto?: string;
}) {
  const [preview, setPreview] = useState('');
  useEffect(() => {
    const url = file ? URL.createObjectURL(file) : '';
    setPreview(url);
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [file]);
  return <div className="space-y-2">
    <span className="text-[10px] font-black uppercase tracking-widest">Facility photo</span>
    <label className="flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border border-dashed bg-muted/20 p-3 focus-within:ring-2 focus-within:ring-primary">
      <input type="file" aria-label="Choose facility photo" accept="image/jpeg,image/png,image/webp" disabled={disabled}
        className="sr-only" onChange={event => onChange(event.target.files?.[0] ?? null)} />
      {(preview || currentPhoto) && <img src={preview || currentPhoto} alt="" className="h-12 w-16 shrink-0 rounded-lg object-cover" />}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-primary">{preview || currentPhoto ? 'Change photo' : 'Choose photo'}</span>
        <span className="block truncate text-xs text-muted-foreground">{file?.name || 'JPEG, PNG or WebP · Up to 12 MB'}</span>
      </span>
    </label>
  </div>;
}

export function FacilityMapLink({ address, showAddress = false }: { address: string; showAddress?: boolean }) {
  if (!address?.trim()) return null;
  return <a href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address.trim())}
    target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-primary underline underline-offset-4">
    {showAddress ? address.trim() : 'View address in Google Maps'}
  </a>;
}
