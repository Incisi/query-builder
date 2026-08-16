import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../services/api';
import UserMenu from '../Layout/UserMenu';

export default function AdminPage() {
  const [tab, setTab] = useState('users');
  const navigate = useNavigate();

  return (
    <>
      <header className="app-header">
        <a className="logo" href="/" onClick={e => { e.preventDefault(); navigate('/'); }}>
          <i className="logo-dot" aria-hidden="true" />
          Query Builder
        </a>
        <div className="hdiv" />
        <span style={{ color: 'var(--text-muted)', fontSize: '.76rem' }}>Painel Admin</span>
        <div className="hspace" />
        <button className="btn" onClick={() => navigate('/')}>← Voltar</button>
        <UserMenu />
      </header>
      <div className="admin-page">
        <h2>⚙ Administração</h2>
        <div className="admin-tabs">
          <button className={`admin-tab${tab === 'users' ? ' active' : ''}`} onClick={() => setTab('users')}>Usuários</button>
          <button className={`admin-tab${tab === 'schemas' ? ' active' : ''}`} onClick={() => setTab('schemas')}>Schemas</button>
        </div>
        {tab === 'users' && <UsersTab />}
        {tab === 'schemas' && <SchemasTab />}
      </div>
    </>
  );
}

// ═══════════════════════════════════════
// USERS TAB
// ═══════════════════════════════════════
function UsersTab() {
  const [users, setUsers] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', role: 'user', password: '' });

  const load = async () => {
    try {
      const { data } = await api.get('/admin/users');
      setUsers(data);
    } catch { toast.error('Erro ao carregar usuários'); }
  };

  useEffect(() => { load(); }, []);

  const create = async () => {
    try {
      const { data } = await api.post('/admin/users', form);
      toast.success(`Usuário criado. Senha padrão: ${data.defaultPassword}`);
      setShowModal(false);
      setForm({ name: '', email: '', role: 'user', password: '' });
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao criar usuário');
    }
  };

  const toggleActive = async (u) => {
    try {
      await api.put(`/admin/users/${u.id}`, { active: !u.active });
      toast.success(`Usuário ${u.active ? 'desativado' : 'ativado'}`);
      load();
    } catch { toast.error('Erro'); }
  };

  const resetPw = async (u) => {
    if (!confirm(`Resetar senha de ${u.name}?`)) return;
    try {
      const { data } = await api.post(`/admin/users/${u.id}/reset-password`);
      toast.success(`Senha resetada: ${data.defaultPassword}`);
    } catch { toast.error('Erro'); }
  };

  const deleteUser = async (u) => {
    if (!confirm(`Remover ${u.name}?`)) return;
    try {
      await api.delete(`/admin/users/${u.id}`);
      toast.success('Usuário removido');
      load();
    } catch (err) { toast.error(err.response?.data?.error || 'Erro'); }
  };

  return (
    <>
      <button className="btn btn-primary" style={{ marginBottom: 16 }} onClick={() => setShowModal(true)}>+ Criar Usuário</button>
      <div className="table-scroll-wrapper">
        <table className="admin-table">
          <thead>
            <tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Status</th><th>Ações</th></tr>
          </thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td>{u.email}</td>
                <td><span className={`engine-badge engine-${u.role === 'admin' ? 'danger' : 'sqlserver'}`} style={{ fontSize: '.6rem' }}>{u.role}</span></td>
                <td>{u.active ? '✅ Ativo' : '❌ Inativo'}</td>
                <td>
                  <div className="admin-actions">
                    <button className="btn btn-sm" onClick={() => toggleActive(u)}>{u.active ? 'Desativar' : 'Ativar'}</button>
                    <button className="btn btn-sm" onClick={() => resetPw(u)}>Reset Senha</button>
                    <button className="btn btn-danger btn-sm" onClick={() => deleteUser(u)}>Remover</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={e => { if (e.target.classList.contains('modal-overlay')) setShowModal(false); }}>
          <div className="modal-card">
            <h3>Criar Usuário</h3>
            <div className="form-group">
              <label>Nome</label>
              <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="form-group">
              <label>E-mail</label>
              <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Papel</label>
              <select style={{ width: '100%', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '9px 12px', color: 'var(--text)', fontFamily: "'JetBrains Mono', monospace", fontSize: '.82rem' }}
                value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
                <option value="user">Usuário</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
            <div className="form-group">
              <label>Senha (padrão: Mentor@123)</label>
              <input type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="Mentor@123" />
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setShowModal(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={create}>Criar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ═══════════════════════════════════════
// SCHEMAS TAB
// ═══════════════════════════════════════
function SchemasTab() {
  const [schemas, setSchemas] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ name: '', engine: 'sqlserver', description: '', data: '' });

  const load = async () => {
    try {
      const { data } = await api.get('/schemas');
      setSchemas(data);
    } catch { toast.error('Erro ao carregar schemas'); }
  };

  useEffect(() => { load(); }, []);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setForm(prev => ({ ...prev, data: ev.target.result }));
      toast.success(`Arquivo ${file.name} carregado`);
    };
    reader.readAsText(file);
  };

  const create = async () => {
    if (!form.name || !form.data) {
      toast.error('Nome e JSON são obrigatórios');
      return;
    }
    try {
      let parsedData;
      try {
        parsedData = JSON.parse(form.data);
      } catch {
        toast.error('JSON inválido');
        return;
      }
      const { data } = await api.post('/schemas', {
        name: form.name,
        engine: form.engine,
        description: form.description,
        data: parsedData,
      });
      toast.success(`Schema criado: ${data.tableCount} tabelas, ${data.columnCount} colunas`);
      setShowModal(false);
      setForm({ name: '', engine: 'sqlserver', description: '', data: '' });
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao criar schema');
    }
  };

  const deleteSchema = async (s) => {
    if (!confirm(`Remover schema "${s.name}"?`)) return;
    try {
      await api.delete(`/schemas/${s.id}`);
      toast.success('Schema removido');
      load();
    } catch { toast.error('Erro'); }
  };

  return (
    <>
      <button className="btn btn-primary" style={{ marginBottom: 16 }} onClick={() => setShowModal(true)}>+ Upload Schema</button>
      <div className="table-scroll-wrapper">
        <table className="admin-table">
          <thead>
            <tr><th>Nome</th><th>Engine</th><th>Tabelas</th><th>Descrição</th><th>Ações</th></tr>
          </thead>
          <tbody>
            {schemas.map(s => (
              <tr key={s.id}>
                <td>{s.name}</td>
                <td><span className={`engine-badge engine-${s.engine}`}>{s.engine}</span></td>
                <td>{s.table_count || '—'}</td>
                <td style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.description || '—'}</td>
                <td>
                  <button className="btn btn-danger btn-sm" onClick={() => deleteSchema(s)}>Remover</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={e => { if (e.target.classList.contains('modal-overlay')) setShowModal(false); }}>
          <div className="modal-card" style={{ maxWidth: 560 }}>
            <h3>Upload de Schema</h3>
            <div className="form-group">
              <label>Nome</label>
              <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Ex: Produção SQL Server" />
            </div>
            <div className="form-group">
              <label>Engine</label>
              <select style={{ width: '100%', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '9px 12px', color: 'var(--text)', fontFamily: "'JetBrains Mono', monospace", fontSize: '.82rem' }}
                value={form.engine} onChange={e => setForm({ ...form, engine: e.target.value })}>
                {['sqlserver', 'postgresql', 'bigquery', 'mysql', 'oracle'].map(e => (
                  <option key={e} value={e}>{e}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Descrição (opcional)</label>
              <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Arquivo JSON do Schema</label>
              <input type="file" accept=".json" onChange={handleFileUpload}
                style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: 8, color: 'var(--text)', width: '100%' }} />
            </div>
            {form.data && (
              <div style={{ fontSize: '.68rem', color: 'var(--accent)', marginBottom: 8 }}>
                ✓ JSON carregado ({(form.data.length / 1024).toFixed(1)} KB)
              </div>
            )}
            <div className="form-group">
              <label>Ou cole o JSON aqui</label>
              <textarea
                style={{ width: '100%', minHeight: 120, background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '9px 12px', color: 'var(--text)', fontFamily: "'JetBrains Mono', monospace", fontSize: '.76rem', resize: 'vertical' }}
                value={form.data} onChange={e => setForm({ ...form, data: e.target.value })}
                placeholder='{"DatabaseSchema": [...]}'
              />
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setShowModal(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={create}>Criar Schema</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
