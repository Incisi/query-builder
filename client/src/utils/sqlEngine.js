// ═══════════════════════════════════════
// SQL DIALECT ADAPTERS
// ═══════════════════════════════════════

const DIALECTS = {
  sqlserver: {
    quoteId: (id) => `[${id}]`,
    topN: (n) => `TOP ${n} `,
    nolock: ' WITH (NOLOCK)',
    readcommitted: ' WITH (READCOMMITTEDLOCK)',
    limitClause: null,
    cast: (col, type) => `CAST(${col} AS ${type})`,
    isoDate: (col) => `CONVERT(VARCHAR(10), ${col}, 120)`,
    trim: (col) => `LTRIM(RTRIM(${col}))`,
    ifNull: (col, val) => `ISNULL(${col}, ${val})`,
    setIsolation: 'SET TRANSACTION ISOLATION LEVEL READ COMMITTED;',
    setNocount: 'SET NOCOUNT ON;',
    declare: (name, type, val) => `DECLARE ${name} ${type}${val ? ` = ${val}` : ''};`,
    ifBlock: (cond) => `IF (${cond})`,
    beginEnd: true,
    cteKeyword: 'WITH',
  },
  postgresql: {
    quoteId: (id) => `"${id}"`,
    topN: null,
    nolock: '',
    readcommitted: '',
    limitClause: (n) => `\nLIMIT ${n}`,
    cast: (col, type) => `${col}::${type}`,
    isoDate: (col) => `${col}::DATE`,
    trim: (col) => `TRIM(${col})`,
    ifNull: (col, val) => `COALESCE(${col}, ${val})`,
    setIsolation: 'SET TRANSACTION ISOLATION LEVEL READ COMMITTED;',
    setNocount: null,
    declare: null,
    ifBlock: null,
    beginEnd: false,
    cteKeyword: 'WITH',
  },
  bigquery: {
    quoteId: (id) => `\`${id}\``,
    topN: null,
    nolock: '',
    readcommitted: '',
    limitClause: (n) => `\nLIMIT ${n}`,
    cast: (col, type) => `CAST(${col} AS ${type})`,
    isoDate: (col) => `DATE(${col})`,
    trim: (col) => `TRIM(${col})`,
    ifNull: (col, val) => `IFNULL(${col}, ${val})`,
    setIsolation: null,
    setNocount: null,
    declare: (name, type, val) => `DECLARE ${name} ${type}${val ? ` DEFAULT ${val}` : ''};`,
    ifBlock: null,
    beginEnd: false,
    cteKeyword: 'WITH',
  },
  mysql: {
    quoteId: (id) => `\`${id}\``,
    topN: null,
    nolock: '',
    readcommitted: '',
    limitClause: (n) => `\nLIMIT ${n}`,
    cast: (col, type) => `CAST(${col} AS ${type})`,
    isoDate: (col) => `DATE(${col})`,
    trim: (col) => `TRIM(${col})`,
    ifNull: (col, val) => `IFNULL(${col}, ${val})`,
    setIsolation: 'SET TRANSACTION ISOLATION LEVEL READ COMMITTED;',
    setNocount: null,
    declare: (name, type, val) => `SET ${name} = ${val || 'NULL'};`,
    ifBlock: null,
    beginEnd: false,
    cteKeyword: 'WITH',
  },
  oracle: {
    quoteId: (id) => `"${id}"`,
    topN: null,
    nolock: '',
    readcommitted: '',
    limitClause: (n) => `\nFETCH FIRST ${n} ROWS ONLY`,
    cast: (col, type) => `CAST(${col} AS ${type})`,
    isoDate: (col) => `TO_DATE(${col}, 'YYYY-MM-DD')`,
    trim: (col) => `TRIM(${col})`,
    ifNull: (col, val) => `NVL(${col}, ${val})`,
    setIsolation: null,
    setNocount: null,
    declare: null,
    ifBlock: null,
    beginEnd: false,
    cteKeyword: 'WITH',
  },
};

export function getDialect(engine) {
  return DIALECTS[engine] || DIALECTS.sqlserver;
}

// ═══════════════════════════════════════
// UTILS
// ═══════════════════════════════════════
export function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
export function uid() { return Math.random().toString(36).slice(2, 8); }

export function getTableCols(tables, name) {
  return tables.find(t => t.Tabela === name)?.Colunas || [];
}

export function getTableFull(tables, name) {
  const td = tables.find(t => t.Tabela === name);
  return td ? `${td.Schema}.${name}` : `dbo.${name}`;
}

