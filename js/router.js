import { useEffect, useState } from '../vendor/preact-htm.js';

/** The first one is the home of the app. */
const TABS = ['planes', 'calendario', 'finanzas', 'compra', 'ajustes'];

function read() {
  const path = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/').filter(Boolean);
  return TABS.includes(path[0]) ? { tab: path[0], rest: path.slice(1) } : { tab: TABS[0], rest: [] };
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
