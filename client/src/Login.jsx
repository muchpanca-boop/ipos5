
import { useState } from 'react';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export default function Login({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Login gagal');
      }

      onLogin(data);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#f3f0ff',
      padding: 20
    }}>
      <form onSubmit={handleSubmit} style={{
        width: '100%',
        maxWidth: 380,
        background: '#fff',
        padding: 30,
        borderRadius: 16,
        boxShadow: '0 8px 30px rgba(0,0,0,.08)'
      }}>
        <h2 style={{ textAlign: 'center', color: '#5b4b8a' }}>
          iPOS 5
        </h2>
        <p style={{ textAlign: 'center', color: '#777' }}>
          Silakan masuk ke akun Anda
        </p>

        <label>Username</label>
        <input
          value={username}
          onChange={e => setUsername(e.target.value)}
          required
          autoComplete="username"
          style={fieldStyle}
        />

        <label>Password</label>
        <input
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
          autoComplete="current-password"
          style={fieldStyle}
        />

        {message && (
          <p style={{ color: 'red', fontSize: 13 }}>{message}</p>
        )}

        <button type="submit" disabled={loading} style={{
          width: '100%',
          padding: 12,
          marginTop: 15,
          border: 0,
          borderRadius: 8,
          background: '#7865ad',
          color: 'white',
          cursor: 'pointer'
        }}>
          {loading ? 'Memproses...' : 'Login'}
        </button>
      </form>
    </div>
  );
}

const fieldStyle = {
  display: 'block',
  width: '100%',
  boxSizing: 'border-box',
  padding: 11,
  margin: '7px 0 17px',
  border: '1px solid #ddd',
  borderRadius: 8
};
