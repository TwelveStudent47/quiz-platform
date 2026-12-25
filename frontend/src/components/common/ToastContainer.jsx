import React, { useState, useEffect } from 'react';
import { CheckCircle, AlertCircle, Info, X } from 'lucide-react';
import { subscribeToasts, dismissToast } from '../../utils/toast';

const STYLES = {
  success: { Icon: CheckCircle, border: 'border-green-500', color: 'text-green-600 dark:text-green-400' },
  error: { Icon: AlertCircle, border: 'border-red-500', color: 'text-red-600 dark:text-red-400' },
  info: { Icon: Info, border: 'border-indigo-500', color: 'text-indigo-600 dark:text-indigo-400' }
};

const ToastContainer = () => {
  const [toasts, setToasts] = useState([]);

  useEffect(() => subscribeToasts(setToasts), []);

  return (
    <div className="fixed top-24 inset-x-4 z-[100] flex flex-col items-center gap-2 pointer-events-none">
      {toasts.map(({ id, type, message }) => {
        const { Icon, border, color } = STYLES[type];
        return (
          <div
            key={id}
            role={type === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto w-full max-w-md flex items-start gap-3 p-4 rounded-lg shadow-lg border-l-4 ${border} bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100`}
          >
            <Icon className={`w-5 h-5 flex-shrink-0 mt-0.5 ${color}`} />
            <p className="flex-1 text-sm">{message}</p>
            <button onClick={() => dismissToast(id)} aria-label="Értesítés bezárása">
              <X className="w-4 h-4 text-gray-500 dark:text-gray-400" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export default ToastContainer;
