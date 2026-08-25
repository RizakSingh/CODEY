import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

const POLL_INTERVAL_MS = 4000;
const ACTIVE_STATUSES = new Set(['pending', 'indexing']);

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [repos, setRepos] = useState([]);
  const [url, setUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const pollRef = useRef(null);

  const loadRepos = useCallback(async () => {
    const { data } = await api.get('/repos');
    setRepos(data.repos);
  }, []);

  useEffect(() => {
    loadRepos();
  }, [loadRepos]);

  useEffect(() => {
    const hasActive = repos.some((r) => ACTIVE_STATUSES.has(r.status));
    if (!hasActive) return;

    pollRef.current = setInterval(loadRepos, POLL_INTERVAL_MS);
    return () => clearInterval(pollRef.current);
  }, [repos, loadRepos]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post('/repos', { url });
      setUrl('');
      await loadRepos();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to submit repo');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <h1>Codebase Chat</h1>
        <div>
          <span className="muted">{user?.email}</span>
          <button className="link-button" onClick={logout}>
            Log out
          </button>
        </div>
      </header>

      <form className="repo-form" onSubmit={handleSubmit}>
        <input
          type="url"
          placeholder="https://github.com/owner/repo"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          required
        />
        <button type="submit" disabled={submitting}>
          {submitting ? 'Submitting...' : 'Index repo'}
        </button>
      </form>
      {error && <p className="error">{error}</p>}

      <ul className="repo-list">
        {repos.map((repo) => (
          <li key={repo._id} className="repo-card">
            <div>
              <strong>
                {repo.githubOwner}/{repo.githubRepo}
              </strong>
              <div className="muted">{repo.url}</div>
            </div>
            <div className="repo-card-meta">
              <span className={`status-badge status-${repo.status}`}>{repo.status}</span>
              {repo.status === 'ready' && (
                <span className="muted">
                  {repo.fileCount} files &middot; {repo.chunkCount} chunks
                </span>
              )}
              {repo.status === 'failed' && <span className="error">{repo.error}</span>}
              {repo.status === 'ready' ? (
                <Link className="button" to={`/chat/${repo._id}`}>
                  Chat
                </Link>
              ) : (
                <button className="button" disabled>
                  Chat
                </button>
              )}
            </div>
          </li>
        ))}
        {repos.length === 0 && <p className="muted">No repos indexed yet - submit one above.</p>}
      </ul>
    </div>
  );
}
