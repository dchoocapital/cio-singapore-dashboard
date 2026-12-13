import { useEffect } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useCioStore } from '../store/cioStore';

export function Toast() {
  const toastMessage = useCioStore((s) => s.toastMessage);
  const toastId = useCioStore((s) => s.toastId);
  const clearToast = useCioStore((s) => s.clearToast);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => {
      clearToast();
    }, 2400);
    return () => clearTimeout(timer);
  }, [toastMessage, toastId, clearToast]);

  if (!toastMessage) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium shadow-lg border border-slate-700"
    >
      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
      <span>{toastMessage}</span>
    </div>
  );
}
