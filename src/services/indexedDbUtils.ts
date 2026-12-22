// IndexedDB Utility for Offline Data Caching & Job Applications Sync
import { Company, JobWithCompanyInfo } from '../types.ts';

export interface OfflineApplication {
  id: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  applicantName: string;
  applicantEmail: string;
  resumeFileName: string;
  resumeFileType: string;
  resumeDataUrl?: string; // If file is converted to Base64/DataURL
  resumeBlob?: Blob; // Direct blob/file support
  coverLetter?: string;
  date: string;
  status: 'pending' | 'syncing' | 'synced' | 'failed';
  /** The exact request body to send to /api/jobs/:id/apply once back online. */
  payload?: any;
  error?: string;
}

const DB_NAME = 'SurveyorScoutOfflineDB';
const DB_VERSION = 3;
const APP_STORE = 'applicationsSyncQueue';
const COMPANY_STORE = 'cachedCompanies';
const JOB_STORE = 'cachedJobs';
const META_STORE = 'cacheMetadata';
/** Cached directory/job snapshots older than this are ignored. */
const CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export function openOfflineDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this environment'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      reject(request.error);
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(APP_STORE)) {
        db.createObjectStore(APP_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(COMPANY_STORE)) {
        db.createObjectStore(COMPANY_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(JOB_STORE)) {
        db.createObjectStore(JOB_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }
    };
  });
}

// Offline Applications
export async function saveOfflineApplication(app: OfflineApplication): Promise<void> {
  const db = await openOfflineDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(APP_STORE, 'readwrite');
    const store = transaction.objectStore(APP_STORE);
    const request = store.put(app);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function getOfflineApplications(): Promise<OfflineApplication[]> {
  const db = await openOfflineDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(APP_STORE, 'readonly');
    const store = transaction.objectStore(APP_STORE);
    const request = store.getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

export async function deleteOfflineApplication(id: string): Promise<void> {
  const db = await openOfflineDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(APP_STORE, 'readwrite');
    const store = transaction.objectStore(APP_STORE);
    const request = store.delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

// Offline Companies Cache
export async function cacheCompaniesInIndexedDB(companies: Company[]): Promise<void> {
  if (!companies || companies.length === 0) return;
  try {
    const db = await openOfflineDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([COMPANY_STORE, META_STORE], 'readwrite');
      const store = transaction.objectStore(COMPANY_STORE);
      const metaStore = transaction.objectStore(META_STORE);

      // Replace the whole snapshot so firms removed on the server don't come back from the cache.
      store.clear();
      companies.forEach((company) => {
        if (company && company.id) {
          store.put(company);
        }
      });

      metaStore.put({
        key: 'companies_last_cached',
        updatedAt: new Date().toISOString(),
        count: companies.length,
      });

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch (err) {
    console.warn('Failed to cache companies in IndexedDB:', err);
  }
}

export async function getCachedCompaniesFromIndexedDB(): Promise<Company[]> {
  const cachedAt = await getOfflineCacheTimestamp('companies_last_cached');
  if (cachedAt && Date.now() - Date.parse(cachedAt) > CACHE_MAX_AGE_MS) return [];
  try {
    const db = await openOfflineDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(COMPANY_STORE, 'readonly');
      const store = transaction.objectStore(COMPANY_STORE);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  } catch {
    return [];
  }
}

// Offline Jobs Cache
export async function cacheJobsInIndexedDB(jobs: JobWithCompanyInfo[]): Promise<void> {
  if (!jobs || jobs.length === 0) return;
  try {
    const db = await openOfflineDB();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([JOB_STORE, META_STORE], 'readwrite');
      const store = transaction.objectStore(JOB_STORE);
      const metaStore = transaction.objectStore(META_STORE);

      // Replace the whole snapshot so removed jobs don't come back from the cache.
      store.clear();
      jobs.forEach((job) => {
        if (job && job.id) {
          store.put(job);
        }
      });

      metaStore.put({
        key: 'jobs_last_cached',
        updatedAt: new Date().toISOString(),
        count: jobs.length,
      });

      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } catch (err) {
    console.warn('Failed to cache jobs in IndexedDB:', err);
  }
}

export async function getCachedJobsFromIndexedDB(): Promise<JobWithCompanyInfo[]> {
  const cachedAt = await getOfflineCacheTimestamp('jobs_last_cached');
  if (cachedAt && Date.now() - Date.parse(cachedAt) > CACHE_MAX_AGE_MS) return [];
  try {
    const db = await openOfflineDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(JOB_STORE, 'readonly');
      const store = transaction.objectStore(JOB_STORE);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  } catch {
    return [];
  }
}

export async function getOfflineCacheTimestamp(key: 'companies_last_cached' | 'jobs_last_cached'): Promise<string | null> {
  try {
    const db = await openOfflineDB();
    return new Promise((resolve) => {
      const transaction = db.transaction(META_STORE, 'readonly');
      const store = transaction.objectStore(META_STORE);
      const request = store.get(key);
      request.onsuccess = () => resolve(request.result?.updatedAt || null);
      request.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}
