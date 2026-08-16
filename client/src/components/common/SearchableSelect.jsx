import { useState, useRef, useEffect } from 'react';

export default function SearchableSelect({ tables, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (open && inputRef.current) inputRef.current.focus();
  }, [open]);

  const filtered = tables.filter(t => {
    const lc = search.toLowerCase();
    return !lc || t.Tabela.toLowerCase().includes(lc) || t.Schema.toLowerCase().includes(lc);
  });

  const display = value
    ? (() => { const td = tables.find(t => t.Tabela === value); return td ? `${td.Schema}.${value}` : value; })()
    : '';

  return (
    <div className={`ss-wrap${open ? ' open' : ''}`} ref={ref}>
      <input
        className="ss-display"
        readOnly
        value={display}
        placeholder="-- Selecione uma tabela --"
        onClick={() => setOpen(!open)}
      />
      <span className="ss-arrow">▾</span>
      {open && (
        <div className="ss-drop" style={{ display: 'flex' }}>
          <div className="ss-search-row">
            <input
              ref={inputRef}
              placeholder="Pesquisar tabela..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div className="ss-list">
            {filtered.length === 0 ? (
              <div className="ss-empty">Sem resultados</div>
            ) : (
              filtered.map(t => (
                <div
                  key={t.Tabela}
                  className={`ss-opt${t.Tabela === value ? ' selected' : ''}`}
                  onMouseDown={e => {
                    e.preventDefault();
                    onChange(t.Tabela);
                    setOpen(false);
                    setSearch('');
                  }}
                >
                  {t.Schema}.{t.Tabela}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
