export default function InnerHeader({ activeModule, activeView, onSwitchView }) {
  return (
    <div className="inner-header">
      <div className="row-gap">
        <span className="module-pill">{activeModule ? activeModule.name : 'Create a Module'}</span>
        {activeModule?.description && <span className="muted">{activeModule.description}</span>}
      </div>
      <div className="tabs">
        <button
          className={`tab ${activeView === 'issues' ? 'active' : ''}`}
          onClick={() => onSwitchView('issues')}
        >
          Issues
        </button>
        <button
          className={`tab ${activeView === 'tables' ? 'active' : ''}`}
          onClick={() => onSwitchView('tables')}
        >
          Tables
        </button>
      </div>
    </div>
  );
}