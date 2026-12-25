import { useEffect } from 'react';
import { confirmDialog } from '../utils/confirm';

let guard = null;

// Az oldalváltás előtt hívandó: rákérdez, ha elveszne valami.
export const canLeave = () => (guard ? confirmDialog(guard) : Promise.resolve(true));

// Amíg active, a menü, a böngésző Vissza gombja és a lap bezárása is figyelmeztet.
export const useLeaveGuard = (active, title, message) => {
  useEffect(() => {
    if (!active) return undefined;
    const own = { title, message, confirmLabel: 'Kilépés', cancelLabel: 'Maradok', danger: true };
    guard = own;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => {
      if (guard === own) guard = null;
      window.removeEventListener('beforeunload', warn);
    };
  }, [active, title, message]);
};
