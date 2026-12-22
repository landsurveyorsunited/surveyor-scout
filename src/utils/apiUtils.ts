/**
 * Central API URL configuration.
 * Uses VITE_API_URL from environment or defaults to '/api' for proxying.
 */
const rawApiUrl = ((globalThis as any).__ENV__ || {}).VITE_API_URL || '/api';
// Security/Environment Guard: If API_URL is localhost:5000 or an absolute URL that doesn't match the current origin,
// it's likely a misconfiguration in this cloud environment where the backend is on the same host/port.
const getApiUrl = () => {
  // In AI Studio environment, we ALWAYS want to use the local /api proxy
  if (typeof window !== 'undefined' && (window.location.hostname.includes('ais-dev') || window.location.hostname.includes('run.app'))) {
    return '/api';
  }

  // Fallback to env var or default
  const rawApiUrl = ((globalThis as any).__ENV__ || {}).VITE_API_URL || '/api';
  
  if (rawApiUrl.includes('localhost:5000')) return '/api';
  
  return rawApiUrl;
};

export const API_URL = getApiUrl();

/** Verbose logging only in development builds (window.__ENV__.DEV). */
const debug = (...args: unknown[]) => { if (((globalThis as any).__ENV__ || {}).DEV) console.log(...args); };
debug(`[API] Using base URL: ${API_URL}`);

/**
 * Safe fetch wrapper to prevent unhandled promise rejections and handle non-OK responses.
 * @param url The URL to fetch
 * @param options Fetch options
 * @returns The JSON response or null if the request failed
 */
export async function safeFetch<T>(url: string, options?: RequestInit): Promise<T | null> {
  try {
    const response = await fetch(url, options);
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Fetch failed for ${url}: ${response.status} ${response.statusText}`, errorText);
      return null;
    }
    
    const data = await response.json();
    return data as T;
  } catch (error) {
    console.error(`Network error or parsing error for ${url}:`, error);
    return null;
  }
}

/**
 * Safe async wrapper to ensure any promise is caught.
 * @param promise The promise to wrap
 * @param errorMessage Optional error message to log
 * @returns The result of the promise or null if it failed
 */
export async function safeAsync<T>(promise: Promise<T>, errorMessage?: string): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    console.error(errorMessage || 'Async operation failed:', error);
    return null;
  }
}

/**
 * Resilient fetch wrapper with timeout, retry, and fallback.
 */
export async function fetchWithResilience(
  url: string, 
  options: RequestInit = {}, 
  fallbackUrl?: string, 
  timeout = 10000,
  retries = 3
): Promise<Response> {
  let lastError: any;
  
  const fetchOptions: RequestInit = {
    ...options,
    cache: 'no-store'
  };

  for (let i = 0; i < retries; i++) {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);
    
    try {
      debug(`[ResilientFetch] Attempt ${i + 1} to fetch: ${url}`);
      const response = await fetch(url, { ...fetchOptions, signal: controller.signal });
      clearTimeout(id);
      
      if (response.ok) {
        debug(`[ResilientFetch] Success fetching: ${url}`);
        return response;
      }
      
      const errorText = await response.text().catch(() => 'No error body');
      console.error(`[ResilientFetch] HTTP ${response.status} for ${url}:`, errorText);
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    } catch (error) {
      clearTimeout(id);
      lastError = error;
      
      if (i === retries - 1) {
        console.error(`[ResilientFetch] All ${retries} attempts failed for ${url}:`, error);
        break;
      }
      
      const delay = 1000 * (i + 1);
      console.warn(`[ResilientFetch] Attempt ${i + 1} failed for ${url}, retrying in ${delay}ms...`, error);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  if (fallbackUrl) {
    console.warn(`[ResilientFetch] All retries failed, trying fallback: ${fallbackUrl}`);
    return fetch(fallbackUrl, { cache: 'no-store' });
  }
  
  throw lastError || new Error('Fetch failed after retries');
}

/**
 * Reusable resilientFetch function as requested.
 */
export const resilientFetch = (url: string, options: RequestInit = {}) => 
  fetchWithResilience(url, options, undefined, 15000, 3);

/**
 * Safe wrapper for AI service calls to ensure they never throw unhandled rejections
 */
export async function safeAI<T>(promise: Promise<T>, fallback: T): Promise<T> {
  try {
    const result = await promise;
    return result !== null && result !== undefined ? result : fallback;
  } catch (error) {
    console.error("AI operation failed:", error);
    return fallback;
  }
}
