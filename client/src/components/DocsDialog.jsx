import { useEffect, useState } from 'react';
import { api } from '../api.js';

/** Upload policies / JDs (recruiters) and list what the assistant can search. */
export default function DocsDialog({ canUpload, onClose }) {
  const [docs, setDocs] = useState([]);
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState({ busy: false, message: '', error: '' });

  const loadDocs = () => api.documents().then(setDocs).catch((e) => setStatus({ error: e.message }));
  useEffect(() => {
    loadDocs();
  }, []);

  async function upload(event) {
    event.preventDefault();
    setStatus({ busy: true });
    try {
      const doc = await api.uploadDocument(file);
      setStatus({ message: `Uploaded ${doc.name} (${doc.sections} sections).` });
      setFile(null);
      event.target.reset();
      loadDocs();
    } catch (e) {
      setStatus({ error: e.message });
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="dialog" role="dialog" aria-label="Documents" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <h2>Documents</h2>
          <button className="button" onClick={onClose}>
            Close
          </button>
        </div>

        {canUpload ? (
          <form className="upload-form" onSubmit={upload}>
            <input type="file" accept=".txt,.md,.pdf" onChange={(e) => setFile(e.target.files[0] ?? null)} />
            <button className="button button-primary" disabled={!file || status.busy}>
              {status.busy ? 'Uploading…' : 'Upload'}
            </button>
          </form>
        ) : (
          <p className="muted">View only: you can't upload documents.</p>
        )}
        {status.message && <p className="success-text">{status.message}</p>}
        {status.error && <p className="error-text">{status.error}</p>}

        <h3 className="section-title">Uploaded</h3>
        {docs.length === 0 && <p className="muted">No documents yet. The assistant answers policy questions from these.</p>}
        <ul className="doc-list">
          {docs.map((d) => (
            <li key={d.id}>
              <strong>{d.name}</strong>
              <span className="muted">
                {d.sections} sections · by {d.uploadedByName} · {new Date(d.at).toLocaleDateString()}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
