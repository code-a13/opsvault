export default function InnerHeader({ activeModule, activeView, onSwitchView }) {
  return (
    <div className="inner-header">
      <div className="row-gap min-w-0">
        <span className="module-pill">{activeModule ? activeModule.name : 'Create a Module'}</span>
        {activeModule?.description && (
          <span className="muted truncate">{activeModule.description}</span>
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