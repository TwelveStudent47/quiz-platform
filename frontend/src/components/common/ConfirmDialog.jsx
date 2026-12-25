import React, { useState, useEffect } from 'react';
import { subscribeConfirm, answerConfirm } from '../../utils/confirm';
import Button from './Button';

const ConfirmDialog = () => {
  const [request, setRequest] = useState(null);

  useEffect(() => subscribeConfirm(setRequest), []);

  useEffect(() => {
    if (!request) return undefined;
    const handleEscape = (e) => { if (e.key === 'Escape') answerConfirm(false); };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [request]);

  if (!request) return null;
  const { title, message, confirmLabel = 'Igen', cancelLabel = 'Mégse', danger = false } = request;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60" onClick={() => answerConfirm(false)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="w-full max-w-md p-6 rounded-xl shadow-xl bg-white dark:bg-gray-800"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="confirm-title" className="text-lg font-bold text-gray-800 dark:text-white">{title}</h2>
        {message && <p className="mt-2 text-gray-600 dark:text-gray-300">{message}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="secondary" onClick={() => answerConfirm(false)} autoFocus>{cancelLabel}</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={() => answerConfirm(true)}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
