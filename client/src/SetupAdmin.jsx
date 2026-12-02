
import { useState } from 'react';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export default function SetupAdmin() {
  const [form, setForm] = useState({
    username: '',
    password: '',
    setupKey: ''
  });
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage('');
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/api/auth/setup-admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Pendaftaran gagal');
      }

      setMessage('Admin berhasil dibuat! Silakan lanjut ke halaman login.');
      setForm({ username: '', password: '', setupKey: '' });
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
      background: '#f5f0ff',
      padding: 20
    }}>
      <form onSubmit={handleSubmit} style={{
        width: '100%',
        maxWidth: 420,
        background: 'white',
        padding: 30,
        borderRadius: 18,
        boxShadow: '0 8px 30px #00000012'
      }}>
        <h2 style={{ color: '#7252a3' }}>Buat Admin iPOS 5</h2>
        <p>Buat akun Admin pertama untuk mengelola sistem.</p>

        <label>Username</label>
        <input
          name="username"
          value={form.username}
          onChange={handleChange}
          required
          minLength={3}
          maxLength={30}
          style={inputStyle}
        />

        <label>Password (minimal 10 karakter)</label>
        <input
          name="password"
          type="password"
          value={form.password}
          onChange={handleChange}
          required
          minLength={10}
          style={inputStyle}
        />

        <label>Kunci Pendaftaran Admin</label>
        <input
          name="setupKey"
          type="password"
          value={form.setupKey}
          onChange={handleChange}
          required
          style={inputStyle}
        />

        <button disabled={loading} style={buttonStyle}>
          {loading ? 'Memproses...' : 'Buat Akun Admin'}
        </button>

        {message && <p>{message}</p>}
      </form>
    </div>
  );
}

const inputStyle = {
  display: 'block',
  width: '100%',
  padding: 12,
  margin: '8px 0 18px',
  border: '1px solid #ddd',
  borderRadius: 8,
  boxSizing: 'border-box'
};

const buttonStyle = {
  width: '100%',
  padding: 13,
  border: 0,
  borderRadius: 8,
  background: '#8b6bb1',
  color: 'white',
  cursor: 'pointer'
};
