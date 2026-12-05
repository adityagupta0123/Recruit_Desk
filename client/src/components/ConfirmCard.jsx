const STATUS_TEXT = {
  confirmed: '✓ Done. Recorded in history.',
  cancelled: 'Cancelled. Nothing was changed.',
};

/** Shows exactly what the assistant wants to change. Nothing happens until Confirm. */
export default function ConfirmCard({ proposal, status, error, onConfirm, onCancel }) {
  return (
    <div className="confirm-card">
      <div className="confirm-title">Confirm change{proposal.items.length > 1 ? 's' : ''}</div>
      <ul>
        {proposal.items.map((item) => (
          <li key={item.candidateId}>
            <strong>{item.name}</strong> <span className="muted">({item.jobLabel})</span>: {item.fromStage} →{' '}
            <strong>{item.toStage}</strong>
          </li>
        ))}
      </ul>

      {!status && (
        <div className="confirm-actions">
          <button className="button button-primary" onClick={onConfirm}>
            Confirm
          </button>
          <button className="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      )}
      {STATUS_TEXT[status] && <div className="muted">{STATUS_TEXT[status]}</div>}
      {status === 'failed' && <div className="error-text">{error}</div>}
    </div>
  );
}
