import { useEffect, useMemo, useRef, useState } from 'react';
import { issuesApi } from '../api/issuesApi.js';
import { formatSql } from '../utils/sqlFormat.js';
import {
  NOTE_COLORS,
  loadNoteSettings,
  parseNoteContent,
  saveNoteSettings,
  serializeNoteContent,
  sortNotes
} from '../utils/noteMeta.js';
import SqlCodeBlock from './SqlCodeBlock.jsx';
import NoteCard from './NoteCard.jsx';
import NoteEditor from './NoteEditor.jsx';

export default function IssuesWorkspace({
  moduleId,
  selectedIssueId,
  onSelectIssue,
  onQueriesChanged,
  onError,
  onNotify,
  onRequirePassword
}) {
  const [issues, setIssues] = useState([]);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [filterText, setFilterText] = useState('');
  const [showNewIssue, setShowNewIssue] = useState(false);
  const [showAddQuery, setShowAddQuery] = useState(false);
  const [showAddNote, setShowAddNote] = useState(false);

  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = Number(localStorage.getItem('opsvault_sidebar_w'));
    return saved >= 250 && saved <= 520 ? saved : 340;
  });
  const [isResizing, setIsResizing] = useState(false);

  const [accountName, setAccountName] = useState('');
  const [issueName, setIssueName] = useState('');
  const [savingIssue, setSavingIssue] = useState(false);

  const [editingIssue, setEditingIssue] = useState(false);
  const [editAccName, setEditAccName] = useState('');
  const [editIssName, setEditIssName] = useState('');
  const [editIssDate, setEditIssDate] = useState('');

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

  // Notes: drag reorder, settings, filter, color filter
  const [savingNote, setSavingNote] = useState(false);
  const [draggedNoteId, setDraggedNoteId] = useState(null);
  const [dragOverNoteId, setDragOverNoteId] = useState(null);
  const [noteFilter, setNoteFilter] = useState('');
  const [noteColorFilter, setNoteColorFilter] = useState('all');
  const [showNoteSettings, setShowNoteSettings] = useState(false);
  const [noteSettings, setNoteSettings] = useState(loadNoteSettings);

  const noteSettingsRef = useRef(null);
  const detailCacheRef = useRef(new Map());

  useEffect(() => {
    if (!showNoteSettings) return;
    function onOutside(e) {
      if (noteSettingsRef.current && !noteSettingsRef.current.contains(e.target)) {
        setShowNoteSettings(false);
      }
    }
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [showNoteSettings]);

  function updateSettings(patch) {
    setNoteSettings((prev) => {
      const next = { ...prev, ...patch };
      saveNoteSettings(next);
      return next;
    });
  }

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
    setNoteFilter('');
    setNoteColorFilter('all');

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

  // --- Queries ---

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

  // --- Notes ---

  const orderedNotes = useMemo(
    () => (detail ? sortNotes(detail.notes) : []),
    [detail]
  );

  const visibleNotes = useMemo(() => {
    return orderedNotes.filter((n) => {
      const { meta, body } = parseNoteContent(n.content);
      if (noteColorFilter !== 'all' && meta.color !== noteColorFilter) return false;
      if (noteFilter.trim()) {
        const kw = noteFilter.toLowerCase();
        return (
          meta.title.toLowerCase().includes(kw) ||
          body.toLowerCase().includes(kw)
        );
      }
      return true;
    });
  }, [orderedNotes, noteFilter, noteColorFilter]);

  async function handleCreateNote({ title, color, pinned, body }) {
    if (!detail || !body.trim() || savingNote) return;
    setSavingNote(true);
    try {
      const content = serializeNoteContent(body, {
        title,
        color,
        pinned,
        order: detail.notes.length
      });
      const created = await issuesApi.createNote({
        moduleId,
        issueId: detail.id,
        content
      });
      updateDetailAndCache((prev) => ({ ...prev, notes: [...prev.notes, created] }));
      setShowAddNote(false);
      onNotify?.('Note added');
    } catch (e) {
      onError(e.message);
    } finally {
      setSavingNote(false);
    }
  }

  async function handleSaveNoteEdit(id, content) {
    try {
      const updated = await issuesApi.updateNote(id, {
        moduleId,
        issueId: detail.id,
        content
      });
      updateDetailAndCache((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => (n.id === id ? updated : n))
      }));
      onNotify?.('Note updated');
    } catch (e) {
      onError(e.message);
      throw e;
    }
  }

  async function handleQuickUpdateNote(id, content, toastMsg = '') {
    // Optimistic update for butter-smooth color/pin/checkbox feel
    const previousNotes = detail.notes;
    updateDetailAndCache((prev) => ({
      ...prev,
      notes: prev.notes.map((n) => (n.id === id ? { ...n, content } : n))
    }));
    try {
      const updated = await issuesApi.updateNote(id, {
        moduleId,
        issueId: detail.id,
        content
      });
      updateDetailAndCache((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => (n.id === id ? updated : n))
      }));
      if (toastMsg) onNotify?.(toastMsg);
    } catch (e) {
      updateDetailAndCache((prev) => ({ ...prev, notes: previousNotes }));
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

  async function handleDropNote(targetId) {
    if (!draggedNoteId || draggedNoteId === targetId || !detail) {
      setDraggedNoteId(null);
      setDragOverNoteId(null);
      return;
    }

    const list = [...orderedNotes];
    const fromIdx = list.findIndex((n) => n.id === draggedNoteId);
    const toIdx = list.findIndex((n) => n.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const targetPinned = parseNoteContent(list[toIdx].content).meta.pinned;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);

    const changed = [];
    const nextNotes = list.map((n, idx) => {
      const parsed = parseNoteContent(n.content);
      const nextPinned = n.id === moved.id ? targetPinned : parsed.meta.pinned;
      const nextContent = serializeNoteContent(parsed.body, {
        ...parsed.meta,
        pinned: nextPinned,
        order: idx
      });
      if (nextContent !== n.content) {
        changed.push({ id: n.id, content: nextContent });
      }
      return { ...n, content: nextContent };
    });

    const prevNotes = detail.notes;
    updateDetailAndCache((prev) => ({ ...prev, notes: nextNotes }));
    setDraggedNoteId(null);
    setDragOverNoteId(null);

    if (changed.length === 0) return;

    try {
      await Promise.all(
        changed.map((item) =>
          issuesApi.updateNote(item.id, {
            moduleId,
            issueId: detail.id,
            content: item.content
          })
        )
      );
      onNotify?.('Note order saved');
    } catch (e) {
      updateDetailAndCache((prev) => ({ ...prev, notes: prevNotes }));
      onError(e.message);
    }
  }

  function handleCopyAllNotes() {
    if (!orderedNotes.length) return;
    const combined = orderedNotes
      .map((n, idx) => {
        const { meta, body } = parseNoteContent(n.content);
        const header = meta.title ? `${idx + 1}. ${meta.title}` : `Note ${idx + 1}`;
        return `${header}\n${body}`;
      })
      .join('\n\n---\n\n');
    navigator.clipboard.writeText(combined);
    onNotify?.(`Copied all ${orderedNotes.length} notes`);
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
                    onClick={() =>
                      onRequirePassword('Edit Issue', () => {
                        setEditAccName(detail.accountName);
                        setEditIssName(detail.issueName);
                        setEditIssDate(detail.issueDate);
                        setEditingIssue(true);
                      })
                    }
                  >
                    Edit
                  </button>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() =>
                      onRequirePassword(
                        'Delete Issue & All Attached Queries/Notes',
                        () => handleDeleteIssue(detail.id),
                        true
                      )
                    }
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
                              onClick={() =>
                                onRequirePassword('Edit SQL Query', () => {
                                  setEditingQueryId(q.id);
                                  setEditQueryTitle(q.title);
                                  setEditQuerySql(q.sqlText);
                                })
                              }
                            >
                              Edit
                            </button>
                            <button
                              className="btn-xs danger"
                              onClick={() =>
                                onRequirePassword(
                                  'Delete SQL Query',
                                  () => handleDeleteQuery(q.id),
                                  true
                                )
                              }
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
                  <h3>Notes &amp; Steps</h3>
                  <span className="count-pill">{detail.notes.length}</span>
                  {detail.notes.length > 1 && (
                    <span className="muted tiny">Drag ⋮⋮ to reorder</span>
                  )}
                </div>
                <div className="row-gap">
                  {detail.notes.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleCopyAllNotes}
                      title="Copy all notes in this issue"
                    >
                      Copy All
                    </button>
                  )}

                  {/* Notes & Notepad Preferences Popover */}
                  <div className="settings-wrap" ref={noteSettingsRef}>
                    <button
                      type="button"
                      className={`btn btn-secondary btn-sm ${showNoteSettings ? 'btn-active' : ''}`}
                      onClick={() => setShowNoteSettings((v) => !v)}
                    >
                      ⚙ Settings
                    </button>
                    {showNoteSettings && (
                      <div className="settings-popover">
                        <div className="settings-title">Notepad &amp; Copy Settings</div>

                        <div className="setting-row">
                          <span>Font Style</span>
                          <div className="row-gap">
                            <button
                              type="button"
                              className={`btn-xs ${
                                noteSettings.fontFamily === 'sans' ? 'btn-xs-active' : ''
                              }`}
                              onClick={() => updateSettings({ fontFamily: 'sans' })}
                            >
                              Sans
                            </button>
                            <button
                              type="button"
                              className={`btn-xs ${
                                noteSettings.fontFamily === 'mono' ? 'btn-xs-active' : ''
                              }`}
                              onClick={() => updateSettings({ fontFamily: 'mono' })}
                            >
                              Mono
                            </button>
                          </div>
                        </div>

                        <div className="setting-row">
                          <span>Text Size</span>
                          <div className="row-gap">
                            {['sm', 'md', 'lg'].map((sz) => (
                              <button
                                key={sz}
                                type="button"
                                className={`btn-xs ${
                                  noteSettings.fontSize === sz ? 'btn-xs-active' : ''
                                }`}
                                onClick={() => updateSettings({ fontSize: sz })}
                              >
                                {sz.toUpperCase()}
                              </button>
                            ))}
                          </div>
                        </div>

                        <label className="setting-toggle">
                          <input
                            type="checkbox"
                            checked={noteSettings.wordWrap}
                            onChange={(e) => updateSettings({ wordWrap: e.target.checked })}
                          />
                          <span>Word wrap long lines</span>
                        </label>

                        <label className="setting-toggle">
                          <input
                            type="checkbox"
                            checked={noteSettings.showLineCopy}
                            onChange={(e) => updateSettings({ showLineCopy: e.target.checked })}
                          />
                          <span>Show Copy button on line hover</span>
                        </label>

                        <label className="setting-toggle">
                          <input
                            type="checkbox"
                            checked={noteSettings.copyIncludeTitle}
                            onChange={(e) =>
                              updateSettings({ copyIncludeTitle: e.target.checked })
                            }
                          />
                          <span>Include note title when copying</span>
                        </label>
                      </div>
                    )}
                  </div>

                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => setShowAddNote((v) => !v)}
                  >
                    {showAddNote ? 'Hide Notepad' : '+ Add Note'}
                  </button>
                </div>
              </div>

              {/* Filter & Color Filter Row when multiple notes exist */}
              {detail.notes.length > 1 && (
                <div className="notes-filter-bar">
                  <input
                    className="notes-filter-input"
                    placeholder="Filter notes in this issue..."
                    value={noteFilter}
                    onChange={(e) => setNoteFilter(e.target.value)}
                  />
                  <div className="row-gap">
                    <button
                      type="button"
                      className={`btn-xs ${noteColorFilter === 'all' ? 'btn-xs-active' : ''}`}
                      onClick={() => setNoteColorFilter('all')}
                    >
                      All
                    </button>
                    {NOTE_COLORS.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        className={`color-dot ${noteColorFilter === c.key ? 'active' : ''}`}
                        style={{ background: c.swatch }}
                        title={`Filter: ${c.label}`}
                        onClick={() =>
                          setNoteColorFilter((curr) => (curr === c.key ? 'all' : c.key))
                        }
                      />
                    ))}
                  </div>
                </div>
              )}

              {showAddNote && (
                <NoteEditor
                  settings={noteSettings}
                  draftKey={`opsvault_note_draft_${detail.id}`}
                  submitLabel="Save Note"
                  saving={savingNote}
                  showTemplates
                  onSave={handleCreateNote}
                  onCancel={() => setShowAddNote(false)}
                  onNotify={onNotify}
                />
              )}

              <div className="notes-stack">
                {visibleNotes.map((n, idx) => (
                  <NoteCard
                    key={n.id}
                    note={n}
                    index={idx}
                    settings={noteSettings}
                    isDragging={draggedNoteId === n.id}
                    isDragOver={dragOverNoteId === n.id && draggedNoteId !== n.id}
                    onDragStart={() => setDraggedNoteId(n.id)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverNoteId !== n.id) setDragOverNoteId(n.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverNoteId === n.id) setDragOverNoteId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropNote(n.id);
                    }}
                    onDragEnd={() => {
                      setDraggedNoteId(null);
                      setDragOverNoteId(null);
                    }}
                    onSave={handleSaveNoteEdit}
                    onQuickUpdate={handleQuickUpdateNote}
                    onDelete={handleDeleteNote}
                    onNotify={onNotify}
                    onRequirePassword={onRequirePassword}
                  />
                ))}
              </div>

              {!showAddNote && detail.notes.length === 0 && (
                <div className="notes-empty">
                  <p className="muted small" style={{ margin: 0 }}>
                    No notes yet—open the Notepad to log clearinghouse rules, payer IDs, or fix checklists.
                  </p>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowAddNote(true)}
                  >
                    + Open Notepad
                  </button>
                </div>
              )}

              {detail.notes.length > 0 && visibleNotes.length === 0 && (
                <p className="muted small">No notes match your current filter.</p>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}