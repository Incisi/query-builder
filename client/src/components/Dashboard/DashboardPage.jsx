import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useSchema } from '../../contexts/SchemaContext';
import SchemaExplorer from '../SchemaExplorer/SchemaExplorer';
import QueryBuilderModal from '../QueryBuilder/QueryBuilderModal';
import UserMenu from '../Layout/UserMenu';

export default function DashboardPage() {
  const { user } = useAuth();
  const {
    schemaList, fetchSchemaList,
    activeSchema, loadSchema, loadingSchema,
    tables, engine, stats,
  } = useSchema();
  const navigate = useNavigate();

  const [qbOpen, setQbOpen] = useState(false);
  const [initialCol, setInitialCol] = useState(null);

  useEffect(() => {
    fetchSchemaList().then((list) => {
      if (list.length && !activeSchema) {
        loadSchema(list[0].id);
      }
    });
  }, []);

  const handleSchemaChange = (e) => {
    const id = e.target.value;
    if (id) loadSchema(id);
  };

  const quickAdd = useCallback((tableName, colName) => {
    setInitialCol({ table: tableName, col: colName });
    setQbOpen(true);
  }, []);

  return (
    <>
      <header className="app-header">
        <a className="logo" href="/" onClick={e => { e.preventDefault(); }}>
          <i className="logo-dot" aria-hidden="true" />
          Query Builder
        </a>
        <div className="hdiv" />

        <select
          className="schema-select"
          value={activeSchema?.id || ''}
          onChange={handleSchemaChange}
          disabled={loadingSchema}
        >
          <option value="" disabled>-- Schema --</option>
          {schemaList.map(s => (
            <option key={s.id} value={s.id}>{s.name} ({s.engine})</option>
          ))}
        </select>

        {activeSchema && (
          <span className={`engine-badge engine-${activeSchema.engine}`}>
            {activeSchema.engine}
          </span>
        )}

        <div className="stats-pill">
          <b>{stats.tableCount}</b> tabelas · <b>{stats.columnCount}</b> colunas
        </div>

        <div className="hspace" />

        <button className="btn btn-qb" onClick={() => setQbOpen(true)}>
          ⚡ Script Builder
        </button>

        {user?.role === 'admin' && (
          <button className="btn" onClick={() => navigate('/admin')}>⚙ Admin</button>
        )}

        <UserMenu />
      </header>

      <SchemaExplorer onQuickAdd={quickAdd} />

      {qbOpen && (
        <QueryBuilderModal
          onClose={() => { setQbOpen(false); setInitialCol(null); }}
          initialCol={initialCol}
        />
      )}
    </>
  );
}
