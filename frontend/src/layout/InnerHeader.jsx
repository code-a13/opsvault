export default function InnerHeader({
  activeModule,
  activeView,
  onSwitchView,
  onEditModule,
  onDeleteModule
}) {
  return (
    <div className="inner-header">
      <div className="row-gap min-w-0">
        <span className="module-pill">{activeModule ? activeModule.name : 'Create a Module'}</span>
        {activeModule?.description && (
          <span className="muted truncate">{activeModule.description}</span>
        )}
        {activeModule && (
          <div className="row-gap shrink-0" style={{ marginLeft: 4 }}>
            <button
              type="button"
              className="btn-xs"
              onClick={onEditModule}
              title="Edit module name or description"
            >
              Edit
            </button>
            <button
              type="button"
              className="btn-xs danger"
              onClick={onDeleteModule}
              title="Delete module (must be empty)"
            >
              Delete
            </button>
          </div>
        )}
      </div>
      <div className="segmented-tabs">
        <button
          className={`seg-tab ${activeView === 'issues' ? 'active' : ''}`}
          onClick={() => onSwitchView('issues')}
        >
          Issues
        </button>
        <button
          className={`seg-tab ${activeView === 'tables' ? 'active' : ''}`}
          onClick={() => onSwitchView('tables')}
        >
          Tables
        </button>
      </div>
    </div>
  );
}