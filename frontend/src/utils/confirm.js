// Megerősítő ablak ígéretként: if (await confirmDialog({ title, message })) ...
let current = null;
let listener = () => {};

const publish = (next) => {
  current = next;
  listener(current);
};

export const subscribeConfirm = (callback) => {
  listener = callback;
  callback(current);
  return () => { listener = () => {}; };
};

export const confirmDialog = (options) => new Promise((resolve) => {
  current?.resolve(false);
  publish({ ...options, resolve });
});

export const answerConfirm = (answer) => {
  current?.resolve(answer);
  publish(null);
};
