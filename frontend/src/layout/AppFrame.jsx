import { useEffect, useState } from 'react';
import { modulesApi } from '../api/modulesApi.js';
import { issuesApi } from '../api/issuesApi.js';
import { searchApi } from '../api/searchApi.js';
import TopBar from './TopBar.jsx';
import InnerHeader from './InnerHeader.jsx';
import IssuesWorkspace from '../components/IssuesWorkspace.jsx';
import TablesWorkspace from '../components/TablesWorkspace.jsx';
import SearchResultsPanel from '../components/SearchResultsPanel.jsx';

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
  const [error, setError] = useState('');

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
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  async function handleCreateModule(e) {
    e.preventDefault();
    try {
      const created = await modulesApi.createModule({ name: newModName, description: newModDesc });
      setNewModName('');
      setNewModDesc('');
      setShowNewModule(false);
      await loadModules(created.id);
    } catch (e) {
      setError(e.message);
    }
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
      />

      {error && (
        <div className="error-banner">
          <span>{error}</span>
          <button className="btn-link" onClick={() => setError('')}>Dismiss</button>
        </div>
      )}

      {showNewModule && (
        <div className="modal-backdrop">
          <form className="modal-card" onSubmit={handleCreateModule}>
            <h3>Create New Module</h3>
            <input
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
            <div className="row-gap">
              <button type="submit" className="btn btn-primary">Create</button>
              <button type="button" className="btn btn-secondary" onClick={() => setShowNewModule(false)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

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
        />

        {!selectedModuleId ? (
          <div className="empty-state">
            <p>Start by creating your first module (e.g., Eligibility or Claims).</p>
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
          />
        ) : (
          <TablesWorkspace moduleId={selectedModuleId} onError={setError} />
        )}
      </div>
    </div>
  );
}