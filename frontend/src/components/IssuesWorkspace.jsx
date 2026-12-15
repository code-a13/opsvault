import { useEffect, useMemo, useRef, useState } from 'react';
import { issuesApi } from '../api/issuesApi.js';
import { formatSql } from '../utils/sqlFormat.js';
import { countUnfilledVars, extractSqlVars, resolveSqlVars } from '../utils/sqlVars.js';
import { NOTE_COLORS, getNoteMeta, htmlToPlainText } from '../utils/noteMeta.js';
import SqlCodeBlock from './SqlCodeBlock.jsx';
import QueryVarBar from './QueryVarBar.jsx';
import QuerySqlEditor from './QuerySqlEditor.jsx';
import NoteCard from './NoteCard.jsx';
import NoteEditor from './NoteEditor.jsx';
import './IssuesWorkspace.css';

function getSqlPreviewLine(sql = '') {
  const firstMeaningful = sql
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith('--'));
  return firstMeaningful || sql.trim().slice(0, 90);
}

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

  // Workspace layout & view preferences (persisted locally)
  const [sidebarHidden, setSidebarHidden] = useState(
      () => localStorage.getItem('opsvault_sidebar_hidden') === '1'
  );
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = Number(localStorage.getItem('opsvault_sidebar_w'));
    return saved >= 240 && saved <= 500 ? saved : 310;
  });
  const [isResizing, setIsResizing] = useState(false);

  const [layoutMode, setLayoutMode] = useState(() => {
    const saved = localStorage.getItem('opsvault_issue_layout');
    return ['split', 'stacked', 'notes', 'queries'].includes(saved) ? saved : 'split';
  });
  const [lastNormalLayout, setLastNormalLayout] = useState('split');
  const [sectionOrder, setSectionOrder] = useState(() => {
    const saved = localStorage.getItem('opsvault_section_order');
    return saved === 'notes-first' ? 'notes-first' : 'queries-first';
  });
  const [splitRatio, setSplitRatio] = useState(() => {
    const saved = Number(localStorage.getItem('opsvault_split_ratio'));
    return saved >= 30 && saved <= 70 ? saved : 48;
  });
  const [isSplitting, setIsSplitting] = useState(false);

  // Issue forms
  const [accountName, setAccountName] = useState('');
  const [issueName, setIssueName] = useState('');
  const [savingIssue, setSavingIssue] = useState(false);

  const [editingIssue, setEditingIssue] = useState(false);
  const [editAccName, setEditAccName] = useState('');
  const [editIssName, setEditIssName] = useState('');
  const [editIssDate, setEditIssDate] = useState('');

  // Queries + Fill & Copy dynamic values + collapse state
  const [queryTitle, setQueryTitle] = useState('');
  const [querySql, setQuerySql] = useState('');
  const [savingQuery, setSavingQuery] = useState(false);
  const [editingQueryId, setEditingQueryId] = useState(null);
  const [editQueryTitle, setEditQueryTitle] = useState('');
  const [editQuerySql, setEditQuerySql] = useState('');
  const [wrappedMap, setWrappedMap] = useState({});
  const [collapsedQueries, setCollapsedQueries] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [varValuesByQuery, setVarValuesByQuery] = useState({});

  const [armedDragQueryId, setArmedDragQueryId] = useState(null);
  const [draggedQueryId, setDraggedQueryId] = useState(null);
  const [dragOverQueryId, setDragOverQueryId] = useState(null);

  // Notes state
  const [savingNote, setSavingNote] = useState(false);
  const [draggedNoteId, setDraggedNoteId] = useState(null);
  const [dragOverNoteId, setDragOverNoteId] = useState(null);
  const [noteFilter, setNoteFilter] = useState('');
  const [noteColorFilter, setNoteColorFilter] = useState('all');
  const [collapsedNotes, setCollapsedNotes] = useState({});

  const detailCacheRef = useRef(new Map());
  const splitContainerRef = useRef(null);

  // Reset drag arm on mouseup anywhere
  useEffect(() => {
    if (!armedDragQueryId) return;
    const clear = () => setArmedDragQueryId(null);
    window.addEventListener('mouseup', clear);
    return () => window.removeEventListener('mouseup', clear);
  }, [armedDragQueryId]);

  function changeLayoutMode(next) {
    if (next === 'split' || next === 'stacked') {
      setLastNormalLayout(next);
    }
    setLayoutMode(next);
    localStorage.setItem('opsvault_issue_layout', next);
  }

  function toggleFocusSection(target) {
    if (layoutMode === target) {
      changeLayoutMode(lastNormalLayout);
    } else {
      if (layoutMode === 'split' || layoutMode === 'stacked') {
        setLastNormalLayout(layoutMode);
      }
      changeLayoutMode(target);
    }
  }

  function toggleSectionOrder() {
    setSectionOrder((prev) => {
      const next = prev === 'queries-first' ? 'notes-first' : 'queries-first';
      localStorage.setItem('opsvault_section_order', next);
      return next;
    });
  }

  function toggleSidebar() {
    setSidebarHidden((prev) => {
      const next = !prev;
      localStorage.setItem('opsvault_sidebar_hidden', next ? '1' : '0');
      return next;
    });
  }

  function startSidebarResize(e) {
    e.preventDefault();
    setIsResizing(true);
    const startX = e.clientX;
    const startW = sidebarWidth;

    function onMove(ev) {
      const next = Math.min(500, Math.max(240, startW + (ev.clientX - startX)));
      setSidebarWidth(next);
    }
    function onUp(ev) {
      const finalW = Math.min(500, Math.max(240, startW + (ev.clientX - startX)));
      localStorage.setItem('opsvault_sidebar_w', String(finalW));
      setIsResizing(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    }

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  function startSplitResize(e) {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;
    setIsSplitting(true);
    const rect = container.getBoundingClientRect();

    function onMove(ev) {
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(70, Math.max(30, Math.round(pct)));
      setSplitRatio(clamped);
    }
    function onUp(ev) {
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(70, Math.max(30, Math.round(pct)));
      localStorage.setItem('opsvault_split_ratio', String(clamped));
      setIsSplitting(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    }

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  function copyQuick(text, label = 'Copied') {
    if (!text) return;
    navigator.clipboard
        ?.writeText(text)
        .then(() => onNotify?.(`${label}: ${text.length > 42 ? text.slice(0, 42) + '…' : text}`))
        .catch(() => onError?.('Copy failed'));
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
    setShowAddQuery(false);
    setShowAddNote(false);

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

      // Avoid vertical wall: if 3+ queries, keep #1 expanded and fold the rest cleanly
      const nextCollapsed = {};
      if (fresh.queries.length >= 3) {
        fresh.queries.forEach((q, idx) => {
          if (idx > 0) nextCollapsed[q.id] = true;
        });
      }
      setCollapsedQueries(nextCollapsed);
      setCollapsedNotes({});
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

  // --- Queries & Fill-and-Copy ---

  function setQueryVarValue(queryId, key, value) {
    setVarValuesByQuery((prev) => ({
      ...prev,
      [queryId]: { ...(prev[queryId] || {}), [key]: value }
    }));
  }

  function clearQueryVars(queryId) {
    setVarValuesByQuery((prev) => {
      const next = { ...prev };
      delete next[queryId];
      return next;
    });
  }

  function toggleQueryCollapse(id) {
    setCollapsedQueries((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function toggleAllQueriesCollapse() {
    if (!detail) return;
    const allCollapsed = detail.queries.every((q) => collapsedQueries[q.id]);
    const next = {};
    if (!allCollapsed) {
      detail.queries.forEach((q) => {
        next[q.id] = true;
      });
    }
    setCollapsedQueries(next);
  }

  async function handleAddQuery() {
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
      setCollapsedQueries((prev) => ({ ...prev, [created.id]: false }));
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
    if (!editQueryTitle.trim() || !editQuerySql.trim()) return;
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
      clearQueryVars(id);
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
      setArmedDragQueryId(null);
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
    setArmedDragQueryId(null);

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
    const values = varValuesByQuery[q.id] || {};
    const vars = extractSqlVars(q.sqlText);
    const finalSql = resolveSqlVars(q.sqlText, values);
    navigator.clipboard.writeText(finalSql);
    setCopiedId(q.id);

    if (vars.length > 0) {
      const unfilled = countUnfilledVars(q.sqlText, values);
      onNotify?.(
          unfilled > 0
              ? `Copied SQL (${unfilled} dynamic field${unfilled > 1 ? 's' : ''} still empty)`
              : 'Filled SQL copied ✓'
      );
    } else {
      onNotify?.('SQL copied');
    }
    setTimeout(() => setCopiedId((curr) => (curr === q.id ? null : curr)), 1500);
  }

  // --- Notes ---

  const orderedNotes = useMemo(() => {
    if (!detail) return [];
    return [...detail.notes].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      const oa = a.displayOrder ?? 0;
      const ob = b.displayOrder ?? 0;
      if (oa !== ob) return oa - ob;
      return a.id - b.id;
    });
  }, [detail]);

  const visibleNotes = useMemo(() => {
    return orderedNotes.filter((n) => {
      const meta = getNoteMeta(n);
      if (noteColorFilter !== 'all' && meta.color !== noteColorFilter) return false;
      if (noteFilter.trim()) {
        const kw = noteFilter.toLowerCase();
        const plain = htmlToPlainText(n.content).toLowerCase();
        return meta.title.toLowerCase().includes(kw) || plain.includes(kw);
      }
      return true;
    });
  }, [orderedNotes, noteFilter, noteColorFilter]);

  function toggleAllNotesCollapse() {
    if (!orderedNotes.length) return;
    const allCollapsed = orderedNotes.every((n) => collapsedNotes[n.id]);
    const next = {};
    if (!allCollapsed) {
      orderedNotes.forEach((n) => {
        next[n.id] = true;
      });
    }
    setCollapsedNotes(next);
  }

  async function handleCreateNote({ title, color, pinned, content }) {
    if (!detail || savingNote) return;
    setSavingNote(true);
    try {
      const created = await issuesApi.createNote({
        moduleId,
        issueId: detail.id,
        title,
        content,
        color,
        pinned,
        displayOrder: detail.notes.length
      });
      updateDetailAndCache((prev) => ({ ...prev, notes: [...prev.notes, created] }));
      setShowAddNote(false);
      onNotify?.('Note saved');
    } catch (e) {
      onError(e.message);
    } finally {
      setSavingNote(false);
    }
  }

  async function handleSaveNoteEdit(id, payload) {
    try {
      const updated = await issuesApi.updateNote(id, {
        moduleId,
        issueId: detail.id,
        ...payload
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

  async function handleQuickUpdateNote(id, payload, toastMsg = '') {
    const prevNotes = detail.notes;
    updateDetailAndCache((prev) => ({
      ...prev,
      notes: prev.notes.map((n) => (n.id === id ? { ...n, ...payload } : n))
    }));
    try {
      const updated = await issuesApi.updateNote(id, {
        moduleId,
        issueId: detail.id,
        ...payload
      });
      updateDetailAndCache((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => (n.id === id ? updated : n))
      }));
      if (toastMsg) onNotify?.(toastMsg);
    } catch (e) {
      updateDetailAndCache((prev) => ({ ...prev, notes: prevNotes }));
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

    const targetPinned = Boolean(list[toIdx].pinned);
    const [moved] = list.splice(fromIdx, 1);
    const pinChanged = Boolean(moved.pinned) !== targetPinned;
    const updatedMoved = { ...moved, pinned: targetPinned };
    list.splice(toIdx, 0, updatedMoved);

    const reordered = list.map((n, idx) => ({ ...n, displayOrder: idx }));
    const prevNotes = detail.notes;
    updateDetailAndCache((prev) => ({ ...prev, notes: reordered }));
    setDraggedNoteId(null);
    setDragOverNoteId(null);

    try {
      if (pinChanged) {
        await issuesApi.updateNote(updatedMoved.id, {
          moduleId,
          issueId: detail.id,
          title: updatedMoved.title || '',
          content: updatedMoved.content,
          color: updatedMoved.color || 'default',
          pinned: targetPinned,
          displayOrder: toIdx
        });
      }
      await issuesApi.reorderNotes(
          detail.id,
          reordered.map((n) => n.id)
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
          const meta = getNoteMeta(n);
          const body = htmlToPlainText(n.content);
          const header = meta.title ? `${idx + 1}. ${meta.title}` : `Note ${idx + 1}`;
          return `${header}\n${body}`;
        })
        .join('\n\n');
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

  const allQueriesCollapsed =
      detail?.queries?.length > 0 && detail.queries.every((q) => collapsedQueries[q.id]);
  const allNotesCollapsed =
      orderedNotes.length > 0 && orderedNotes.every((n) => collapsedNotes[n.id]);

  // --- Reusable Section Renderers ---

  function renderQueriesSection() {
    if (!detail) return null;
    const isExpandedFocus = layoutMode === 'queries';

    return (
        <section className="iw-pane-section">
          <div className="iw-pane-head">
            <div className="row-gap min-w-0">
              <h3 className="iw-pane-title">SQL Queries</h3>
              <span className="count-pill">{detail.queries.length}</span>
            </div>
            <div className="row-gap shrink-0">
              {detail.queries.length > 1 && (
                  <button
                      type="button"
                      className="btn-xs"
                      onClick={toggleAllQueriesCollapse}
                  >
                    {allQueriesCollapsed ? 'Expand All' : 'Collapse All'}
                  </button>
              )}
              <button
                  type="button"
                  className={`btn-xs ${isExpandedFocus ? 'btn-xs-active' : ''}`}
                  title={isExpandedFocus ? 'Restore layout' : 'Expand SQL section to full width'}
                  onClick={() => toggleFocusSection('queries')}
              >
                {isExpandedFocus ? '⤡ Restore' : '⤢ Expand'}
              </button>
              <button
                  type="button"
                  className={`btn btn-sm ${showAddQuery ? 'btn-secondary' : 'btn-primary'}`}
                  onClick={() => setShowAddQuery((v) => !v)}
              >
                {showAddQuery ? 'Close' : '+ Add Query'}
              </button>
            </div>
          </div>

          <div className="iw-pane-body">
            {showAddQuery && (
                <QuerySqlEditor
                    heading="+ Add SQL Query"
                    title={queryTitle}
                    sql={querySql}
                    onTitleChange={setQueryTitle}
                    onSqlChange={setQuerySql}
                    onSubmit={handleAddQuery}
                    onCancel={() => setShowAddQuery(false)}
                    submitLabel="Save Query"
                    saving={savingQuery}
                />
            )}

            {detail.queries.length === 0 && !showAddQuery && (
                <div className="iw-empty-strip">
                  <span className="muted small">No SQL queries attached to this issue.</span>
                  <button
                      type="button"
                      className="btn-xs btn-xs-active"
                      onClick={() => setShowAddQuery(true)}
                  >
                    + Add SQL Query
                  </button>
                </div>
            )}

            <div className="iw-card-stack">
              {detail.queries.map((q, idx) => {
                const isEditing = editingQueryId === q.id;
                const isWrapped = !!wrappedMap[q.id];
                const isCollapsed = !!collapsedQueries[q.id] && !isEditing;
                const qVars = varValuesByQuery[q.id] || {};
                const varList = extractSqlVars(q.sqlText);
                const hasVars = varList.length > 0;
                const unfilled = hasVars ? countUnfilledVars(q.sqlText, qVars) : 0;

                return (
                    <div
                        key={q.id}
                        draggable={!isEditing && armedDragQueryId === q.id}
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
                          setArmedDragQueryId(null);
                        }}
                        className={`query-card iw-query-card ${isCollapsed ? 'is-collapsed' : ''} ${
                            draggedQueryId === q.id ? 'dragging' : ''
                        } ${dragOverQueryId === q.id && draggedQueryId !== q.id ? 'drag-over' : ''}`}
                    >
                      {isEditing ? (
                          <div style={{ padding: 12 }}>
                            <QuerySqlEditor
                                title={editQueryTitle}
                                sql={editQuerySql}
                                onTitleChange={setEditQueryTitle}
                                onSqlChange={setEditQuerySql}
                                onSubmit={() => handleSaveQueryEdit(q.id)}
                                onCancel={() => setEditingQueryId(null)}
                                submitLabel="Save Changes"
                            />
                          </div>
                      ) : (
                          <>
                            <div
                                className="query-card-header iw-qhead"
                                onClick={() => toggleQueryCollapse(q.id)}
                            >
                              <div className="row-gap min-w-0">
                          <span
                              className="drag-handle"
                              title="Drag handle to reorder queries"
                              onMouseDown={() => setArmedDragQueryId(q.id)}
                              onClick={(e) => e.stopPropagation()}
                          >
                            ⋮⋮
                          </span>
                                <button
                                    type="button"
                                    className="iw-collapse-caret"
                                    title={isCollapsed ? 'Expand query' : 'Collapse query'}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleQueryCollapse(q.id);
                                    }}
                                >
                                  {isCollapsed ? '▸' : '▾'}
                                </button>
                                <span className="sql-badge">#{idx + 1}</span>
                                {hasVars && (
                                    <span
                                        className={`dyn-badge ${unfilled === 0 ? 'iw-dyn-ready' : ''}`}
                                        title={`${varList.length} dynamic field(s)`}
                                    >
                              {unfilled === 0 ? 'READY' : `${varList.length} VAR`}
                            </span>
                                )}
                                <strong className="query-title truncate" title={q.title}>
                                  {q.title}
                                </strong>
                              </div>

                              <div
                                  className="row-gap shrink-0"
                                  onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                    type="button"
                                    className={`btn-xs ${
                                        copiedId === q.id ? 'btn-xs-success' : 'btn-xs-active'
                                    }`}
                                    onClick={() => handleCopyQuery(q)}
                                >
                                  {copiedId === q.id ? 'Copied ✓' : hasVars ? 'Copy Filled' : 'Copy'}
                                </button>
                                {!isCollapsed && (
                                    <>
                                      <button
                                          type="button"
                                          className="btn-xs"
                                          onClick={() => handleQuickFormatSavedQuery(q)}
                                          title="Format & save clean indentation"
                                      >
                                        Format
                                      </button>
                                      <button
                                          type="button"
                                          className={`btn-xs ${isWrapped ? 'btn-xs-active' : ''}`}
                                          onClick={() =>
                                              setWrappedMap((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                                          }
                                      >
                                        Wrap
                                      </button>
                                    </>
                                )}
                                <button
                                    type="button"
                                    className="btn-xs"
                                    onClick={() =>
                                        onRequirePassword('Edit SQL Query', () => {
                                          setCollapsedQueries((prev) => ({ ...prev, [q.id]: false }));
                                          setEditingQueryId(q.id);
                                          setEditQueryTitle(q.title);
                                          setEditQuerySql(q.sqlText);
                                        })
                                    }
                                >
                                  Edit
                                </button>
                                <button
                                    type="button"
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

                            {isCollapsed ? (
                                <div
                                    className="iw-collapsed-preview"
                                    onClick={() => toggleQueryCollapse(q.id)}
                                    title="Click to expand SQL"
                                >
                                  <code className="truncate">{getSqlPreviewLine(q.sqlText)}</code>
                                </div>
                            ) : (
                                <>
                                  <QueryVarBar
                                      sql={q.sqlText}
                                      values={qVars}
                                      onChangeValue={(key, val) => setQueryVarValue(q.id, key, val)}
                                      onClearAll={() => clearQueryVars(q.id)}
                                      onCopyFilled={() => handleCopyQuery(q)}
                                      onNotify={onNotify}
                                  />
                                  <SqlCodeBlock
                                      sql={q.sqlText}
                                      varValues={qVars}
                                      wrapped={isWrapped}
                                      onNotify={onNotify}
                                  />
                                </>
                            )}
                          </>
                      )}
                    </div>
                );
              })}
            </div>
          </div>
        </section>
    );
  }

  function renderNotesSection() {
    if (!detail) return null;
    const isExpandedFocus = layoutMode === 'notes';

    return (
        <section className="iw-pane-section">
          <div className="iw-pane-head">
            <div className="row-gap min-w-0">
              <h3 className="iw-pane-title">Notes &amp; Steps</h3>
              <span className="count-pill">{detail.notes.length}</span>
            </div>
            <div className="row-gap shrink-0">
              {detail.notes.length > 1 && (
                  <button
                      type="button"
                      className="btn-xs"
                      onClick={toggleAllNotesCollapse}
                  >
                    {allNotesCollapsed ? 'Expand All' : 'Collapse All'}
                  </button>
              )}
              {detail.notes.length > 0 && (
                  <button
                      type="button"
                      className="btn-xs"
                      onClick={handleCopyAllNotes}
                      title="Copy all notes as clean text"
                  >
                    Copy All
                  </button>
              )}
              <button
                  type="button"
                  className={`btn-xs ${isExpandedFocus ? 'btn-xs-active' : ''}`}
                  title={isExpandedFocus ? 'Restore layout' : 'Expand Notes section to full width'}
                  onClick={() => toggleFocusSection('notes')}
              >
                {isExpandedFocus ? '⤡ Restore' : '⤢ Expand'}
              </button>
              <button
                  type="button"
                  className={`btn btn-sm ${showAddNote ? 'btn-secondary' : 'btn-primary'}`}
                  onClick={() => setShowAddNote((v) => !v)}
              >
                {showAddNote ? 'Close' : '+ Add Note'}
              </button>
            </div>
          </div>

          <div className="iw-pane-body">
            {showAddNote && (
                <NoteEditor
                    submitLabel="Save Note"
                    saving={savingNote}
                    showTemplates
                    onSave={handleCreateNote}
                    onCancel={() => setShowAddNote(false)}
                    onNotify={onNotify}
                />
            )}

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

            <div className="notes-stack">
              {visibleNotes.map((n, idx) => (
                  <NoteCard
                      key={n.id}
                      note={n}
                      index={idx}
                      collapsed={!!collapsedNotes[n.id]}
                      onToggleCollapse={() =>
                          setCollapsedNotes((prev) => ({ ...prev, [n.id]: !prev[n.id] }))
                      }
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
                <div className="iw-empty-strip">
              <span className="muted small">
                No notes yet—add steps, payer IDs, IPs, or checklists.
              </span>
                  <button
                      type="button"
                      className="btn-xs btn-xs-active"
                      onClick={() => setShowAddNote(true)}
                  >
                    + Add First Note
                  </button>
                </div>
            )}

            {detail.notes.length > 0 && visibleNotes.length === 0 && (
                <p className="muted small">No notes match your filter.</p>
            )}
          </div>
        </section>
    );
  }

  const firstSection =
      sectionOrder === 'queries-first' ? renderQueriesSection() : renderNotesSection();
  const secondSection =
      sectionOrder === 'queries-first' ? renderNotesSection() : renderQueriesSection();

  return (
      <div
          className={`split-layout iw-shell ${isResizing || isSplitting ? 'resizing' : ''}`}
          style={{
            gridTemplateColumns: sidebarHidden ? '1fr' : `${sidebarWidth}px 6px 1fr`
          }}
      >
        {!sidebarHidden && (
            <>
              <aside className="sidebar">
                <div className="sidebar-top">
                  <div className="row-between">
                    <span className="sidebar-label">Issues ({issues.length})</span>
                    <div className="row-gap">
                      <button
                          type="button"
                          className="btn-xs"
                          title="Hide sidebar for wider workspace"
                          onClick={toggleSidebar}
                      >
                        ◀
                      </button>
                      <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => setShowNewIssue((v) => !v)}
                      >
                        {showNewIssue ? 'Close' : '+ New Issue'}
                      </button>
                    </div>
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
            </>
        )}

        <main className="iw-detail-pane">
          {loadingDetail && !detail ? (
              <div className="empty-state muted">Loading issue...</div>
          ) : !detail ? (
              <div className="empty-state">
                {sidebarHidden && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={toggleSidebar}>
                      ▶ Show Issues ({issues.length})
                    </button>
                )}
                <p className="muted">Select an issue from the left or create a new one.</p>
                <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      if (sidebarHidden) toggleSidebar();
                      setShowNewIssue(true);
                    }}
                >
                  + New Issue
                </button>
              </div>
          ) : (
              <div className="iw-detail-wrap">
                {/* Sticky Issue Header + Workspace Layout Controls */}
                {editingIssue ? (
                    <form className="card-form iw-edit-issue-form" onSubmit={handleSaveIssueEdit}>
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
                        <button className="btn btn-primary btn-sm" type="submit">
                          Save
                        </button>
                        <button
                            className="btn btn-secondary btn-sm"
                            type="button"
                            onClick={() => setEditingIssue(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                ) : (
                    <header className="iw-header">
                      <div className="iw-header-top">
                        <div className="row-gap min-w-0">
                          {sidebarHidden && (
                              <button
                                  type="button"
                                  className="btn btn-secondary btn-sm shrink-0"
                                  onClick={toggleSidebar}
                                  title="Show Issues Sidebar"
                              >
                                ▶ Issues ({issues.length})
                              </button>
                          )}
                          <h2
                              className="iw-title"
                              title="Click to copy issue title"
                              onClick={() => copyQuick(detail.issueName, 'Title copied')}
                          >
                            {detail.issueName}
                          </h2>
                        </div>

                        <div className="row-gap shrink-0">
                          <button
                              type="button"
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
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() =>
                                  onRequirePassword(
                                      'Delete Issue & All Attached Queries/Notes',
                                      () => handleDeleteIssue(detail.id),
                                      true
                                  )
                              }
                          >
                            Delete
                          </button>
                        </div>
                      </div>

                      <div className="iw-header-bar">
                        <div className="meta-row">
                          <button
                              type="button"
                              className="meta-chip iw-copy-chip"
                              title="Click to copy account name"
                              onClick={() => copyQuick(detail.accountName, 'Account copied')}
                          >
                            Account: <strong>{detail.accountName}</strong>
                          </button>
                          <button
                              type="button"
                              className="meta-chip iw-copy-chip"
                              title="Click to copy date"
                              onClick={() => copyQuick(detail.issueDate, 'Date copied')}
                          >
                            Date: {detail.issueDate}
                          </button>
                        </div>

                        <div className="iw-view-controls">
                          <div className="iw-seg" role="tablist" aria-label="Workspace view">
                            <button
                                type="button"
                                className={`iw-seg-btn ${layoutMode === 'split' ? 'active' : ''}`}
                                onClick={() => changeLayoutMode('split')}
                                title="Side-by-side Queries & Notes"
                            >
                              Split
                            </button>
                            <button
                                type="button"
                                className={`iw-seg-btn ${layoutMode === 'stacked' ? 'active' : ''}`}
                                onClick={() => changeLayoutMode('stacked')}
                                title="Vertical stacked view"
                            >
                              Stacked
                            </button>
                            <button
                                type="button"
                                className={`iw-seg-btn ${layoutMode === 'notes' ? 'active' : ''}`}
                                onClick={() => changeLayoutMode('notes')}
                                title="Full-width Notes view"
                            >
                              Notes ({detail.notes.length})
                            </button>
                            <button
                                type="button"
                                className={`iw-seg-btn ${layoutMode === 'queries' ? 'active' : ''}`}
                                onClick={() => changeLayoutMode('queries')}
                                title="Full-width Queries view"
                            >
                              Queries ({detail.queries.length})
                            </button>
                          </div>

                          {(layoutMode === 'split' || layoutMode === 'stacked') && (
                              <button
                                  type="button"
                                  className="btn-xs"
                                  onClick={toggleSectionOrder}
                                  title="Swap Queries and Notes position"
                              >
                                ⇅ Swap
                              </button>
                          )}
                        </div>
                      </div>
                    </header>
                )}

                {/* Dynamic Workspace Body */}
                {layoutMode === 'split' && (
                    <div
                        ref={splitContainerRef}
                        className="iw-split-panes"
                        style={{
                          gridTemplateColumns: `${splitRatio}% 8px minmax(0, 1fr)`
                        }}
                    >
                      <div className="iw-split-col">{firstSection}</div>
                      <div
                          className="iw-inner-resizer"
                          title="Drag to resize Notes & Queries panes"
                          onMouseDown={startSplitResize}
                      />
                      <div className="iw-split-col">{secondSection}</div>
                    </div>
                )}

                {layoutMode === 'stacked' && (
                    <div className="iw-stacked-wrap">
                      {firstSection}
                      {secondSection}
                    </div>
                )}

                {layoutMode === 'notes' && (
                    <div className="iw-focus-wrap">{renderNotesSection()}</div>
                )}

                {layoutMode === 'queries' && (
                    <div className="iw-focus-wrap">{renderQueriesSection()}</div>
                )}
              </div>
          )}
        </main>
      </div>
  );
}
