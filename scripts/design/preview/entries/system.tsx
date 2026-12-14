import { OpenElsewhere } from '@/components/chat/OpenElsewhere';
import NotFound from '@/app/not-found';
export default function Preview() { return new URLSearchParams(location.search).get('p') === '404' ? <NotFound /> : <OpenElsewhere />; }
