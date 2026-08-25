import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../services/api';

export default function ChatView() {
  const { repoId } = useParams();
  const [repo, setRepo] = useState(null);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');

  const loadRepo = useCallback(async () => {
    const { data } = await api.get(`/repos/${repoId}`);
    setRepo(data.repo);
  }, [repoId]);

  useEffect(() => {
    loadRepo();
  }, [loadRepo]);

  const handleAsk = async (e) => {
    e.preventDefault();
    if (!question.trim()) return;

    const q = question;
    setQuestion('');
    setError('');
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setAsking(true);

    try {
      const { data } = await api.post(`/chat/${repoId}`, { question: q });
      setMessages((prev) => [...prev, { role: 'assistant', text: data.answer, sources: data.sources }]);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to get an answer');
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <Link to="/dashboard">&larr; Dashboard</Link>
          <h1>{repo ? `${repo.githubOwner}/${repo.githubRepo}` : 'Loading...'}</h1>
        </div>
      </header>

      <div className="chat-window">
        {messages.length === 0 && (
          <p className="muted">Ask something like "where is authentication handled?"</p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`chat-bubble chat-${m.role}`}>
            <p>{m.text}</p>
            {m.sources?.length > 0 && (
              <div className="sources">
                <strong>Sources:</strong>
                <ul>
                  {m.sources.map((s, j) => (
                    <li key={j}>
                      <code>{s.filePath}</code> (lines {s.startLine}-{s.endLine})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}
      </div>

      {error && <p className="error">{error}</p>}

      <form className="chat-form" onSubmit={handleAsk}>
        <input
          type="text"
          placeholder="Ask a question about this codebase..."
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={asking || repo?.status !== 'ready'}
        />
        <button type="submit" disabled={asking || repo?.status !== 'ready'}>
          {asking ? 'Thinking...' : 'Ask'}
        </button>
      </form>
    </div>
  );
}
