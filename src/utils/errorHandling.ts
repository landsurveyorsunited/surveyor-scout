
/**
 * Centralized error handling for the application.
 */

export interface AppError extends Error {
  code?: string;
  context?: string;
  timestamp: string;
}

/**
 * Handles and logs errors consistently across the application.
 * 
 * @param error - The error object to handle.
 * @param context - The context or component where the error occurred.
 * @returns A user-friendly error message.
 */
export const handleError = (error: any, context: string): string => {
  const timestamp = new Date().toISOString();
  const errorCode = error?.code || 'unknown-error';
  const errorMessage = error?.message || 'An unexpected error occurred.';

  const appError: AppError = {
    name: 'AppError',
    message: errorMessage,
    code: errorCode,
    context,
    timestamp,
  };

  // Log structured error for debugging
  console.error(`[${timestamp}] [${context}] Error ${errorCode}: ${errorMessage}`, appError);

  // Translate technical error codes to user-friendly messages
  switch (errorCode) {
    case 'auth/popup-closed-by-user':
      return 'The sign-in popup was closed before completion. Please try again.';
    case 'auth/network-request-failed':
      return 'A network error occurred. Please check your internet connection.';
    case 'auth/invalid-credential':
      return 'The credentials provided are invalid or expired.';
    case 'auth/user-disabled':
      return 'This user account has been disabled. Please contact support.';
    case 'auth/operation-not-allowed':
      return 'Google sign-in is not enabled for this project.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with the same email address but different sign-in credentials.';
    default:
      return errorMessage || 'Something went wrong. Please try again later.';
  }
};
