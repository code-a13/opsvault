import { useCallback, useEffect, useState } from 'react';
import { modulesApi } from '../api/modulesApi.js';
import { issuesApi } from '../api/issuesApi.js';
import { searchApi } from '../api/searchApi.js';
import TopBar from './TopBar.jsx';
import InnerHeader from './InnerHeader.jsx';
import IssuesWorkspace from '../components/IssuesWorkspace.jsx';
import TablesWorkspace from '../components/TablesWorkspace.jsx';
import SearchResultsPanel from '../components/SearchResultsPanel.jsx';
import PasswordModal from '../components/PasswordModal.jsx';

export default function AppFrame() {
  const [modules, setModules] = useState([]);
  const [selectedModuleId, setSelectedModuleId] = useState(null);
  const [activeView, setActiveView] = useState('issues');
  const [selectedIssueId, setSelectedIssueId] = useState(null);
  const [moduleQueries, setModuleQueries] = useState([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);

  const [showNewModule, setShowNewModule] = useState(false);
  const [newModName, setNewModName] = useState('');
  const [newModDesc, setNewModDesc] = useState('');
  const [creatingModule, setCreatingModule] = useState(false);

  const [showEditModule, setShowEditModule] = useState(false);
  const [editModName, setEditModName] = useState('');
  const [editModDesc, setEditModDesc] = useState('');
  const [savingModule, setSavingModule] = useState(false);

  const [authPrompt, setAuthPrompt] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const notify = useCallback((message) => {
    setToast(message);
  }, []);

  const requirePassword = useCallback((title, onConfirm, isDanger = false) => {
    setAuthPrompt({ title, onConfirm, isDanger });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  async function loadModules(selectId = null) {
    try {
      const list = await modulesApi.getModules();
      setModules(list);
      if (selectId) {
        setSelectedModuleId(selectId);
      } else if (!selectedModuleId && list.length > 0) {
        setSelectedModuleId(list[0].id);
      }
    } catch (e) {
      setError(e.message);
    }
  }

  async function loadModuleQueries(modId) {
    if (!modId) return setModuleQueries([]);
    try {
      setModuleQueries(await issuesApi.getModuleQueries(modId));
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    loadModules();
  }, []);

  useEffect(() => {
    loadModuleQueries(selectedModuleId);
  }, [selectedModuleId]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setSearchResults(await searchApi.search(searchQuery.trim()));
      } catch (e) {
        setError(e.message);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  async function handleCreateModule(e) {
    e.preventDefault();
    if (!newModName.trim() || creatingModule) return;
    setCreatingModule(true);
    try {
      const created = await modulesApi.createModule({
        name: newModName.trim(),
        description: newModDesc.trim()
      });
      setNewModName('');
      setNewModDesc('');
      setShowNewModule(false);
      await loadModules(created.id);
      notify(`Module "${created.name}" created`);
    } catch (e) {
      setError(e.message);
    } finally {
      setCreatingModule(false);
    }
  }

  function handleOpenEditModule() {
    if (!activeModule) return;
    requirePassword(`Edit Module "${activeModule.name}"`, () => {
      setEditModName(activeModule.name);
      setEditModDesc(activeModule.description || '');
      setShowEditModule(true);
    });
  }

  async function handleUpdateModule(e) {
    e.preventDefault();
    if (!activeModule || !editModName.trim() || savingModule) return;
    setSavingModule(true);
    try {
      const updated = await modulesApi.updateModule(activeModule.id, {
        name: editModName.trim(),
        description: editModDesc.trim()
      });
      setModules((prev) =>
        prev
          .map((m) => (m.id === updated.id ? updated : m))
          .sort((a, b) => a.name.localeCompare(b.name))
      );
      setShowEditModule(false);
      notify(`Module "${updated.name}" updated`);
    } catch (e) {
      setError(e.message);
    } finally {
      setSavingModule(false);
    }
  }

  function handleRequestDeleteModule() {
    if (!activeModule) return;
    requirePassword(
      `Delete Module "${activeModule.name}"`,
      async () => {
        try {
          const deletedName = activeModule.name;
          await modulesApi.deleteModule(activeModule.id);
          const list = await modulesApi.getModules();
          setModules(list);
          setSelectedModuleId(list[0]?.id ?? null);
          setSelectedIssueId(null);
          notify(`Module "${deletedName}" deleted`);
        } catch (e) {
          setError(e.message);
        }
      },
      true
    );
  }

  async function handleCreateStandaloneQuery(title, sqlText) {
    try {
      await issuesApi.createQuery({ moduleId: selectedModuleId, issueId: null, title, sqlText });
      await loadModuleQueries(selectedModuleId);
    } catch (e) {
      setError(e.message);
    }
  }

  function handleJumpToIssue(modId, issueId) {
    setSelectedModuleId(modId);
    setActiveView('issues');
    setSelectedIssueId(issueId);
    setSearchQuery('');
    setSearchResults(null);
  }

  function handleJumpToTable(modId) {
    setSelectedModuleId(modId);
    setActiveView('tables');
    setSearchQuery('');
    setSearchResults(null);
  }

  const activeModule = modules.find((m) => m.id === selectedModuleId) || null;

  return (
    <div className="app-shell">
      <TopBar
        modules={modules}
        selectedModuleId={selectedModuleId}
        moduleQueries={moduleQueries}
        searchQuery={searchQuery}
        onSelectModule={(id) => {
          setSelectedModuleId(id);
          setSelectedIssueId(null);
        }}
        onOpenNewModule={() => setShowNewModule(true)}
        onSearchChange={setSearchQuery}
        onJumpToIssue={handleJumpToIssue}
        onCreateStandaloneQuery={handleCreateStandaloneQuery}
        onNotify={notify}
      />

      {error && (
        <div className="error-banner">
          <span>{error}</span>
          <button className="btn-link" onClick={() => setError('')}>
            Dismiss
          </button>
        </div>
      )}

      {showNewModule && (
        <div className="modal-backdrop" onClick={() => setShowNewModule(false)}>
          <form
            className="modal-card"
            onSubmit={handleCreateModule}
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Create New Module</h3>
            <input
              autoFocus
              placeholder="Module name (e.g. Eligibility, Claims)"
              value={newModName}
              onChange={(e) => setNewModName(e.target.value)}
              required
            />
            <input
              placeholder="Description (optional)"
              value={newModDesc}
              onChange={(e) => setNewModDesc(e.target.value)}
            />
            <div className="row-gap" style={{ justifyContent: 'flex-end', marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowNewModule(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={creatingModule}>
                {creatingModule ? 'Creating...' : 'Create Module'}
              </button>
            </div>
          </form>
        </div>
      )}

      {showEditModule && (
        <div className="modal-backdrop" onClick={() => setShowEditModule(false)}>
          <form
            className="modal-card"
            onSubmit={handleUpdateModule}
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Edit Module</h3>
            <input
              autoFocus
              placeholder="Module name"
              value={editModName}
              onChange={(e) => setEditModName(e.target.value)}
              required
            />
            <input
              placeholder="Description (optional)"
              value={editModDesc}
              onChange={(e) => setEditModDesc(e.target.value)}
            />
            <div className="row-gap" style={{ justifyContent: 'flex-end', marginTop: 4 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowEditModule(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={savingModule}>
                {savingModule ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      <PasswordModal prompt={authPrompt} onClose={() => setAuthPrompt(null)} />

      {searchResults && (
        <SearchResultsPanel
          query={searchQuery}
          results={searchResults}
          onSelectIssue={handleJumpToIssue}
          onSelectTable={handleJumpToTable}
          onClose={() => {
            setSearchQuery('');
            setSearchResults(null);
          }}
        />
      )}

      <div className="inner-frame">
        <InnerHeader
          activeModule={activeModule}
          activeView={activeView}
          onSwitchView={setActiveView}
          onEditModule={handleOpenEditModule}
          onDeleteModule={handleRequestDeleteModule}
        />

        {!selectedModuleId ? (
          <div className="empty-state">
            <p className="muted">Start by creating your first module (e.g., Eligibility or Claims).</p>
            <button className="btn btn-primary" onClick={() => setShowNewModule(true)}>
              + Create First Module
            </button>
          </div>
        ) : activeView === 'issues' ? (
          <IssuesWorkspace
            moduleId={selectedModuleId}
            selectedIssueId={selectedIssueId}
            onSelectIssue={setSelectedIssueId}
            onQueriesChanged={() => loadModuleQueries(selectedModuleId)}
            onError={setError}
            onNotify={notify}
            onRequirePassword={requirePassword}
          />
        ) : (
          <TablesWorkspace
            moduleId={selectedModuleId}
            onError={setError}
            onNotify={notify}
            onRequirePassword={requirePassword}
          />
        )}
      </div>

      {toast && <div className="toast-pill">{toast}</div>}
    </div>
  );
}