export function fmtVal(v, tp) {
  if (v === '' || v == null) return 'NULL';
  if (/^@/.test(v.trim())) return v.trim();
  const nums = ['int', 'bigint', 'smallint', 'tinyint', 'float', 'float64', 'decimal', 'numeric', 'real', 'money', 'bit', 'integer', 'number'];
  if (nums.some(n => (tp || '').toLowerCase().startsWith(n))) return v;
  return `'${v}'`;
}

function ind(n) { return '    '.repeat(n); }

// ═══════════════════════════════════════
// DATA MODEL FACTORIES
// ═══════════════════════════════════════
export function mkQ(op = 'SELECT') {
  return {
    id: uid(), op, table: null, mainAlias: 't1',
    cols: [], joins: [], where: [], gb: [], ob: [], cases: [], sets: [],
    opts: { dist: false, top: '', nolock: false, rc: false },
    typeCasts: {},
  };
}
export function mkJoin() {
  return {
    id: uid(), type: 'INNER', srcType: 'table',
    table: null, sq: mkQ(), alias: '',
    onConds: [mkOn()], cols: [],
  };
}
export function mkOn() { return { id: uid(), lTbl: 'main', lCol: '', op: '=', rCol: '', rMode: 'col', rVal: '' }; }
export function mkDecl() { return { id: uid(), name: '@variavel', type: 'VARCHAR(50)', value: '' }; }
export function mkBlock(kind) {
  if (kind === 'query') return { id: uid(), kind, query: mkQ() };
  if (kind === 'if') return { id: uid(), kind, branches: [{ id: uid(), cond: '', query: mkQ() }], elseQ: null };
  if (kind === 'cte') return { id: uid(), kind, ctes: [{ id: uid(), name: 'MeuCTE', query: mkQ() }], finalQ: mkQ() };
}

export function mkScript() {
  return {
    pre: { rc: false, nocount: false, decls: [] },
    blocks: [],
  };
}

// ═══════════════════════════════════════
// SQL GENERATION
// ═══════════════════════════════════════
export function getAvailTbls(tables, q, base = 't1') {
  const out = [];
  if (q.table) out.push({ key: 'main', alias: base, name: q.table, cols: getTableCols(tables, q.table) });
  q.joins.forEach((j, i) => {
    const alias = j.alias || `j${i + 1}`;
    if (j.srcType === 'table' && j.table) {
      out.push({ key: `j${i}`, alias, name: j.table, cols: getTableCols(tables, j.table) });
    } else if (j.srcType === 'subquery') {
      const sqCols = getSQCols(j.sq);
      out.push({ key: `j${i}`, alias, name: '(subquery)', cols: sqCols });
    }
  });
  return out;
}

function getSQCols(sq) {
  const out = sq.cols.map(c => ({ Coluna: (c.alias || c.name), 'Tipo de Dado': c.type || '' }));
  sq.cases.forEach(cw => { if (cw.alias) out.push({ Coluna: cw.alias, 'Tipo de Dado': '' }); });
  return out;
}

function jAlias(j, i) { return j.alias || `j${i + 1}`; }

function tblAlias(key, q, base) {
  if (key === 'main') return base;
  const i = parseInt(key.slice(1));
  return jAlias(q.joins[i], i);
}

function applyTypeCast(colExpr, castType, engine) {
  const d = getDialect(engine);
  if (!castType) return colExpr;
  switch (castType) {
    case 'trim': return d.trim(colExpr);
    case 'isoDate': return d.isoDate(colExpr);
    case 'decimal': return d.cast(colExpr, 'DECIMAL(18,2)');
    case 'int': return d.cast(colExpr, 'INT');
    case 'varchar': return d.cast(colExpr, 'VARCHAR(255)');
    case 'upper': return `UPPER(${colExpr})`;
    case 'lower': return `LOWER(${colExpr})`;
    default: return colExpr;
  }
}

