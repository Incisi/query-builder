import { useState, useMemo, useCallback } from 'react';
import { useSchema } from '../../contexts/SchemaContext';
import { esc } from '../../utils/sqlEngine';

function hl(s, term) {
  if (!term) return esc(s);
  const escaped = esc(s);
  const re = new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  return escaped.replace(re, '<mark class="hl">$1</mark>');
}

function badgeClass(v) {
  if (v.includes('PRIMARY KEY')) return 'b-pk';
  if (v.includes('FOREIGN KEY')) return 'b-fk';
  if (v.includes('IDENTITY') || v.includes('AUTO INCREMENT')) return 'b-id';
  if (v.includes('UNIQUE')) return 'b-unique';
  if (v.includes('DEFAULT')) return 'b-df';
  return 'b-nn';
}

function filterKey(v) {
  if (v.includes('PRIMARY KEY')) return 'PRIMARY KEY';
  if (v.includes('FOREIGN KEY')) return 'FOREIGN KEY';
  if (v.includes('IDENTITY') || v.includes('AUTO INCREMENT')) return 'IDENTITY';
  if (v.includes('UNIQUE')) return 'UNIQUE';
  if (v.includes('DEFAULT')) return 'DEFAULT';
  if (v.includes('NOT NULL')) return 'NOT NULL';
  return null;
}

// Extract FK target table from strings like "FOREIGN KEY -> TB_AREA_CONHECIMENTO(ARC_ID)"
function extractFkTarget(val) {
  const match = val.match(/FOREIGN\s+KEY\s*(?:->|→|&gt;)\s*(\w+)/i);
  return match ? match[1] : null;
}

// Search scope options — what the search term applies to
const SCOPE_OPTIONS = [
  { key: 'table', label: '📋 Tabela' },
  { key: 'column', label: '🔤 Coluna' },
  { key: 'fk_ref', label: '🔗 Ref. FK' },
];

// Column constraint chips (the "Que tenha colunas com" section)
const CONSTRAINT_CHIPS = [
  { key: 'PRIMARY KEY', label: '🔑 PRIMARY KEY', cls: 'chip-pk' },
  { key: 'FOREIGN KEY', label: '🔗 FOREIGN KEY', cls: 'chip-fk' },
  { key: 'NOT NULL', label: '✕ NOT NULL', cls: 'chip-nn' },
  { key: 'UNIQUE', label: '◇ UNIQUE', cls: 'chip-un' },
  { key: 'IDENTITY', label: '⟳ IDENTITY', cls: 'chip-id' },
  { key: 'DEFAULT', label: '⚙ DEFAULT', cls: 'chip-df' },
];

