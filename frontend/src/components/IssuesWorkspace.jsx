import { useEffect, useRef, useState } from 'react';
import { issuesApi } from '../api/issuesApi.js';
import { formatSql } from '../utils/sqlFormat.js';
import SqlCodeBlock from './SqlCodeBlock.jsx';

export default function IssuesWorkspace({
  moduleId,
  selectedIssueId,
  onSelectIssue,
  onQueriesChanged,
  onError,
  onNotify
}) {
  const [issues, setIssues] = useState([]);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Instant sidebar filter & collapsible forms
  const [filterText, setFilterText] = useState('');
  const [showNewIssue, setShowNewIssue] = useState(false);
  const [showAddQuery, setShowAddQuery] = useState(false);
  const [showAddNote, setShowAddNote] = useState(false);

  // Draggable sidebar splitter width
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = Number(localStorage.getItem('opsvault_sidebar_w'));
    return saved >= 250 && saved <= 520 ? saved : 340;
  });
  const [isResizing, setIsResizing] = useState(false);

  // New Issue form
  const [accountName, setAccountName] = useState('');
  const [issueName, setIssueName] = useState('');
  const [savingIssue, setSavingIssue] = useState(false);

  // Inline Issue Edit
  const [editingIssue, setEditingIssue] = useState(false);
  const [editAccName, setEditAccName] = useState('');
  const [editIssName, setEditIssName] = useState('');
  const [editIssDate, setEditIssDate] = useState('');

  // Query state & drag-and-drop reorder
  const [queryTitle, setQueryTitle] = useState('');
  const [querySql, setQuerySql] = useState('');
  const [savingQuery, setSavingQuery] = useState(false);
  const [editingQueryId, setEditingQueryId] = useState(null);
  const [editQueryTitle, setEditQueryTitle] = useState('');
  const [editQuerySql, setEditQuerySql] = useState('');
  const [wrappedMap, setWrappedMap] = useState({});
  const [copiedId, setCopiedId] = useState(null);

  const [draggedQueryId, setDraggedQueryId] = useState(null);
  const [dragOverQueryId, setDragOverQueryId] = useState(null);

  // Notes state
  const [noteContent, setNoteContent] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [editNoteContent, setEditNoteContent] = useState('');

  // In-memory cache for instant switching between issues
  const detailCacheRef = useRef(new Map());

  // Sidebar drag resize handler
  function startSidebarResize(e) {
    e.preventDefault();
    setIsResizing(true);
    const startX = e.clientX;
    const startW = sidebarWidth;

    function onMove(ev) {
      const next = Math.min(520, Math.max(250, startW + (ev.clientX - startX)));
      setSidebarWidth(next);
    }
    function onUp(ev) {
      const finalW = Math.min(520, Math.max(250, startW + (ev.clientX - startX)));
      localStorage.setItem('opsvault_sidebar_w', String(finalW));
      setIsResizing(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    }

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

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
        setShowNewIssue(true);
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
    setEditingIssue(false);
    setEditingQueryId(null);
    setEditingNoteId(null);

    const cached = detailCacheRef.current.get(id);
    if (cached) {
      setDetail(cached);
    } else {
      setLoadingDetail(true);
    }

    try {
      const fresh = await issuesApi.getIssueDetail(id);
      detailCacheRef.current.set(id, fresh);
      setDetail(fresh);
      setShowAddQuery(fresh.queries.length === 0);
      setShowAddNote(false);
    } catch (e) {
      onError(e.message);
    } finally {
      setLoadingDetail(false);
    }
  }

  useEffect(() => {
    if (moduleId) {
      setFilterText('');
      loadIssues();
    }
  }, [moduleId]);

  useEffect(() => {
    if (selectedIssueId) loadDetail(selectedIssueId);
  }, [selectedIssueId]);

  function updateDetailAndCache(updater) {
    setDetail((prev) => {
      if (!prev) return prev;
      const next = typeof updater === 'function' ? updater(prev) : updater;
      detailCacheRef.current.set(next.id, next);
      return next;
    });
  }

  async function handleCreateIssue(e) {
    e.preventDefault();
    if (!accountName.trim() || !issueName.trim() || savingIssue) return;
    setSavingIssue(true);
    try {
      const created = await issuesApi.createIssue({
        moduleId,
        accountName: accountName.trim(),
        issueName: issueName.trim()
      });
      setAccountName('');
      setIssueName('');
      setShowNewIssue(false);
      setIssues((prev) => [created, ...prev]);
      onSelectIssue(created.id);
      onNotify?.('Issue created');
    } catch (e) {
      onError(e.message);
    } finally {
      setSavingIssue(false);
    }
  }

  async function handleSaveIssueEdit(e) {
    e.preventDefault();
    if (!detail || !editAccName.trim() || !editIssName.trim()) return;
    try {
      const updated = await issuesApi.updateIssue(detail.id, {
        moduleId,
        accountName: editAccName.trim(),
        issueName: editIssName.trim(),
        issueDate: editIssDate || detail.issueDate
      });
      setIssues((prev) => prev.map((i) => (i.id === detail.id ? updated : i)));
      updateDetailAndCache((prev) => ({
        ...prev,
        accountName: updated.accountName,
        issueName: updated.issueName,
        issueDate: updated.issueDate
      }));
      setEditingIssue(false);
      onNotify?.('Issue updated');
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleDeleteIssue(id) {
    if (!confirm('Delete this issue and all attached queries/notes?')) return;
    try {
      await issuesApi.deleteIssue(id);
      detailCacheRef.current.delete(id);
      const remaining = issues.filter((i) => i.id !== id);
      setIssues(remaining);
      onSelectIssue(remaining[0]?.id || null);
      if (!remaining.length) setDetail(null);
      onQueriesChanged();
      onNotify?.('Issue deleted');
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleAddQuery(e) {
    e.preventDefault();
    if (!detail || !queryTitle.trim() || !querySql.trim() || savingQuery) return;
    setSavingQuery(true);
    try {
      const created = await issuesApi.createQuery({
        moduleId,
        issueId: detail.id,
        title: queryTitle.trim(),
        sqlText: querySql,
        displayOrder: detail.queries.length
      });
      updateDetailAndCache((prev) => ({ ...prev, queries: [...prev.queries, created] }));
      setQueryTitle('');
      setQuerySql('');
      setShowAddQuery(false);
      onQueriesChanged();
      onNotify?.('Query saved');
    } catch (e) {
      onError(e.message);
    } finally {
      setSavingQuery(false);
    }
  }

  async function handleSaveQueryEdit(id) {
    try {
      const current = detail.queries.find((q) => q.id === id);
      const updated = await issuesApi.updateQuery(id, {
        moduleId,
        issueId: detail.id,
        title: editQueryTitle.trim(),
        sqlText: editQuerySql,
        displayOrder: current?.displayOrder ?? 0
      });
      updateDetailAndCache((prev) => ({
        ...prev,
        queries: prev.queries.map((q) => (q.id === id ? updated : q))
      }));
      setEditingQueryId(null);
      onQueriesChanged();
      onNotify?.('Query updated');
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleQuickFormatSavedQuery(q) {
    const formatted = formatSql(q.sqlText);
    if (formatted === q.sqlText) {
      onNotify?.('SQL is already formatted');
      return;
    }
    try {
      const updated = await issuesApi.updateQuery(q.id, {
        moduleId,
        issueId: detail.id,
        title: q.title,
        sqlText: formatted,
        displayOrder: q.displayOrder
      });
      updateDetailAndCache((prev) => ({
        ...prev,
        queries: prev.queries.map((item) => (item.id === q.id ? updated : item))
      }));
      onQueriesChanged();
      onNotify?.('SQL formatted & saved');
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleDeleteQuery(id) {
    try {
      await issuesApi.deleteQuery(id);
      updateDetailAndCache((prev) => ({
        ...prev,
        queries: prev.queries.filter((q) => q.id !== id)
      }));
      onQueriesChanged();
      onNotify?.('Query deleted');
    } catch (e) {
      onError(e.message);
    }
  }

  // Drag-and-drop query reordering with PostgreSQL persistence
  async function handleDropQuery(targetId) {
    if (!draggedQueryId || draggedQueryId === targetId || !detail) {
      setDraggedQueryId(null);
      setDragOverQueryId(null);
      return;
    }

    const list = [...detail.queries];
    const fromIdx = list.findIndex((q) => q.id === draggedQueryId);
    const toIdx = list.findIndex((q) => q.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    const reordered = list.map((q, idx) => ({ ...q, displayOrder: idx }));

    updateDetailAndCache((prev) => ({ ...prev, queries: reordered }));
    setDraggedQueryId(null);
    setDragOverQueryId(null);

    try {
      await Promise.all(
        reordered.map((q, idx) =>
          issuesApi.updateQuery(q.id, {
            moduleId,
            issueId: detail.id,
            title: q.title,
            sqlText: q.sqlText,
            displayOrder: idx
          })
        )
      );
      onNotify?.('Query order saved');
    } catch (e) {
      onError(e.message);
    }
  }

  function handleCopyQuery(q) {
    navigator.clipboard.writeText(q.sqlText);
    setCopiedId(q.id);
    onNotify?.('SQL copied to clipboard');
    setTimeout(() => setCopiedId((curr) => (curr === q.id ? null : curr)), 1500);
  }

  async function handleAddNote(e) {
    e.preventDefault();
    if (!detail || !noteContent.trim() || savingNote) return;
    setSavingNote(true);
    try {
      const created = await issuesApi.createNote({
        moduleId,
        issueId: detail.id,
        content: noteContent.trim()
      });
      updateDetailAndCache((prev) => ({ ...prev, notes: [...prev.notes, created] }));
      setNoteContent('');
      setShowAddNote(false);
      onNotify?.('Note added');
    } catch (e) {
      onError(e.message);
    } finally {
      setSavingNote(false);
    }
  }

  async function handleSaveNoteEdit(id) {
    try {
      const updated = await issuesApi.updateNote(id, {
        moduleId,
        issueId: detail.id,
        content: editNoteContent
      });
      updateDetailAndCache((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => (n.id === id ? updated : n))
      }));
      setEditingNoteId(null);
      onNotify?.('Note updated');
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleDeleteNote(id) {
    try {
      await issuesApi.deleteNote(id);
      updateDetailAndCache((prev) => ({
        ...prev,
        notes: prev.notes.filter((n) => n.id !== id)
      }));
      onNotify?.('Note deleted');
    } catch (e) {
      onError(e.message);
    }
  }

  const filteredIssues = issues.filter((i) => {
    if (!filterText.trim()) return true;
    const kw = filterText.toLowerCase();
    return (
      i.issueName.toLowerCase().includes(kw) ||
      i.accountName.toLowerCase().includes(kw)
    );
  });

  return (
    <div
      className={`split-layout ${isResizing ? 'resizing' : ''}`}
      style={{ gridTemplateColumns: `${sidebarWidth}px 6px 1fr` }}
    >
      <aside className="sidebar">
        <div className="sidebar-top">
          <div className="row-between">
            <span className="sidebar-label">Issues ({issues.length})</span>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => setShowNewIssue((v) => !v)}
            >
              {showNewIssue ? 'Close' : '+ New Issue'}
            </button>
          </div>

          {showNewIssue && (
            <form className="card-form compact-form" onSubmit={handleCreateIssue}>
              <input
                autoFocus
                placeholder="Account name (e.g. wmc, CareFirst)"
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
              <button className="btn btn-primary" type="submit" disabled={savingIssue}>
                {savingIssue ? 'Adding...' : 'Add Issue'}
              </button>
            </form>
          )}

          {issues.length > 0 && (
            <input
              className="sidebar-search"
              placeholder="Filter issues or account..."
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
          )}
        </div>

        <div className="issue-list">
          {filteredIssues.map((issue) => (
            <button
              key={issue.id}
              type="button"
              className={`issue-item ${detail?.id === issue.id ? 'selected' : ''}`}
              onClick={() => onSelectIssue(issue.id)}
            >
              <div className="issue-item-title">{issue.issueName}</div>
              <div className="issue-item-meta">
                <span className="account-tag">{issue.accountName}</span>
                <span>{issue.issueDate}</span>
              </div>
            </button>
          ))}
          {filteredIssues.length === 0 && (
            <p className="muted small" style={{ padding: '12px 4px' }}>
              {issues.length === 0 ? 'No issues logged yet.' : 'No issues match your filter.'}
            </p>
          )}
        </div>
      </aside>

      <div
        className="resizer"
        title="Drag to resize sidebar"
        onMouseDown={startSidebarResize}
      />

      <main className="detail-pane">
        {loadingDetail && !detail ? (
          <div className="empty-state muted">Loading issue...</div>
        ) : !detail ? (
          <div className="empty-state">
            <p className="muted">Select an issue from the left or create a new one.</p>
            <button className="btn btn-primary" onClick={() => setShowNewIssue(true)}>
              + New Issue
            </button>
          </div>
        ) : (
          <div className="detail-content">
            {editingIssue ? (
              <form className="card-form" onSubmit={handleSaveIssueEdit}>
                <h4>Edit Issue</h4>
                <div className="grid-2">
                  <input
                    value={editAccName}
                    onChange={(e) => setEditAccName(e.target.value)}
                    placeholder="Account name"
                    required
                  />
                  <input
                    type="date"
                    value={editIssDate}
                    onChange={(e) => setEditIssDate(e.target.value)}
                  />
                </div>
                <input
                  value={editIssName}
                  onChange={(e) => setEditIssName(e.target.value)}
                  placeholder="Issue title"
                  required
                />
                <div className="row-gap">
                  <button className="btn btn-primary" type="submit">Save</button>
                  <button
                    className="btn btn-secondary"
                    type="button"
                    onClick={() => setEditingIssue(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="detail-header">
                <div className="min-w-0">
                  <h2 className="detail-title">{detail.issueName}</h2>
                  <div className="meta-row">
                    <span className="meta-chip">
                      Account: <strong>{detail.accountName}</strong>
                    </span>
                    <span className="meta-chip">Date: {detail.issueDate}</span>
                    <span className="meta-chip">
                      {detail.queries.length} {detail.queries.length === 1 ? 'Query' : 'Queries'}
                    </span>
                    <span className="meta-chip">
                      {detail.notes.length} {detail.notes.length === 1 ? 'Note' : 'Notes'}
                    </span>
                  </div>
                </div>
                <div className="row-gap shrink-0">
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setEditAccName(detail.accountName);
                      setEditIssName(detail.issueName);
                      setEditIssDate(detail.issueDate);
                      setEditingIssue(true);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => handleDeleteIssue(detail.id)}
                  >
                    Delete Issue
                  </button>
                </div>
              </div>
            )}

            {/* Queries Section */}
            <section className="section-block">
              <div className="section-head">
                <div className="row-gap">
                  <h3>SQL Queries</h3>
                  <span className="count-pill">{detail.queries.length}</span>
                  {detail.queries.length > 1 && (
                    <span className="muted tiny">Drag ⋮⋮ to reorder</span>
                  )}
                </div>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowAddQuery((v) => !v)}
                >
                  {showAddQuery ? 'Hide Form' : '+ Add Query'}
                </button>
              </div>

              {detail.queries.map((q) => {
                const isEditing = editingQueryId === q.id;
                const isWrapped = !!wrappedMap[q.id];
                return (
                  <div
                    key={q.id}
                    draggable={!isEditing}
                    onDragStart={() => setDraggedQueryId(q.id)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverQueryId !== q.id) setDragOverQueryId(q.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverQueryId === q.id) setDragOverQueryId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropQuery(q.id);
                    }}
                    onDragEnd={() => {
                      setDraggedQueryId(null);
                      setDragOverQueryId(null);
                    }}
                    className={`query-card ${draggedQueryId === q.id ? 'dragging' : ''} ${
                      dragOverQueryId === q.id && draggedQueryId !== q.id ? 'drag-over' : ''
                    }`}
                  >
                    {isEditing ? (
                      <div className="stack" style={{ padding: 14 }}>
                        <input
                          value={editQueryTitle}
                          onChange={(e) => setEditQueryTitle(e.target.value)}
                          placeholder="Query title"
                        />
                        <textarea
                          rows={7}
                          className="sql-textarea"
                          value={editQuerySql}
                          onChange={(e) => setEditQuerySql(e.target.value)}
                        />
                        <div className="row-between">
                          <button
                            className="btn btn-secondary btn-sm"
                            type="button"
                            onClick={() => setEditQuerySql(formatSql(editQuerySql))}
                          >
                            Format SQL
                          </button>
                          <div className="row-gap">
                            <button
                              className="btn btn-secondary btn-sm"
                              type="button"
                              onClick={() => setEditingQueryId(null)}
                            >
                              Cancel
                            </button>
                            <button
                              className="btn btn-primary btn-sm"
                              type="button"
                              onClick={() => handleSaveQueryEdit(q.id)}
                            >
                              Save Changes
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="query-card-header">
                          <div className="row-gap min-w-0">
                            <span className="drag-handle" title="Drag to reorder">
                              ⋮⋮
                            </span>
                            <span className="sql-badge">SQL</span>
                            <strong className="query-title truncate">{q.title}</strong>
                          </div>
                          <div className="row-gap shrink-0">
                            <button
                              className={`btn-xs ${copiedId === q.id ? 'btn-xs-success' : ''}`}
                              onClick={() => handleCopyQuery(q)}
                            >
                              {copiedId === q.id ? 'Copied ✓' : 'Copy'}
                            </button>
                            <button
                              className="btn-xs"
                              onClick={() => handleQuickFormatSavedQuery(q)}
                              title="Format & save clean indentation"
                            >
                              Format
                            </button>
                            <button
                              className={`btn-xs ${isWrapped ? 'btn-xs-active' : ''}`}
                              onClick={() =>
                                setWrappedMap((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                              }
                            >
                              Wrap
                            </button>
                            <button
                              className="btn-xs"
                              onClick={() => {
                                setEditingQueryId(q.id);
                                setEditQueryTitle(q.title);
                                setEditQuerySql(q.sqlText);
                              }}
                            >
                              Edit
                            </button>
                            <button
                              className="btn-xs danger"
                              onClick={() => handleDeleteQuery(q.id)}
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                        <SqlCodeBlock sql={q.sqlText} wrapped={isWrapped} />
                      </>
                    )}
                  </div>
                );
              })}

              {showAddQuery && (
                <form className="card-form" onSubmit={handleAddQuery}>
                  <h4>+ Add SQL Query</h4>
                  <input
                    placeholder="Query title (e.g. Fetch active patients by insurance name)"
                    value={queryTitle}
                    onChange={(e) => setQueryTitle(e.target.value)}
                    required
                  />
                  <textarea
                    rows={5}
                    className="sql-textarea"
                    placeholder="SELECT * FROM ..."
                    value={querySql}
                    onChange={(e) => setQuerySql(e.target.value)}
                    required
                  />
                  <div className="row-between">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setQuerySql(formatSql(querySql))}
                    >
                      Format SQL
                    </button>
                    <div className="row-gap">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setShowAddQuery(false)}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="btn btn-primary btn-sm"
                        disabled={savingQuery}
                      >
                        {savingQuery ? 'Saving...' : 'Save Query'}
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </section>

            {/* Notes Section */}
            <section className="section-block">
              <div className="section-head">
                <div className="row-gap">
                  <h3>Notes</h3>
                  <span className="count-pill">{detail.notes.length}</span>
                </div>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowAddNote((v) => !v)}
                >
                  {showAddNote ? 'Hide Form' : '+ Add Note'}
                </button>
              </div>

              {detail.notes.map((n) => (
                <div key={n.id} className="note-card">
                  {editingNoteId === n.id ? (
                    <div className="stack">
                      <textarea
                        rows={3}
                        value={editNoteContent}
                        onChange={(e) => setEditNoteContent(e.target.value)}
                      />
                      <div className="row-gap" style={{ justifyContent: 'flex-end' }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => setEditingNoteId(null)}
                        >
                          Cancel
                        </button>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => handleSaveNoteEdit(n.id)}
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="row-between" style={{ alignItems: 'flex-start' }}>
                      <p className="note-text">{n.content}</p>
                      <div className="row-gap shrink-0">
                        <button
                          className="btn-xs"
                          onClick={() => {
                            navigator.clipboard.writeText(n.content);
                            onNotify?.('Note copied');
                          }}
                        >
                          Copy
                        </button>
                        <button
                          className="btn-xs"
                          onClick={() => {
                            setEditingNoteId(n.id);
                            setEditNoteContent(n.content);
                          }}
                        >
                          Edit
                        </button>
                        <button className="btn-xs danger" onClick={() => handleDeleteNote(n.id)}>
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {!showAddNote && detail.notes.length === 0 && (
                <p className="muted small">
                  No notes yet—click <strong>+ Add Note</strong> to save root cause or verification steps.
                </p>
              )}

              {showAddNote && (
                <form className="card-form" onSubmit={handleAddNote}>
                  <h4>+ Add Note</h4>
                  <textarea
                    rows={3}
                    placeholder="Root cause, clearinghouse portal step, or client update..."
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    required
                  />
                  <div className="row-gap" style={{ justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setShowAddNote(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={savingNote}>
                      {savingNote ? 'Saving...' : 'Save Note'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}