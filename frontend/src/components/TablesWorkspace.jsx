import { useEffect, useMemo, useState } from 'react';
import { tablesApi } from '../api/tablesApi.js';
import './TablesWorkspace.css';

const RELATION_FILTERS = [
  { key: '', label: 'All' },
  { key: '1_TO_N', label: '1 : N' },
  { key: 'N_TO_1', label: 'N : 1' },
  { key: 'N_TO_N', label: 'N : N' }
];

const LINK_PALETTE = [
  { bg: '#eff6ff', border: '#93c5fd', text: '#1d4ed8', dot: '#2563eb' },
  { bg: '#ecfdf5', border: '#6ee7b7', text: '#047857', dot: '#059669' },
  { bg: '#f5f3ff', border: '#c4b5fd', text: '#6d28d9', dot: '#7c3aed' },
  { bg: '#fffbeb', border: '#fcd34d', text: '#b45309', dot: '#d97706' },
  { bg: '#fff1f2', border: '#fda4af', text: '#be123c', dot: '#e11d48' },
  { bg: '#ecfeff', border: '#67e8f9', text: '#0e7490', dot: '#0891b2' }
];

function formatRelLabel(relType = '') {
  return relType.replace(/_TO_/g, ' : ').replace(/_/g, ' ');
}

function getRelTone(relType = '') {
  if (relType === '1_TO_N') return 'rel-1n';
  if (relType === 'N_TO_1') return 'rel-n1';
  if (relType === 'N_TO_N') return 'rel-nn';
  return '';
}

function parseColumns(columnsText = '') {
  return (columnsText || '')
      .split('\n')
      .map((line) => line.replace(/^\s*[-*•]\s*/, '').trim())
      .filter(Boolean)
      .map((raw) => {
        const tokens = raw.split(/\s+/);
        const name = tokens[0] || raw;
        const rest = tokens.slice(1);
        const keys = [];
        const extraParts = [];

        for (const tok of rest) {
          const clean = tok.replace(/[(),]/g, '').toUpperCase();
          if (clean === 'PK' || clean === 'FK' || clean === 'UK') {
            if (!keys.includes(clean)) keys.push(clean);
          } else {
            extraParts.push(tok);
          }
        }

        return {
          raw,
          name,
          keys,
          extra: extraParts.join(' ')
        };
      });
}

