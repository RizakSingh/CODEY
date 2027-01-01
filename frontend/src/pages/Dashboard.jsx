import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api, { errorMessage } from '../services/api';
import { waitForServer } from '../services/server';
import Navbar from '../components/Navbar';
import { GithubIcon, StatusIcon, PlusIcon, SparkleIcon } from '../components/icons';

const POLL_INTERVAL_MS = 2000;
const ACTIVE_STATUSES = new Set(['pending', 'indexing']);

// Chat already works while this is true; answers get better once it's done.
const isEmbedding = (r) => r.status === 'ready' && r.embeddedCount < r.chunkCount;

function progressOf(repo) {
  if (isEmbedding(repo)) {
    return { label: 'Improving search', done: repo.embeddedCount, total: repo.chunkCount, unit: 'parts' };
  }
  if (ACTIVE_STATUSES.has(repo.status)) {
    return { label: 'Reading', done: repo.filesDone ?? 0, total: repo.filesTotal ?? 0, unit: 'files' };
  }
  return null;
}

function Progress({ repo }) {
  const progress = progressOf(repo);
  if (!progress) return null;
  const { label, done, total, unit } = progress;
  return (
    <div className="repo-progress">
      <span className="muted">
        {total > 0 ? `${label}: ${done} of ${total} ${unit}` : 'Getting the list of files…'}
        {repo.status === 'ready' && '. You can chat now.'}
      </span>
      <progress value={total > 0 ? done : undefined} max={total || 1} />
    </div>
  );
}

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [repos, setRepos] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [url, setUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const pollRef = useRef(null);

  const loadRepos = useCallback(async () => {
    try {
      await waitForServer();
      const { data } = await api.get('/repos');
      setRepos(data.repos);
      setLoaded(true);
      setLoadError('');
    } catch (err) {
      setLoadError(errorMessage(err, 'Could not load your repos'));
    }
  }, []);

  useEffect(() => {
    loadRepos();
  }, [loadRepos]);

  useEffect(() => {
    const hasActive = repos.some((r) => ACTIVE_STATUSES.has(r.status) || isEmbedding(r));
    if (!hasActive) return;

    pollRef.current = setInterval(loadRepos, POLL_INTERVAL_MS);
    return () => clearInterval(pollRef.current);
  }, [repos, loadRepos]);

  const submit = async (repoUrl) => {
    setError('');
    setSubmitting(true);
    try {
      await waitForServer();
      await api.post('/repos', { url: repoUrl });
      setUrl('');
      await loadRepos();
    } catch (err) {
      setError(errorMessage(err, 'Failed to submit repo'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submit(url);
  };

  return (
    <div className="app-scroll">
      <Navbar title="Codebase Chat" user={user} onLogout={logout} />

      <div className="page">
        <p className="section-heading">Index a repository</p>
        <form className="repo-form glass" onSubmit={handleSubmit}>
          <input
            type="url"
            placeholder="https://github.com/owner/repo"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            required
          />
          <button className="btn btn-primary" type="submit" disabled={submitting}>
            <PlusIcon size={15} /> {submitting ? 'Submitting...' : 'Index'}
          </button>
        </form>
        {error && <p className="error" style={{ marginTop: 8 }}>{error}</p>}

        <p className="section-heading">Your repos</p>

        {loadError && (
          <p className="error">
            {loadError}{' '}
            <button type="button" className="link-button" onClick={loadRepos}>
              Try again
            </button>
          </p>
        )}

        {!loaded ? (
          !loadError && (
            <div className="empty-state glass">
              <span className="spinner" aria-hidden="true" />
              <span className="muted">Loading your repos…</span>
            </div>
          )
        ) : repos.length === 0 ? (
          <div className="empty-state glass">
            <SparkleIcon />
            <strong>No repos indexed yet</strong>
            <span className="muted">Paste a public GitHub URL above to get started.</span>
          </div>
        ) : (
          <ul className="repo-list">
            {repos.map((repo) => (
              <li key={repo._id} className="repo-card glass">
                <div className="repo-card-main">
                  <div className="repo-card-name">
                    <GithubIcon size={15} />
                    {repo.githubOwner}/{repo.githubRepo}
                    {repo.isDemo && <span className="demo-tag">Demo</span>}
                  </div>
                  <div className="repo-card-url">
                    {repo.isDemo ? 'Codey’s own source code, ready to chat with' : repo.url}
                  </div>
                  <Progress repo={repo} />
                </div>
                <div className="repo-card-meta">
                  {repo.status === 'ready' && (
                    <span className="muted">
                      {repo.fileCount} files &middot; {repo.chunkCount} chunks
                    </span>
                  )}
                  <span className={`status-pill status-${repo.status}`}>
                    <StatusIcon status={repo.status} />
                    {repo.status}
                  </span>
                  {repo.status === 'ready' ? (
                    <Link className="btn btn-primary" to={`/chat/${repo._id}`}>
                      Chat
                    </Link>
                  ) : repo.status === 'failed' ? (
                    <button
                      className="btn btn-glass"
                      disabled={submitting}
                      onClick={() => submit(repo.url)}
                    >
                      Retry
                    </button>
                  ) : (
                    <button className="btn btn-glass" disabled>
                      Chat
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {repos.some((r) => r.status === 'failed' && r.error) && (
          <div style={{ marginTop: 10 }}>
            {repos
              .filter((r) => r.status === 'failed' && r.error)
              .map((r) => (
                <p key={r._id} className="error">
                  {r.githubOwner}/{r.githubRepo}: {r.error}
                </p>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
