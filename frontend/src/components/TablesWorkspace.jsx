import { useEffect, useMemo, useState } from 'react';
import { tablesApi } from '../api/tablesApi.js';

const RELATION_FILTERS = [
  { key: '', label: 'All' },
  { key: '1_TO_N', label: '1 to N' },
  { key: 'N_TO_1', label: 'N to 1' },
  { key: 'N_TO_N', label: 'N to N' }
];

export default function TablesWorkspace({ moduleId, onError }) {
  const [tables, setTables] = useState([]);
  const [allTables, setAllTables] = useState([]);
  const [mappings, setMappings] = useState([]);
  const [relationFilter, setRelationFilter] = useState('');
  const [selectedTableId, setSelectedTableId] = useState(null);

  const [showTableForm, setShowTableForm] = useState(false);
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

  async function handleCreateTable(e) {
    e.preventDefault();
    try {
      await tablesApi.createTable({ moduleId, tableName, columnsText, description });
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
    if (!confirm('Delete this table and its mappings?')) return;
    try {
      await tablesApi.deleteTable(id);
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
      loadData();
    } catch (e) {
      onError(e.message);
    }
  }

  async function handleDeleteMapping(id) {
    try {
      await tablesApi.deleteMapping(id);
      loadData();
    } catch (e) {
      onError(e.message);
    }
  }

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
        </div>
        <div className="row-gap">
          <button className="btn btn-secondary" onClick={() => setShowTableForm((v) => !v)}>
            + Add Table
          </button>
          <button className="btn btn-primary" onClick={() => setShowMapForm((v) => !v)}>
            + Add Mapping
          </button>
        </div>
      </div>

      {showTableForm && (
        <form className="card-form inline-box" onSubmit={handleCreateTable}>
          <h4>New Database Table</h4>
          <input
            placeholder="Table name (e.g. patient_registration)"
            value={tableName}
            onChange={(e) => setTableName(e.target.value)}
            required
          />
          <textarea
            rows={4}
            placeholder="One column per line (e.g.&#10;patient_id PK&#10;payer_id FK&#10;status)"
            value={columnsText}
            onChange={(e) => setColumnsText(e.target.value)}
          />
          <input
            placeholder="Short description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <button className="btn btn-primary" type="submit">Save Table</button>
        </form>
      )}

      {showMapForm && (
        <form className="card-form inline-box" onSubmit={handleCreateMapping}>
          <h4>New Table Relationship (Cross-Module Supported)</h4>
          <div className="grid-2">
            <select value={sourceTableId} onChange={(e) => setSourceTableId(e.target.value)} required>
              <option value="">Source Table...</option>
              {allTables.map((t) => (
                <option key={t.id} value={t.id}>[{t.moduleName}] {t.tableName}</option>
              ))}
            </select>
            <select value={targetTableId} onChange={(e) => setTargetTableId(e.target.value)} required>
              <option value="">Target Table...</option>
              {allTables.map((t) => (
                <option key={t.id} value={t.id}>[{t.moduleName}] {t.tableName}</option>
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
              placeholder="Join column (e.g. patient_id = service_detail.patient_id)"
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
          <button className="btn btn-primary" type="submit">Save Mapping</button>
        </form>
      )}

      <div className="table-grid">
        {tables.map((t) => {
          const isSelected = selectedTableId === t.id;
          const isHighlighted = highlightedTableIds.has(t.id);
          return (
            <div
              key={t.id}
              className={`table-card ${isSelected ? 'selected' : ''} ${isHighlighted ? 'highlighted' : ''}`}
              onClick={() => setSelectedTableId(isSelected ? null : t.id)}
            >
              <div className="row-between">
                <h4>{t.tableName}</h4>
                <button
                  className="btn-xs danger"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteTable(t.id);
                  }}
                >Delete</button>
              </div>
              {t.description && <p className="muted small">{t.description}</p>}
              <ul className="col-list">
                {t.columnsText.split('\n').filter(Boolean).map((col, idx) => (
                  <li key={idx}>{col}</li>
                ))}
              </ul>
            </div>
          );
        })}
        {tables.length === 0 && <p className="muted">No tables documented in this module yet.</p>}
      </div>

      <section className="section-block">
        <h3>Mappings ({mappings.length})</h3>
        {mappings.map((m) => (
          <div key={m.id} className="sub-card row-between">
            <div>
              <span className="badge">{m.relationType.replace(/_/g, ' ')}</span>{' '}
              <strong>[{m.sourceModuleName}] {m.sourceTableName}</strong> →{' '}
              <strong>[{m.targetModuleName}] {m.targetTableName}</strong>
              <span className="muted"> • ON {m.joinColumn}</span>
              {m.notes && <div className="muted small">{m.notes}</div>}
            </div>
            <button className="btn-xs danger" onClick={() => handleDeleteMapping(m.id)}>Delete</button>
          </div>
        ))}
        {mappings.length === 0 && <p className="muted">No relationships match the current filter.</p>}
      </section>
    </div>
  );
}