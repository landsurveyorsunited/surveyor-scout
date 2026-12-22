import React, { createContext, useContext, ReactNode } from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { useToast as useSonnerToast } from '../hooks/useToast.ts';

/** Class-name helper (clsx + tailwind-merge), kept for components that compose Tailwind classes. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type ToastType = 'success' | 'error' | 'info' | 'warning';

interface ToastContextType {
  showToast: (message: string, type?: ToastType) => void;
}

/**
 * The app has one toast system: sonner (rendered by <Toaster /> in App). This provider and
 * hook keep the older `useToast()` API from this file working by forwarding to it, so every
 * toast looks and stacks the same.
 */
const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const useToast = (): ToastContextType => {
  const context = useContext(ToastContext);
  const fallback = useSonnerToast();
  return context || fallback;
};

export const ToastProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { showToast } = useSonnerToast();
  return <ToastContext.Provider value={{ showToast }}>{children}</ToastContext.Provider>;
};
