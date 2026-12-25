// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';


// A jsdom-ból hiányzó böngészőfunkciók
window.matchMedia = window.matchMedia || (() => ({ matches: false }));
window.HTMLElement.prototype.scrollIntoView = () => {};

beforeEach(() => {
  localStorage.clear();
  window.alert = jest.fn();
  window.confirm = jest.fn(() => true);
  // Az alkalmazás sokat naplóz; a teszteredményt ne nyomja el.
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