function stripTablePrefix(expr = '') {
  const cleaned = expr.trim().replace(/^["`]|["`]$/g, '');
  const parts = cleaned.split('.');
  return parts[parts.length - 1].trim().toLowerCase();
}

function parseJoinSides(joinColumn = '') {
  const raw = (joinColumn || '').trim();
  if (!raw) return { left: '', right: '', tokens: [] };

  if (raw.includes('=')) {
    const [leftRaw, rightRaw] = raw.split('=').map((s) => s.trim());
    const left = stripTablePrefix(leftRaw);
    const right = stripTablePrefix(rightRaw);
    return {
      leftRaw,
      rightRaw,
      left,
      right,
      tokens: [left, right].filter(Boolean)
    };
  }

  const single = stripTablePrefix(raw);
  return {
    leftRaw: raw,
    rightRaw: raw,
    left: single,
    right: single,
    tokens: single ? [single] : []
  };
}

function resolveJoinColsForMapping(mapping, tableById) {
  const parsed = parseJoinSides(mapping.joinColumn);
  const srcTable = tableById.get(mapping.sourceTableId);
  const tgtTable = tableById.get(mapping.targetTableId);
  const srcCols = new Set(parseColumns(srcTable?.columnsText).map((c) => c.name.toLowerCase()));
  const tgtCols = new Set(parseColumns(tgtTable?.columnsText).map((c) => c.name.toLowerCase()));

  if (!parsed.left) {
    return { sourceCol: mapping.joinColumn || '?', targetCol: mapping.joinColumn || '?' };
  }

  if (parsed.left === parsed.right) {
    return { sourceCol: parsed.left, targetCol: parsed.right };
  }

  const leftInSrc = srcCols.has(parsed.left);
  const rightInTgt = tgtCols.has(parsed.right);
  const leftInTgt = tgtCols.has(parsed.left);
  const rightInSrc = srcCols.has(parsed.right);

  if (leftInTgt && rightInSrc && !(leftInSrc && rightInTgt)) {
    return { sourceCol: parsed.right, targetCol: parsed.left };
  }
  return { sourceCol: parsed.left, targetCol: parsed.right };
}

function buildJoinSql(selectedTables, directMappings, tableById, joinKind = 'LEFT JOIN') {
  if (selectedTables.length < 2 || directMappings.length === 0) return '';

  const selectedIds = new Set(selectedTables.map((t) => t.id));
  const degree = new Map();
  for (const t of selectedTables) degree.set(t.id, 0);
  for (const m of directMappings) {
    degree.set(m.sourceTableId, (degree.get(m.sourceTableId) || 0) + 1);
    degree.set(m.targetTableId, (degree.get(m.targetTableId) || 0) + 1);
  }

  // Anchor on the selected table with the most links
  const connectedPool = selectedTables
      .filter((t) => (degree.get(t.id) || 0) > 0)
      .sort((a, b) => (degree.get(b.id) || 0) - (degree.get(a.id) || 0));

  if (connectedPool.length === 0) return '';

  const anchor = connectedPool[0];
  const visited = new Set([anchor.id]);
  const lines = [`SELECT *`, `FROM ${anchor.tableName}`];

  let progress = true;
  while (progress) {
    progress = false;
    for (const m of directMappings) {
      const srcIn = visited.has(m.sourceTableId);
      const tgtIn = visited.has(m.targetTableId);
      if (srcIn === tgtIn) continue;

      const nextId = srcIn ? m.targetTableId : m.sourceTableId;
      if (!selectedIds.has(nextId)) continue;

      const nextTable = tableById.get(nextId);
      const srcTable = tableById.get(m.sourceTableId);
      const tgtTable = tableById.get(m.targetTableId);
      if (!nextTable || !srcTable || !tgtTable) continue;

      const { sourceCol, targetCol } = resolveJoinColsForMapping(m, tableById);
      lines.push(
          `${joinKind} ${nextTable.tableName}` +
          `\n  ON ${srcTable.tableName}.${sourceCol} = ${tgtTable.tableName}.${targetCol}`
      );
      visited.add(nextId);
      progress = true;
    }
  }

  const unlinked = selectedTables.filter((t) => !visited.has(t.id));
  if (unlinked.length > 0) {
    lines.push(`\n-- Not directly linked to this join tree: ${unlinked.map((t) => t.tableName).join(', ')}`);
  }

  return lines.join('\n') + ';';
}

function findBridgePaths(compareIds, allMappings, maxHops = 3) {
  if (compareIds.length < 2 || allMappings.length === 0) return [];

  const adj = new Map();
  for (const m of allMappings) {
    if (!adj.has(m.sourceTableId)) adj.set(m.sourceTableId, []);
    if (!adj.has(m.targetTableId)) adj.set(m.targetTableId, []);
    adj.get(m.sourceTableId).push({ nextId: m.targetTableId, mapping: m });
    adj.get(m.targetTableId).push({ nextId: m.sourceTableId, mapping: m });
  }

  const directPairs = new Set();
  for (const m of allMappings) {
    const a = Math.min(m.sourceTableId, m.targetTableId);
    const b = Math.max(m.sourceTableId, m.targetTableId);
    directPairs.add(`${a}:${b}`);
  }

  const paths = [];
  const compareSet = new Set(compareIds);

  for (let i = 0; i < compareIds.length; i++) {
    for (let j = i + 1; j < compareIds.length; j++) {
      const startId = compareIds[i];
      const endId = compareIds[j];
      const pairKey = `${Math.min(startId, endId)}:${Math.max(startId, endId)}`;
      if (directPairs.has(pairKey)) continue;

      // BFS for shortest path between startId and endId
      const queue = [[startId, [], []]];
      const visited = new Set([startId]);
      let found = null;

      while (queue.length > 0) {
        const [curr, nodePath, edgePath] = queue.shift();
        if (edgePath.length >= maxHops) continue;

        const neighbors = adj.get(curr) || [];
        for (const { nextId, mapping } of neighbors) {
          if (visited.has(nextId)) continue;
          const nextNodes = [...nodePath, nextId];
          const nextEdges = [...edgePath, mapping];
          if (nextId === endId) {
            found = {
              startId,
              endId,
              nodes: [startId, ...nextNodes],
              edges: nextEdges,
              missingBridgeIds: nextNodes.slice(0, -1).filter((id) => !compareSet.has(id))
            };
            break;
          }
          visited.add(nextId);
          queue.push([nextId, nextNodes, nextEdges]);
        }
        if (found) break;
      }

      if (found) paths.push(found);
    }
  }

  return paths;
}

export default function TablesWorkspace({ moduleId, onError, onNotify, onRequirePassword }) {
  const [tables, setTables] = useState([]);
  const [allTables, setAllTables] = useState([]);
  const [allModuleMappings, setAllModuleMappings] = useState([]);

  const [activeView, setActiveView] = useState('grid'); // 'grid' | 'compare' | 'mappings'
  const [relationFilter, setRelationFilter] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [focusedTableId, setFocusedTableId] = useState(null);
  const [compareIds, setCompareIds] = useState([]);
  const [joinKind, setJoinKind] = useState('LEFT JOIN');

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
  const [pickedSrcCol, setPickedSrcCol] = useState('');
  const [pickedTgtCol, setPickedTgtCol] = useState('');

  async function loadData() {
    try {
      const [modTables, everyTable, modMappings] = await Promise.all([
        tablesApi.getModuleTables(moduleId),
        tablesApi.getAllTables(),
        tablesApi.getModuleMappings(moduleId, '')
      ]);
      setTables(modTables);
      setAllTables(everyTable);
      setAllModuleMappings(modMappings);
    } catch (e) {
      onError(e.message);
    }
  }

  useEffect(() => {
    if (moduleId) {
      setFocusedTableId(null);
      setCompareIds([]);
      setTableSearch('');
      setShowTableForm(false);
      setShowMapForm(false);
      loadData();
    }
  }, [moduleId]);

  const tableById = useMemo(() => {
    const map = new Map();
    for (const t of allTables) map.set(t.id, t);
    for (const t of tables) map.set(t.id, t);
    return map;
  }, [tables, allTables]);

  const moduleTableIds = useMemo(() => new Set(tables.map((t) => t.id)), [tables]);

  const filteredMappings = useMemo(() => {
    let list = allModuleMappings;
    if (relationFilter) {
      list = list.filter((m) => m.relationType === relationFilter);
    }
    if (tableSearch.trim()) {
      const kw = tableSearch.toLowerCase();
      list = list.filter(
          (m) =>
              (m.sourceTableName || '').toLowerCase().includes(kw) ||
              (m.targetTableName || '').toLowerCase().includes(kw) ||
              (m.joinColumn || '').toLowerCase().includes(kw) ||
              (m.notes || '').toLowerCase().includes(kw)
      );
    }
    return list;
  }, [allModuleMappings, relationFilter, tableSearch]);

  // Precompute per-table connection metadata
  const tableConnections = useMemo(() => {
    const info = new Map();
    const ensure = (id) => {
      if (!info.has(id)) {
        info.set(id, { outgoing: [], incoming: [], all: [], neighborIds: new Set(), joinedCols: new Map() });
      }
      return info.get(id);
    };

    for (const m of allModuleMappings) {
      const src = ensure(m.sourceTableId);
      const tgt = ensure(m.targetTableId);
      src.outgoing.push(m);
      src.all.push(m);
      src.neighborIds.add(m.targetTableId);

      tgt.incoming.push(m);
      tgt.all.push(m);
      tgt.neighborIds.add(m.sourceTableId);

      const { sourceCol, targetCol } = resolveJoinColsForMapping(m, tableById);
      if (sourceCol) {
        if (!src.joinedCols.has(sourceCol)) src.joinedCols.set(sourceCol, []);
        src.joinedCols.get(sourceCol).push({ mapping: m, otherTableId: m.targetTableId, otherTableName: m.targetTableName });
      }
      if (targetCol) {
        if (!tgt.joinedCols.has(targetCol)) tgt.joinedCols.set(targetCol, []);
        tgt.joinedCols.get(targetCol).push({ mapping: m, otherTableId: m.sourceTableId, otherTableName: m.sourceTableName });
      }
    }
    return info;
  }, [allModuleMappings, tableById]);

  const focusedNeighborIds = useMemo(() => {
    if (!focusedTableId) return null;
    const ids = new Set([focusedTableId]);
    const conn = tableConnections.get(focusedTableId);
    if (conn) {
      for (const nid of conn.neighborIds) ids.add(nid);
    }
    return ids;
  }, [focusedTableId, tableConnections]);

  const relationFilterTableIds = useMemo(() => {
    if (!relationFilter) return null;
    const ids = new Set();
    for (const m of allModuleMappings) {
      if (m.relationType === relationFilter) {
        ids.add(m.sourceTableId);
        ids.add(m.targetTableId);
      }
    }
    return ids;
  }, [relationFilter, allModuleMappings]);

  const visibleTables = useMemo(() => {
    return tables.filter((t) => {
      if (relationFilterTableIds && !relationFilterTableIds.has(t.id)) {
        return false;
      }
      if (!tableSearch.trim()) return true;
      const kw = tableSearch.toLowerCase();
      return (
          t.tableName.toLowerCase().includes(kw) ||
          (t.columnsText || '').toLowerCase().includes(kw) ||
          (t.description || '').toLowerCase().includes(kw)
      );
    });
  }, [tables, tableSearch, relationFilterTableIds]);

  // Compare Workbench computations
  const selectedCompareTables = useMemo(
      () => compareIds.map((id) => tableById.get(id)).filter(Boolean),
      [compareIds, tableById]
  );

  const compareIdSet = useMemo(() => new Set(compareIds), [compareIds]);

  const directCompareMappings = useMemo(() => {
    return allModuleMappings
        .filter((m) => compareIdSet.has(m.sourceTableId) && compareIdSet.has(m.targetTableId))
        .map((m, idx) => ({
          ...m,
          linkIndex: idx + 1,
          palette: LINK_PALETTE[idx % LINK_PALETTE.length],
          resolved: resolveJoinColsForMapping(m, tableById)
        }));
  }, [allModuleMappings, compareIdSet, tableById]);

  const compareColumnBadges = useMemo(() => {
    // Map: `${tableId}:${colLower}` -> [{ linkIndex, palette, otherTableName, relationType, direction }]
    const map = new Map();
    const push = (tableId, col, item) => {
      if (!col) return;
      const key = `${tableId}:${col.toLowerCase()}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    };

    for (const dm of directCompareMappings) {
      push(dm.sourceTableId, dm.resolved.sourceCol, {
        linkIndex: dm.linkIndex,
        palette: dm.palette,
        otherTableName: dm.targetTableName,
        relationType: dm.relationType,
        direction: 'out'
      });
      push(dm.targetTableId, dm.resolved.targetCol, {
        linkIndex: dm.linkIndex,
        palette: dm.palette,
        otherTableName: dm.sourceTableName,
        relationType: dm.relationType,
        direction: 'in'
      });
    }
    return map;
  }, [directCompareMappings]);

  const bridgePaths = useMemo(
      () => findBridgePaths(compareIds, allModuleMappings, 3),
      [compareIds, allModuleMappings]
  );

  const generatedJoinSql = useMemo(
      () => buildJoinSql(selectedCompareTables, directCompareMappings, tableById, joinKind),
      [selectedCompareTables, directCompareMappings, tableById, joinKind]
  );

  const unlinkedSelectedPairs = useMemo(() => {
    if (compareIds.length < 2) return [];
    const linkedKeys = new Set();
    for (const m of directCompareMappings) {
      linkedKeys.add(`${Math.min(m.sourceTableId, m.targetTableId)}:${Math.max(m.sourceTableId, m.targetTableId)}`);
    }
    for (const bp of bridgePaths) {
      linkedKeys.add(`${Math.min(bp.startId, bp.endId)}:${Math.max(bp.startId, bp.endId)}`);
    }

    const pairs = [];
    for (let i = 0; i < compareIds.length; i++) {
      for (let j = i + 1; j < compareIds.length; j++) {
        const a = compareIds[i];
        const b = compareIds[j];
        const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
        if (!linkedKeys.has(key)) {
          const ta = tableById.get(a);
          const tb = tableById.get(b);
          if (ta && tb) pairs.push([ta, tb]);
        }
      }
    }
    return pairs;
  }, [compareIds, directCompareMappings, bridgePaths, tableById]);

  const sourceTableCols = useMemo(() => {
    const t = tableById.get(Number(sourceTableId));
    return t ? parseColumns(t.columnsText) : [];
  }, [sourceTableId, tableById]);

  const targetTableCols = useMemo(() => {
    const t = tableById.get(Number(targetTableId));
    return t ? parseColumns(t.columnsText) : [];
  }, [targetTableId, tableById]);

  function copyText(text, label = 'Copied') {
    if (!text) return;
    navigator.clipboard
        ?.writeText(text)
        .then(() => onNotify?.(`${label}: ${text.length > 44 ? text.slice(0, 44) + '…' : text}`))
        .catch(() => onError?.('Clipboard copy failed'));
  }

  function toggleCompareTable(id) {
    setCompareIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function addLinkedNeighborsToCompare() {
    setCompareIds((prev) => {
      const next = new Set(prev);
      for (const id of prev) {
        const conn = tableConnections.get(id);
        if (conn) {
          for (const nid of conn.neighborIds) next.add(nid);
        }
      }
      return Array.from(next);
    });
  }

  function openCompareWithPair(idA, idB) {
    setCompareIds(idA === idB ? [idA] : [idA, idB]);
    setActiveView('compare');
  }

  function openPrefilledMapping(srcId, tgtId) {
    setSourceTableId(String(srcId || ''));
    setTargetTableId(String(tgtId || ''));
    setPickedSrcCol('');
    setPickedTgtCol('');
    setJoinColumn('');
    setNotes('');
    setShowMapForm(true);
  }

  function handlePickJoinCol(side, colName) {
    const nextSrc = side === 'src' ? colName : pickedSrcCol;
    const nextTgt = side === 'tgt' ? colName : pickedTgtCol;
    if (side === 'src') setPickedSrcCol(colName);
    if (side === 'tgt') setPickedTgtCol(colName);

    if (nextSrc && nextTgt) {
      setJoinColumn(`${nextSrc} = ${nextTgt}`);
    } else if (nextSrc) {
      setJoinColumn(nextSrc);
    } else if (nextTgt) {
      setJoinColumn(nextTgt);
    }
  }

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
      setCompareIds((prev) => prev.filter((x) => x !== id));
      if (focusedTableId === id) setFocusedTableId(null);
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
      setPickedSrcCol('');
      setPickedTgtCol('');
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
    openPrefilledMapping(dragTableId, targetId);
    setDragTableId(null);
    setDropTableId(null);
    onNotify?.('Tables linked in form — pick join columns to save');
  }

  const focusedTable = focusedTableId ? tableById.get(focusedTableId) : null;
  const focusedMappings = useMemo(() => {
    if (!focusedTableId) return [];
    return allModuleMappings.filter(
        (m) => m.sourceTableId === focusedTableId || m.targetTableId === focusedTableId
    );
  }, [focusedTableId, allModuleMappings]);

  return (
      <div className="tw-root">
        {/* Top Toolbar */}
        <div className="tw-toolbar">
          <div className="tw-toolbar-left">
            <div className="tw-view-tabs" role="tablist" aria-label="Tables view mode">
              <button
                  type="button"
                  className={`tw-view-tab ${activeView === 'grid' ? 'active' : ''}`}
                  onClick={() => setActiveView('grid')}
              >
                Schema Cards <span className="tw-tab-count">{tables.length}</span>
              </button>
              <button
                  type="button"
                  className={`tw-view-tab ${activeView === 'compare' ? 'active' : ''}`}
                  onClick={() => setActiveView('compare')}
              >
                Compare &amp; Links
                {compareIds.length > 0 && (
                    <span className="tw-tab-count tw-tab-count-primary">{compareIds.length}</span>
                )}
              </button>
              <button
                  type="button"
                  className={`tw-view-tab ${activeView === 'mappings' ? 'active' : ''}`}
                  onClick={() => setActiveView('mappings')}
              >
                All Mappings <span className="tw-tab-count">{allModuleMappings.length}</span>
              </button>
            </div>

            {activeView !== 'compare' && (
                <>
                  <div className="tw-divider" />
                  <div className="tw-filter-pills">
                    {RELATION_FILTERS.map((f) => (
                        <button
                            key={f.key}
                            type="button"
                            className={`tw-pill ${relationFilter === f.key ? 'active' : ''}`}
                            onClick={() => setRelationFilter(f.key)}
                        >
                          {f.label}
                        </button>
                    ))}
                  </div>
                  <input
                      className="tw-search"
                      placeholder="Filter tables, columns, joins..."
                      value={tableSearch}
                      onChange={(e) => setTableSearch(e.target.value)}
                  />
                </>
            )}
          </div>

          <div className="tw-toolbar-right">
            {activeView === 'grid' && (
                <span className="tw-hint">Click to select &amp; compare • Drag card onto another to map</span>
            )}
            <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => (showTableForm ? setShowTableForm(false) : openNewTableForm())}
            >
              {showTableForm ? 'Close' : '+ Add Table'}
            </button>
            <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  if (showMapForm) {
                    setShowMapForm(false);
                  } else {
                    setPickedSrcCol('');
                    setPickedTgtCol('');
                    setShowMapForm(true);
                  }
                }}
            >
              {showMapForm ? 'Close' : '+ Add Mapping'}
            </button>
          </div>
        </div>

        {/* Add / Edit Table Form */}
        {showTableForm && (
            <form className="card-form tw-form" onSubmit={handleSaveTable}>
              <div className="row-between">
                <h4>{editingTableId ? 'Edit Database Table' : 'New Database Table'}</h4>
                <span className="muted tiny">Format columns as: column_name PK or column_name FK</span>
              </div>
              <input
                  placeholder="Table name (e.g. patient_ins_detail)"
                  value={tableName}
                  onChange={(e) => setTableName(e.target.value)}
                  required
              />
              <textarea
                  rows={5}
                  className="sql-textarea"
                  placeholder={
                    'One column per line, e.g.\nins_company_id PK\nins_company_name\nins_comp_addr_inscompany_id FK'
                  }
                  value={columnsText}
                  onChange={(e) => setColumnsText(e.target.value)}
              />
              <input
                  placeholder="Short operational description (where it lives, what flags mean...)"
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

        {/* Add Mapping Form with Quick Column Picker */}
        {showMapForm && (
            <form className="card-form tw-form" onSubmit={handleCreateMapping}>
              <div className="row-between">
                <h4>New Table Relationship (Cross-Module Supported)</h4>
                <span className="muted tiny">Pick columns below to auto-fill ON condition</span>
              </div>
              <div className="grid-2">
                <select
                    value={sourceTableId}
                    onChange={(e) => {
                      setSourceTableId(e.target.value);
                      setPickedSrcCol('');
                    }}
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
                    onChange={(e) => {
                      setTargetTableId(e.target.value);
                      setPickedTgtCol('');
                    }}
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

              {(sourceTableCols.length > 0 || targetTableCols.length > 0) && (
                  <div className="tw-col-picker-grid">
                    <div className="tw-col-picker-box">
                      <div className="tw-col-picker-label">Source Columns</div>
                      <div className="tw-col-picker-chips">
                        {sourceTableCols.map((c) => (
                            <button
                                key={c.name}
                                type="button"
                                className={`tw-col-chip ${pickedSrcCol === c.name ? 'active' : ''}`}
                                onClick={() => handlePickJoinCol('src', c.name)}
                            >
                              {c.keys.length > 0 && <span className="tw-chip-key">{c.keys[0]}</span>}
                              <span>{c.name}</span>
                            </button>
                        ))}
                        {sourceTableCols.length === 0 && (
                            <span className="muted tiny">Select source table</span>
                        )}
                      </div>
                    </div>
                    <div className="tw-col-picker-box">
                      <div className="tw-col-picker-label">Target Columns</div>
                      <div className="tw-col-picker-chips">
                        {targetTableCols.map((c) => (
                            <button
                                key={c.name}
                                type="button"
                                className={`tw-col-chip ${pickedTgtCol === c.name ? 'active' : ''}`}
                                onClick={() => handlePickJoinCol('tgt', c.name)}
                            >
                              {c.keys.length > 0 && <span className="tw-chip-key">{c.keys[0]}</span>}
                              <span>{c.name}</span>
                            </button>
                        ))}
                        {targetTableCols.length === 0 && (
                            <span className="muted tiny">Select target table</span>
                        )}
                      </div>
                    </div>
                  </div>
              )}

              <div className="grid-2">
                <select value={relationType} onChange={(e) => setRelationType(e.target.value)}>
                  <option value="1_TO_N">1 to N (One to Many)</option>
                  <option value="N_TO_1">N to 1 (Many to One)</option>
                  <option value="N_TO_N">N to N (Many to Many)</option>
                </select>
                <input
                    placeholder="Join condition (e.g. ins_company_id = ins_comp_addr_inscompany_id)"
                    value={joinColumn}
                    onChange={(e) => setJoinColumn(e.target.value)}
                    required
                />
              </div>
              <input
                  placeholder="Optional notes (e.g. Gateway DB 10.1.10.184 mapping, ported accounts only...)"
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

        {/* ================================================================ */}
        {/* VIEW 1: SCHEMA CARDS GRID                                        */}
        {/* ================================================================ */}
        {activeView === 'grid' && (
            <>
              {focusedTable && (
                  <div className="tw-focus-banner">
                    <div className="tw-focus-banner-left">
                      <span className="tw-focus-dot" />
                      <span>
                  Inspecting links for <strong>{focusedTable.tableName}</strong> ({focusedMappings.length}{' '}
                        {focusedMappings.length === 1 ? 'connection' : 'connections'})
                </span>
                    </div>
                    <div className="row-gap">
                      {focusedMappings.length > 0 && (
                          <button
                              type="button"
                              className="btn-xs btn-xs-active"
                              onClick={() => {
                                const cluster = new Set([focusedTable.id]);
                                for (const m of focusedMappings) {
                                  cluster.add(m.sourceTableId);
                                  cluster.add(m.targetTableId);
                                }
                                setCompareIds(Array.from(cluster));
                                setActiveView('compare');
                              }}
                          >
                            Compare with Linked ({(tableConnections.get(focusedTable.id)?.neighborIds.size || 0) + 1})
                          </button>
                      )}
                      <button type="button" className="btn-xs" onClick={() => setFocusedTableId(null)}>
                        Clear Focus
                      </button>
                    </div>
                  </div>
              )}

              <div className="tw-schema-grid">
                {visibleTables.map((t) => {
                  const cols = parseColumns(t.columnsText);
                  const conn = tableConnections.get(t.id);
                  const outCount = conn?.outgoing.length || 0;
                  const inCount = conn?.incoming.length || 0;
                  const totalLinks = outCount + inCount;

                  const isCompared = compareIdSet.has(t.id);
                  const isFocused = focusedTableId === t.id;
                  const isNeighbor = focusedNeighborIds ? focusedNeighborIds.has(t.id) && !isFocused : false;
                  const isDimmed = focusedNeighborIds ? !focusedNeighborIds.has(t.id) : false;
                  const isDropTarget = dropTableId === t.id && dragTableId !== t.id;

                  return (
                      <article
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
                          className={[
                            'tw-card',
                            isCompared ? 'is-selected' : '',
                            isFocused ? 'is-focused' : '',
                            isNeighbor ? 'is-neighbor' : '',
                            isDimmed ? 'is-dimmed' : '',
                            isDropTarget ? 'is-drop-target' : ''
                          ]
                              .filter(Boolean)
                              .join(' ')}
                          onClick={() => toggleCompareTable(t.id)}
                      >
                        {/* Card Header */}
                        <div className="tw-card-head">
                          <div className="tw-card-title-group">
                      <span
                          className="drag-handle"
                          title="Drag onto another table to create a mapping"
                          onClick={(e) => e.stopPropagation()}
                      >
                        ⋮⋮
                      </span>
                            <input
                                type="checkbox"
                                className="tw-card-check"
                                checked={isCompared}
                                onChange={() => toggleCompareTable(t.id)}
                                onClick={(e) => e.stopPropagation()}
                                title="Select table to compare"
                                aria-label={`Select ${t.tableName} for comparison`}
                            />
                            <button
                                type="button"
                                className="tw-table-name-btn"
                                title="Click to copy table name"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  copyText(t.tableName, 'Table copied');
                                }}
                            >
                              {t.tableName}
                            </button>
                          </div>

                          <div className="tw-card-actions" onClick={(e) => e.stopPropagation()}>
                            <button
                                type="button"
                                className="btn-xs"
                                onClick={() =>
                                    onRequirePassword(`Edit Table "${t.tableName}"`, () => openEditTableForm(t))
                                }
                            >
                              Edit
                            </button>
                            <button
                                type="button"
                                className="btn-xs danger"
                                onClick={() =>
                                    onRequirePassword(
                                        `Delete Table "${t.tableName}"`,
                                        () => handleDeleteTable(t.id),
                                        true
                                    )
                                }
                            >
                              Delete
                            </button>
                          </div>
                        </div>

                        {/* Description */}
                        {t.description && <p className="tw-card-desc">{t.description}</p>}

                        {/* Structured Columns Box */}
                        <div className="tw-cols-box" onClick={(e) => e.stopPropagation()}>
                          <div className="tw-cols-head">
                            <span>COLUMNS</span>
                            <span>{cols.length}</span>
                          </div>
                          {cols.length > 0 ? (
                              <div className="tw-cols-list">
                                {cols.map((col, idx) => {
                                  const linkedRefs = conn?.joinedCols.get(col.name.toLowerCase()) || [];
                                  return (
                                      <div
                                          key={`${col.name}-${idx}`}
                                          className={`tw-col-row ${linkedRefs.length > 0 ? 'is-linked' : ''}`}
                                          title="Click to copy column name"
                                          onClick={() => copyText(col.name, 'Column copied')}
                                      >
                                        <div className="tw-key-slot">
                                          {col.keys.length > 0 ? (
                                              col.keys.map((k) => (
                                                  <span key={k} className={`tw-key-badge key-${k.toLowerCase()}`}>
                                      {k}
                                    </span>
                                              ))
                                          ) : (
                                              <span className="tw-col-dot" />
                                          )}
                                        </div>
                                        <div className="tw-col-main">
                                          <span className="tw-col-name">{col.name}</span>
                                          {col.extra && <span className="tw-col-extra">{col.extra}</span>}
                                        </div>
                                        {linkedRefs.length > 0 && (
                                            <span
                                                className="tw-col-link-pill"
                                                title={`Linked to: ${linkedRefs.map((r) => r.otherTableName).join(', ')}`}
                                            >
                                  {linkedRefs.length} link{linkedRefs.length > 1 ? 's' : ''}
                                </span>
                                        )}
                                      </div>
                                  );
                                })}
                              </div>
                          ) : (
                              <div className="tw-cols-empty">No columns listed yet.</div>
                          )}
                        </div>

                        {/* Card Footer */}
                        <div className="tw-card-footer" onClick={(e) => e.stopPropagation()}>
                          <div className="tw-link-pills">
                            {totalLinks > 0 ? (
                                <>
                                  {outCount > 0 && <span className="tw-stat-chip chip-out">→ {outCount} out</span>}
                                  {inCount > 0 && <span className="tw-stat-chip chip-in">← {inCount} in</span>}
                                </>
                            ) : (
                                <span className="tw-stat-chip chip-none">No mappings</span>
                            )}
                          </div>

                          <div className="row-gap">
                            {totalLinks > 0 && (
                                <button
                                    type="button"
                                    className={`btn-xs ${isFocused ? 'btn-xs-active' : ''}`}
                                    onClick={() => setFocusedTableId(isFocused ? null : t.id)}
                                >
                                  {isFocused ? 'Focused' : 'Focus Links'}
                                </button>
                            )}
                          </div>
                        </div>
                      </article>
                  );
                })}
              </div>

              {visibleTables.length === 0 && (
                  <div className="tw-empty-box">
                    <p className="muted">
                      {tables.length === 0
                          ? 'No tables documented in this module yet.'
                          : 'No tables match the current filter or search.'}
                    </p>
                  </div>
              )}

              {/* Compact Mappings Preview below Grid */}
              <section className="tw-section">
                <div className="tw-section-head">
                  <div className="row-gap">
                    <h3>{focusedTable ? `Mappings for ${focusedTable.tableName}` : 'Module Mappings'}</h3>
                    <span className="count-pill">
                  {focusedTable ? focusedMappings.length : filteredMappings.length}
                </span>
                  </div>
                  {allModuleMappings.length > 0 && (
                      <button
                          type="button"
                          className="btn-link"
                          onClick={() => setActiveView('mappings')}
                      >
                        Open Full Matrix →
                      </button>
                  )}
                </div>

                <MappingsTable
                    mappings={focusedTable ? focusedMappings : filteredMappings}
                    onComparePair={openCompareWithPair}
                    onCopy={copyText}
                    onDelete={(m) =>
                        onRequirePassword('Delete Table Mapping', () => handleDeleteMapping(m.id), true)
                    }
                />
              </section>
            </>
        )}

        {/* ================================================================ */}
        {/* VIEW 2: COMPARE & LINK EXPLORER                                  */}
        {/* ================================================================ */}
        {activeView === 'compare' && (
            <div className="tw-compare-wrap">
              {/* Quick Table Selector Strip */}
              <div className="tw-picker-panel">
                <div className="tw-picker-head">
                  <div>
                    <h3 className="tw-picker-title">Select Tables to Compare &amp; Trace Connections</h3>
                    <p className="muted tiny" style={{ margin: '2px 0 0' }}>
                      Pick 2 or more tables to align their schemas side-by-side, inspect direct/bridge links, and generate JOIN SQL.
                    </p>
                  </div>
                  <div className="row-gap">
                    {compareIds.length > 0 && (
                        <button
                            type="button"
                            className="btn-xs btn-xs-active"
                            onClick={addLinkedNeighborsToCompare}
                        >
                          + Add Linked Tables
                        </button>
                    )}
                    <button
                        type="button"
                        className="btn-xs"
                        onClick={() => setCompareIds(tables.map((t) => t.id))}
                    >
                      Select All ({tables.length})
                    </button>
                    {compareIds.length > 0 && (
                        <button type="button" className="btn-xs" onClick={() => setCompareIds([])}>
                          Clear
                        </button>
                    )}
                  </div>
                </div>

                <div className="tw-picker-chips">
                  {tables.map((t) => {
                    const active = compareIdSet.has(t.id);
                    const linkCount = tableConnections.get(t.id)?.all.length || 0;
                    return (
                        <button
                            key={t.id}
                            type="button"
                            className={`tw-pick-chip ${active ? 'active' : ''}`}
                            onClick={() => toggleCompareTable(t.id)}
                        >
                          <span className="tw-pick-check">{active ? '✓' : '+'}</span>
                          <span className="tw-pick-name">{t.tableName}</span>
                          <span className="tw-pick-count">{linkCount}</span>
                        </button>
                    );
                  })}

                  {/* Show any cross-module tables that were pulled into the comparison */}
                  {selectedCompareTables
                      .filter((t) => !moduleTableIds.has(t.id))
                      .map((t) => (
                          <button
                              key={t.id}
                              type="button"
                              className="tw-pick-chip active is-cross"
                              onClick={() => toggleCompareTable(t.id)}
                          >
                            <span className="tw-pick-check">✓</span>
                            <span className="tw-pick-mod">[{t.moduleName}]</span>
                            <span className="tw-pick-name">{t.tableName}</span>
                          </button>
                      ))}
                </div>
              </div>

              {selectedCompareTables.length < 2 ? (
                  <div className="tw-empty-box tw-compare-empty">
                    <h4>Select at least 2 tables above to compare</h4>
                    <p className="muted small">
                      {selectedCompareTables.length === 1
                          ? `1 table selected (${selectedCompareTables[0].tableName}). Pick another table—or click "+ Add Linked Tables" to pull in its direct connections.`
                          : 'Click any two tables from the strip above to see how their columns connect.'}
                    </p>
                    {selectedCompareTables.length === 1 &&
                        (tableConnections.get(selectedCompareTables[0].id)?.neighborIds.size || 0) > 0 && (
                            <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={addLinkedNeighborsToCompare}
                            >
                              Auto-Load Connected Tables
                            </button>
                        )}
                  </div>
              ) : (
                  <>
                    {/* Connection Status Summary Bar */}
                    <div className="tw-summary-grid">
                      <div className="tw-summary-card">
                        <span className="tw-summary-label">Selected Tables</span>
                        <strong className="tw-summary-val">{selectedCompareTables.length}</strong>
                      </div>
                      <div className="tw-summary-card">
                        <span className="tw-summary-label">Direct Links</span>
                        <strong
                            className={`tw-summary-val ${
                                directCompareMappings.length > 0 ? 'val-good' : 'val-muted'
                            }`}
                        >
                          {directCompareMappings.length}
                        </strong>
                      </div>
                      <div className="tw-summary-card">
                        <span className="tw-summary-label">Bridge / Indirect Paths</span>
                        <strong
                            className={`tw-summary-val ${bridgePaths.length > 0 ? 'val-info' : 'val-muted'}`}
                        >
                          {bridgePaths.length}
                        </strong>
                      </div>
                      <div className="tw-summary-card">
                        <span className="tw-summary-label">Unlinked Pairs</span>
                        <strong
                            className={`tw-summary-val ${
                                unlinkedSelectedPairs.length > 0 ? 'val-warn' : 'val-good'
                            }`}
                        >
                          {unlinkedSelectedPairs.length}
                        </strong>
                      </div>
                    </div>

                    {/* Side-by-Side Aligned Schema Cards */}
                    <div
                        className={`tw-compare-grid ${
                            selectedCompareTables.length === 2
                                ? 'cols-2'
                                : selectedCompareTables.length === 3
                                    ? 'cols-3'
                                    : 'cols-many'
                        }`}
                    >
                      {selectedCompareTables.map((t) => {
                        const cols = parseColumns(t.columnsText);
                        const conn = tableConnections.get(t.id);
                        const externalNeighbors = Array.from(conn?.neighborIds || [])
                            .filter((nid) => !compareIdSet.has(nid))
                            .map((nid) => tableById.get(nid))
                            .filter(Boolean);

                        return (
                            <div key={t.id} className="tw-compare-card">
                              <div className="tw-compare-card-head">
                                <div className="min-w-0">
                                  {!moduleTableIds.has(t.id) && (
                                      <span className="tw-cross-tag">{t.moduleName}</span>
                                  )}
                                  <button
                                      type="button"
                                      className="tw-table-name-btn"
                                      title="Click to copy table name"
                                      onClick={() => copyText(t.tableName, 'Table copied')}
                                  >
                                    {t.tableName}
                                  </button>
                                </div>
                                <button
                                    type="button"
                                    className="btn-xs"
                                    title="Remove from comparison"
                                    onClick={() => toggleCompareTable(t.id)}
                                >
                                  Remove
                                </button>
                              </div>

                              {t.description && <p className="tw-compare-desc">{t.description}</p>}

                              <div className="tw-cols-box tw-compare-cols-box">
                                <div className="tw-cols-head">
                                  <span>COLUMNS</span>
                                  <span>{cols.length}</span>
                                </div>
                                <div className="tw-cols-list">
                                  {cols.map((col, idx) => {
                                    const badges =
                                        compareColumnBadges.get(`${t.id}:${col.name.toLowerCase()}`) || [];
                                    const primaryBadge = badges[0];

                                    return (
                                        <div
                                            key={`${col.name}-${idx}`}
                                            className={`tw-col-row ${badges.length > 0 ? 'is-matched-col' : ''}`}
                                            style={
                                              primaryBadge
                                                  ? {
                                                    background: primaryBadge.palette.bg,
                                                    borderColor: primaryBadge.palette.border
                                                  }
                                                  : undefined
                                            }
                                            title="Click to copy column name"
                                            onClick={() => copyText(col.name, 'Column copied')}
                                        >
                                          <div className="tw-key-slot">
                                            {col.keys.length > 0 ? (
                                                col.keys.map((k) => (
                                                    <span
                                                        key={k}
                                                        className={`tw-key-badge key-${k.toLowerCase()}`}
                                                    >
                                        {k}
                                      </span>
                                                ))
                                            ) : (
                                                <span className="tw-col-dot" />
                                            )}
                                          </div>

                                          <div className="tw-col-main">
                                            <span className="tw-col-name">{col.name}</span>
                                            {col.extra && <span className="tw-col-extra">{col.extra}</span>}
                                          </div>

                                          {badges.length > 0 && (
                                              <div className="tw-match-badges">
                                                {badges.map((b, bi) => (
                                                    <span
                                                        key={bi}
                                                        className="tw-link-num-pill"
                                                        style={{
                                                          background: b.palette.dot,
                                                          color: '#ffffff'
                                                        }}
                                                        title={`${
                                                            b.direction === 'out' ? '→' : '←'
                                                        } ${b.otherTableName} (${formatRelLabel(b.relationType)})`}
                                                    >
                                        #{b.linkIndex}
                                      </span>
                                                ))}
                                              </div>
                                          )}
                                        </div>
                                    );
                                  })}
                                  {cols.length === 0 && (
                                      <div className="tw-cols-empty">No columns documented.</div>
                                  )}
                                </div>
                              </div>

                              {externalNeighbors.length > 0 && (
                                  <div className="tw-ext-neighbors">
                                    <span className="tw-ext-label">Also linked to:</span>
                                    <div className="tw-ext-chips">
                                      {externalNeighbors.map((nt) => (
                                          <button
                                              key={nt.id}
                                              type="button"
                                              className="tw-ext-chip"
                                              title="Add this linked table to comparison"
                                              onClick={() => toggleCompareTable(nt.id)}
                                          >
                                            + {nt.tableName}
                                          </button>
                                      ))}
                                    </div>
                                  </div>
                              )}
                            </div>
                        );
                      })}
                    </div>

                    {/* Direct Relationships Visual Breakdown */}
                    <section className="tw-section">
                      <div className="tw-section-head">
                        <div className="row-gap">
                          <h3>Direct Connections Between Selected Tables</h3>
                          <span className="count-pill">{directCompareMappings.length}</span>
                        </div>
                      </div>

                      {directCompareMappings.length > 0 ? (
                          <div className="tw-link-diagram-list">
                            {directCompareMappings.map((dm) => (
                                <div
                                    key={dm.id}
                                    className="tw-link-diagram-row"
                                    style={{ borderLeftColor: dm.palette.dot }}
                                >
                                  <div className="tw-link-diagram-main">
                          <span
                              className="tw-link-num-pill lg"
                              style={{ background: dm.palette.dot, color: '#ffffff' }}
                          >
                            #{dm.linkIndex}
                          </span>

                                    <div className="tw-endpoint">
                                      <span className="tw-ep-table">{dm.sourceTableName}</span>
                                      <span className="tw-ep-dot">.</span>
                                      <code
                                          className="tw-ep-col"
                                          onClick={() => copyText(dm.resolved.sourceCol, 'Column copied')}
                                          title="Click to copy"
                                      >
                                        {dm.resolved.sourceCol}
                                      </code>
                                    </div>

                                    <div className="tw-connector">
                                      <span className="tw-conn-line" />
                                      <span className={`tw-rel-badge ${getRelTone(dm.relationType)}`}>
                              {formatRelLabel(dm.relationType)}
                            </span>
                                      <span className="tw-conn-arrow">→</span>
                                    </div>

                                    <div className="tw-endpoint">
                                      <span className="tw-ep-table">{dm.targetTableName}</span>
                                      <span className="tw-ep-dot">.</span>
                                      <code
                                          className="tw-ep-col"
                                          onClick={() => copyText(dm.resolved.targetCol, 'Column copied')}
                                          title="Click to copy"
                                      >
                                        {dm.resolved.targetCol}
                                      </code>
                                    </div>
                                  </div>

                                  <div className="tw-link-diagram-meta">
                                    {dm.notes && <span className="muted small">{dm.notes}</span>}
                                    <div className="row-gap">
                                      <button
                                          type="button"
                                          className="btn-xs"
                                          onClick={() => copyText(dm.joinColumn, 'Join condition copied')}
                                      >
                                        Copy ON
                                      </button>
                                      <button
                                          type="button"
                                          className="btn-xs danger"
                                          onClick={() =>
                                              onRequirePassword(
                                                  'Delete Table Mapping',
                                                  () => handleDeleteMapping(dm.id),
                                                  true
                                              )
                                          }
                                      >
                                        Delete
                                      </button>
                                    </div>
                                  </div>
                                </div>
                            ))}
                          </div>
                      ) : (
                          <div className="tw-inline-notice">
                            <span>No direct mappings documented between these selected tables yet.</span>
                            {compareIds.length === 2 && (
                                <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() => openPrefilledMapping(compareIds[0], compareIds[1])}
                                >
                                  + Map These Two Tables
                                </button>
                            )}
                          </div>
                      )}
                    </section>

                    {/* Bridge / Indirect Paths */}
                    {bridgePaths.length > 0 && (
                        <section className="tw-section">
                          <div className="tw-section-head">
                            <div className="row-gap">
                              <h3>Indirect Connections via Bridge Tables</h3>
                              <span className="count-pill">{bridgePaths.length}</span>
                            </div>
                          </div>
                          <div className="tw-bridge-list">
                            {bridgePaths.map((bp, idx) => (
                                <div key={idx} className="tw-bridge-card">
                                  <div className="tw-bridge-chain">
                                    {bp.nodes.map((nid, nIdx) => {
                                      const tbl = tableById.get(nid);
                                      const isSelectedNode = compareIdSet.has(nid);
                                      const edge = bp.edges[nIdx];
                                      return (
                                          <div key={`${nid}-${nIdx}`} className="tw-bridge-step">
                                <span
                                    className={`tw-bridge-node ${
                                        isSelectedNode ? 'is-selected-node' : 'is-bridge-node'
                                    }`}
                                >
                                  {tbl?.tableName || `Table #${nid}`}
                                  {!isSelectedNode && <em className="tw-bridge-tag">bridge</em>}
                                </span>
                                            {edge && (
                                                <span className="tw-bridge-edge" title={edge.joinColumn}>
                                    ── {formatRelLabel(edge.relationType)} ──
                                  </span>
                                            )}
                                          </div>
                                      );
                                    })}
                                  </div>
                                  {bp.missingBridgeIds.length > 0 && (
                                      <button
                                          type="button"
                                          className="btn-xs btn-xs-active shrink-0"
                                          onClick={() =>
                                              setCompareIds((prev) =>
                                                  Array.from(new Set([...prev, ...bp.missingBridgeIds]))
                                              )
                                          }
                                      >
                                        + Include Bridge{bp.missingBridgeIds.length > 1 ? 's' : ''}
                                      </button>
                                  )}
                                </div>
                            ))}
                          </div>
                        </section>
                    )}

                    {/* Unlinked Pairs Quick Map */}
                    {unlinkedSelectedPairs.length > 0 && (
                        <section className="tw-section">
                          <div className="tw-section-head">
                            <div className="row-gap">
                              <h3>No Documented Path Found</h3>
                              <span className="count-pill">{unlinkedSelectedPairs.length}</span>
                            </div>
                          </div>
                          <div className="tw-unlinked-list">
                            {unlinkedSelectedPairs.map(([ta, tb]) => (
                                <div key={`${ta.id}-${tb.id}`} className="tw-unlinked-row">
                        <span className="small">
                          <code>{ta.tableName}</code> and <code>{tb.tableName}</code> have no direct
                          or bridge mapping yet.
                        </span>
                                  <button
                                      type="button"
                                      className="btn-xs btn-xs-active"
                                      onClick={() => openPrefilledMapping(ta.id, tb.id)}
                                  >
                                    + Map Pair
                                  </button>
                                </div>
                            ))}
                          </div>
                        </section>
                    )}

                    {/* Auto-Generated PostgreSQL JOIN Preview */}
                    {generatedJoinSql && (
                        <section className="tw-section">
                          <div className="tw-sql-card">
                            <div className="tw-sql-head">
                              <div className="row-gap">
                                <span className="sql-badge">AUTO JOIN SQL</span>
                                <span className="muted small">Ready for psql</span>
                              </div>
                              <div className="row-gap">
                                <select
                                    className="tw-join-select"
                                    value={joinKind}
                                    onChange={(e) => setJoinKind(e.target.value)}
                                    aria-label="SQL Join Type"
                                >
                                  <option value="LEFT JOIN">LEFT JOIN</option>
                                  <option value="INNER JOIN">INNER JOIN</option>
                                  <option value="RIGHT JOIN">RIGHT JOIN</option>
                                </select>
                                <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() => copyText(generatedJoinSql, 'JOIN SQL copied')}
                                >
                                  Copy SQL
                                </button>
                              </div>
                            </div>
                            <pre className="tw-sql-pre">
                      <code>{generatedJoinSql}</code>
                    </pre>
                          </div>
                        </section>
                    )}
                  </>
              )}
            </div>
        )}

        {/* ================================================================ */}
        {/* VIEW 3: ALL MAPPINGS ALIGNED MATRIX                              */}
        {/* ================================================================ */}
        {activeView === 'mappings' && (
            <section className="tw-section">
              <div className="tw-section-head">
                <div className="row-gap">
                  <h3>All Module Relationships</h3>
                  <span className="count-pill">{filteredMappings.length}</span>
                </div>
              </div>
              <MappingsTable
                  mappings={filteredMappings}
                  onComparePair={openCompareWithPair}
                  onCopy={copyText}
                  onDelete={(m) =>
                      onRequirePassword('Delete Table Mapping', () => handleDeleteMapping(m.id), true)
                  }
              />
            </section>
        )}

        {/* Sticky Compare Selection Bar (shown in Grid view when tables are selected) */}
        {activeView === 'grid' && compareIds.length > 0 && (
            <div className="tw-floating-bar">
              <div className="tw-floating-left">
                <span className="tw-floating-count">{compareIds.length} selected</span>
                <div className="tw-floating-chips">
                  {selectedCompareTables.map((t) => (
                      <span key={t.id} className="tw-floating-chip">
                  {t.tableName}
                        <button
                            type="button"
                            className="tw-floating-x"
                            onClick={() => toggleCompareTable(t.id)}
                            aria-label={`Remove ${t.tableName}`}
                        >
                    ×
                  </button>
                </span>
                  ))}
                </div>
              </div>
              <div className="tw-floating-actions">
                <button type="button" className="btn-xs" onClick={addLinkedNeighborsToCompare}>
                  + Linked
                </button>
                <button type="button" className="btn-xs" onClick={() => setCompareIds([])}>
                  Clear
                </button>
                <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setActiveView('compare')}
                >
                  Compare &amp; Inspect Links →
                </button>
              </div>
            </div>
        )}
      </div>
  );
}

