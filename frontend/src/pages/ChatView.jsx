import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams } from 'react-router-dom';
import api, { errorMessage } from '../services/api';
import { waitForServer } from '../services/server';
import Navbar from '../components/Navbar';
import { SendIcon, FileIcon, SparkleIcon } from '../components/icons';

const POLL_INTERVAL_MS = 3000;

const SUGGESTIONS = [
  'Where is authentication handled?',
  'What does the main entry point do?',
  'Summarize this repo’s structure',
];

export default function ChatView() {
  const { repoId } = useParams();
  const [repo, setRepo] = useState(null);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef(null);

  const loadRepo = useCallback(async () => {
    try {
      await waitForServer();
      const { data } = await api.get(`/repos/${repoId}`);
      setRepo(data.repo);
    } catch (err) {
      setError(errorMessage(err, 'Could not load this repo'));
    }
  }, [repoId]);

  useEffect(() => {
    loadRepo();
  }, [loadRepo]);

  // Until the repo is ready, and while its search index is still being built.
  const inProgress =
    repo &&
    (repo.status === 'pending' ||
      repo.status === 'indexing' ||
      (repo.status === 'ready' && repo.embeddedCount < repo.chunkCount));

  useEffect(() => {
    if (!inProgress) return;
    const timer = setInterval(loadRepo, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [inProgress, loadRepo]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, asking]);

  const ask = async (q) => {
    if (!q.trim()) return;
    setQuestion('');
    setError('');
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setAsking(true);

    try {
      await waitForServer();
      const { data } = await api.post(`/chat/${repoId}`, { question: q });
      setMessages((prev) => [...prev, { role: 'assistant', text: data.answer, sources: data.sources }]);
    } catch (err) {
      setError(errorMessage(err, 'Failed to get an answer'));
    } finally {
      setAsking(false);
    }
  };

  const handleAsk = (e) => {
    e.preventDefault();
    ask(question);
  };

  return (
    <div className="app-scroll">
      <Navbar
        title={repo ? `${repo.githubOwner}/${repo.githubRepo}` : 'Loading...'}
        subtitle={repo?.status}
        backTo="/dashboard"
      />

      <div className="page chat-page">
        {messages.length === 0 ? (
          <div className="chat-empty">
            <SparkleIcon size={32} />
            <div>
              <strong>Ask anything about this codebase</strong>
              <p className="muted" style={{ marginTop: 4 }}>
                Answers are grounded in the actual source, with file citations.
              </p>
            </div>
            <div className="suggestion-chips">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  className="suggestion-chip"
                  onClick={() => ask(s)}
                  disabled={asking || repo?.status !== 'ready'}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="chat-window">
            {messages.map((m, i) => (
              <div key={i} className={`chat-bubble-row ${m.role}`}>
                <div className={`chat-bubble ${m.role} ${m.role === 'assistant' ? 'glass' : ''}`}>
                  <p>{m.text}</p>
                  {m.sources?.length > 0 && (
                    <div className="sources">
                      {m.sources.map((s, j) => (
                        <span key={j} className="source-chip">
                          <FileIcon size={11} />
                          <code>{s.filePath}</code>
                          <span>
                            L{s.startLine}-{s.endLine}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {asking && (
              <div className="chat-bubble-row assistant">
                <div className="chat-bubble assistant glass">
                  <div className="typing-dots">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              </div>
            )}
            <div ref={scrollRef} />
          </div>
        )}

        {inProgress && repo.status === 'ready' && (
          <p className="muted">
            Ready to chat. Answers get more precise as the search index fills up ({repo.embeddedCount} of{' '}
            {repo.chunkCount}).
          </p>
        )}
        {error && <p className="error">{error}</p>}
      </div>

      <form className="chat-form glass" onSubmit={handleAsk}>
        <input
          type="text"
          placeholder="Ask a question about this codebase..."
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={asking || repo?.status !== 'ready'}
        />
        <button
          className="btn btn-primary send-button"
          type="submit"
          disabled={asking || repo?.status !== 'ready'}
        >
          <SendIcon size={17} />
        </button>
      </form>
    </div>
  );
}
