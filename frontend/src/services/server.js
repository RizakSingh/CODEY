import api from './api';

// The API runs on a free host that sleeps when nobody uses it. Waking it takes
// up to about a minute, so the app starts that as soon as the page opens, while
// the visitor is still reading or typing.
const HEALTH_URL = `${(api.defaults.baseURL || '').replace(/\/api\/?$/, '')}/health`;
const ATTEMPT_TIMEOUT_MS = 70_000;
const RETRY_DELAY_MS = 2_000;
const GIVE_UP_AFTER_MS = 180_000;
// The host sleeps after 15 idle minutes, so an older "it's up" is not trusted.
const TRUST_FOR_MS = 10 * 60_000;

let check = null;
let checkedAt = 0;
let status = 'checking'; // 'checking' | 'up' | 'down'
const listeners = new Set();

function setStatus(next) {
  status = next;
  listeners.forEach((listener) => listener());
}

export const getServerStatus = () => status;
export function onServerStatusChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function pollHealth() {
  const startedAt = Date.now();
  for (;;) {
    try {
      const response = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS) });
      if (response.ok) return;
    } catch {
      // Still waking up.
    }
    if (Date.now() - startedAt > GIVE_UP_AFTER_MS) {
      throw new Error('The server is not responding right now. Please try again in a few minutes.');
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  }
}

/** Resolves once the API is up. Callers share one check; a failed one can be retried. */
export function waitForServer() {
  if (check && Date.now() - checkedAt < TRUST_FOR_MS) return check;
  checkedAt = Date.now();
  setStatus('checking');
  check = pollHealth().then(
    () => {
      checkedAt = Date.now();
      setStatus('up');
    },
    (err) => {
      check = null;
      setStatus('down');
      throw err;
    }
  );
  return check;
}

// Every answer proves the server is awake.
api.interceptors.response.use((response) => {
  if (status === 'up') checkedAt = Date.now();
  return response;
});
