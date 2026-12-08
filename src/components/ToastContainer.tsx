import React from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useTrading } from '../context/TradingContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useTrading();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto bg-[#181a1f] border border-[#2b303a] rounded-lg p-3 shadow-2xl flex items-start gap-2.5 animate-in fade-in slide-in-from-bottom-2"
        >
          {t.variant === 'success' && (
            <CheckCircle2 className="w-4 h-4 text-[#00c087] shrink-0 mt-0.5" />
          )}
          {t.variant === 'error' && (
            <XCircle className="w-4 h-4 text-[#f6465d] shrink-0 mt-0.5" />
          )}
          {t.variant === 'info' && (
            <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
          )}
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-white">{t.title}</div>
            {t.description && (
              <div className="text-[11px] text-[#848e9c] mt-0.5 break-words">
                {t.description}
              </div>
            )}
          </div>
          <button
            onClick={() => dismissToast(t.id)}
            className="text-[#848e9c] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};
