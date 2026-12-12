import { useEffect, useState } from 'react';

const ADMIN_PASSWORD = import.meta.env.VITE_ADMIN_PASSWORD || 'opsvault123';

export default function PasswordModal({ prompt, onClose }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!prompt) return;
    setPassword('');
    setError('');
  }, [prompt]);

  useEffect(() => {
    if (!prompt) return;
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [prompt, onClose]);

  if (!prompt) return null;

  function handleSubmit(e) {
    e.preventDefault();
    if (password === ADMIN_PASSWORD) {
      const action = prompt.onConfirm;
      onClose();
      action();
    } else {
      setError('Incorrect password. Try again.');
      setPassword('');
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal-card"
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row-between">
          <h3>{prompt.title}</h3>
          <span className={`badge ${prompt.isDanger ? 'badge-danger' : ''}`}>
            {prompt.isDanger ? 'Protected Delete' : 'Protected Edit'}
          </span>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          Enter admin password to continue.
        </p>
        <input
          autoFocus
          type="password"
          placeholder="Enter password..."
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (error) setError('');
          }}
          required
        />
        {error && <div className="auth-error">{error}</div>}
        <div className="row-gap" style={{ justifyContent: 'flex-end', marginTop: 4 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className={`btn btn-sm ${prompt.isDanger ? 'btn-danger' : 'btn-primary'}`}
          >
            {prompt.isDanger ? 'Confirm Delete' : 'Unlock & Edit'}
          </button>
        </div>
      </form>
    </div>
  );
}