export default function SchemaExplorer({ onQuickAdd }) {
  const { tables, loadingSchema } = useSchema();
  const [term, setTerm] = useState('');
  // Search scope: which fields the search applies to. Empty = all (backwards compat)
  const [scopes, setScopes] = useState(new Set());
  // Column constraint filters: only show tables that have columns with these constraints
  const [constraints, setConstraints] = useState(new Set());
  const [expanded, setExpanded] = useState(new Set());

  const toggleScope = useCallback((key) => {
    setScopes(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }, []);

  const toggleConstraint = useCallback((key) => {
    setConstraints(prev => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  }, []);

  const filtered = useMemo(() => {
    return tables.filter(t => {
      const lc = term.toLowerCase();

      // ── Search term filter ──
      if (lc) {
        const activeScopes = scopes.size > 0 ? scopes : new Set(['table', 'column', 'fk_ref']);
        let matchFound = false;

        // Scope: table name
        if (activeScopes.has('table')) {
          if (t.Tabela.toLowerCase().includes(lc) || t.Schema.toLowerCase().includes(lc)) {
            matchFound = true;
          }
        }

        // Scope: column name
        if (!matchFound && activeScopes.has('column')) {
          const cm = (t.Colunas || []).some(c =>
            c.Coluna.toLowerCase().includes(lc) ||
            (c['Tipo de Dado'] || '').toLowerCase().includes(lc)
          );
          if (cm) matchFound = true;
        }

        // Scope: FK references (find tables that have FK pointing to the searched table)
        if (!matchFound && activeScopes.has('fk_ref')) {
          const fkMatch = (t.Colunas || []).some(c =>
            (c.Parametros || []).some(p => {
              const val = p.value || p || '';
              if (!val.includes('FOREIGN KEY')) return false;
              return val.toLowerCase().includes(lc);
            })
          );
          if (fkMatch) matchFound = true;
        }

        if (!matchFound) return false;
      }

      // ── Column constraint filter ──
      if (constraints.size > 0) {
        const has = (t.Colunas || []).some(c =>
          (c.Parametros || []).some(p => {
            const k = filterKey(p.value || p || '');
            return k && constraints.has(k);
          })
        );
        if (!has) return false;
      }

      return true;
    });
  }, [tables, term, scopes, constraints]);

  const toggleExpanded = useCallback((name) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(name) ? next.delete(name) : next.add(name);
      return next;
    });
  }, []);

  const expandAll = () => setExpanded(new Set(filtered.map(t => t.Tabela)));
  const collapseAll = () => setExpanded(new Set());

  if (loadingSchema) {
    return (
      <div className="main">
        <div className="empty">
          <div style={{ fontSize: '2.5rem', opacity: .3, marginBottom: 12 }}>◎</div>
          <div>Carregando schema...</div>
        </div>
      </div>
    );
  }

  if (!tables.length) {
    return (
      <div className="main">
        <div className="empty">
          <div style={{ fontSize: '2.5rem', opacity: .3, marginBottom: 12 }}>◎</div>
          <div>Selecione um schema para visualizar as tabelas.</div>
          <div style={{ fontSize: '.72rem', marginTop: 8, color: 'var(--text-dim)' }}>
            Use o seletor no cabeçalho ou peça ao admin para carregar os schemas.
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="toolbar">
        <div className="search-row">
          <div className="srch-wrap">
            <i className="srch-icon">⌕</i>
            <input
              className="srch-in"
              placeholder="Buscar tabela, coluna, referência FK..."
              value={term}
              onChange={e => setTerm(e.target.value)}
            />
          </div>
          <span className="rcnt">{filtered.length} / {tables.length} tabelas</span>
          <button className="btn btn-sm" onClick={expandAll}>⊞ Expandir</button>
          <button className="btn btn-sm" onClick={collapseAll}>⊟ Recolher</button>
        </div>

        {/* Search scope row */}
        <div className="filter-section">
          <span className="filter-section-label">Buscar em:</span>
          {SCOPE_OPTIONS.map(s => (
            <button
              key={s.key}
              className={`scope-chip${scopes.has(s.key) ? ' active' : ''}${scopes.size === 0 ? ' active' : ''}`}
              onClick={() => toggleScope(s.key)}
              title={
                s.key === 'table' ? 'Filtrar pelo nome da tabela' :
                s.key === 'column' ? 'Filtrar pelo nome da coluna' :
                'Filtrar por referências de Foreign Key'
              }
            >
              {s.label}
            </button>
          ))}

          <div className="filter-divider" />

          {/* Constraint chips */}
          <span className="filter-section-label">Que tenha:</span>
          {CONSTRAINT_CHIPS.map(c => (
            <button
              key={c.key}
              className={`chip ${c.cls}${constraints.has(c.key) ? ' active' : ''}`}
              onClick={() => toggleConstraint(c.key)}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="main">
        {filtered.length === 0 ? (
          <div className="empty">
            <div style={{ fontSize: '2.5rem', opacity: .3, marginBottom: 12 }}>◎</div>
            <div>Nenhuma tabela encontrada.</div>
          </div>
        ) : (
          <div className="schema-grid">
            {filtered.map(t => (
              <TableCard
                key={t.Tabela}
                table={t}
                expanded={expanded.has(t.Tabela)}
                onToggle={() => toggleExpanded(t.Tabela)}
                term={term}
                onQuickAdd={onQuickAdd}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function TableCard({ table, expanded, onToggle, term, onQuickAdd }) {
  return (
    <div className={`tcard${expanded ? ' expanded' : ''}`}>
      <div className="thead" onClick={onToggle}>
        <span className="t-schema">{esc(table.Schema)}</span>
        <span className="t-name" dangerouslySetInnerHTML={{ __html: hl(table.Tabela, term) }} />
        <span className="t-count">{(table.Colunas || []).length} col</span>
        <span className="t-icon">▶</span>
      </div>
      {expanded && (
        <div className="tbody" style={{ display: 'block' }}>
          <div className="table-scroll-wrapper">
            <table className="ctable">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Coluna</th>
                  <th>Tipo</th>
                  <th>Parâmetros</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {(table.Colunas || []).map(c => (
                  <tr key={c.Coluna}>
                    <td className="c-ord">{c.Ordem}</td>
                    <td dangerouslySetInnerHTML={{ __html: hl(c.Coluna, term) }} />
                    <td className="c-type">{esc(c['Tipo de Dado'] || '')}</td>
                    <td>
                      <div className="params-cell">
                        {(c.Parametros || []).map((p, pi) => {
                          const val = p.value || p;
                          const cls = badgeClass(val);
                          const isFk = val.includes('FOREIGN KEY');
                          return (
                            <span key={pi} className={`badge ${cls}`} style={{ position: isFk ? 'relative' : undefined }}>
                              {isFk ? formatFkBadge(val) : esc(val)}
                              {isFk && <span className="fk-tooltip">{val}</span>}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td>
                      <button
                        className="aq-btn"
                        onClick={(e) => { e.stopPropagation(); onQuickAdd(table.Tabela, c.Coluna); }}
                      >
                        + Query
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// Format FK badge to show properly (fix &gt; rendering)
function formatFkBadge(val) {
  // Replace -> with → for display, and use dangerouslySetInnerHTML would be complex,
  // so just clean the text
  return val.replace(/->/g, '→').replace(/&gt;/g, '→');
}