export function sqlQ(tables, engine, q, depth = 0, baseArg = 't1') {
  const base = q.mainAlias || baseArg;
  if (!q.table) return ind(depth) + '-- selecione uma tabela';
  const full = getTableFull(tables, q.table);
  const avail = getAvailTbls(tables, q, base);
  const d = getDialect(engine);

  let hint = '';
  if (engine === 'sqlserver') {
    if (q.opts.nolock) hint = d.nolock;
    else if (q.opts.rc) hint = d.readcommitted;
  }

  if (q.op === 'SELECT') {
    const dist = q.opts.dist ? 'DISTINCT ' : '';
    let top = '';
    if (q.opts.top && d.topN) top = d.topN(q.opts.top);

    const selCols = [];
    q.cases.forEach(cw => {
      if (!cw.col) return;
      const al = cw.alias ? ` AS ${cw.alias}` : '';
      selCols.push(`${ind(depth + 1)}CASE WHEN ${base}.${cw.col} ${cw.when || "= ''"}\n${ind(depth + 2)}THEN ${cw.then || "''"}\n${ind(depth + 2)}ELSE ${cw.els || "''"}\n${ind(depth + 1)}END${al}`);
    });

    if (q.cols.length) {
      q.cols.forEach(c => {
        const al = c.alias ? ` AS ${c.alias}` : '';
        const va = c.varAss ? `${c.varAss} = ` : '';
        let expr = `${base}.${c.name}`;
        const castType = q.typeCasts?.[c.name];
        if (castType) expr = applyTypeCast(expr, castType, engine);
        selCols.push(`${ind(depth + 1)}${va}${expr}${al}`);
      });
    } else {
      selCols.push(`${ind(depth + 1)}${base}.*`);
    }

    q.joins.filter(j => j.cols?.length).forEach((j, i) => {
      const a = jAlias(j, i);
      j.cols.forEach(c => selCols.push(`${ind(depth + 1)}${a}.${c}`));
    });

    let sql = `${ind(depth)}SELECT ${dist}${top}\n${selCols.join(',\n')}\n${ind(depth)}FROM ${full} ${base}${hint}`;
    q.joins.forEach((j, ji) => { sql += '\n' + sqlJoin(tables, engine, j, ji, q, depth, base, avail); });
    const wh = sqlWhere(tables, q, depth, base, avail);
    if (wh) sql += '\n' + wh;

    if (q.gb?.filter(g => g.col).length) {
      const gb = q.gb.filter(g => g.col).map(g => `${tblAlias(g.tbl || 'main', q, base)}.${g.col}`).join(', ');
      sql += `\n${ind(depth)}GROUP BY ${gb}`;
    }
    if (q.ob?.filter(o => o.col).length) {
      const ob = q.ob.filter(o => o.col).map(o => `${tblAlias(o.tbl || 'main', q, base)}.${o.col} ${o.dir}`).join(', ');
      sql += `\n${ind(depth)}ORDER BY ${ob}`;
    }
    if (q.opts.top && d.limitClause && !d.topN) {
      sql += d.limitClause(q.opts.top);
    }
    return sql;
  }

  if (q.op === 'INSERT') {
    if (!q.cols.length) return `${ind(depth)}INSERT INTO ${full} (col1, ...)\n${ind(depth)}VALUES ('val1', ...)`;
    const vs = q.cols.map(c => `${ind(depth + 1)}${fmtVal(c.insVal || '', c.type)}`);
    return `${ind(depth)}INSERT INTO ${full} (\n${q.cols.map(c => `${ind(depth + 1)}${c.name}`).join(',\n')}\n${ind(depth)})\n${ind(depth)}VALUES (\n${vs.join(',\n')}\n${ind(depth)})`;
  }

  if (q.op === 'UPDATE') {
    const sets = q.sets.filter(s => s.col).map(s => {
      const ci = getTableCols(tables, q.table).find(c => c.Coluna === s.col);
      return `${ind(depth + 1)}${base}.${s.col} = ${fmtVal(s.val, ci?.['Tipo de Dado'])}`;
    }).join(',\n');
    let sql = `${ind(depth)}UPDATE ${base}\n${ind(depth)}SET\n${sets || ind(depth + 1) + '-- col = val'}\n${ind(depth)}FROM ${full} ${base}`;
    q.joins.forEach((j, ji) => { sql += '\n' + sqlJoin(tables, engine, j, ji, q, depth, base, avail); });
    const wh = sqlWhere(tables, q, depth, base, avail);
    if (wh) sql += '\n' + wh;
    return sql;
  }

  if (q.op === 'DELETE') {
    let sql = `${ind(depth)}DELETE ${base}\n${ind(depth)}FROM ${full} ${base}`;
    q.joins.forEach((j, ji) => { sql += '\n' + sqlJoin(tables, engine, j, ji, q, depth, base, avail); });
    const wh = sqlWhere(tables, q, depth, base, avail);
    if (wh) sql += '\n' + wh;
    else sql += `\n${ind(depth)}-- ⚠️ Sem WHERE: deletará TUDO!`;
    return sql;
  }

  return `${ind(depth)}-- op não suportada`;
}

