// A small zustand: create(init) -> a hook with getState / setState / subscribe.
const React = require('react');
function create(init) {
  if (!init) return create;
  let state; const ls = new Set();
  const setState = (p, replace) => { const n = typeof p === 'function' ? p(state) : p; state = replace ? n : { ...state, ...n }; ls.forEach((l) => l(state)); };
  const getState = () => state;
  const subscribe = (l) => { ls.add(l); return () => ls.delete(l); };
  state = init(setState, getState, { setState, getState, subscribe });
  const useStore = (sel = (s) => s) => { const [, f] = React.useState(0); React.useEffect(() => subscribe(() => f((n) => n + 1)), []); return sel(state); };
  return Object.assign(useStore, { getState, setState, subscribe });
}
module.exports = { create, default: create, __esModule: true };
