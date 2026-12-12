import { useState } from 'react';

export default function TopBar({
  modules,
  selectedModuleId,
  moduleQueries,
  searchQuery,
  onSelectModule,
  onOpenNewModule,
  onSearchChange,
  onJumpToIssue,
  onCreateStandaloneQuery
}) {
  const [showQueries, setShowQueries] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSql, setNewSql] = useState('');

  async function handleAddStandalone(e) {
    e.preventDefault();
    if (!newTitle.trim() || !newSql.trim()) return;
    await onCreateStandaloneQuery(newTitle.trim(), newSql.trim());
    setNewTitle('');
    setNewSql('');
  }

  return (
    <header className="topbar">
      <div className="topbar-left">
        <span className="brand">OpsVault</span>
        <select
          value={selectedModuleId || ''}
          onChange={(e) => onSelectModule(Number(e.target.value))}
          className="select"
        >
          {modules.length === 0 && <option value="">No modules yet</option>}
          {modules.map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </select>
        <button className="btn btn-secondary" onClick={onOpenNewModule}>+ Module</button>
      </div>

      <div className="topbar-right">
        <div className="dropdown-wrap">
          <button
            className="btn btn-secondary"
            disabled={!selectedModuleId}
            onClick={() => setShowQueries((v) => !v)}
          >
            Queries related ({moduleQueries.length})
          </button>
          {showQueries && (
            <div className="dropdown-panel">
              <div className="dropdown-head">
                <strong>Module Queries</strong>
                <button className="btn-link" onClick={() => setShowQueries(false)}>Close</button>
              </div>
              <div className="dropdown-list">
                {moduleQueries.length === 0 && <p className="muted">No queries in this module yet.</p>}
                {moduleQueries.map((q) => (
                  <div key={q.id} className="dropdown-item">
                    <div className="row-between">
                      <strong>{q.title}</strong>
                      <span className="badge">{q.issueId ? `Issue #${q.issueId}` : 'Standalone'}</span>
                    </div>
                    <pre className="mini-sql">{q.sqlText}</pre>
                    <div className="row-gap">
                      <button
                        className="btn-xs"
                        onClick={() => navigator.clipboard.writeText(q.sqlText)}
                      >Copy</button>
                      {q.issueId && (
                        <button
                          className="btn-xs"
                          onClick={() => {
                            onJumpToIssue(q.moduleId, q.issueId);
                            setShowQueries(false);
                          }}
                        >Open Issue</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <form className="standalone-form" onSubmit={handleAddStandalone}>
                <strong>+ Standalone Utility Query</strong>
                <input
                  placeholder="Query title"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                />
                <textarea
                  rows={2}
                  placeholder="SELECT * FROM ..."
                  value={newSql}
                  onChange={(e) => setNewSql(e.target.value)}
                />
                <button className="btn btn-primary" type="submit">Save Utility Query</button>
              </form>
            </div>
          )}
        </div>

        <input
          className="search-input"
          type="search"
          placeholder="Search across all modules..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>
    </header>
  );
}