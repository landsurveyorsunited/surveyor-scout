import { api } from '../../services/api.ts';

export const exchangeLink = (page = 'home', params: Record<string, string> = {}) =>
  '/marketplace?' + new URLSearchParams({ exchange: page, ...params });

export const exchangeRead = (view: string, params: Record<string, string> = {}) =>
  api('/api/zenith?' + new URLSearchParams({ view, ...params }));

export const exchangeWrite = (body: Record<string, any>) =>
  api('/api/zenith', { body: { command: crypto.randomUUID(), ...body } });

export const exchangeFile = (file: string) => '/api/zenith?' + new URLSearchParams({ view: 'file', file });
export const parseList = (value: string) => value.split(/[\n,]/).map(v => v.trim()).filter(Boolean);
export const dollars = (cents: number | null | undefined) =>
  cents == null ? 'Unknown' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);

export const labelStatus = (s: string) => ({
  eligible: 'Eligible candidate', needs_review: 'Needs compatibility review', ineligible: 'Ineligible',
  proposed: 'Awaiting acceptance', reserved: 'Reserved', ready: 'Ready for handoff', picked_up: 'Picked up',
  shipped: 'Shipped', disputed: 'Discrepancy under review', cancellation: 'Cancellation requested',
  completed: 'Receipt confirmed', expired: 'Expired', cancelled: 'Cancelled', declined: 'Declined',
  verified: 'Verified', pending: 'Awaiting review', rejected: 'Changes requested',
  approved: 'Approved', paused: 'Paused', draft: 'Draft', withdrawn: 'Withdrawn',
}[s] || s);

export const costInputs = (data: Record<string, number | null> = {}) =>
  Object.fromEntries(Object.entries(data).map(([key, value]) => [key, value == null ? '' : value / 100]));

export async function prepareAttachment(file: File, photo: boolean) {
  let blob: Blob = file;
  if (photo) {
    const image = await createImageBitmap(file);
    const size = Math.min(1, 1440 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * size));
    canvas.height = Math.max(1, Math.round(image.height * size));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('This browser could not prepare the photo.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      result => result ? resolve(result) : reject(new Error('This browser could not encode the photo.')), 'image/jpeg', 0.82,
    ));
  }
  if (blob.size > 1900000) throw new Error('Choose a file under 1.9 MB.');
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(blob);
  });
  return { mime: blob.type, label: file.name, data };
}
