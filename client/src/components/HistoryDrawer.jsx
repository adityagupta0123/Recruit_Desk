import { useEffect, useState } from 'react';
import { api } from '../api.js';

const formatDate = (iso) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

/** Side drawer: who moved this candidate, from where to where, and when. */
export default function HistoryDrawer({ candidateId, dataVersion, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.history(candidateId).then(setData).catch((e) => setError(e.message));
  }, [candidateId, dataVersion]);

  return (
    <div className="overlay" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} aria-label="Candidate history">
        <div className="drawer-header">
          <h2>{data?.candidate.name ?? 'History'}</h2>
          <button className="button" onClick={onClose}>
            Close
          </button>
        </div>
        {error && <p className="error-text">{error}</p>}

        {data && (
          <>
            <h3 className="section-title">Stage history</h3>
            <ol className="timeline">
              {data.history.map((h) => (
                <li key={h.id}>
                  <strong>{h.fromStage ? `${h.fromStage} → ${h.toStage}` : `Imported as ${h.toStage}`}</strong>
                  <div className="muted">
                    by {h.byName}
                    {h.via === 'assistant' && ' (via assistant)'} · {formatDate(h.at)}
                  </div>
                </li>
              ))}
            </ol>

            {data.candidate.importNotes.length > 0 && (
              <>
                <h3 className="section-title">Data cleaned on import</h3>
                <ul className="notes">
                  {data.candidate.importNotes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
