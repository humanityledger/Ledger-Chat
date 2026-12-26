/**
 * lib/connect/first-press-script.ts: what the sign-in page does before its code arrives (26 Dec 2026).
 *
 * The server draws the two buttons at once, but until React arrived nobody was listening: on a 300 kbps link that is half a minute, and
 * a press in that time was lost without a sign. And a person with an account on the device saw "Create my account" first until then. These
 * few lines travel inside the page (app/connect/page.tsx, with the nonce of the request): they put the words of a device that has an account
 * and keep the press, which looks pressed. lib/connect/first-press.ts reads both, and from then on the page is React's.
 *
 * They come before the buttons, so no press is earlier than they are, and they look at what arrives: the server sends the buttons, and
 * then the same ones again in their final place (the two Suspense boundaries of components/connect/ConnectEntry.tsx).
 *
 * Plain JavaScript that any browser of the last years runs. It reads one name of the store: the public ids of the passkeys that opened an
 * account here (lib/g8/passkeySession.ts), as anyPasskeyAccountHere does.
 */
export const FIRST_PRESS_SCRIPT = `(function(){try{
var f=window.__hlFirst={here:false,pressed:null,live:false},done=new WeakSet(),eye;
try{var v=JSON.parse(localStorage.getItem('hl.g8.passkey-creds.v1')||'null')||{};f.here=Object.keys(v).some(function(k){return /^0x[0-9a-f]{40}$/.test(k)&&Array.isArray(v[k])&&v[k].some(function(x){return /^[A-Za-z0-9_-]{16,512}$/.test(x)})})}catch(e){}
var dress=function(){if(f.live){if(eye)eye.disconnect();return}[].forEach.call(document.querySelectorAll('[data-first-press]'),function(b){
var words=b.lastElementChild;if(f.here&&words&&words.textContent&&!done.has(b)){done.add(b);words.textContent=b.getAttribute('data-here');b.setAttribute('data-first-press',b.getAttribute('data-here-press'))}
if(f.pressed&&!b.disabled)b.disabled=true})};
document.addEventListener('click',function(e){if(f.live||f.pressed)return;var b=e.target&&e.target.closest&&e.target.closest('[data-first-press]');if(!b||b.disabled)return;f.pressed=b.getAttribute('data-first-press');dress()},true);
eye=new MutationObserver(dress);eye.observe(document.documentElement,{childList:true,subtree:true});dress();
}catch(e){}})()`;
