export default function JobList({ jobs, selectedId, onSelect }) {
  return (
    <nav className="job-list" aria-label="Jobs">
      <h3 className="section-title">Jobs</h3>
      {jobs.map((job) => (
        <button
          key={job.id}
          className={`job-item ${job.id === selectedId ? 'active' : ''}`}
          onClick={() => onSelect(job.id)}
        >
          <span className="job-title">{job.title}</span>
          <span className="muted">
            {job.client} · {job.total} candidate{job.total === 1 ? '' : 's'}
          </span>
        </button>
      ))}
    </nav>
  );
}
