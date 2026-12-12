import { useEffect, useState } from 'react';
import { issuesApi } from '../api/issuesApi.js';
import { formatSql } from '../utils/sqlFormat.js';

export default function IssuesWorkspace({
  moduleId,
  selectedIssueId,
  onSelectIssue,
  onQueriesChanged,
  onError
}) {
  const [issues, setIssues] = useState([]);
  const [detail, setDetail] = useState(null);

  const [accountName, setAccountName] = useState('');
  const [issueName, setIssueName] = useState('');

  const [queryTitle, setQueryTitle] = useState('');
  const [querySql, setQuerySql] = useState('');

  const [noteContent, setNoteContent] = useState('');

  const [editingQueryId, setEditingQueryId] = useState(null);
  const [editQueryTitle, setEditQueryTitle] = useState('');
  const [editQuerySql, setEditQuerySql] = useState('');
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [editNoteContent, setEditNoteContent] = useState('');

  async function loadIssues() {
    try {
      const list = await issuesApi.getModuleIssues(moduleId);
      setIssues(list);
      if (selectedIssueId && list.some((i) => i.id === selectedIssueId)) {
        loadDetail(selectedIssueId);
      } else if (list.length > 0) {
        onSelectIssue(list[0].id);
      } else {
        setDetail(null);
      }
    } catch (e) {
      onError(e.message);
    }
  }

  async function loadDetail(id) {
    if (!id) {
      setDetail(null);
      return;
    }
    try {
      const d = await issuesApi.getIssueDetail(id);
      setDetail(d);
    } catch (e) {
      onError(e.message);
    }
  }

  useEffect(() => {
    if (moduleId) loadIssues();
  }, [moduleId]);

  useEffect(() => {
    if (selectedIssueId) loadDetail(selectedIssueId);
  }, [selectedIssueId]);

  async function handleCreateIssue(e) {
    e.preventDefault();
    if (!accountName.trim() || !issueName.trim()) return;
    try {
      const created = await issuesApi.createIssue({
        moduleId,
        accountName: accountName.trim(),
        issueName: issueName.trim()
      });
      setAccountName('');
      setIssueName('');
      setIssues((prev) => [created, ...prev]);
      onSelectIssue(created.id);
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleDeleteIssue(id) {
    if (!confirm('Delete this issue and all attached queries/notes?')) return;
    try {
      await issuesApi.deleteIssue(id);
      const remaining = issues.filter((i) => i.id !== id);
      setIssues(remaining);
      onSelectIssue(remaining[0]?.id || null);
      if (!remaining.length) setDetail(null);
      onQueriesChanged();
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleAddQuery(e) {
    e.preventDefault();
    if (!detail || !queryTitle.trim() || !querySql.trim()) return;
    try {
      const created = await issuesApi.createQuery({
        moduleId,
        issueId: detail.id,
        title: queryTitle.trim(),
        sqlText: querySql,
        displayOrder: detail.queries.length
      });
      setDetail((prev) => ({ ...prev, queries: [...prev.queries, created] }));
      setQueryTitle('');
      setQuerySql('');
      onQueriesChanged();
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleSaveQueryEdit(id) {
    try {
      const updated = await issuesApi.updateQuery(id, {
        moduleId,
        issueId: detail.id,
        title: editQueryTitle,
        sqlText: editQuerySql
      });
      setDetail((prev) => ({
        ...prev,
        queries: prev.queries.map((q) => (q.id === id ? updated : q))
      }));
      setEditingQueryId(null);
      onQueriesChanged();
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleDeleteQuery(id) {
    try {
      await issuesApi.deleteQuery(id);
      setDetail((prev) => ({
        ...prev,
        queries: prev.queries.filter((q) => q.id !== id)
      }));
      onQueriesChanged();
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleAddNote(e) {
    e.preventDefault();
    if (!detail || !noteContent.trim()) return;
    try {
      const created = await issuesApi.createNote({
        moduleId,
        issueId: detail.id,
        content: noteContent.trim()
      });
      setDetail((prev) => ({ ...prev, notes: [...prev.notes, created] }));
      setNoteContent('');
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleSaveNoteEdit(id) {
    try {
      const updated = await issuesApi.updateNote(id, {
        moduleId,
        issueId: detail.id,
        content: editNoteContent
      });
      setDetail((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => (n.id === id ? updated : n))
      }));
      setEditingNoteId(null);
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleDeleteNote(id) {
    try {
      await issuesApi.deleteNote(id);
      setDetail((prev) => ({
        ...prev,
        notes: prev.notes.filter((n) => n.id !== id)
      }));
    } catch (e) {
      onError(e.message);
    }
  }

  return (
    <div className="split-layout">
      <aside className="sidebar">
        <form className="card-form" onSubmit={handleCreateIssue}>
          <h4>+ New Issue</h4>
          <input
            placeholder="Account name (e.g. CareFirst)"
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            required
          />
          <input
            placeholder="Issue title"
            value={issueName}
            onChange={(e) => setIssueName(e.target.value)}
            required
          />
          <button className="btn btn-primary" type="submit">Add Issue</button>
        </form>

        <div className="issue-list">
          {issues.map((issue) => (
            <div
              key={issue.id}
              className={`issue-item ${detail?.id === issue.id ? 'selected' : ''}`}
              onClick={() => onSelectIssue(issue.id)}
            >
              <strong>{issue.issueName}</strong>
              <div className="muted small">
                {issue.accountName} • {issue.issueDate}
              </div>
            </div>
          ))}
          {issues.length === 0 && <p className="muted">No issues logged for this module.</p>}
        </div>
      </aside>

      <main className="detail-pane">
        {!detail ? (
          <p className="muted">Select or create an issue to manage queries and notes.</p>
        ) : (
          <>
            <div className="detail-header">
              <div>
                <h2>{detail.issueName}</h2>
                <p className="muted">
                  Account: <strong>{detail.accountName}</strong> • Date: {detail.issueDate}
                </p>
              </div>
              <button className="btn btn-danger" onClick={() => handleDeleteIssue(detail.id)}>
                Delete Issue
              </button>
            </div>

            <section className="section-block">
              <h3>Queries ({detail.queries.length})</h3>
              {detail.queries.map((q) => (
                <div key={q.id} className="sub-card">
                  {editingQueryId === q.id ? (
                    <div className="stack">
                      <input
                        value={editQueryTitle}
                        onChange={(e) => setEditQueryTitle(e.target.value)}
                      />
                      <textarea
                        rows={4}
                        value={editQuerySql}
                        onChange={(e) => setEditQuerySql(e.target.value)}
                      />
                      <div className="row-gap">
                        <button
                          className="btn-xs"
                          type="button"
                          onClick={() => setEditQuerySql(formatSql(editQuerySql))}
                        >Format</button>
                        <button className="btn btn-primary" onClick={() => handleSaveQueryEdit(q.id)}>
                          Save
                        </button>
                        <button className="btn btn-secondary" onClick={() => setEditingQueryId(null)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="row-between">
                        <div className="row-gap">
                          <span className="sql-badge">SQL</span>
                          <strong>{q.title}</strong>
                        </div>
                        <div className="row-gap">
                          <button
                            className="btn-xs"
                            onClick={() => navigator.clipboard.writeText(q.sqlText)}
                          >Copy</button>
                          <button
                            className="btn-xs"
                            onClick={() => {
                              setEditingQueryId(q.id);
                              setEditQueryTitle(q.title);
                              setEditQuerySql(q.sqlText);
                            }}
                          >Edit</button>
                          <button className="btn-xs danger" onClick={() => handleDeleteQuery(q.id)}>
                            Delete
                          </button>
                        </div>
                      </div>
                      <pre className="sql-block">{q.sqlText}</pre>
                    </>
                  )}
                </div>
              ))}

              <form className="card-form" onSubmit={handleAddQuery}>
                <h4>+ Add Query</h4>
                <input
                  placeholder="Query title (e.g. Check payer_id mismatch)"
                  value={queryTitle}
                  onChange={(e) => setQueryTitle(e.target.value)}
                  required
                />
                <textarea
                  rows={4}
                  placeholder="SELECT * FROM ..."
                  value={querySql}
                  onChange={(e) => setQuerySql(e.target.value)}
                  required
                />
                <div className="row-gap">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setQuerySql(formatSql(querySql))}
                  >
                    Format SQL
                  </button>
                  <button type="submit" className="btn btn-primary">Save Query</button>
                </div>
              </form>
            </section>

            <section className="section-block">
              <h3>Notes ({detail.notes.length})</h3>
              {detail.notes.map((n) => (
                <div key={n.id} className="sub-card">
                  {editingNoteId === n.id ? (
                    <div className="stack">
                      <textarea
                        rows={3}
                        value={editNoteContent}
                        onChange={(e) => setEditNoteContent(e.target.value)}
                      />
                      <div className="row-gap">
                        <button className="btn btn-primary" onClick={() => handleSaveNoteEdit(n.id)}>
                          Save
                        </button>
                        <button className="btn btn-secondary" onClick={() => setEditingNoteId(null)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="row-between">
                      <p className="note-text">{n.content}</p>
                      <div className="row-gap">
                        <button
                          className="btn-xs"
                          onClick={() => {
                            setEditingNoteId(n.id);
                            setEditNoteContent(n.content);
                          }}
                        >Edit</button>
                        <button className="btn-xs danger" onClick={() => handleDeleteNote(n.id)}>
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              <form className="card-form" onSubmit={handleAddNote}>
                <h4>+ Add Note</h4>
                <textarea
                  rows={2}
                  placeholder="Root cause, client update, or deployment note..."
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  required
                />
                <button type="submit" className="btn btn-primary">Save Note</button>
              </form>
            </section>
          </>
        )}
      </main>
    </div>
  );
}