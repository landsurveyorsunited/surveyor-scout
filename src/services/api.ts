/** Same-origin JSON calls to the project backend (server.js). */
export class ApiError extends Error {
  status: number;
  details: any;
  constructor(message: string, status: number, details?:any) {
    super(message);
    this.status = status;
    this.details=details;
  }
}

export async function api<T = any>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: options.method || (options.body !== undefined ? 'POST' : 'GET'),
    headers: options.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data?.error || `Request failed (${res.status})`, res.status,data);
  return data as T;
}

/** Reads a File as a data URL so it can be sent to the backend's private file storage. */
export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(file);
  });
}

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
