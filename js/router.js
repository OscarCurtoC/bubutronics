import { useEffect, useState } from '../vendor/preact-htm.js';

const LAST = 'b:last-tab';
export const TABS = ['calendario', 'finanzas', 'compra'];

function read() {
  const path = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/').filter(Boolean);
  const known = [...TABS, 'ajustes'].includes(path[0]);
  const last = localStorage.getItem(LAST);
  const tab = known ? path[0] : TABS.includes(last) ? last : TABS[0];
  if (TABS.includes(tab)) localStorage.setItem(LAST, tab);
  return { tab, rest: known ? path.slice(1) : [] };
}
export const link = (...path) => `#/${path.map(encodeURIComponent).join('/')}`;
export const go = (...path) => { location.hash = link(...path); };
/** Changes the address without adding a step to the back button. */
export const replace = (...path) => { history.replaceState(null, '', link(...path)); window.dispatchEvent(new HashChangeEvent('hashchange')); };

export function useRoute() {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onChange = () => setRoute(read());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
