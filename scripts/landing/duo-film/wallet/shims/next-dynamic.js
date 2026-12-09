// next/dynamic: the component the loader resolves, rendered once it has loaded (the film waits for it).
const React = require('react');
module.exports = { __esModule: true, default: function dynamic(loader) {
  let Comp = null; let p = null;
  const load = () => (p ||= Promise.resolve().then(loader).then((m) => { Comp = (m && (m.default || m)) || null; }).catch(() => { Comp = () => null; }));
  return function Dynamic(props) {
    const [, force] = React.useState(0);
    React.useEffect(() => { if (!Comp) load().then(() => force((n) => n + 1)); }, []);
    return Comp ? React.createElement(Comp, props) : null;
  };
} };
