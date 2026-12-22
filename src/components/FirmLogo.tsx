import React, { useEffect, useState } from 'react';

const PALETTE = ['#0ea5e9', '#22c55e', '#f59e0b', '#a855f7', '#ef4444', '#14b8a6', '#6366f1', '#ec4899', '#84cc16', '#f97316'];

const initialsOf = (name: string) =>
  name
    .replace(/\b(and|&|of|the|inc|llc|co|corp|company|ltd|pllc|pc|associates)\b\.?/gi, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0]!.toUpperCase())
    .join('') || name.slice(0, 2).toUpperCase();

const colorOf = (name: string) => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
};

/** A firm's logo, or a colored initials tile when it has none (or the image fails to load). */
export const FirmLogo: React.FC<{ name: string; logoUrl?: string | null; className?: string; alt?: string }> = ({ name, logoUrl, className = '', alt = '' }) => {
  const [failed, setFailed] = useState(false);
  // A new logo gets a fresh try; otherwise one broken image would hide every later logo shown here.
  useEffect(() => setFailed(false), [logoUrl]);
  if (logoUrl && !failed) {
    return <img src={logoUrl} alt={alt} aria-hidden={alt ? undefined : true} onError={() => setFailed(true)} className={`object-contain bg-brand-primary ${className}`} />;
  }
  const color = colorOf(name || '?');
  return (
    <div
      className={`flex items-center justify-center font-black tracking-tight select-none ${className}`}
      style={{ background: `${color}26`, color, boxShadow: `inset 0 0 0 1px ${color}55` }}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
    >
      <span style={{ fontSize: '0.95em' }}>{initialsOf(name || '?')}</span>
    </div>
  );
};

/**
 * Shrinks an uploaded logo to at most `max` px (keeping transparency) so it fits in the listing.
 * A full-size photo saved as-is is too large for the server, which rejects it, and the logo
 * then vanishes on the next refresh.
 */
export async function logoToDataUrl(file: File, max = 256): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file (PNG, JPG, WebP or GIF).');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('That image could not be read. Try a PNG or JPG.'));
      el.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const webp = canvas.toDataURL('image/webp', 0.9);
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
