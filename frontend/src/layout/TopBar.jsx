import { useEffect, useRef, useState } from 'react';
import SqlCodeBlock from '../components/SqlCodeBlock.jsx';
import QueryVarBar from '../components/QueryVarBar.jsx';
import { countUnfilledVars, extractSqlVars, resolveSqlVars } from '../utils/sqlVars.js';

export default function TopBar({
  modules,
  selectedModuleId,
  moduleQueries,
  searchQuery,
  onSelectModule,
  onOpenNewModule,
  onSearchChange,
  onJumpToIssue,
  onCreateStandaloneQuery,
  onNotify
}) {
  const [showQueries, setShowQueries] = useState(false);
  const [queryFilter, setQueryFilter] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newSql, setNewSql] = useState('');
  const [saving, setSaving] = useState(false);
  const [dropdownVarValues, setDropdownVarValues] = useState({});

  const searchRef = useRef(null);
  const dropdownRef = useRef(null);

  useEffect(() => {
    function onKeyDown(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (
        e.key === '/' &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'Escape') {
        setShowQueries(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!showQueries) return;
    function onClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setShowQueries(false);
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [showQueries]);

  async function handleAddStandalone(e) {
    e.preventDefault();
    if (!newTitle.trim() || !newSql.trim() || saving) return;
    setSaving(true);
    try {
      await onCreateStandaloneQuery(newTitle.trim(), newSql.trim());
      setNewTitle('');
      setNewSql('');
      onNotify?.('Utility query saved');
    } finally {
      setSaving(false);
    }
  }

  function handleCopyDropdownQuery(q) {
    const vals = dropdownVarValues[q.id] || {};
    const vars = extractSqlVars(q.sqlText);
    const resolved = resolveSqlVars(q.sqlText, vals);
    navigator.clipboard.writeText(resolved);
    if (vars.length > 0) {
      const unfilled = countUnfilledVars(q.sqlText, vals);
      onNotify?.(
        unfilled > 0 ? `Copied SQL (${unfilled} field empty)` : 'Filled SQL copied ✓'
      );
    } else {
      onNotify?.('SQL copied');
    }
  }

  const filteredQueries = moduleQueries.filter((q) => {
    if (!queryFilter.trim()) return true;
    const kw = queryFilter.toLowerCase();
    return q.title.toLowerCase().includes(kw) || q.sqlText.toLowerCase().includes(kw);
  });

  return (
    <header className="topbar">
      <div className="topbar-left">
        <span className="brand">
          <span className="brand-dot" />
          OpsVault
        </span>
        <div className="divider-v" />
        <select
          value={selectedModuleId || ''}
          onChange={(e) => onSelectModule(Number(e.target.value))}
          className="select module-select"
        >
          {modules.length === 0 && <option value="">No modules yet</option>}
          {modules.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <button className="btn btn-secondary" onClick={onOpenNewModule}>
          + Module
        </button>
      </div>

      <div className="topbar-right">
        <div className="dropdown-wrap" ref={dropdownRef}>
          <button
            className={`btn btn-secondary ${showQueries ? 'btn-active' : ''}`}
            disabled={!selectedModuleId}
            onClick={() => setShowQueries((v) => !v)}
          >
            Queries related
            <span className="count-pill">{moduleQueries.length}</span>
          </button>

          {showQueries && (
            <div className="dropdown-panel">
              <div className="dropdown-head">
                <strong>Module Queries ({moduleQueries.length})</strong>
                <button className="btn-link" onClick={() => setShowQueries(false)}>
                  Close
                </button>
              </div>

              {moduleQueries.length > 0 && (
                <input
                  className="dropdown-filter"
                  placeholder="Filter module queries..."
                  value={queryFilter}
                  onChange={(e) => setQueryFilter(e.target.value)}
                />
              )}

              <div className="dropdown-list">
                {filteredQueries.length === 0 && (
                  <p className="muted small">No matching queries in this module.</p>
                )}
                {filteredQueries.map((q) => {
                  const qVals = dropdownVarValues[q.id] || {};
                  return (
                    <div key={q.id} className="dropdown-item">
                      <div className="row-between">
                        <strong className="truncate">{q.title}</strong>
                        <span className="badge">{q.issueId ? `Issue #${q.issueId}` : 'Utility'}</span>
                      </div>
                      <QueryVarBar
                        compact
                        sql={q.sqlText}
                        values={qVals}
                        onChangeValue={(key, val) =>
                          setDropdownVarValues((prev) => ({
                            ...prev,
                            [q.id]: { ...(prev[q.id] || {}), [key]: val }
                          }))
                        }
                        onClearAll={() =>
                          setDropdownVarValues((prev) => {
                            const next = { ...prev };
                            delete next[q.id];
                            return next;
                          })
                        }
                        onCopyFilled={() => handleCopyDropdownQuery(q)}
                        onNotify={onNotify}
                      />
                      <SqlCodeBlock sql={q.sqlText} varValues={qVals} compact />
                      <div className="row-gap" style={{ marginTop: 6 }}>
                        <button className="btn-xs" onClick={() => handleCopyDropdownQuery(q)}>
                          Copy SQL
                        </button>
                        {q.issueId && (
                          <button
                            className="btn-xs"
                            onClick={() => {
                              onJumpToIssue(q.moduleId, q.issueId);
                              setShowQueries(false);
                            }}
                          >
                            Open Issue →
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form className="standalone-form" onSubmit={handleAddStandalone}>
                <strong>+ Standalone Utility Query</strong>
                <input
                  placeholder="Query title"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  required
                />
                <textarea
                  rows={2}
                  className="sql-textarea"
                  placeholder="SELECT * FROM ... WHERE ins_company_name ILIKE '{{ins_company_name}}';"
                  value={newSql}
                  onChange={(e) => setNewSql(e.target.value)}
                  required
                />
                <button className="btn btn-primary" type="submit" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Utility Query'}
                </button>
              </form>
            </div>
          )}
        </div>

        <div className="search-box">
          <input
            ref={searchRef}
            className="search-input"
            type="search"
            placeholder="Search across all modules..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {!searchQuery && <kbd className="kbd-hint">/</kbd>}
        </div>
      </div>
    </header>
  );
}