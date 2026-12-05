import { useEffect, useState } from 'react';
import { api, setCurrentUser } from './api.js';
import AssistantLogDialog from './components/AssistantLogDialog.jsx';
import AssistantPanel from './components/AssistantPanel.jsx';
import CandidateTable from './components/CandidateTable.jsx';
import DocsDialog from './components/DocsDialog.jsx';
import HistoryDrawer from './components/HistoryDrawer.jsx';
import JobList from './components/JobList.jsx';
import UserSwitcher from './components/UserSwitcher.jsx';

function savedUserId() {
  const id = Number(localStorage.getItem('userId')) || 1;
  setCurrentUser(id);
  return id;
}

export default function App() {
  const [users, setUsers] = useState([]);
  const [userId, setUserId] = useState(savedUserId);
  const [jobs, setJobs] = useState([]);
  const [jobId, setJobId] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [historyId, setHistoryId] = useState(null);
  const [docsOpen, setDocsOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [error, setError] = useState('');
  const [dataVersion, setDataVersion] = useState(0); // bump to reload data after a change

  const user = users.find((u) => u.id === userId);
  const canEdit = user?.role === 'recruiter'; // only hides controls; the server enforces the real rule
  const job = jobs.find((j) => j.id === jobId);
  const reload = () => setDataVersion((v) => v + 1);

  useEffect(() => {
    api.users().then(setUsers).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    api
      .jobs()
      .then((list) => {
        setJobs(list);
        setJobId((current) => current ?? list[0]?.id ?? null);
      })
      .catch((e) => setError(e.message));
  }, [userId, dataVersion]);

  useEffect(() => {
    if (!jobId) return;
    api.candidates(jobId).then(setCandidates).catch((e) => setError(e.message));
  }, [userId, jobId, dataVersion]);

  function changeUser(id) {
    setCurrentUser(id);
    localStorage.setItem('userId', String(id));
    setUserId(id);
    setError('');
  }

  async function moveStage(candidate, toStage) {
    try {
      await api.moveStage(candidate.id, toStage);
      setError('');
      reload();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div className="app">
      <header className="header">
        <h1>Recruit Desk</h1>
        <div className="header-actions">
          <button className="button" onClick={() => setDocsOpen(true)}>
            Documents
          </button>
          <button className="button" onClick={() => setLogOpen(true)}>
            Assistant log
          </button>
          {user && !canEdit && <span className="badge badge-muted">View only</span>}
          <UserSwitcher users={users} userId={userId} onChange={changeUser} />
        </div>
      </header>

      {error && (
        <div className="error-banner" role="alert">
          {error}
          <button className="link-button" onClick={() => setError('')}>
            Dismiss
          </button>
        </div>
      )}

      <div className="layout">
        <JobList jobs={jobs} selectedId={jobId} onSelect={setJobId} />

        <main className="main">
          {job && (
            <>
              <h2>
                {job.title} <span className="muted">· {job.client}</span>
              </h2>
              <CandidateTable
                candidates={candidates}
                canEdit={canEdit}
                onMove={moveStage}
                onOpenHistory={setHistoryId}
              />
            </>
          )}
        </main>

        <AssistantPanel key={userId} userId={userId} onDataChanged={reload} />
      </div>

      {historyId && (
        <HistoryDrawer candidateId={historyId} dataVersion={dataVersion} onClose={() => setHistoryId(null)} />
      )}
      {docsOpen && <DocsDialog canUpload={canEdit} onClose={() => setDocsOpen(false)} />}
      {logOpen && <AssistantLogDialog onClose={() => setLogOpen(false)} />}
    </div>
  );
}
