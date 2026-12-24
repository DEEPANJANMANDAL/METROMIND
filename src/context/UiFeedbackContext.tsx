import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export type ToastTone = 'success' | 'info' | 'warning' | 'error';

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  title: string;
  detail?: string;
}

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning' | 'primary';
  onConfirm: () => void | Promise<void>;
}

interface UiFeedbackContextValue {
  toasts: ToastMessage[];
  notify: (tone: ToastTone, title: string, detail?: string) => void;
  dismissToast: (id: string) => void;
  confirmState: ConfirmOptions | null;
  requestConfirm: (options: ConfirmOptions) => void;
  closeConfirm: () => void;
}

const UiFeedbackContext = createContext<UiFeedbackContextValue | null>(null);

export const UiFeedbackProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const timersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const activeTimers = timersRef.current;
    return () => {
      activeTimers.forEach((id) => window.clearTimeout(id));
      activeTimers.clear();
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (tone: ToastTone, title: string, detail?: string) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [{ id, tone, title, detail }, ...prev].slice(0, 4));
      const timerId = window.setTimeout(() => {
        timersRef.current.delete(timerId);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
      timersRef.current.add(timerId);
    },
    []
  );

  const requestConfirm = useCallback((options: ConfirmOptions) => {
    setConfirmState(options);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmState(null);
  }, []);

  return (
    <UiFeedbackContext.Provider
      value={{
        toasts,
        notify,
        dismissToast,
        confirmState,
        requestConfirm,
        closeConfirm,
      }}
    >
      {children}
    </UiFeedbackContext.Provider>
  );
};

export function useUiFeedback(): UiFeedbackContextValue {
  const ctx = useContext(UiFeedbackContext);
  if (!ctx) {
    throw new Error('useUiFeedback must be used within UiFeedbackProvider');
  }
  return ctx;
}
