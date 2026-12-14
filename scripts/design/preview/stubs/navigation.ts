export const useRouter = () => ({ push() {}, replace() {}, back() {}, prefetch() {}, refresh() {} });
export const usePathname = () => '/chat';
export const useSearchParams = () => new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
export const useParams = () => ({});
export const redirect = () => {};
export const notFound = () => {};
