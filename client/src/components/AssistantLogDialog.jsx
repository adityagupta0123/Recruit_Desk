import { useEffect, useState } from 'react';
import { api } from '../api.js';

const EVENT_LABELS = {
  proposed: { text: 'Proposed', tone: 'info' },
  confirmed: { text: '✓ Confirmed', tone: 'success' },
  cancelled: { text: 'Cancelled', tone: 'muted' },
  refused: { text: '⛔ Refused', tone: 'danger' },
  blocked: { text: '⚠ Blocked', tone: 'warning' },
  expired: { text: 'Expired', tone: 'muted' },
};

const formatTime = (iso) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const formatChange = (item) => `${item.name}: ${item.fromStage ? `${item.fromStage} → ` : '→ '}${item.toStage}`;

/** Read-only list of every change the assistant proposed and what happened to it. */
export default function AssistantLogDialog({ onClose }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');

  const load = () => api.assistantLog().then(setRows).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog dialog-wide" role="dialog" aria-label="Assistant log" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <h2>Assistant log</h2>
          <div className="header-actions">
            <button className="button" onClick={load}>
              Refresh
            </button>
            <button className="button" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
        <p className="muted">
          Every change the assistant proposed and what happened to it, newest first. The assistant never changes anything
          on its own: only confirmed changes are applied, and they also appear in the candidate's history.
        </p>

        {error && <p className="error-text">{error}</p>}
        {rows?.length === 0 && <p className="empty-state">No assistant changes yet. Ask the assistant to move a candidate to see it here.</p>}

        {rows?.length > 0 && (
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>Change</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const label = EVENT_LABELS[row.event] ?? { text: row.event, tone: 'muted' };
                return (
                  <tr key={row.id}>
                    <td className="muted nowrap">{formatTime(row.at)}</td>
                    <td>{row.userName}</td>
                    <td>
                      {row.items.map((item, i) => (
                        <div key={i}>{formatChange(item)}</div>
                      ))}
                    </td>
                    <td>
                      <span className={`badge badge-${label.tone}`}>{label.text}</span>
                      {row.detail && <div className="muted">{row.detail}</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
