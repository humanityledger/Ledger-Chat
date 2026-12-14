import ErrorPage from '@/app/error';
export default function Preview() { return <ErrorPage error={Object.assign(new Error('x'), { digest: '2048301957' })} reset={() => undefined} />; }