function MappingsTable({ mappings, onComparePair, onCopy, onDelete }) {
  if (mappings.length === 0) {
    return (
        <div className="tw-empty-box">
          <p className="muted small" style={{ margin: 0 }}>
            No relationships match the current filter.
          </p>
        </div>
    );
  }

  return (
      <div className="tw-map-table-wrap">
        <table className="tw-map-table">
          <thead>
          <tr>
            <th style={{ width: 88 }}>Relation</th>
            <th>Source Table</th>
            <th>Target Table</th>
            <th>Join Condition (ON)</th>
            <th>Notes</th>
            <th style={{ width: 170, textAlign: 'right' }}>Actions</th>
          </tr>
          </thead>
          <tbody>
          {mappings.map((m) => (
              <tr key={m.id}>
                <td>
                <span className={`tw-rel-badge ${getRelTone(m.relationType)}`}>
                  {formatRelLabel(m.relationType)}
                </span>
                </td>
                <td>
                  <div className="tw-map-cell-table">
                    <span className="tw-map-mod">{m.sourceModuleName}</span>
                    <strong>{m.sourceTableName}</strong>
                  </div>
                </td>
                <td>
                  <div className="tw-map-cell-table">
                    <span className="tw-map-mod">{m.targetModuleName}</span>
                    <strong>{m.targetTableName}</strong>
                  </div>
                </td>
                <td>
                  <code
                      className="tw-join-pill"
                      title="Click to copy join condition"
                      onClick={() => onCopy(m.joinColumn, 'Join condition copied')}
                  >
                    {m.joinColumn}
                  </code>
                </td>
                <td className="tw-map-notes">{m.notes || <span className="muted">—</span>}</td>
                <td style={{ textAlign: 'right' }}>
                  <div className="row-gap" style={{ justifyContent: 'flex-end' }}>
                    <button
                        type="button"
                        className="btn-xs btn-xs-active"
                        onClick={() => onComparePair(m.sourceTableId, m.targetTableId)}
                    >
                      Compare
                    </button>
                    <button type="button" className="btn-xs danger" onClick={() => onDelete(m)}>
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
          ))}
          </tbody>
        </table>
      </div>
  );
}
