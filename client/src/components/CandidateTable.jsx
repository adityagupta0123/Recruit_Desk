import { STAGES } from '../constants.js';

const show = (value, suffix = '') => (value == null ? '—' : `${value}${suffix}`);

export default function CandidateTable({ candidates, canEdit, onMove, onOpenHistory }) {
  if (!candidates.length) return <p className="muted">No candidates for this job.</p>;

  return (
    <table className="table">
      <thead>
        <tr>
          <th>Name</th>
          <th>Contact</th>
          <th>Stage</th>
          <th>Notice</th>
          <th>CTC (LPA)</th>
        </tr>
      </thead>
      <tbody>
        {candidates.map((c) => (
          <tr key={c.id}>
            <td>
              <button className="link-button" onClick={() => onOpenHistory(c.id)} title="Open history">
                {c.name}
              </button>
              <div className="badges">
                {c.onHold && <span className="badge badge-muted">On hold</span>}
                {c.needsReview && <span className="badge badge-warning">⚠ Needs review</span>}
              </div>
            </td>
            <td className="muted">
              <div>{show(c.email)}</div>
              <div>{show(c.phone)}</div>
            </td>
            <td>
              <select
                value={c.stage}
                disabled={!canEdit}
                title={canEdit ? 'Move to another stage' : 'View only'}
                onChange={(e) => onMove(c, e.target.value)}
              >
                {STAGES.map((stage) => (
                  <option key={stage}>{stage}</option>
                ))}
              </select>
            </td>
            <td title={c.noticeNote ?? ''}>
              {c.noticeDays === 0 ? 'Immediate' : show(c.noticeDays, ' days')}
            </td>
            <td>
              {show(c.currentCtcLpa)} → {show(c.expectedCtcLpa)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
