import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

export default function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { user, changePassword } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) return setError('Mínimo 6 caracteres');
    if (newPassword !== confirm) return setError('Senhas não conferem');
    setLoading(true);
    try {
      await changePassword(user?.mustChangePassword ? null : currentPassword, newPassword);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Erro ao alterar senha');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={handleSubmit}>
        <h2 style={{ color: 'var(--accent)', fontFamily: "'Syne', sans-serif" }}>Alterar Senha</h2>
        <p>{user?.mustChangePassword ? 'Defina uma nova senha para continuar.' : 'Altere sua senha de acesso.'}</p>
        {!user?.mustChangePassword && (
          <div className="form-group">
            <label>Senha Atual</label>
            <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
          </div>
        )}
        <div className="form-group">
          <label>Nova Senha</label>
          <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Mínimo 6 caracteres" required />
        </div>
        <div className="form-group">
          <label>Confirmar Nova Senha</label>
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        </div>
        {error && <div className="form-error">{error}</div>}
        <button type="submit" className="form-btn" disabled={loading}>
          {loading ? 'Salvando...' : 'Salvar Nova Senha'}
        </button>
      </form>
    </div>
  );
}
