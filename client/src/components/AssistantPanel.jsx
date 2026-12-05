import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import ConfirmCard from './ConfirmCard.jsx';
import SourceChips from './SourceChips.jsx';

const storageKey = (userId) => `chat:${userId}`;

function loadChat(userId) {
  try {
    return JSON.parse(localStorage.getItem(storageKey(userId))) ?? [];
  } catch {
    return [];
  }
}

/**
 * Chat with the assistant. Each user has their own chat (App re-mounts this on user change).
 * Message: { role, content, sources?, proposal?, proposalStatus?, cached?, error? }
 */
export default function AssistantPanel({ userId, onDataChanged }) {
  const [messages, setMessages] = useState(() => loadChat(userId));
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    localStorage.setItem(storageKey(userId), JSON.stringify(messages));
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, userId]);

  async function send(event) {
    event.preventDefault();
    const question = input.trim();
    if (!question || busy) return;

    const chat = [...messages, { role: 'user', content: question }];
    setMessages(chat);
    setInput('');
    setBusy(true);
    try {
      // Only real Q&A goes to the server; error bubbles stay in the UI.
      const history = chat.filter((m) => !m.error).map(({ role, content }) => ({ role, content }));
      const answer = await api.ask(history);
      setMessages((prev) => [...prev, { role: 'assistant', content: answer.reply, ...answer }]);
    } catch (e) {
      setMessages((prev) => [...prev, { role: 'assistant', content: e.message, error: true }]);
    } finally {
      setBusy(false);
    }
  }

  function updateMessage(index, changes) {
    setMessages((prev) => prev.map((m, i) => (i === index ? { ...m, ...changes } : m)));
  }

  async function decide(index, proposal, confirm) {
    try {
      if (confirm) {
        await api.confirmAction(proposal.id);
        updateMessage(index, { proposalStatus: 'confirmed' });
        onDataChanged();
      } else {
        await api.cancelAction(proposal.id);
        updateMessage(index, { proposalStatus: 'cancelled' });
      }
    } catch (e) {
      updateMessage(index, { proposalStatus: 'failed', proposalError: e.message });
    }
  }

  return (
    <aside className="assistant" aria-label="Assistant">
      <div className="assistant-header">
        <h3 className="section-title">Assistant</h3>
        {messages.length > 0 && (
          <button className="link-button" onClick={() => setMessages([])}>
            Clear
          </button>
        )}
      </div>

      <div className="messages">
        {messages.length === 0 && (
          <p className="muted">Ask about candidates, stages, history or uploaded policies. Changes always need your confirmation.</p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`message ${m.role} ${m.error ? 'error' : ''}`}>
            <div className="message-text">{m.content}</div>
            <SourceChips sources={m.sources} cached={m.cached} />
            {m.proposal && (
              <ConfirmCard
                proposal={m.proposal}
                status={m.proposalStatus}
                error={m.proposalError}
                onConfirm={() => decide(i, m.proposal, true)}
                onCancel={() => decide(i, m.proposal, false)}
              />
            )}
          </div>
        ))}
        {busy && <div className="message assistant muted">Thinking…</div>}
        <div ref={endRef} />
      </div>

      <form className="chat-form" onSubmit={send}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g. Who can join within 30 days?"
          aria-label="Ask the assistant"
        />
        <button className="button button-primary" disabled={busy || !input.trim()}>
          Send
        </button>
      </form>
    </aside>
  );
}