function sqlJoin(tables, engine, j, ji, q, depth, base, avail) {
  const alias = jAlias(j, ji);
  let src;
  if (j.srcType === 'subquery') {
    if (!j.sq.table) return `${ind(depth)}${j.type} JOIN (\n${ind(depth + 1)}-- configure a subquery\n${ind(depth)}) ${alias}\n${ind(depth + 1)}ON ...`;
    const sqSQL = sqlQ(tables, engine, j.sq, depth + 1, 'sq');
    src = `(\n${sqSQL}\n${ind(depth)}) ${alias}`;
  } else if (j.table) {
    src = `${getTableFull(tables, j.table)} ${alias}`;
  } else {
    return `${ind(depth)}${j.type} JOIN <TABELA> ${alias}\n${ind(depth + 1)}ON ...`;
  }

  const ons = j.onConds.filter(c => c.lCol).map((c, ci) => {
    let lA;
    if (c.lTbl === 'main') lA = base;
    else if (c.lTbl === 'self') lA = alias;
    else lA = jAlias(q.joins[parseInt(c.lTbl.slice(1))], parseInt(c.lTbl.slice(1)));
    const rSide = (c.rMode === 'val') ? (c.rVal || '?') : `${alias}.${c.rCol || '<col>'}`;
    return `${ci === 0 ? '' : ind(depth + 2) + 'AND '}${lA}.${c.lCol} ${c.op} ${rSide}`;
  });
  const onStr = ons.length ? ons.join('\n') : `${base}.<col> = ${alias}.<col>`;
  return `${ind(depth)}${j.type} JOIN ${src}\n${ind(depth + 1)}ON ${onStr}`;
}

function sqlWhere(tables, q, depth, base, avail) {
  const conds = q.where.filter(c => c.col);
  if (!conds.length) return '';
  return conds.map((c, i) => {
    const pref = i === 0 ? 'WHERE' : c.logic;
    const tbl = avail.find(t => t.key === c.tbl) || avail[0];
    const col = `${tbl?.alias || base}.${c.col}`;
    let expr;
    if (c.op === 'IS NULL') expr = `${col} IS NULL`;
    else if (c.op === 'IS NOT NULL') expr = `${col} IS NOT NULL`;
    else if (c.op === 'LIKE' || c.op === 'NOT LIKE') expr = `${col} ${c.op} '${c.val || '%valor%'}'`;
    else if (c.op === 'IN' || c.op === 'NOT IN') {
      const vs = (c.val || '').split(',').map(v => fmtVal(v.trim(), 'varchar')).join(', ');
      expr = `${col} ${c.op} (${vs || "''"})`;
    } else if (c.op === 'BETWEEN') {
      const pts = (c.val || ',').split(',');
      expr = `${col} BETWEEN ${fmtVal((pts[0] || '').trim(), 'varchar')} AND ${fmtVal((pts[1] || '').trim(), 'varchar')}`;
    } else {
      const ci = (tbl?.cols || []).find(cl => cl.Coluna === c.col);
      expr = `${col} ${c.op} ${fmtVal(c.val, ci?.['Tipo de Dado'])}`;
    }
    return `${ind(depth)}${pref} ${expr}`;
  }).join('\n');
}

// ═══════════════════════════════════════
// FULL SCRIPT GENERATION
// ═══════════════════════════════════════
export function sqlScript(tables, engine, script) {
  const lines = [];
  const p = script.pre;
  const d = getDialect(engine);

  if (p.rc && d.setIsolation) lines.push(d.setIsolation);
  if (p.nocount && d.setNocount) lines.push(d.setNocount);

  if (p.decls.length && d.declare) {
    lines.push('');
    p.decls.forEach(dl => {
      lines.push(d.declare(dl.name, dl.type, dl.value));
    });
  }

  if (script.blocks.length) lines.push('');

  script.blocks.forEach((blk, bi) => {
    if (bi > 0) lines.push('');
    if (blk.kind === 'query') {
      lines.push(sqlQ(tables, engine, blk.query, 0, 't1') + ';');
    } else if (blk.kind === 'if' && d.ifBlock) {
      blk.branches.forEach((br, bri) => {
        lines.push(`${bri === 0 ? 'IF' : 'ELSE IF'} (${br.cond || '@variavel IS NOT NULL'})`);
        if (d.beginEnd) lines.push('BEGIN');
        lines.push(sqlQ(tables, engine, br.query, 1, 't1') + ';');
        if (d.beginEnd) lines.push('END');
      });
      if (blk.elseQ) {
        lines.push('ELSE');
        if (d.beginEnd) lines.push('BEGIN');
        lines.push(sqlQ(tables, engine, blk.elseQ, 1, 't1') + ';');
        if (d.beginEnd) lines.push('END');
      }
    } else if (blk.kind === 'cte') {
      blk.ctes.forEach((cte, ci) => {
        const prefix = ci === 0 ? d.cteKeyword : '';
        lines.push(`${prefix}${ci === 0 ? '' : ','} ${cte.name} AS (`);
        lines.push(sqlQ(tables, engine, cte.query, 1, 'cte'));
        lines.push(')');
      });
      lines.push(sqlQ(tables, engine, blk.finalQ, 0, 't1') + ';');
    } else if (blk.kind === 'query') {
      lines.push(sqlQ(tables, engine, blk.query, 0, 't1') + ';');
    }
  });

  if (!lines.length) return '-- Configure o script no painel ao lado';
  return lines.join('\n');
}

