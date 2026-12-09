// framer-motion is not installed here. This stand-in plays `initial` → `animate` with the Web Animations
// API (so the film's clock can drive it) and renders `exit` immediately. Springs become a matching ease.
const React = require('react');
const SPRING = 'cubic-bezier(0.22, 1, 0.36, 1)';
function frame(v) {
  if (!v || typeof v !== 'object') return {};
  const t = [];
  const px = (n) => (typeof n === 'number' ? n + 'px' : n);
  if (v.x !== undefined) t.push(`translateX(${px(v.x)})`);
  if (v.y !== undefined) t.push(`translateY(${px(v.y)})`);
  if (v.scale !== undefined) t.push(`scale(${v.scale})`);
  if (v.rotate !== undefined) t.push(`rotate(${typeof v.rotate === 'number' ? v.rotate + 'deg' : v.rotate})`);
  const out = {};
  if (t.length) out.transform = t.join(' ');
  for (const k of ['opacity', 'height', 'width', 'backgroundColor', 'color', 'filter']) if (v[k] !== undefined) out[k] = typeof v[k] === 'number' && (k === 'height' || k === 'width') ? v[k] + 'px' : v[k];
  return out;
}
function timing(tr) {
  tr = tr || {};
  if (tr.type === 'spring' || tr.stiffness) return { duration: 520, easing: SPRING, delay: (tr.delay || 0) * 1000 };
  const ease = Array.isArray(tr.ease) ? `cubic-bezier(${tr.ease.join(',')})` : tr.ease === 'easeOut' ? 'cubic-bezier(0,0,0.58,1)' : tr.ease === 'easeIn' ? 'cubic-bezier(0.42,0,1,1)' : tr.ease === 'linear' ? 'linear' : 'cubic-bezier(0.42,0,0.58,1)';
  return { duration: (tr.duration ?? 0.3) * 1000, easing: ease, delay: (tr.delay || 0) * 1000 };
}
const DROP = new Set(['initial', 'animate', 'exit', 'transition', 'layout', 'layoutId', 'whileTap', 'whileHover', 'whileFocus', 'whileInView', 'viewport', 'drag', 'dragConstraints', 'dragElastic', 'dragMomentum', 'onDragEnd', 'onDragStart', 'onDrag', 'variants', 'custom', 'onAnimationComplete', 'onAnimationStart', 'layoutScroll', 'dragListener', 'dragControls']);
const cache = new Map();
// layoutId: the element that takes over a shared layout glides from where the last one was (FLIP).
const layoutRects = new Map();
function make(tag) {
  if (cache.has(tag)) return cache.get(tag);
  const C = React.forwardRef(function Motion(props, ref) {
    const el = React.useRef(null);
    const prev = React.useRef(null);
    const setRef = (n) => { el.current = n; if (typeof ref === 'function') ref(n); else if (ref) ref.current = n; };
    const variants = props.variants || {};
    const pick = (v) => (typeof v === 'string' ? variants[v] : v);
    const target = pick(props.animate);
    const key = JSON.stringify(target || null);
    React.useLayoutEffect(() => {
      const n = el.current;
      if (!n || !n.animate || !target) return;
      const from = prev.current ? frame(prev.current) : props.initial === false ? null : frame(pick(props.initial));
      const to = frame(target);
      prev.current = target;
      if (!from || !Object.keys(from).length) { Object.assign(n.style, to); return; }
      Object.assign(n.style, to);
      n.animate([from, to], { ...timing(target.transition || props.transition), fill: 'backwards' });
    }, [key]);
    const lid = props.layoutId;
    React.useLayoutEffect(() => {
      const n = el.current;
      if (!lid || !n) return;
      const prevRect = layoutRects.get(lid);
      const r = n.getBoundingClientRect();
      if (prevRect && r.width && (Math.abs(prevRect.left - r.left) > 0.5 || Math.abs(prevRect.top - r.top) > 0.5 || Math.abs(prevRect.width - r.width) > 0.5)) {
        const dx = prevRect.left - r.left, dy = prevRect.top - r.top, sx = prevRect.width / r.width, sy = prevRect.height / r.height;
        n.animate([{ transformOrigin: '0 0', transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }, { transformOrigin: '0 0', transform: 'none' }], timing(props.transition));
      }
    }, []);
    React.useLayoutEffect(() => { if (lid && el.current) layoutRects.set(lid, el.current.getBoundingClientRect()); });
    const rest = {};
    for (const k in props) if (!DROP.has(k)) rest[k] = props[k];
    const style = { ...(props.style || {}) };
    for (const k of Object.keys(style)) if (style[k] && typeof style[k] === 'object' && 'get' in style[k]) style[k] = style[k].get();
    return React.createElement(tag, { ...rest, style, ref: setRef });
  });
  cache.set(tag, C);
  return C;
}
const motion = new Proxy(function (c) { return make(c); }, { get: (_, tag) => make(tag) });
const mv = (v) => ({ get: () => v, set() {}, on: () => () => {}, onChange: () => () => {} });
module.exports = {
  motion, m: motion,
  AnimatePresence: ({ children }) => React.createElement(React.Fragment, null, children),
  LayoutGroup: ({ children }) => React.createElement(React.Fragment, null, children),
  MotionConfig: ({ children }) => React.createElement(React.Fragment, null, children),
  LazyMotion: ({ children }) => React.createElement(React.Fragment, null, children),
  domAnimation: {},
  useReducedMotion: () => false,
  useMotionValue: mv, useSpring: (v) => (typeof v === 'object' ? v : mv(v)), useTransform: () => mv(0),
  useAnimation: () => ({ start: async () => {}, stop() {}, set() {} }), useAnimationControls: () => ({ start: async () => {}, stop() {}, set() {} }),
  useInView: () => true, useScroll: () => ({ scrollY: mv(0), scrollYProgress: mv(0) }), useDragControls: () => ({ start() {} }),
  animate: () => ({ stop() {}, then: (f) => f && f() }),
};
