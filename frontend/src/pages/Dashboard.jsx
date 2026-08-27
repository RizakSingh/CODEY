import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import Navbar from '../components/Navbar';
import { GithubIcon, StatusIcon, PlusIcon, SparkleIcon } from '../components/icons';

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

        {repos.length === 0 ? (
          <div className="empty-state glass">
            <SparkleIcon />
            <strong>No repos indexed yet</strong>
            <span className="muted">Paste a public GitHub URL above to get started.</span>
          </div>
        ) : (
          <ul className="repo-list">
            {repos.map((repo) => (
              <li key={repo._id} className="repo-card glass">
                <div style={{ minWidth: 0 }}>
                  <div className="repo-card-name">
                    <GithubIcon size={15} />
                    {repo.githubOwner}/{repo.githubRepo}
                  </div>
                  <div className="repo-card-url">{repo.url}</div>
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