// ═══════════════════════════════════════
// SQL SYNTAX HIGHLIGHT
// ═══════════════════════════════════════
export function sqlHL(sql) {
  const kws = ['SET TRANSACTION ISOLATION LEVEL READ COMMITTED', 'SET NOCOUNT ON', 'WITH\\s*\\(NOLOCK\\)', 'WITH\\s*\\(READCOMMITTEDLOCK\\)', 'ORDER BY', 'GROUP BY', 'INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'INSERT INTO', 'ELSE IF', 'FETCH FIRST', 'ROWS ONLY', 'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'FROM', 'WHERE', 'AND', 'OR', 'ON', 'AS', 'TOP', 'DISTINCT', 'NOT NULL', 'IS NOT NULL', 'IS NULL', 'NOT', 'NULL', 'LIKE', 'IN', 'BETWEEN', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'IF', 'BEGIN', 'WITH', 'DECLARE', 'SET', 'EXISTS', 'LIMIT', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'ISNULL', 'COALESCE', 'IFNULL', 'NVL', 'NULLIF', 'TRY_CAST', 'CAST', 'UPPER', 'LOWER', 'TRIM', 'LTRIM', 'RTRIM', 'CONVERT', 'DATE', 'TO_DATE', 'DEFAULT'];
  let r = esc(sql);
  r = r.replace(new RegExp(`\\b(${kws.map(k => k.replace(/ /g, '\\s+')).join('|')})\\b`, 'gi'), '<span class="sk">$1</span>');
  r = r.replace(/'([^']*)'/g, '<span class="sv">\'$1\'</span>');
  r = r.replace(/\b(\d+(\.\d+)?)\b/g, '<span class="sn">$1</span>');
  r = r.replace(/(--[^\n]*)/g, '<span class="scm">$1</span>');
  r = r.replace(/⚠️[^\n]*/g, '<span class="scm">$&</span>');
  r = r.replace(/\b(t1|t2|sq|cte|j\d+|dbo)\b/g, '<span class="st">$1</span>');
  r = r.replace(/\B(@\w+)/g, '<span class="sa">$1</span>');
  return r;
}

// ═══════════════════════════════════════
// SQL LINTER
// ═══════════════════════════════════════
export function lintScript(script, tables) {
  const warnings = [];

  script.blocks.forEach((blk, bi) => {
    const queries = [];
    if (blk.kind === 'query') queries.push(blk.query);
    else if (blk.kind === 'if') {
      blk.branches.forEach(br => queries.push(br.query));
      if (blk.elseQ) queries.push(blk.elseQ);
    } else if (blk.kind === 'cte') {
      blk.ctes.forEach(c => queries.push(c.query));
      queries.push(blk.finalQ);
    }

    queries.forEach(q => {
      if (!q.table) return;

      // DELETE/UPDATE without WHERE
      if ((q.op === 'DELETE' || q.op === 'UPDATE') && (!q.where || q.where.filter(w => w.col).length === 0)) {
        warnings.push(`Bloco ${bi + 1}: ${q.op} sem cláusula WHERE — pode afetar TODOS os registros.`);
      }

      // SELECT * without limit
      if (q.op === 'SELECT' && q.cols.length === 0 && !q.opts.top) {
        warnings.push(`Bloco ${bi + 1}: SELECT * sem TOP/LIMIT — pode retornar muitos dados.`);
      }
    });
  });

  return warnings;
}
