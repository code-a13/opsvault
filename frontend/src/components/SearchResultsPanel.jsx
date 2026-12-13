import { parseNoteContent } from '../utils/noteMeta.js';

export default function SearchResultsPanel({ query, results, onSelectIssue, onSelectTable, onClose }) {
  if (!results) return null;
  const total =
    results.issues.length + results.queries.length + results.notes.length + results.tables.length;

  return (
    <div className="search-panel">
      <div className="row-between">
        <strong>Global Search for "{query}" ({total} matches)</strong>
        <button className="btn-link" onClick={onClose}>Clear</button>
      </div>

      {total === 0 && <p className="muted">No matches across any module.</p>}

      {results.issues.length > 0 && (
        <section className="search-group">
          <h4>Issues</h4>
          {results.issues.map((item) => (
            <div
              key={`i-${item.id}`}
              className="search-hit"
              onClick={() => onSelectIssue(item.moduleId, item.id)}
            >
              <span className="badge">{item.moduleName}</span>
              <strong>{item.issueName}</strong>
              <span className="muted">({item.accountName} • {item.issueDate})</span>
            </div>
          ))}
        </section>
      )}

      {results.queries.length > 0 && (
        <section className="search-group">
          <h4>Queries</h4>
          {results.queries.map((item) => (
            <div
              key={`q-${item.id}`}
              className="search-hit"
              onClick={() => onSelectIssue(item.moduleId, item.issueId)}
            >
              <span className="badge">{item.moduleName}</span>
              <strong>{item.title}</strong>
              <code className="muted">{item.sqlText.slice(0, 90)}</code>
            </div>
          ))}
        </section>
      )}

      {results.notes.length > 0 && (
        <section className="search-group">
          <h4>Notes</h4>
          {results.notes.map((item) => {
            const { meta, body } = parseNoteContent(item.content);
            return (
              <div
                key={`n-${item.id}`}
                className="search-hit"
                onClick={() => onSelectIssue(item.moduleId, item.issueId)}
              >
                <span className="badge">{item.moduleName}</span>
                {meta.title && <strong>{meta.title}:</strong>}
                <span>{body.slice(0, 120)}</span>
              </div>
            );
          })}
        </section>
      )}

      {results.tables.length > 0 && (
        <section className="search-group">
          <h4>Tables</h4>
          {results.tables.map((item) => (
            <div
              key={`t-${item.id}`}
              className="search-hit"
              onClick={() => onSelectTable(item.moduleId)}
            >
              <span className="badge">{item.moduleName}</span>
              <strong>{item.tableName}</strong>
              <span className="muted">{item.description || ''}</span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}