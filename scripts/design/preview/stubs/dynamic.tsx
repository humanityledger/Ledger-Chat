import React from 'react';
export default function dynamic(load: () => Promise<any>, opts: any = {}) {
  const Lazy = React.lazy(() => load().then((m) => ({ default: m.default ?? m })));
  return (props: any) => <React.Suspense fallback={opts.loading ? opts.loading() : null}><Lazy {...props} /></React.Suspense>;
}
