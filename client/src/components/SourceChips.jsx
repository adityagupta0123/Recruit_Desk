import { useState } from 'react';

/**
 * "Checked:" chips under an answer. Document chips can be clicked to show the
 * exact text the answer came from, so the user can verify it in one click.
 */
export default function SourceChips({ sources = [], cached }) {
  const [openLabel, setOpenLabel] = useState(null);
  // Older chats saved sources as plain strings.
  const items = sources.map((s) => (typeof s === 'string' ? { label: s } : s));
  const open = items.find((s) => s.label === openLabel);

  if (!items.length && !cached) return null;

  return (
    <div className="sources-block">
      <div className="sources">
        {items.length > 0 && <span className="muted">Checked:</span>}
        {items.map((s) =>
          s.quote ? (
            <button
              key={s.label}
              className={`chip chip-button ${openLabel === s.label ? 'active' : ''}`}
              onClick={() => setOpenLabel(openLabel === s.label ? null : s.label)}
              aria-expanded={openLabel === s.label}
              title="Show the exact text"
            >
              {s.label} {openLabel === s.label ? '▴' : '▾'}
            </button>
          ) : (
            <span key={s.label} className="chip">
              {s.label}
            </span>
          ),
        )}
        {cached && (
          <span className="chip chip-muted" title="Same question, same data: answered without calling the AI again">
            ⚡ cached
          </span>
        )}
      </div>

      {open && (
        <blockquote className="quote">
          <div className="quote-source">{open.label}</div>“{open.quote}”
        </blockquote>
      )}
    </div>
  );
}
