import { useEffect, useState, useSyncExternalStore } from 'react';
import { getServerStatus, onServerStatusChange, waitForServer } from '../services/server';

const SHOW_AFTER_SECONDS = 2;

function StartingMessage() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  if (seconds < SHOW_AFTER_SECONDS) return null;
  return (
    <div className="server-status glass" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>
        Starting the server… {seconds}s
        <small>It runs on free hosting and sleeps when idle. This can take up to a minute.</small>
      </span>
    </div>
  );
}

/** Wakes the API on page load and explains the wait if it was asleep. */
export default function ServerStatus() {
  const status = useSyncExternalStore(onServerStatusChange, getServerStatus);

  useEffect(() => {
    waitForServer().catch(() => {}); // shown through the status
  }, []);

  if (status === 'up') return null;
  if (status === 'checking') return <StartingMessage />;
  return (
    <div className="server-status glass" role="status">
      The server is not responding right now. Please try again in a few minutes.
    </div>
  );
}
