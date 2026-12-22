import DOMPurify from 'dompurify';

/**
 * Universal Input Sanitization & Validation Utility for Surveyor Scout Directory
 */
export const validators = {
  /**
   * Sanitizes string input using DOMPurify and strips harmful characters/scripts.
   */
  sanitizeText: (input: string | undefined | null): string => {
    if (!input || typeof input !== 'string') return '';
    const clean = DOMPurify.sanitize(input.trim(), { ALLOWED_TAGS: [], ALLOWED_ATTR: [] });
    // Remove potential SQL and script injection sequences
    return clean.replace(/<[^>]*>?/gm, '').replace(/['";\\]/g, char => `\\${char}`);
  },

  /**
   * Safe search query cleaner that allows alphanumeric, spaces, commas, hyphens and dots
   */
  sanitizeSearchQuery: (query: string | undefined | null): string => {
    if (!query || typeof query !== 'string') return '';
    const clean = DOMPurify.sanitize(query.trim(), { ALLOWED_TAGS: [], ALLOWED_ATTR: [] });
    return clean.replace(/[^\w\s\-,.#&/]/gi, '');
  },

  /**
   * Validates US ZIP code (5 digits or 5+4)
   */
  isValidZipCode: (zip: string): boolean => {
    return /(^\d{5}$)|(^\d{5}-\d{4}$)/.test(zip.trim());
  },

  /**
   * Validates email addresses
   */
  isValidEmail: (email: string): boolean => {
    return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email.trim());
  },

  /**
   * Validates US phone numbers (10 digits)
   */
  isValidPhone: (phone: string): boolean => {
    return /^(\+?1\s*[-.]?)?\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})$/.test(phone.trim());
  },

  /**
   * Validates GPS Latitude (-90 to +90) and Longitude (-180 to +180)
   */
  isValidCoordinates: (lat: number, lng: number): boolean => {
    return (
      typeof lat === 'number' &&
      typeof lng === 'number' &&
      !isNaN(lat) &&
      !isNaN(lng) &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180
    );
  },

  /**
   * Validates state abbreviations or full names
   */
  isValidState: (state: string): boolean => {
    if (!state) return false;
    return /^[a-zA-Z\s]{2,20}$/.test(state.trim());
  },

  /**
   * Sanitizes a file name against directory traversal and dangerous characters
   */
  sanitizeFileName: (fileName: string): string => {
    if (!fileName) return 'uploaded-file';
    // Strip paths, directory traversal, control characters
    return fileName
      .replace(/^.*[\\/]/, '')
      .replace(/\.\./g, '')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 100);
  },

  /**
   * Validates resume/portfolio file security (size limit, allowed extensions, magic bytes)
   */
  validateResumeFile: async (file: File | Blob, fileName: string): Promise<{ valid: boolean; error?: string }> => {
    const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
    if (file.size > MAX_FILE_SIZE) {
      return { valid: false, error: 'File size exceeds the 5MB maximum limit.' };
    }

    const sanitized = validators.sanitizeFileName(fileName);
    const extension = sanitized.split('.').pop()?.toLowerCase();
    const allowedExtensions = ['pdf', 'doc', 'docx', 'txt', 'json'];

    if (!extension || !allowedExtensions.includes(extension)) {
      return { valid: false, error: `Invalid file type .${extension || ''}. Only PDF, DOCX, TXT, and JSON resumes are accepted.` };
    }

    // Inspect file magic bytes
    try {
      const slice = file.slice(0, 8);
      const buffer = await slice.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const header = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');

      if (extension === 'pdf') {
        // PDF magic header '%PDF-' -> 25 50 44 46
        const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
        if (!isPdf) {
          return { valid: false, error: 'File header does not match valid PDF specification.' };
        }

        // Anti-malware check: inspect text content for malicious embedded scripts / macros
        const textSample = await file.slice(0, Math.min(file.size, 100000)).text().catch(() => '');
        if (textSample.includes('/JavaScript') || textSample.includes('/JS') || textSample.includes('/Launch')) {
          return { valid: false, error: 'Security warning: PDF contains embedded executable scripts and cannot be processed.' };
        }
      } else if (extension === 'docx') {
        // DOCX / ZIP magic header 'PK..' -> 50 4B 03 04
        const isDocx = bytes[0] === 0x50 && bytes[1] === 0x4b;
        if (!isDocx) {
          return { valid: false, error: 'File header does not match valid DOCX specification.' };
        }
      }
    } catch (e) {
      console.warn('File header inspection skipped:', e);
    }

    return { valid: true };
  }
};
