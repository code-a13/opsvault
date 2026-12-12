import { useEffect, useMemo, useState } from 'react';
import { tablesApi } from '../api/tablesApi.js';

const RELATION_FILTERS = [
  { key: '', label: 'All' },
  { key: '1_TO_N', label: '1 to N' },
  { key: 'N_TO_1', label: 'N to 1' },
  { key: 'N_TO_N', label: 'N to N' }
];

export default function TablesWorkspace({ moduleId, onError, onNotify, onRequirePassword }) {
  const [tables, setTables] = useState([]);
  const [allTables, setAllTables] = useState([]);
  const [mappings, setMappings] = useState([]);
  const [relationFilter, setRelationFilter] = useState('');
  const [selectedTableId, setSelectedTableId] = useState(null);
  const [tableSearch, setTableSearch] = useState('');

  const [dragTableId, setDragTableId] = useState(null);
  const [dropTableId, setDropTableId] = useState(null);

  const [showTableForm, setShowTableForm] = useState(false);
  const [editingTableId, setEditingTableId] = useState(null);
  const [tableName, setTableName] = useState('');
  const [columnsText, setColumnsText] = useState('');
  const [description, setDescription] = useState('');

  const [showMapForm, setShowMapForm] = useState(false);
  const [sourceTableId, setSourceTableId] = useState('');
  const [targetTableId, setTargetTableId] = useState('');
  const [relationType, setRelationType] = useState('1_TO_N');
  const [joinColumn, setJoinColumn] = useState('');
  const [notes, setNotes] = useState('');

  async function loadData(type = relationFilter) {
    try {
      const [modTables, everyTable, modMappings] = await Promise.all([
        tablesApi.getModuleTables(moduleId),
        tablesApi.getAllTables(),
        tablesApi.getModuleMappings(moduleId, type)
      ]);
      setTables(modTables);
      setAllTables(everyTable);
      setMappings(modMappings);
    } catch (e) {
      onError(e.message);
    }
  }

  useEffect(() => {
    if (moduleId) {
      setSelectedTableId(null);
      loadData(relationFilter);
    }
  }, [moduleId, relationFilter]);

  const highlightedTableIds = useMemo(() => {
    const ids = new Set();
    const activeMappings = selectedTableId
      ? mappings.filter(
          (m) => m.sourceTableId === selectedTableId || m.targetTableId === selectedTableId
        )
      : relationFilter
      ? mappings
      : [];

    for (const m of activeMappings) {
      ids.add(m.sourceTableId);
      ids.add(m.targetTableId);
    }
    return ids;
  }, [mappings, selectedTableId, relationFilter]);

  function openNewTableForm() {
    setEditingTableId(null);
    setTableName('');
    setColumnsText('');
    setDescription('');
    setShowTableForm(true);
  }

  function openEditTableForm(t) {
    setEditingTableId(t.id);
    setTableName(t.tableName);
    setColumnsText(t.columnsText || '');
    setDescription(t.description || '');
    setShowTableForm(true);
  }

  async function handleSaveTable(e) {
    e.preventDefault();
    try {
      if (editingTableId) {
        await tablesApi.updateTable(editingTableId, { moduleId, tableName, columnsText, description });
        onNotify?.('Table updated');
      } else {
        await tablesApi.createTable({ moduleId, tableName, columnsText, description });
        onNotify?.('Table added');
      }
      setEditingTableId(null);
      setTableName('');
      setColumnsText('');
      setDescription('');
      setShowTableForm(false);
      loadData();
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleDeleteTable(id) {
    try {
      await tablesApi.deleteTable(id);
      onNotify?.('Table deleted');
      loadData();
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleCreateMapping(e) {
    e.preventDefault();
    try {
      await tablesApi.createMapping({
        sourceTableId: Number(sourceTableId),
        targetTableId: Number(targetTableId),
        relationType,
        joinColumn,
        notes
      });
      setJoinColumn('');
      setNotes('');
      setShowMapForm(false);
      onNotify?.('Mapping created');
      loadData();
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleDeleteMapping(id) {
    try {
      await tablesApi.deleteMapping(id);
      onNotify?.('Mapping deleted');
      loadData();
    } catch (e) {
      onError(e.message);
    }
  }

  function handleDropTableOnTable(targetId) {
    if (!dragTableId || dragTableId === targetId) {
      setDragTableId(null);
      setDropTableId(null);
      return;
    }
    setSourceTableId(String(dragTableId));
    setTargetTableId(String(targetId));
    setShowMapForm(true);
    setDragTableId(null);
    setDropTableId(null);
    onNotify?.('Tables linked in form—enter join column to save');
  }

  const visibleTables = tables.filter((t) => {
    if (!tableSearch.trim()) return true;
    const kw = tableSearch.toLowerCase();
    return (
      t.tableName.toLowerCase().includes(kw) ||
      (t.columnsText || '').toLowerCase().includes(kw) ||
      (t.description || '').toLowerCase().includes(kw)
    );
  });

  return (
    <div className="tables-workspace">
      <div className="row-between toolbar">
        <div className="row-gap">
          {RELATION_FILTERS.map((f) => (
            <button
              key={f.key}
              className={`pill ${relationFilter === f.key ? 'active' : ''}`}
              onClick={() => setRelationFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
          <input
            className="toolbar-search"
            placeholder="Filter tables or columns..."
            value={tableSearch}
            onChange={(e) => setTableSearch(e.target.value)}
          />
        </div>
        <div className="row-gap">
          <span className="muted tiny">Tip: Drag a table onto another to map</span>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => (showTableForm ? setShowTableForm(false) : openNewTableForm())}
          >
            {showTableForm ? 'Close' : '+ Add Table'}
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => setShowMapForm((v) => !v)}
          >
            {showMapForm ? 'Close' : '+ Add Mapping'}
          </button>
        </div>
      </div>

      {showTableForm && (
        <form className="card-form" onSubmit={handleSaveTable}>
          <h4>{editingTableId ? 'Edit Database Table' : 'New Database Table'}</h4>
          <input
            placeholder="Table name (e.g. patient_ins_detail)"
            value={tableName}
            onChange={(e) => setTableName(e.target.value)}
            required
          />
          <textarea
            rows={4}
            className="sql-textarea"
            placeholder={'One column per line (e.g.\npatient_ins_detail_patientinsuranceid PK\npatient_ins_detail_insaddressid FK)'}
            value={columnsText}
            onChange={(e) => setColumnsText(e.target.value)}
          />
          <input
            placeholder="Short description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="row-gap" style={{ justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowTableForm(false)}
            >
              Cancel
            </button>
            <button className="btn btn-primary btn-sm" type="submit">
              {editingTableId ? 'Update Table' : 'Save Table'}
            </button>
          </div>
        </form>
      )}

      {showMapForm && (
        <form className="card-form" onSubmit={handleCreateMapping}>
          <h4>New Table Relationship (Cross-Module Supported)</h4>
          <div className="grid-2">
            <select
              value={sourceTableId}
              onChange={(e) => setSourceTableId(e.target.value)}
              required
            >
              <option value="">Source Table...</option>
              {allTables.map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.moduleName}] {t.tableName}
                </option>
              ))}
            </select>
            <select
              value={targetTableId}
              onChange={(e) => setTargetTableId(e.target.value)}
              required
            >
              <option value="">Target Table...</option>
              {allTables.map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.moduleName}] {t.tableName}
                </option>
              ))}
            </select>
          </div>
          <div className="grid-2">
            <select value={relationType} onChange={(e) => setRelationType(e.target.value)}>
              <option value="1_TO_N">1 to N</option>
              <option value="N_TO_1">N to 1</option>
              <option value="N_TO_N">N to N</option>
            </select>
            <input
              placeholder="Join column (e.g. ins_comp_addr_id = patient_ins_detail_insaddressid)"
              value={joinColumn}
              onChange={(e) => setJoinColumn(e.target.value)}
              required
            />
          </div>
          <input
            placeholder="Optional notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="row-gap" style={{ justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowMapForm(false)}
            >
              Cancel
            </button>
            <button className="btn btn-primary btn-sm" type="submit">
              Save Mapping
            </button>
          </div>
        </form>
      )}

      <div className="table-grid">
        {visibleTables.map((t) => {
          const isSelected = selectedTableId === t.id;
          const isHighlighted = highlightedTableIds.has(t.id);
          const isDropTarget = dropTableId === t.id && dragTableId !== t.id;
          return (
            <div
              key={t.id}
              draggable
              onDragStart={() => setDragTableId(t.id)}
              onDragOver={(e) => {
                e.preventDefault();
                if (dropTableId !== t.id) setDropTableId(t.id);
              }}
              onDragLeave={() => {
                if (dropTableId === t.id) setDropTableId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDropTableOnTable(t.id);
              }}
              onDragEnd={() => {
                setDragTableId(null);
                setDropTableId(null);
              }}
              className={`table-card ${isSelected ? 'selected' : ''} ${
                isHighlighted ? 'highlighted' : ''
              } ${isDropTarget ? 'drag-over' : ''}`}
              onClick={() => setSelectedTableId(isSelected ? null : t.id)}
            >
              <div className="row-between">
                <div className="row-gap min-w-0">
                  <span className="drag-handle" title="Drag onto another table to map">
                    ⋮⋮
                  </span>
                  <h4 className="truncate">{t.tableName}</h4>
                </div>
                <div className="row-gap shrink-0">
                  <button
                    className="btn-xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRequirePassword(`Edit Table "${t.tableName}"`, () => openEditTableForm(t));
                    }}
                  >
                    Edit
                  </button>
                  <button
                    className="btn-xs danger"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRequirePassword(
                        `Delete Table "${t.tableName}"`,
                        () => handleDeleteTable(t.id),
                        true
                      );
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
              {t.description && <p className="muted small" style={{ margin: '6px 0 0' }}>{t.description}</p>}
              <ul className="col-list">
                {t.columnsText
                  .split('\n')
                  .filter(Boolean)
                  .map((col, idx) => (
                    <li key={idx}>{col}</li>
                  ))}
              </ul>
            </div>
          );
        })}
        {visibleTables.length === 0 && (
          <p className="muted small">No tables documented in this module yet.</p>
        )}
      </div>

      <section className="section-block">
        <div className="section-head">
          <div className="row-gap">
            <h3>Mappings</h3>
            <span className="count-pill">{mappings.length}</span>
          </div>
        </div>
        {mappings.map((m) => (
          <div key={m.id} className="note-card row-between">
            <div>
              <span className="badge">{m.relationType.replace(/_/g, ' ')}</span>{' '}
              <strong>
                [{m.sourceModuleName}] {m.sourceTableName}
              </strong>{' '}
              →{' '}
              <strong>
                [{m.targetModuleName}] {m.targetTableName}
              </strong>
              <span className="muted"> • ON </span>
              <code className="inline-code">{m.joinColumn}</code>
              {m.notes && <div className="muted small" style={{ marginTop: 4 }}>{m.notes}</div>}
            </div>
            <button
              className="btn-xs danger"
              onClick={() =>
                onRequirePassword(
                  'Delete Table Mapping',
                  () => handleDeleteMapping(m.id),
                  true
                )
              }
            >
              Delete
            </button>
          </div>
        ))}
        {mappings.length === 0 && (
          <p className="muted small">No relationships match the current filter.</p>
        )}
      </section>
    </div>
  );
}