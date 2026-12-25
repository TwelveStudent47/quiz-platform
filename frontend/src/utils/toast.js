// Értesítések bárhonnan: toast.success('Mentve!'). A megjelenítést a ToastContainer végzi.
let toasts = [];
let nextId = 1;
const listeners = new Set();

const publish = (next) => {
  toasts = next;
  listeners.forEach(listener => listener(toasts));
};

export const dismissToast = (id) => publish(toasts.filter(t => t.id !== id));

export const subscribeToasts = (listener) => {
  listeners.add(listener);
  listener(toasts);
  return () => listeners.delete(listener);
};

const show = (type, duration) => (message) => {
  const id = nextId++;
  // Ugyanaz az üzenet ne halmozódjon
  publish([...toasts.filter(t => t.message !== message), { id, type, message }]);
  setTimeout(() => dismissToast(id), duration);
};

export const toast = {
  success: show('success', 4000),
  info: show('info', 4000),
  error: show('error', 8000)
};
