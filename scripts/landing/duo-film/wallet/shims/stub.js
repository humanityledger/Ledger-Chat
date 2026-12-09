// A module that is not available here (a heavy SDK or a package not installed): every export is a
// harmless function that returns another stub, so importing it never fails. esbuild reads named imports
// through the prototype of the module object (__toESM), hence getPrototypeOf.
function make(name) {
  const f = function () { return make(name + '()'); };
  return new Proxy(f, {
    get(t, k) {
      if (k === 'then') return undefined;
      if (k === Symbol.toPrimitive) return () => '';
      if (k === 'toString' || k === 'valueOf') return () => '';
      if (k === 'length') return 0;
      return make(name + '.' + String(k));
    },
    construct() { return make(name + ' new'); },
  });
}
const proto = new Proxy({}, { get: (t, k) => (k === 'then' || k === '__esModule' ? undefined : typeof k === 'symbol' ? undefined : make('stub.' + k)) });
module.exports = new Proxy(function stub() { return make('stub()'); }, {
  get(t, k) { if (k === '__esModule' || k === 'then') return undefined; if (typeof k === 'symbol') return undefined; return make('stub.' + String(k)); },
  getPrototypeOf() { return proto; },
});
