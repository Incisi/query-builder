import { useState, useEffect, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import { useSchema } from '../../contexts/SchemaContext';
import api from '../../services/api';
import {
  mkQ, mkJoin, mkOn, mkDecl, mkBlock, mkScript,
  sqlScript, sqlHL, sqlQ, getAvailTbls, getTableCols, esc, uid,
  fmtVal, lintScript,
} from '../../utils/sqlEngine';
import SearchableSelect from '../common/SearchableSelect';

export default function QueryBuilderModal({ onClose, initialCol }) {
  const { tables, engine, schemaHash, activeSchema } = useSchema();
  const [script, setScript] = useState(mkScript());
  const [sqlText, setSqlText] = useState('');
  const [warnings, setWarnings] = useState([]);
  const sqlRef = useRef(null);

  const genSQL = useCallback(() => {
    const text = sqlScript(tables, engine, script);
    setSqlText(text);
    setWarnings(lintScript(script, tables));
  }, [tables, engine, script]);

  useEffect(() => { genSQL(); }, [script, genSQL]);

  // Handle quick-add from schema explorer
  useEffect(() => {
    if (initialCol && tables.length) {
      setScript(prev => {
        const next = JSON.parse(JSON.stringify(prev));
        let blk = next.blocks.find(b => b.kind === 'query');
        if (!blk) {
          blk = mkBlock('query');
          next.blocks.push(blk);
        }
        const q = blk.query;
        if (!q.table) q.table = initialCol.table;
        if (q.table === initialCol.table && !q.cols.find(c => c.name === initialCol.col)) {
          const cols = getTableCols(tables, initialCol.table);
          const ci = cols.find(c => c.Coluna === initialCol.col);
          q.cols.push({ name: initialCol.col, type: ci?.['Tipo de Dado'] || '', alias: '', varAss: '', insVal: '' });
        }
        return next;
      });
    }
  }, [initialCol, tables]);

  const update = useCallback((fn) => {
    setScript(prev => {
      const next = JSON.parse(JSON.stringify(prev));
      fn(next);
      return next;
    });
  }, []);

  const handleCopy = () => {
    const text = sqlScript(tables, engine, script);
    navigator.clipboard.writeText(text).then(
      () => toast.success('SQL copiado!'),
      () => toast.error('Falha ao copiar')
    );
  };

  const handleSave = async () => {
    const name = prompt('Nome do script:');
    if (!name) return;
    const tags = prompt('Tags (separadas por vírgula):');
    try {
      await api.post('/scripts', {
        name,
        tags: tags ? tags.split(',').map(t => t.trim()) : [],
        sqlText: sqlScript(tables, engine, script),
        scriptJson: script,
        schemaId: activeSchema?.id,
        schemaHash,
      });
      toast.success('Script salvo!');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Erro ao salvar');
    }
  };

  const handleReset = () => {
    setScript(mkScript());
    toast('Script limpo');
  };

  return (
    <div className="qb-overlay open" onClick={(e) => { if (e.target.classList.contains('qb-overlay')) onClose(); }}>
      <div className="qb-modal">
        <div className="qb-head">
          <div className="qb-title">⚡ Script Builder</div>
          <span className={`engine-badge engine-${engine}`} style={{ fontSize: '.6rem' }}>{engine}</span>
          <button className="btn btn-sm" onClick={handleSave}>💾 Salvar</button>
          <button className="btn btn-sm" onClick={handleReset}>↺ Limpar</button>
          <button className="btn btn-sm" onClick={onClose}>✕ Fechar</button>
        </div>
        <div className="qb-body">
          <div className="qb-left">
            <PreambleSection script={script} update={update} engine={engine} />
            <AddBlockBar update={update} engine={engine} />
            <BlocksList script={script} update={update} tables={tables} engine={engine} />
          </div>
          <div className="qb-right">
            <div className="qb-right-head">
              <div style={{ fontSize: '.68rem', color: 'var(--text-muted)', flex: 1, textTransform: 'uppercase', letterSpacing: '.08em' }}>SQL Gerado</div>
              <button className="btn btn-primary btn-sm" onClick={handleCopy}>⎘ Copiar</button>
            </div>
            <div
              className="sql-out"
              ref={sqlRef}
              dangerouslySetInnerHTML={{ __html: sqlHL(sqlText) }}
            />
            {warnings.length > 0 && (
              <div className="linter-warning">
                <strong>⚠ Avisos do Linter:</strong>
                {warnings.map((w, i) => <div key={i}>• {w}</div>)}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════
// PREAMBLE
// ═══════════════════════════════════════
function PreambleSection({ script, update, engine }) {
  const showSqlServerOpts = engine === 'sqlserver';
  const showDeclare = engine === 'sqlserver' || engine === 'bigquery';

  return (
    <div className="sc-section">
      <div className="sc-label">Preâmbulo do Script</div>
      {showSqlServerOpts && (
        <div className="sc-row">
          {[
            { k: 'rc', lbl: 'SET READ COMMITTED', tip: 'Garante que só lê dados confirmados.' },
            { k: 'nocount', lbl: 'SET NOCOUNT ON', tip: 'Suprime mensagens de rows affected.' }
          ].map(({ k, lbl, tip }) => (
            <label key={k} className={`opt-toggle${script.pre[k] ? ' on' : ''}`} title={tip}>
              <input type="checkbox" checked={script.pre[k]}
                onChange={e => update(s => { s.pre[k] = e.target.checked; })} />
              <span>{lbl}</span>
            </label>
          ))}
        </div>
      )}

      {showDeclare && (
        <>
          <div className="sc-label" style={{ marginTop: 4 }}>DECLARE Variáveis</div>
          {script.pre.decls.map((d, i) => (
            <div key={d.id} className="sc-row" style={{ flexWrap: 'nowrap' }}>
              <input className="sc-inp" style={{ width: 120 }} value={d.name} placeholder="@variavel"
                onChange={e => update(s => { s.pre.decls[i].name = e.target.value; })} />
              <input className="sc-inp" style={{ width: 120 }} value={d.type} placeholder="VARCHAR(50)"
                onChange={e => update(s => { s.pre.decls[i].type = e.target.value; })} />
              <input className="sc-inp" style={{ flex: 1 }} value={d.value} placeholder="= valor ou NULL"
                onChange={e => update(s => { s.pre.decls[i].value = e.target.value; })} />
              <button className="rem-btn" onClick={() => update(s => { s.pre.decls.splice(i, 1); })}>×</button>
            </div>
          ))}
          <button className="add-btn-sm" onClick={() => update(s => { s.pre.decls.push(mkDecl()); })}>+ DECLARE</button>
        </>
      )}
    </div>
  );
}

// ═══════════════════════════════════════
// ADD BLOCK BAR
// ═══════════════════════════════════════
function AddBlockBar({ update, engine }) {
  const blocks = [
    ['query', '⊞ SELECT / INSERT / UPDATE / DELETE', 'bk-query'],
  ];
  if (engine === 'sqlserver') {
    blocks.push(['if', '⚡ IF / ELSE IF', 'bk-if']);
  }
  blocks.push(['cte', '⧉ WITH CTE', 'bk-cte']);

  return (
    <div className="add-block-bar">
      {blocks.map(([kind, txt, cls]) => (
        <button key={kind} className="btn" style={{ fontSize: '.73rem' }}
          onClick={() => update(s => { s.blocks.push(mkBlock(kind)); })}>
          <span className={`block-kind ${cls}`}>{txt}</span>
        </button>
      ))}
    </div>
  );
}

// ═══════════════════════════════════════
// BLOCKS LIST
// ═══════════════════════════════════════
function BlocksList({ script, update, tables, engine }) {
  if (!script.blocks.length) {
    return (
      <div className="blocks-wrap">
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-dim)', fontSize: '.78rem' }}>
          Adicione um bloco acima para começar
        </div>
      </div>
    );
  }

  return (
    <div className="blocks-wrap">
      {script.blocks.map((blk, bi) => (
        <BlockCard key={blk.id} blk={blk} bi={bi} update={update} tables={tables} engine={engine} />
      ))}
    </div>
  );
}

function BlockCard({ blk, bi, update, tables, engine }) {
  const [collapsed, setCollapsed] = useState(false);
  const kindMap = { query: 'bk-query', if: 'bk-if', cte: 'bk-cte' };
  const kindLbl = { query: 'QUERY', if: 'IF / ELSE IF', cte: 'WITH CTE' };

  return (
    <div className={`block-card${collapsed ? ' collapsed' : ''}`}>
      <div className="block-head" onClick={() => setCollapsed(!collapsed)}>
        <span className={`block-kind ${kindMap[blk.kind]}`}>{kindLbl[blk.kind]}</span>
        <span className="block-title">Bloco {bi + 1}</span>
        <span className="block-toggle-icon">▶</span>
        <button className="btn btn-danger btn-sm"
          onClick={e => { e.stopPropagation(); update(s => { s.blocks.splice(bi, 1); }); }}>
          × Remover
        </button>
      </div>
      {!collapsed && (
        <div className="block-body">
          {blk.kind === 'query' && (
            <QueryBlock q={blk.query} path={['blocks', bi, 'query']} update={update} tables={tables} engine={engine} depth={0} />
          )}
          {blk.kind === 'if' && (
            <IfBlock blk={blk} bi={bi} update={update} tables={tables} engine={engine} />
          )}
          {blk.kind === 'cte' && (
            <CteBlock blk={blk} bi={bi} update={update} tables={tables} engine={engine} />
          )}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════
// QUERY BLOCK (the big one)
// ═══════════════════════════════════════
function QueryBlock({ q, path, update, tables, engine, depth }) {
  const setQ = useCallback((fn) => {
    update(s => {
      let target = s;
      for (const key of path) target = target[key];
      fn(target);
    });
  }, [update, path]);

  const avail = getAvailTbls(tables, q, q.mainAlias || 't1');

  return (
    <div className="qblock" data-qblock={q.id}>
      {depth === 0 && (
        <>
          <div className="sc-label">Operação</div>
          <div className="op-tabs">
            {[['SELECT', 'a-s'], ['INSERT', 'a-i'], ['UPDATE', 'a-u'], ['DELETE', 'a-d']].map(([op, cls]) => (
              <button key={op} className={`op-tab${q.op === op ? ' ' + cls : ''}`}
                onClick={() => setQ(q => { q.op = op; })}>
                {op}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="sc-label">Tabela Principal</div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <div style={{ flex: 1 }}>
          <SearchableSelect
            tables={tables}
            value={q.table}
            onChange={v => setQ(q => {
              q.table = v; q.cols = []; q.joins = [];
              q.where = []; q.gb = []; q.ob = [];
            })}
          />
        </div>
        <span style={{ fontSize: '.65rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>alias:</span>
        <input className="j-alias" style={{ width: 60 }}
          value={q.mainAlias || 't1'} placeholder="t1"
          onChange={e => setQ(q => { q.mainAlias = e.target.value || 't1'; })} />
      </div>

      {q.table && (
        <>
          <ColumnsSection q={q} setQ={setQ} tables={tables} engine={engine} />
          {q.op === 'INSERT' && <InsertSection q={q} setQ={setQ} />}
          {q.op === 'UPDATE' && <SetsSection q={q} setQ={setQ} tables={tables} />}
          {(q.op === 'SELECT' || q.op === 'UPDATE') && (
            <JoinsSection q={q} setQ={setQ} tables={tables} engine={engine} depth={depth} update={update} path={path} />
          )}
          {q.op !== 'INSERT' && <WhereSection q={q} setQ={setQ} tables={tables} />}
          {q.op === 'SELECT' && <GroupBySection q={q} setQ={setQ} tables={tables} />}
          {q.op === 'SELECT' && <OrderBySection q={q} setQ={setQ} tables={tables} />}
          {q.op === 'SELECT' && <CaseWhenSection q={q} setQ={setQ} tables={tables} />}
          <OptsSection q={q} setQ={setQ} engine={engine} />
        </>
      )}
    </div>
  );
}

// ═══════════════════════════════════════
// COLUMNS
// ═══════════════════════════════════════
function ColumnsSection({ q, setQ, tables, engine }) {
  const cols = getTableCols(tables, q.table);
  const castOptions = [
    { value: '', label: 'Sem cast' },
    { value: 'trim', label: 'TRIM' },
    { value: 'upper', label: 'UPPER' },
    { value: 'lower', label: 'LOWER' },
    { value: 'isoDate', label: 'Data ISO' },
    { value: 'decimal', label: 'DECIMAL' },
    { value: 'int', label: 'INT' },
    { value: 'varchar', label: 'VARCHAR' },
  ];

  return (
    <>
      <div className="sc-label">Colunas</div>
      <div className="sc-row" style={{ marginBottom: 4 }}>
        <button className="add-btn-sm" onClick={() => setQ(q => {
          q.cols = cols.map(c => ({ name: c.Coluna, type: c['Tipo de Dado'] || '', alias: '', varAss: '', insVal: '' }));
        })}>Todas</button>
        <button className="add-btn-sm" onClick={() => setQ(q => { q.cols = []; })}>Limpar</button>
      </div>
      <div className="col-grid">
        {cols.map(c => {
          const sel = q.cols.find(s => s.name === c.Coluna);
          return (
            <label key={c.Coluna} className="col-item">
              <input type="checkbox" checked={!!sel} onChange={e => setQ(q => {
                if (e.target.checked) {
                  if (!q.cols.find(s => s.name === c.Coluna))
                    q.cols.push({ name: c.Coluna, type: c['Tipo de Dado'] || '', alias: '', varAss: '', insVal: '' });
                } else {
                  q.cols = q.cols.filter(s => s.name !== c.Coluna);
                }
              })} />
              <span className="ci-name">{esc(c.Coluna)}</span>
              <span className="ci-type">{esc(c['Tipo de Dado'] || '')}</span>
            </label>
          );
        })}
      </div>
      {q.cols.length > 0 && q.op === 'SELECT' && (
        <div className="col-opts">
          {q.cols.map((c, ci) => (
            <div key={c.name} className="col-opt-row">
              <span className="co-name">{c.name}</span>
              <span className="co-lbl">AS</span>
              <input className="co-inp" value={c.alias || ''} placeholder="alias..."
                onChange={e => setQ(q => { q.cols[ci].alias = e.target.value; })} />
              <span className="co-lbl">@var</span>
              <input className="co-inp" value={c.varAss || ''} placeholder="@var ="
                onChange={e => setQ(q => { q.cols[ci].varAss = e.target.value; })} />
              <select className="co-inp" style={{ flex: .8, minWidth: 80 }}
                value={q.typeCasts?.[c.name] || ''}
                onChange={e => setQ(q => {
                  if (!q.typeCasts) q.typeCasts = {};
                  q.typeCasts[c.name] = e.target.value;
                })}>
                {castOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ═══════════════════════════════════════
// INSERT
// ═══════════════════════════════════════
function InsertSection({ q, setQ }) {
  if (!q.cols.length) return <div style={{ fontSize: '.72rem', color: 'var(--text-dim)', padding: 4 }}>Selecione colunas acima</div>;
  return (
    <>
      <div className="sc-label">Valores a Inserir</div>
      <table className="ins-table">
        <thead><tr><th>Coluna</th><th>Tipo</th><th>Valor</th></tr></thead>
        <tbody>
          {q.cols.map((c, ci) => (
            <tr key={c.name}>
              <td style={{ padding: '3px 8px', color: 'var(--text)' }}>{esc(c.name)}</td>
              <td style={{ padding: '3px 8px', color: '#5bc0f5', fontSize: '.68rem' }}>{esc(c.type)}</td>
              <td>
                <input className="ins-v" value={c.insVal || ''} placeholder="valor..."
                  onChange={e => setQ(q => { q.cols[ci].insVal = e.target.value; })} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

// ═══════════════════════════════════════
// UPDATE SETS
// ═══════════════════════════════════════
function SetsSection({ q, setQ, tables }) {
  const cols = getTableCols(tables, q.table);
  return (
    <>
      <div className="sc-label">SET — Valores a Atualizar</div>
      {q.sets.map((sv, si) => (
        <div key={si} className="set-row">
          <select className="f-sel" value={sv.col}
            onChange={e => setQ(q => { q.sets[si].col = e.target.value; })}>
            <option value="">-- coluna --</option>
            {cols.map(c => <option key={c.Coluna} value={c.Coluna}>{c.Coluna}</option>)}
          </select>
          <span className="eq-lbl">=</span>
          <input className="f-inp" value={sv.val || ''} placeholder="novo valor..."
            onChange={e => setQ(q => { q.sets[si].val = e.target.value; })} />
          <button className="rem-btn" onClick={() => setQ(q => { q.sets.splice(si, 1); })}>×</button>
        </div>
      ))}
      <button className="add-btn-sm" onClick={() => setQ(q => { q.sets.push({ col: '', val: '' }); })}>+ Campo</button>
    </>
  );
}

// ═══════════════════════════════════════
// WHERE
// ═══════════════════════════════════════
function WhereSection({ q, setQ, tables }) {
  const avail = getAvailTbls(tables, q, q.mainAlias || 't1');
  const ops = ['=', '!=', '<>', '>', '<', '>=', '<=', 'LIKE', 'NOT LIKE', 'IN', 'NOT IN', 'IS NULL', 'IS NOT NULL', 'BETWEEN'];

  return (
    <>
      <div className="sc-label">Condições WHERE</div>
      <div className="cond-list">
        {q.where.length === 0 && <div style={{ fontSize: '.72rem', color: 'var(--text-dim)', padding: 3 }}>Sem condições</div>}
        {q.where.map((c, ci) => {
          const curTbl = avail.find(t => t.key === c.tbl) || avail[0];
          return (
            <div key={ci} className="cond-row">
              <button className="cond-logic" onClick={() => {
                if (ci > 0) setQ(q => { q.where[ci].logic = c.logic === 'AND' ? 'OR' : 'AND'; });
              }}>{c.logic}</button>
              <select className="cond-tsel" value={c.tbl}
                onChange={e => setQ(q => { q.where[ci].tbl = e.target.value; q.where[ci].col = ''; })}>
                {avail.map(t => <option key={t.key} value={t.key}>{t.alias}</option>)}
              </select>
              <select className="cond-csel" value={c.col}
                onChange={e => setQ(q => { q.where[ci].col = e.target.value; })}>
                <option value="">-- col --</option>
                {(curTbl?.cols || []).map(cc => <option key={cc.Coluna} value={cc.Coluna}>{cc.Coluna}</option>)}
              </select>
              <select className="cond-op" value={c.op}
                onChange={e => setQ(q => { q.where[ci].op = e.target.value; })}>
                {ops.map(op => <option key={op} value={op}>{op}</option>)}
              </select>
              <input className="cond-val" value={c.val || ''} disabled={c.op.includes('NULL')}
                placeholder={c.op === 'LIKE' ? '%valor%' : c.op === 'IN' ? '1,2,3' : c.op === 'BETWEEN' ? 'v1,v2' : 'valor...'}
                onChange={e => setQ(q => { q.where[ci].val = e.target.value; })} />
              <button className="rem-btn" onClick={() => setQ(q => {
                q.where.splice(ci, 1);
                if (q.where.length) q.where[0].logic = 'WHERE';
              })}>×</button>
            </div>
          );
        })}
        <div className="sc-row">
          <button className="add-btn-sm" onClick={() => setQ(q => {
            q.where.push({ logic: q.where.length ? 'AND' : 'WHERE', tbl: 'main', col: '', op: '=', val: '' });
          })}>+ AND</button>
          <button className="add-btn-sm" onClick={() => setQ(q => {
            q.where.push({ logic: q.where.length ? 'OR' : 'WHERE', tbl: 'main', col: '', op: '=', val: '' });
          })}>+ OR</button>
        </div>
      </div>
    </>
  );
}

// ═══════════════════════════════════════
// GROUP BY
// ═══════════════════════════════════════
function GroupBySection({ q, setQ, tables }) {
  const avail = getAvailTbls(tables, q, q.mainAlias || 't1');
  return (
    <>
      <div className="sc-label">GROUP BY</div>
      {q.gb.map((g, gi) => {
        const curTbl = avail.find(t => t.key === g.tbl) || avail[0];
        return (
          <div key={gi} className="gb-row">
            <select className="f-sel" style={{ flex: .8 }} value={g.tbl}
              onChange={e => setQ(q => { q.gb[gi].tbl = e.target.value; q.gb[gi].col = ''; })}>
              {avail.map(t => <option key={t.key} value={t.key}>{t.alias}</option>)}
            </select>
            <select className="f-sel" value={g.col}
              onChange={e => setQ(q => { q.gb[gi].col = e.target.value; })}>
              <option value="">-- col --</option>
              {(curTbl?.cols || []).map(c => <option key={c.Coluna} value={c.Coluna}>{c.Coluna}</option>)}
            </select>
            <button className="rem-btn" onClick={() => setQ(q => { q.gb.splice(gi, 1); })}>×</button>
          </div>
        );
      })}
      <button className="add-btn-sm" onClick={() => setQ(q => { q.gb.push({ tbl: 'main', col: '' }); })}>+ Coluna</button>
    </>
  );
}

// ═══════════════════════════════════════
// ORDER BY
// ═══════════════════════════════════════
function OrderBySection({ q, setQ, tables }) {
  const avail = getAvailTbls(tables, q, q.mainAlias || 't1');
  return (
    <>
      <div className="sc-label">ORDER BY</div>
      {q.ob.map((o, oi) => {
        const curTbl = avail.find(t => t.key === o.tbl) || avail[0];
        return (
          <div key={oi} className="ob-row">
            <select className="f-sel" style={{ flex: .8 }} value={o.tbl}
              onChange={e => setQ(q => { q.ob[oi].tbl = e.target.value; q.ob[oi].col = ''; })}>
              {avail.map(t => <option key={t.key} value={t.key}>{t.alias}</option>)}
            </select>
            <select className="f-sel" value={o.col}
              onChange={e => setQ(q => { q.ob[oi].col = e.target.value; })}>
              <option value="">-- col --</option>
              {(curTbl?.cols || []).map(c => <option key={c.Coluna} value={c.Coluna}>{c.Coluna}</option>)}
            </select>
            <button className={`dir-btn ${o.dir.toLowerCase()}`}
              onClick={() => setQ(q => { q.ob[oi].dir = o.dir === 'ASC' ? 'DESC' : 'ASC'; })}>
              {o.dir}
            </button>
            <button className="rem-btn" onClick={() => setQ(q => { q.ob.splice(oi, 1); })}>×</button>
          </div>
        );
      })}
      <button className="add-btn-sm" onClick={() => setQ(q => { q.ob.push({ tbl: 'main', col: '', dir: 'ASC' }); })}>+ Coluna</button>
    </>
  );
}

// ═══════════════════════════════════════
// CASE WHEN
// ═══════════════════════════════════════
function CaseWhenSection({ q, setQ, tables }) {
  const cols = getTableCols(tables, q.table);
  return (
    <>
      <div className="sc-label">CASE WHEN</div>
      {q.cases.map((cw, cwi) => (
        <div key={cwi} className="case-block">
          <div className="case-row">
            <span className="case-kw" style={{ color: 'var(--accent-2)' }}>CASE WHEN</span>
            <select className="c-sel" value={cw.col}
              onChange={e => setQ(q => { q.cases[cwi].col = e.target.value; })}>
              <option value="">coluna</option>
              {cols.map(c => <option key={c.Coluna} value={c.Coluna}>{c.Coluna}</option>)}
            </select>
            <input className="c-inp" value={cw.when || ''} placeholder="= 'valor'"
              onChange={e => setQ(q => { q.cases[cwi].when = e.target.value; })} />
          </div>
          <div className="case-row">
            <span className="case-kw" style={{ color: '#5bc0f5' }}>THEN</span>
            <input className="c-inp" value={cw.then || ''} placeholder="'resultado'"
              onChange={e => setQ(q => { q.cases[cwi].then = e.target.value; })} />
            <span className="case-kw" style={{ color: '#8494a8' }}>ELSE</span>
            <input className="c-inp" value={cw.els || ''} placeholder="'outro'"
              onChange={e => setQ(q => { q.cases[cwi].els = e.target.value; })} />
            <span className="case-kw" style={{ color: 'var(--pk)' }}>AS</span>
            <input className="c-inp" style={{ flex: .8 }} value={cw.alias || ''} placeholder="alias"
              onChange={e => setQ(q => { q.cases[cwi].alias = e.target.value; })} />
          </div>
          <button className="rem-btn" style={{ alignSelf: 'flex-end', color: 'var(--danger)' }}
            onClick={() => setQ(q => { q.cases.splice(cwi, 1); })}>× Remover</button>
        </div>
      ))}
      <button className="add-btn-sm" onClick={() => setQ(q => {
        q.cases.push({ col: '', when: '', then: '', els: '', alias: '' });
      })}>+ CASE WHEN</button>
    </>
  );
}

// ═══════════════════════════════════════
// OPTIONS
// ═══════════════════════════════════════
function OptsSection({ q, setQ, engine }) {
  return (
    <>
      <div className="sc-label">Opções Avançadas</div>
      {q.op === 'SELECT' && (
        <>
          <div className="top-row">
            <span>{engine === 'sqlserver' ? 'TOP' : 'LIMIT'}</span>
            <input className="sc-inp" type="number" min="1" style={{ width: 70 }}
              value={q.opts.top || ''} placeholder="N"
              onChange={e => setQ(q => { q.opts.top = e.target.value; })} />
            <span style={{ fontSize: '.72rem', color: 'var(--text-muted)' }}>linhas</span>
          </div>
          <div className="opts-grid">
            <label className={`opt-toggle${q.opts.dist ? ' on' : ''}`}>
              <input type="checkbox" checked={q.opts.dist}
                onChange={e => setQ(q => { q.opts.dist = e.target.checked; })} />
              <span>◇ DISTINCT</span>
            </label>
            {engine === 'sqlserver' && (
              <>
                <label className={`opt-toggle${q.opts.nolock ? ' on' : ''}`}>
                  <input type="checkbox" checked={q.opts.nolock}
                    onChange={e => setQ(q => { q.opts.nolock = e.target.checked; })} />
                  <span>⚡ NOLOCK</span>
                </label>
                <label className={`opt-toggle${q.opts.rc ? ' on' : ''}`}>
                  <input type="checkbox" checked={q.opts.rc}
                    onChange={e => setQ(q => { q.opts.rc = e.target.checked; })} />
                  <span>🔒 READ COMMITTED</span>
                </label>
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}

// ═══════════════════════════════════════
// JOINS
// ═══════════════════════════════════════
function JoinsSection({ q, setQ, tables, engine, depth, update, path }) {
  return (
    <>
      <div className="sc-label">JOIN</div>
      <div className="joins-list">
        {q.joins.map((j, ji) => (
          <JoinCard key={j.id} j={j} ji={ji} q={q} setQ={setQ} tables={tables} engine={engine} depth={depth} update={update} path={path} />
        ))}
      </div>
      <button className="add-btn" onClick={() => setQ(q => { q.joins.push(mkJoin()); })}>+ JOIN</button>
    </>
  );
}

function JoinCard({ j, ji, q, setQ, tables, engine }) {
  const alias = j.alias || `j${ji + 1}`;
  const base = q.mainAlias || 't1';
  const jCols = j.srcType === 'table' && j.table ? getTableCols(tables, j.table) : [];
  const avail = getAvailTbls(tables, q, base);

  return (
    <div className="join-card">
      <div className="join-head">
        <div className="jt-tabs">
          {['INNER', 'LEFT', 'RIGHT'].map(tp => (
            <button key={tp} className={`jt-btn jt-${tp.toLowerCase()}${j.type === tp ? ' a' : ''}`}
              onClick={() => setQ(q => { q.joins[ji].type = tp; })}>
              {tp}
            </button>
          ))}
        </div>
        <div className="src-toggle">
          {['table', 'subquery'].forEach && ['table', 'subquery'].map(st => (
            <button key={st} className={`src-btn${j.srcType === st ? ' a' : ''}`}
              onClick={() => setQ(q => { q.joins[ji].srcType = st; q.joins[ji].table = null; q.joins[ji].sq = mkQ(); })}>
              {st === 'table' ? 'Tabela' : 'Subquery'}
            </button>
          ))}
        </div>
        <div className="j-alias-wrap">
          <span>alias:</span>
          <input className="j-alias" value={j.alias || `j${ji + 1}`} placeholder={`j${ji + 1}`}
            onChange={e => setQ(q => { q.joins[ji].alias = e.target.value; })} />
        </div>
        <button className="j-del" onClick={() => setQ(q => { q.joins.splice(ji, 1); })}>×</button>
      </div>
      <div className="join-body">
        {j.srcType === 'table' && (
          <SearchableSelect
            tables={tables}
            value={j.table}
            onChange={v => setQ(q => { q.joins[ji].table = v; q.joins[ji].cols = []; })}
          />
        )}

        {/* ON conditions */}
        <div className="sc-label" style={{ marginTop: 4 }}>ON</div>
        {j.onConds.map((oc, oi) => (
          <div key={oc.id} className="on-row">
            <span className="on-kw">{oi === 0 ? 'ON' : 'AND'}</span>
            <select className="on-sel" value={oc.lTbl}
              onChange={e => setQ(q => { q.joins[ji].onConds[oi].lTbl = e.target.value; })}>
              {avail.map(t => <option key={t.key} value={t.key}>{t.alias}</option>)}
              <option value="self">{alias} (self)</option>
            </select>
            <select className="on-sel" value={oc.lCol}
              onChange={e => setQ(q => { q.joins[ji].onConds[oi].lCol = e.target.value; })}>
              <option value="">-- col --</option>
              {(() => {
                const t = oc.lTbl === 'self' ? jCols : (avail.find(a => a.key === oc.lTbl)?.cols || []);
                return t.map(c => <option key={c.Coluna} value={c.Coluna}>{c.Coluna}</option>);
              })()}
            </select>
            <select className="on-sel" style={{ width: 60 }} value={oc.op}
              onChange={e => setQ(q => { q.joins[ji].onConds[oi].op = e.target.value; })}>
              {['=', '!=', '<>', '>', '<', '>=', '<='].map(op => <option key={op}>{op}</option>)}
            </select>
            {oc.rMode === 'val' ? (
              <input className="on-sel" style={{ flex: 1.5 }} placeholder="valor" value={oc.rVal || ''}
                onChange={e => setQ(q => { q.joins[ji].onConds[oi].rVal = e.target.value; })} />
            ) : (
              <select className="on-sel" value={oc.rCol}
                onChange={e => setQ(q => { q.joins[ji].onConds[oi].rCol = e.target.value; })}>
                <option value="">-- {alias}.col --</option>
                {jCols.map(c => <option key={c.Coluna} value={c.Coluna}>{c.Coluna}</option>)}
              </select>
            )}
            <button className="src-btn" style={{ fontSize: '.6rem' }}
              onClick={() => setQ(q => { q.joins[ji].onConds[oi].rMode = oc.rMode === 'col' ? 'val' : 'col'; })}>
              {oc.rMode === 'col' ? '= val' : '= col'}
            </button>
            {j.onConds.length > 1 && (
              <button className="on-rem" onClick={() => setQ(q => { q.joins[ji].onConds.splice(oi, 1); })}>×</button>
            )}
          </div>
        ))}
        <button className="add-btn-sm" onClick={() => setQ(q => { q.joins[ji].onConds.push(mkOn()); })}>+ AND</button>

        {/* Columns to return from join */}
        {j.srcType === 'table' && j.table && q.op === 'SELECT' && (
          <>
            <div className="jc-label">Colunas a retornar deste JOIN:</div>
            <button className="add-btn-sm" onClick={() => setQ(q => { q.joins[ji].cols = jCols.map(c => c.Coluna); })}>Todas</button>
            <div className="jc-grid">
              {jCols.map(c => (
                <label key={c.Coluna} className="col-item">
                  <input type="checkbox" checked={j.cols.includes(c.Coluna)}
                    onChange={e => setQ(q => {
                      if (e.target.checked) { if (!q.joins[ji].cols.includes(c.Coluna)) q.joins[ji].cols.push(c.Coluna); }
                      else { q.joins[ji].cols = q.joins[ji].cols.filter(x => x !== c.Coluna); }
                    })} />
                  <span className="ci-name">{c.Coluna}</span>
                  <span className="ci-type">{c['Tipo de Dado'] || ''}</span>
                </label>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════
// IF BLOCK
// ═══════════════════════════════════════
function IfBlock({ blk, bi, update, tables, engine }) {
  return (
    <>
      {blk.branches.map((br, bri) => (
        <div key={br.id} className="if-branch">
          <div className="if-head">
            <span className="if-kw">{bri === 0 ? 'IF' : 'ELSE IF'}</span>
            <input className="if-cond" value={br.cond || ''} placeholder="@variavel IS NOT NULL"
              onChange={e => update(s => { s.blocks[bi].branches[bri].cond = e.target.value; })} />
            {bri > 0 && (
              <button className="rem-btn" onClick={() => update(s => { s.blocks[bi].branches.splice(bri, 1); })}>×</button>
            )}
          </div>
          <div className="sc-label">Query do bloco BEGIN...END</div>
          <QueryBlock q={br.query} path={['blocks', bi, 'branches', bri, 'query']} update={update} tables={tables} engine={engine} depth={1} />
        </div>
      ))}
      <div className="sc-row" style={{ flexWrap: 'wrap' }}>
        <button className="add-btn-sm" onClick={() => update(s => {
          s.blocks[bi].branches.push({ id: uid(), cond: '', query: mkQ() });
        })}>+ ELSE IF</button>
        {!blk.elseQ && (
          <button className="add-btn-sm" onClick={() => update(s => { s.blocks[bi].elseQ = mkQ(); })}>+ ELSE</button>
        )}
      </div>
      {blk.elseQ && (
        <div className="if-branch">
          <div className="if-head">
            <span className="if-kw">ELSE</span>
            <button className="rem-btn" onClick={() => update(s => { s.blocks[bi].elseQ = null; })}>×</button>
          </div>
          <QueryBlock q={blk.elseQ} path={['blocks', bi, 'elseQ']} update={update} tables={tables} engine={engine} depth={1} />
        </div>
      )}
    </>
  );
}

// ═══════════════════════════════════════
// CTE BLOCK
// ═══════════════════════════════════════
function CteBlock({ blk, bi, update, tables, engine }) {
  return (
    <>
      {blk.ctes.map((cte, ci) => (
        <div key={cte.id} className="cte-block">
          <div className="cte-name-row">
            <span style={{ color: 'var(--pk)', fontWeight: 700 }}>{ci === 0 ? 'WITH' : ','}</span>
            <input className="cte-name" value={cte.name} placeholder="NomeCTE"
              onChange={e => update(s => { s.blocks[bi].ctes[ci].name = e.target.value; })} />
            <span style={{ color: 'var(--text-dim)' }}>AS (</span>
            {blk.ctes.length > 1 && (
              <button className="rem-btn" onClick={() => update(s => { s.blocks[bi].ctes.splice(ci, 1); })}>×</button>
            )}
          </div>
          <QueryBlock q={cte.query} path={['blocks', bi, 'ctes', ci, 'query']} update={update} tables={tables} engine={engine} depth={1} />
        </div>
      ))}
      <button className="add-btn-sm" onClick={() => update(s => {
        s.blocks[bi].ctes.push({ id: uid(), name: `CTE${blk.ctes.length + 1}`, query: mkQ() });
      })}>+ CTE</button>
      <div className="sc-label" style={{ marginTop: 8 }}>Query Final (SELECT do CTE)</div>
      <QueryBlock q={blk.finalQ} path={['blocks', bi, 'finalQ']} update={update} tables={tables} engine={engine} depth={0} />
    </>
  );
}
