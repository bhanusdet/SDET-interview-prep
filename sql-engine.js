// A small SQL engine for the SQL page. It follows PostgreSQL rules where databases differ
// (NULLs sort last, LIKE is case-sensitive, 7 / 2 is 3) and covers only what the page teaches.
(function (root) {
    'use strict';
    const fail = m => { throw new Error(m); };

    // ---------- Text to tokens ----------
    function tokens(sql) {
        const out = [], re = /\s+|--[^\n]*|\/\*[\s\S]*?\*\/|(\d+\.\d+|\d+)|'((?:[^']|'')*)'|"([^"]*)"|([A-Za-z_][A-Za-z_0-9]*)|(::|<>|!=|<=|>=|\|\||[-+*\/%(),.;=<>?])/y;
        let at = 0;
        while (at < sql.length) {
            re.lastIndex = at;
            const m = re.exec(sql);
            if (!m) fail(sql[at] === "'" ? 'A text is not closed. Look for a missing \' quote.' : /[\u2018\u2019\u201c\u201d]/.test(sql[at]) ? 'Curly quotes do not work in SQL. Use the straight one: \'' : 'Unexpected character: ' + sql[at]);
            if (m[1] !== undefined) out.push({ k: 'num', v: m[1] });
            else if (m[2] !== undefined) out.push({ k: 'str', v: m[2].replace(/''/g, "'") });
            else if (m[3] !== undefined) out.push({ k: 'id', v: m[3].toLowerCase(), q: true });
            else if (m[4] !== undefined) out.push({ k: 'id', v: m[4].toLowerCase() });
            else if (m[5] !== undefined) out.push({ k: 'op', v: m[5] });
            at = re.lastIndex;
        }
        out.push({ k: 'end', v: 'the end' });
        return out;
    }

    // ---------- Tokens to a tree ----------
    const RESERVED = new Set('select from where group having order limit offset union except intersect on join inner left right full cross as and or not in is null like ilike between exists case when then else end distinct with values set insert update delete create table into by asc desc using'.split(' '));
    const AGG = new Set(['count', 'sum', 'avg', 'min', 'max']);
    const WIN = new Set(['row_number', 'rank', 'dense_rank', 'lag', 'lead']);

    function parse(sql) {
        const T = tokens(sql);
        let p = 0, params = 0;
        const is = (...w) => w.every((x, i) => T[p + i] && !T[p + i].q && T[p + i].k !== 'str' && T[p + i].v === x);
        const eat = (...w) => is(...w) && (p += w.length, true);
        const need = (...w) => eat(...w) || fail('Syntax error near "' + T[p].v + '". Expected ' + w.join(' ').toUpperCase() + '.');
        const name = what => {
            const t = T[p];
            if (t.k !== 'id' || (!t.q && RESERVED.has(t.v))) fail('Syntax error near "' + t.v + '". Expected ' + what + '.');
            p++;
            return t.v;
        };
        const list = f => { const a = [f()]; while (eat(',')) a.push(f()); return a; };
        const names = () => { need('('); const a = list(() => name('a column')); need(')'); return a; };

        const LEVELS = [['or'], ['and'], null, null, ['+', '-', '||'], ['*', '/', '%']];
        function expr(l = 0) {
            if (l === 2) return eat('not') ? { t: 'not', a: expr(2) } : expr(3);
            if (l === 3) return compare();
            if (l === 6) return unary();
            let a = expr(l + 1);
            for (let o; (o = LEVELS[l].find(x => is(x)));) { p++; a = { t: 'bin', o, a, b: expr(l + 1) }; }
            return a;
        }
        function compare() {
            let a = expr(4);
            for (;;) {
                const o = ['=', '<>', '!=', '<=', '>=', '<', '>'].find(x => is(x));
                if (o) { p++; a = { t: 'cmp', o: o === '!=' ? '<>' : o, a, b: expr(4) }; continue; }
                if (eat('is')) { const n = eat('not'); need('null'); a = { t: 'isnull', a, n }; continue; }
                const n = is('not') && ['in', 'like', 'ilike', 'between'].includes(T[p + 1].v) && eat('not');
                if (eat('between')) { const lo = expr(4); need('and'); a = { t: 'between', a, lo, hi: expr(4), n }; continue; }
                if (is('like') || is('ilike')) { const i = T[p++].v === 'ilike'; a = { t: 'like', a, b: expr(4), i, n }; continue; }
                if (eat('in')) {
                    need('(');
                    a = is('select') || is('with') ? { t: 'inq', a, q: query(), n } : { t: 'in', a, l: list(expr), n };
                    need(')');
                    continue;
                }
                return a;
            }
        }
        function unary() {
            if (eat('-')) return { t: 'neg', a: unary() };
            let a = primary();
            while (eat('::')) a = { t: 'cast', a, to: type() };
            return a;
        }
        function type() {
            const n = name('a type');
            if (n === 'double') eat('precision');
            if (eat('(')) { list(() => { if (T[p].k !== 'num') fail('A type size must be a number.'); p++; }); need(')'); }
            return n;
        }
        function over(f) {
            if (!eat('over')) { if (WIN.has(f.n)) fail(f.n.toUpperCase() + '() needs OVER (...).'); return f; }
            need('(');
            const w = { t: 'win', f, part: [], order: [] };
            if (eat('partition', 'by')) w.part = list(expr);
            if (eat('order', 'by')) w.order = orders();
            need(')');
            return w;
        }
        function primary() {
            const t = T[p];
            if (t.k === 'num') { p++; return { t: 'lit', v: Number(t.v), dec: t.v.includes('.') }; }
            if (t.k === 'str') { p++; return { t: 'lit', v: t.v }; }
            if (eat('?')) return { t: 'param', i: params++ };
            if (eat('null')) return { t: 'lit', v: null };
            if (eat('true')) return { t: 'lit', v: true };
            if (eat('false')) return { t: 'lit', v: false };
            if (is('current_date')) { p++; return { t: 'lit', v: DB.TODAY }; }
            if (eat('(')) {
                const a = is('select') || is('with') ? { t: 'sub', q: query() } : expr();
                need(')');
                return a;
            }
            if (eat('exists')) { need('('); const q = query(); need(')'); return { t: 'exists', q }; }
            if (eat('case')) {
                const on = is('when') ? null : expr(), w = [];
                while (eat('when')) { const c = expr(); need('then'); w.push([c, expr()]); }
                if (!w.length) need('when');
                const e = eat('else') ? expr() : null;
                need('end');
                return { t: 'case', on, w, e };
            }
            if (eat('cast')) { need('('); const a = expr(); need('as'); const to = type(); need(')'); return { t: 'cast', a, to }; }
            const n = name('a value or a column');
            if (n === 'date' && T[p].k === 'str') return { t: 'lit', v: T[p++].v };
            if (eat('(')) {
                const f = { t: 'fn', n, a: [] };
                if (eat('*')) f.star = true;
                else if (!is(')')) { f.d = eat('distinct'); f.a = list(expr); }
                need(')');
                return over(f);
            }
            if (eat('.')) return { t: 'col', q: n, n: name('a column') };
            return { t: 'col', n, dq: t.q };
        }
        function orders() {
            return list(() => {
                const e = expr(), d = eat('desc') || (eat('asc'), false);
                const nulls = eat('nulls', 'first') ? 'first' : eat('nulls', 'last') ? 'last' : d ? 'first' : 'last';
                return { e, d, nulls };
            });
        }
        const alias = () => eat('as') ? name('an alias') : T[p].k === 'id' && (T[p].q || !RESERVED.has(T[p].v)) ? T[p++].v : null;
        function source() {
            if (eat('(')) { const q = query(); need(')'); return { q, as: alias() || fail('A query in FROM needs a name: (SELECT ...) AS t') }; }
            const n = name('a table');
            return { n, as: alias() || n };
        }
        function select() {
            if (eat('(')) { const q = query(); need(')'); return q; }
            need('select');
            const s = { t: 'select', distinct: eat('distinct'), from: [], group: [] };
            s.cols = list(() => {
                if (eat('*')) return { star: true };
                if (T[p].k === 'id' && T[p + 1].v === '.' && T[p + 2].v === '*') { p += 3; return { star: T[p - 3].v }; }
                const e = expr();
                return { e, as: alias() };
            });
            if (eat('from')) {
                s.from.push({ kind: 'cross', src: source() });
                for (;;) {
                    if (eat(',')) { s.from.push({ kind: 'cross', src: source() }); continue; }
                    let kind = null;
                    if (eat('cross', 'join')) kind = 'cross';
                    else if (eat('join') || eat('inner', 'join')) kind = 'inner';
                    else for (const k of ['left', 'right', 'full']) if (eat(k, 'join') || eat(k, 'outer', 'join')) kind = k;
                    if (!kind) break;
                    const j = { kind, src: source() };
                    if (kind !== 'cross') { if (!is('on')) fail('This JOIN needs an ON, so the database knows which rows belong together.'); p++; j.on = expr(); }
                    s.from.push(j);
                }
            }
            if (eat('where')) s.where = expr();
            if (eat('group', 'by')) s.group = list(expr);
            if (eat('having')) s.having = expr();
            return s;
        }
        function query() {
            const w = [];
            if (eat('with')) w.push(...list(() => { const n = name('a name'); need('as'); need('('); const q = query(); need(')'); return { n, q }; }));
            let q = select();
            for (;;) {
                const o = ['union', 'except', 'intersect'].find(x => is(x));
                if (!o) break;
                p++;
                q = { t: 'set', o, all: eat('all'), a: q, b: select() };
            }
            q = { t: 'query', w, body: q, order: eat('order', 'by') ? orders() : [] };
            if (eat('limit')) q.limit = expr(4);
            if (eat('offset')) q.offset = expr(4);
            return q;
        }
        function columnDef() {
            const c = { n: name('a column'), type: type() };
            for (;;) {
                if (eat('primary', 'key')) c.pk = c.notnull = c.uniq = true;
                else if (eat('not', 'null')) c.notnull = true;
                else if (eat('null')) { /* the default */ }
                else if (eat('unique')) c.uniq = true;
                else if (eat('default')) c.def = expr(4);
                else if (eat('check')) { need('('); c.check = expr(); need(')'); }
                else if (eat('references')) { c.ref = { t: name('a table') }; c.ref.c = is('(') ? names()[0] : 'id'; }
                else if (eat('generated')) { if (!eat('always')) need('by', 'default'); need('as', 'identity'); c.auto = true; }
                else return c;
            }
        }
        function statement() {
            if (is('select') || is('with') || is('(')) return query();
            if (eat('insert')) {
                need('into');
                const s = { t: 'insert', n: name('a table'), cols: is('(') ? names() : null };
                if (eat('values')) s.rows = list(() => { need('('); const r = list(expr); need(')'); return r; });
                else s.q = query();
                if (eat('on', 'conflict')) {
                    s.conflict = is('(') ? names() : [];
                    need('do');
                    if (eat('nothing')) s.set = null;
                    else { need('update', 'set'); s.set = sets(); }
                }
                return s;
            }
            if (eat('update')) { const n = name('a table'); need('set'); return { t: 'update', n, set: sets(), where: eat('where') ? expr() : null }; }
            if (eat('delete')) { need('from'); return { t: 'delete', n: name('a table'), where: eat('where') ? expr() : null }; }
            if (eat('begin') || eat('start', 'transaction')) return { t: 'begin' };
            if (eat('commit')) return { t: 'commit' };
            if (eat('rollback')) return { t: 'rollback' };
            if (eat('create', 'table')) {
                const s = { t: 'create', n: name('a table'), cols: [], uniq: [], pk: null };
                need('(');
                list(() => {
                    if (eat('primary', 'key')) s.uniq.push(s.pk = names());
                    else if (eat('unique')) s.uniq.push(names());
                    else s.cols.push(columnDef());
                });
                need(')');
                return s;
            }
            if (eat('alter', 'table')) { const n = name('a table'); need('add'); eat('column'); return { t: 'alter', n, col: columnDef() }; }
            if (eat('drop', 'table')) return { t: 'drop', n: name('a table') };
            const u = is('create', 'unique', 'index');
            if (u || is('create', 'index')) { p += u ? 3 : 2; const i = name('a name'); need('on'); return { t: 'index', i, n: name('a table'), cols: names(), u }; }
            if (is('explain')) fail('EXPLAIN works in a real database. This small practice one has no plan to show.');
            fail('This practice database does not know "' + T[p].v.toUpperCase() + '" here. Check the spelling of the first word.');
        }
        const sets = () => list(() => { const c = name('a column'); need('='); return [c, expr()]; });

        const all = [];
        while (T[p].k !== 'end') {
            if (eat(';')) continue;
            all.push(statement());
            if (T[p].k !== 'end' && !eat(';')) fail('Syntax error near "' + T[p].v + '".');
        }
        return all;
    }

    // ---------- Values ----------
    const DAY = /^\d{4}-\d\d-\d\d$/;
    function cmp(a, b) {
        if (typeof a !== typeof b) {
            if (typeof a === 'boolean' || typeof b === 'boolean') fail('You compare true/false with something else.');
            const n = x => typeof x === 'number' ? x : x.trim() !== '' && !isNaN(x) ? Number(x) : fail('"' + x + '" is not a number.');
            a = n(a); b = n(b);
        }
        // A plain day means midnight, as in a real database.
        if (typeof a === 'string' && a.length !== b.length) { if (DAY.test(a) && DAY.test(b.slice(0, 10))) a += ' 00:00:00'; else if (DAY.test(b) && DAY.test(a.slice(0, 10))) b += ' 00:00:00'; }
        return a < b ? -1 : a > b ? 1 : 0;
    }
    const num = v => typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && !isNaN(v) ? Number(v) : fail('"' + v + '" is not a number.');
    const tidy = n => Number(n.toFixed(10));
    const key = r => JSON.stringify(r);
    const INT = /^(int|integer|bigint|smallint|serial|bigserial)$/, DEC = /^(numeric|decimal|real|float|double)$/, TIME = /^(date|timestamp|timestamptz)$/;
    function cast(v, to) {
        if (v === null) return null;
        if (INT.test(to)) return Math.round(num(typeof v === 'boolean' ? +v : v));
        if (DEC.test(to)) return num(v);
        if (TIME.test(to)) {
            const m = /^(\d{4}-\d\d-\d\d)(?:[ T](\d\d:\d\d(?::\d\d)?))?$/.exec(v);
            if (!m || isNaN(Date.parse(m[1])) || new Date(m[1] + 'T00:00:00Z').toISOString().slice(0, 10) !== m[1]) fail('"' + v + '" is not a date. Write it as 2026-03-16.');
            return to === 'date' ? m[1] : m[1] + ' ' + (m[2] ? m[2].length === 5 ? m[2] + ':00' : m[2] : '00:00:00');
        }
        if (/^(text|varchar|char)$/.test(to)) return String(v);
        if (/^bool(ean)?$/.test(to)) return typeof v === 'boolean' ? v : fail('Use true or false.');
        fail('Unknown type: ' + to);
    }
    const truth = v => v === null || typeof v === 'boolean' ? v : fail('A condition must be true or false. Did you forget a comparison such as = ?');
    const and = (a, b) => a === false || b === false ? false : a === null || b === null ? null : true;
    const not = v => v === null ? null : !v;

    const F = {
        coalesce: null, nullif: null,
        lower: s => String(s).toLowerCase(), upper: s => String(s).toUpperCase(), trim: s => String(s).trim(), length: s => String(s).length,
        abs: n => Math.abs(num(n)), round: (n, d = 0) => { const k = 10 ** d, x = num(n) * k; return Math.sign(x) * Math.round(tidy(Math.abs(x))) / k; },
        substring: (s, a, n) => String(s).substr(a - 1, n), replace: (s, a, b) => String(s).split(a).join(b),
        date_trunc: (u, d) => { const n = { year: 4, month: 7, day: 10 }[u] || fail('DATE_TRUNC knows year, month and day here.'); return (d.slice(0, n) + '-01-01').slice(0, 10) + ' 00:00:00'; }
    };

    // ---------- The database ----------
    class DB {
        constructor() { this.tables = {}; this.saved = null; }
        clone() { const d = new DB(); d.tables = DB.copy(this.tables); return d; }
        static copy(t) { return Object.fromEntries(Object.entries(t).map(([n, x]) => [n, { ...x, cols: [...x.cols], uniq: [...x.uniq], rows: x.rows.map(r => [...r]) }])); }
        table(n) { return this.tables[n] || fail('Table "' + n + '" does not exist. The tables are: ' + Object.keys(this.tables).join(', ') + '.'); }

        run(sql, params = []) {
            this.params = params;
            const all = parse(sql);
            if (!all.length) fail('There is no query to run.');
            return all.map(s => {
                const before = DB.copy(this.tables);
                try { return this.exec(s); } catch (e) { this.tables = before; throw e; }
            });
        }

        // ---------- Expressions become functions ----------
        // scope: { cols: [{ t, n, dec, pk }], up, ctes }   env: { r: row, up: env, g: rows of the group, w: window values }
        find(e, scope) {
            let up = 0;
            for (let s = scope; s; s = s.up, up++) {
                const hits = s.cols.map((c, i) => [c, i]).filter(([c]) => c.n === e.n && (!e.q || c.t === e.q));
                if (hits.length > 1) fail('Column "' + e.n + '" is in more than one table. Say which one, for example ' + hits[0][0].t + '.' + e.n + '.');
                if (hits.length) return { c: hits[0][0], i: hits[0][1], up, s };
            }
            return null;
        }
        comp(e, scope, x = {}) {
            const C = y => this.comp(y, scope, x), same = x.keys && x.keys.find(k => k.s === JSON.stringify(e));
            if (same && !x.inAgg) return same.c;
            const pure = (list, f, dec) => ({ dec, f: env => { const v = list.map(c => c.f(env)); return v.includes(null) ? null : f(...v); } });
            switch (e.t) {
                case 'lit': return { f: () => e.v, dec: e.dec };
                case 'param': return { f: () => e.i < this.params.length ? this.params[e.i] : fail('A value for ? is missing.') };
                case 'col': {
                    const h = this.find(e, scope);
                    if (!h) {
                        if (e.q && !allCols(scope).some(c => c.t === e.q)) fail('There is no table called "' + e.q + '" in this query. Check FROM and the aliases.');
                        fail('Column "' + (e.q ? e.q + '.' : '') + e.n + '" does not exist' + (x.names && x.names.includes(e.n) ? ' yet. ' + x.where + ' runs before SELECT, so it cannot use a name you make in SELECT. Repeat the expression, or use WITH.' : '.') + (e.dq ? ' For text, use single quotes: \'' + e.n + '\'.' : ''));
                    }
                    if (x.keys && !x.inAgg && h.up === 0 && !x.keys.some(k => k.i === h.i || (k.pk && k.t === h.c.t)))
                        fail('Column "' + e.n + '" must be in GROUP BY, or inside COUNT, SUM, AVG, MIN or MAX. One group has many rows, so the database cannot know which value you want.');
                    const i = h.i;
                    if (h.up === 0) return { f: env => env.r[i], dec: h.c.dec };
                    return { dec: h.c.dec, f: env => { for (let k = 0; k < h.up; k++) env = env.up; return env.r[i]; } };
                }
                case 'neg': return pure([C(e.a)], v => -num(v), C(e.a).dec);
                case 'not': { const a = C(e.a); return { f: v => not(truth(a.f(v))) }; }
                case 'isnull': { const a = C(e.a); return { f: v => (a.f(v) === null) !== e.n }; }
                case 'cmp': return pure([C(e.a), C(e.b)], (a, b) => { const c = cmp(a, b); return { '=': c === 0, '<>': c !== 0, '<': c < 0, '>': c > 0, '<=': c <= 0, '>=': c >= 0 }[e.o]; });
                case 'between': { const r = C({ t: 'bin', o: 'and', a: { t: 'cmp', o: '>=', a: e.a, b: e.lo }, b: { t: 'cmp', o: '<=', a: e.a, b: e.hi } }); return e.n ? { f: v => not(r.f(v)) } : r; }
                case 'like': return pure([C(e.a), C(e.b)], (a, b) => new RegExp('^' + String(b).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '[\\s\\S]*').replace(/_/g, '[\\s\\S]') + '$', e.i ? 'i' : '').test(a) !== !!e.n);
                case 'in': case 'inq': {
                    const a = C(e.a), l = e.t === 'in' && e.l.map(C), q = e.t === 'inq' && this.query(e.q, scope);
                    if (q && q.cols.length !== 1) fail('The query inside IN must return one column.');
                    return { f: env => {
                        const v = a.f(env), all = q ? q.run(env).map(r => r[0]) : l.map(c => c.f(env));
                        if (!all.length) return !!e.n;
                        if (v === null) return null;
                        const hit = all.some(b => b !== null && cmp(v, b) === 0) ? true : all.includes(null) ? null : false;
                        return e.n ? not(hit) : hit;
                    } };
                }
                case 'exists': { const q = this.query(e.q, scope); return { f: env => q.run(env).length > 0 }; }
                case 'sub': {
                    const q = this.query(e.q, scope);
                    if (q.cols.length !== 1) fail('A query used as one value must return one column.');
                    return { dec: q.cols[0].dec, f: env => { const r = q.run(env); return r.length > 1 ? fail('A query used as one value returned ' + r.length + ' rows.') : r.length ? r[0][0] : null; } };
                }
                case 'case': {
                    const on = e.on && C(e.on), w = e.w.map(([c, v]) => [C(c), C(v)]), el = e.e && C(e.e);
                    return { dec: w.some(y => y[1].dec) || !!(el && el.dec), f: env => {
                        const o = on && on.f(env);
                        for (const [c, v] of w) { const k = c.f(env); if (on ? o !== null && k !== null && cmp(o, k) === 0 : truth(k) === true) return v.f(env); }
                        return el ? el.f(env) : null;
                    } };
                }
                case 'cast': { const a = C(e.a); return { f: v => cast(a.f(v), e.to), dec: DEC.test(e.to) }; }
                case 'bin': {
                    const a = C(e.a), b = C(e.b), dec = !!(a.dec || b.dec);
                    if (e.o === 'and') return { f: v => { const l = truth(a.f(v)); return l === false ? false : and(l, truth(b.f(v))); } };
                    if (e.o === 'or') return { f: v => { const l = truth(a.f(v)); return l === true ? true : not(and(not(l), not(truth(b.f(v))))); } };
                    if (e.o === '||') return pure([a, b], (p, q) => String(p) + String(q));
                    return pure([a, b], (p, q) => {
                        p = num(p); q = num(q);
                        if (e.o === '+') return tidy(p + q);
                        if (e.o === '-') return tidy(p - q);
                        if (e.o === '*') return tidy(p * q);
                        if (q === 0) fail('Division by zero. Protect it with NULLIF(..., 0).');
                        return e.o === '%' ? p % q : dec ? tidy(p / q) : Math.trunc(p / q);
                    }, dec);
                }
                case 'win': return this.win(e, scope, x);
                case 'fn': return this.fn(e, scope, x);
            }
        }
        fn(e, scope, x) {
            if (AGG.has(e.n)) {
                if (!x.agg) fail(e.n.toUpperCase() + '() is not allowed in ' + (x.where || 'this place') + '.' + (x.where === 'WHERE' ? ' WHERE runs before the groups exist. Use HAVING.' : ''));
                if (x.inAgg) fail('You cannot put one ' + e.n.toUpperCase() + '() inside another.');
                x.found = true;
                return this.agg(e, scope, x, env => env.g, (env, r) => ({ r, up: env.up }));
            }
            if (!(e.n in F)) fail('Function ' + e.n.toUpperCase() + '() does not exist in this practice database.');
            if (e.star || (!e.a.length)) fail(e.n.toUpperCase() + '() needs a value.');
            const a = e.a.map(y => this.comp(y, scope, x)), dec = a.some(c => c.dec);
            if (e.n === 'coalesce') return { dec, f: env => { for (const c of a) { const v = c.f(env); if (v !== null) return v; } return null; } };
            if (e.n === 'nullif') return { dec, f: env => { const v = a[0].f(env), w = a[1].f(env); return v !== null && w !== null && cmp(v, w) === 0 ? null : v; } };
            return { dec: dec || e.n === 'round', f: env => { const v = a.map(c => c.f(env)); return v.includes(null) ? null : F[e.n](...v); } };
        }
        agg(e, scope, x, rowsOf, envOf) {
            if (e.star && e.n !== 'count') fail(e.n.toUpperCase() + '(*) does not work. Name a column.');
            if (!e.star && e.a.length !== 1) fail(e.n.toUpperCase() + '() needs one column.');
            const a = e.star ? null : this.comp(e.a[0], scope, { ...x, inAgg: true });
            return { dec: e.n === 'avg' || (a && a.dec && e.n !== 'count'), f: env => {
                const rows = rowsOf(env);
                if (!a) return rows.length;
                let v = rows.map(r => a.f(envOf(env, r))).filter(y => y !== null);
                if (e.d) v = [...new Set(v)];
                if (e.n === 'count') return v.length;
                if (!v.length) return null;
                if (e.n === 'min') return v.reduce((p, q) => cmp(q, p) < 0 ? q : p);
                if (e.n === 'max') return v.reduce((p, q) => cmp(q, p) > 0 ? q : p);
                const s = v.reduce((p, q) => p + num(q), 0);
                return tidy(e.n === 'sum' ? s : s / v.length);
            } };
        }
        win(e, scope, x) {
            if (!x.wins) fail('Window functions such as ' + e.f.n.toUpperCase() + '() OVER are not allowed in ' + (x.where || 'this place') + '. Put them in a WITH query first, then filter.');
            const inner = { ...x, wins: null, where: 'another window function' };
            const part = e.part.map(y => this.comp(y, scope, inner)), order = this.sorter(e.order.map(o => ({ ...o, c: this.comp(o.e, scope, inner) })));
            const n = e.f.n;
            if (!WIN.has(n) && !AGG.has(n)) fail(n.toUpperCase() + '() cannot be used with OVER.');
            if (/^(rank|dense_rank|lag|lead)$/.test(n) && !e.order.length) fail(n.toUpperCase() + '() needs ORDER BY inside OVER (...).');
            const args = WIN.has(n) ? e.f.a.map(y => this.comp(y, scope, inner)) : [];
            if (/^(lag|lead)$/.test(n) && !args.length) fail(n.toUpperCase() + '() needs a column.');
            // In a grouped query, the argument of SUM(...) OVER is itself built from the groups.
            const raw = x.keys && e.f.a.length ? this.comp(e.f.a[0], scope, inner) : null;
            const total = AGG.has(n) && this.agg(raw ? { ...e.f, a: [{ t: 'raw' }] } : e.f, scope, raw ? { raw } : inner, env => env.span, (env, r) => r);
            const at = x.wins.length, me = { dec: total && total.dec || (args[0] && args[0].dec), f: env => env.w[at] };
            x.wins.push(envs => {
                const groups = new Map();
                envs.forEach(env => { const k = key(part.map(c => c.f(env))); groups.has(k) ? groups.get(k).push(env) : groups.set(k, [env]); });
                for (const g of groups.values()) {
                    const rows = order.sort(g);
                    let rank = 0, dense = 0;
                    rows.forEach((env, i) => {
                        const tie = i > 0 && order.same(rows[i - 1], env);
                        if (!tie) { rank = i + 1; dense++; }
                        let v;
                        if (n === 'row_number') v = i + 1;
                        else if (n === 'rank') v = rank;
                        else if (n === 'dense_rank') v = dense;
                        else if (total) {
                            let last = rows.length;
                            if (e.order.length) { last = i + 1; while (last < rows.length && order.same(env, rows[last])) last++; }
                            v = total.f({ span: rows.slice(0, last) });
                        } else {
                            const other = rows[i + (n === 'lag' ? -1 : 1) * (args[1] ? args[1].f(env) : 1)];
                            v = other ? args[0].f(other) : args[2] ? args[2].f(env) : null;
                        }
                        env.w[at] = v;
                    });
                }
            });
            return me;
        }
        sorter(list) {
            const one = (a, b) => {
                for (const o of list) {
                    const p = o.c.f(a), q = o.c.f(b);
                    if (p === null || q === null) { if (p === q) continue; return (p === null) === (o.nulls === 'first') ? -1 : 1; }
                    const c = cmp(p, q);
                    if (c) return o.d ? -c : c;
                }
                return 0;
            };
            return { sort: a => [...a].sort(one), same: (a, b) => one(a, b) === 0 };
        }

        // ---------- Queries ----------
        // Returns { cols, run(env) }, so a query inside a query can look at the outer row.
        query(q, up, ctes = up ? up.ctes : {}) {
            if (q.t === 'select') return this.select(q, up, ctes, [], null);
            if (q.t === 'set') {
                const a = this.query(q.a, up, ctes), b = this.query(q.b, up, ctes);
                if (a.cols.length !== b.cols.length) fail('Both sides of ' + q.o.toUpperCase() + ' must have the same number of columns.');
                return { cols: a.cols, run: env => {
                    const l = a.run(env), r = b.run(env);
                    if (q.o === 'union') return q.all ? [...l, ...r] : unique([...l, ...r]);
                    const keys = new Set(r.map(key));
                    return unique(l).filter(x => keys.has(key(x)) === (q.o === 'intersect'));
                } };
            }
            ctes = { ...ctes };
            for (const w of q.w) ctes[w.n] = this.query(w.q, up, ctes);
            let r;
            if (q.body.t === 'select') r = this.select(q.body, up, ctes, q.order, q);
            else {
                const b = this.query(q.body, up, ctes), sc = { cols: b.cols, ctes };
                const s = this.sorter(q.order.map(o => ({ ...o, c: o.e.t === 'lit' ? { f: v => v.r[o.e.v - 1] } : this.comp(o.e, sc) })));
                r = { cols: b.cols, run: env => s.sort(b.run(env).map(x => ({ r: x }))).map(x => x.r) };
            }
            if (!q.limit && !q.offset) return r;
            const n = (e, d) => { const v = e ? num(this.comp(e, { cols: [], ctes: {} }).f({})) : d; return v < 0 ? fail('LIMIT and OFFSET cannot be negative.') : v; };
            return { cols: r.cols, run: env => { const o = n(q.offset, 0); return r.run(env).slice(o, o + n(q.limit, Infinity)); } };
        }
        source(s, up, ctes) {
            if (s.q) { const q = this.query(s.q, up, ctes); return { cols: q.cols.map(c => ({ n: c.n, dec: c.dec, t: s.as })), run: q.run }; }
            if (ctes[s.n]) return { cols: ctes[s.n].cols.map(c => ({ n: c.n, dec: c.dec, t: s.as })), run: ctes[s.n].run };
            const t = this.table(s.n);
            return { cols: t.cols.map(c => ({ n: c.n, dec: DEC.test(c.type), pk: c.pk, t: s.as })), run: () => t.rows };
        }
        select(s, up, ctes, order) {
            const scope = { cols: [], up, ctes }, steps = [];
            for (const j of s.from) {
                if (scope.cols.some(c => c.t === j.src.as)) fail('Table name "' + j.src.as + '" is used twice. Give each one its own alias.');
                const src = this.source(j.src, up, ctes), left = scope.cols.length;
                scope.cols.push(...src.cols);
                steps.push({ kind: j.kind, src, left, on: j.on && this.comp(j.on, { ...scope, cols: [...scope.cols] }, { where: 'ON' }) });
            }
            const names = s.cols.map(c => c.as).filter(Boolean);
            const where = s.where && this.comp(s.where, scope, { where: 'WHERE', names });

            // Expand * and give every output column a name.
            const out = [];
            for (const c of s.cols) {
                if (!c.star) { out.push({ e: c.e, n: c.as || nameOf(c.e) }); continue; }
                const l = scope.cols.filter(k => c.star === true || k.t === c.star);
                if (!l.length) fail(c.star === true ? 'SELECT * needs a FROM.' : 'There is no table called "' + c.star + '" in this query.');
                l.forEach(k => out.push({ e: { t: 'col', q: k.t, n: k.n }, n: k.n }));
            }
            const byName = e => e.t === 'lit' && Number.isInteger(e.v) ? out[e.v - 1] || fail('There is no output column number ' + e.v + '.') : e.t === 'col' && !e.q ? out.find(o => o.n === e.n) : null;
            const keys = s.group.map(e => {
                const o = e.t === 'lit' || (e.t === 'col' && !this.find(e, { ...scope, up: null })) ? byName(e) : null, g = o ? o.e : e;
                const c = this.comp(g, scope, { where: 'GROUP BY' }), h = g.t === 'col' && this.find(g, scope);
                return { s: JSON.stringify(g), c, i: h ? h.i : -1, t: h && h.c.t, pk: h && h.c.pk };
            });
            const isAgg = e => e && typeof e === 'object' && ((e.t === 'fn' && AGG.has(e.n)) || (e.t === 'win' ? [e.f.a, e.part, e.order].some(isAgg) : e.t !== 'query' && Object.values(e).some(isAgg)));
            const grouped = keys.length > 0 || !!s.having || out.some(o => isAgg(o.e)) || order.some(o => isAgg(o.e));
            const wins = [], x = { agg: true, wins, keys: grouped ? keys : null };
            const cols = out.map(o => ({ n: o.n, ...this.comp(o.e, scope, x) }));
            const having = s.having && this.comp(s.having, scope, { agg: true, keys, where: 'HAVING', names });
            const sort = this.sorter(order.map(o => { const b = byName(o.e); return { ...o, c: b ? cols[out.indexOf(b)] : this.comp(o.e, scope, x) }; }));

            return { cols: cols.map(c => ({ n: c.n, dec: c.dec })), run: env => {
                let rows = [[]];
                for (const t of steps) {
                    const right = t.src.run(env), next = [], used = new Set(), blank = t.src.cols.map(() => null);
                    for (const l of rows) {
                        let hit = false;
                        right.forEach((r, i) => {
                            const row = [...l, ...r];
                            if (t.on && truth(t.on.f({ r: row, up: env })) !== true) return;
                            hit = true; used.add(i); next.push(row);
                        });
                        if (!hit && (t.kind === 'left' || t.kind === 'full')) next.push([...l, ...blank]);
                    }
                    if (t.kind === 'right' || t.kind === 'full') right.forEach((r, i) => { if (!used.has(i)) next.push([...Array(t.left).fill(null), ...r]); });
                    rows = next;
                }
                let envs = rows.map(r => ({ r, up: env, w: [] }));
                if (where) envs = envs.filter(v => truth(where.f(v)) === true);
                if (grouped) {
                    const g = new Map();
                    if (!keys.length) g.set(key([]), []);
                    envs.forEach(v => { const k = key(keys.map(c => c.c.f(v))); g.has(k) ? g.get(k).push(v.r) : g.set(k, [v.r]); });
                    envs = [...g.values()].map(l => ({ r: l[0] || scope.cols.map(() => null), g: l, up: env, w: [] }));
                    if (having) envs = envs.filter(v => truth(having.f(v)) === true);
                }
                wins.forEach(w => w(envs));
                if (s.distinct) { const seen = new Set(); envs = envs.filter(v => { const k = key(cols.map(c => c.f(v))); return !seen.has(k) && seen.add(k); }); }
                return sort.sort(envs).map(v => cols.map(c => c.f(v)));
            } };
        }

        // ---------- Changes ----------
        exec(s) {
            const rows = n => n + (n === 1 ? ' row' : ' rows');
            switch (s.t) {
                case 'query': { const q = this.query(s); return { cols: q.cols.map(c => c.n), rows: q.run() }; }
                case 'begin': if (this.saved) fail('A transaction is already open.'); this.saved = DB.copy(this.tables); return { msg: 'BEGIN: nothing is final until COMMIT.' };
                case 'commit': if (!this.saved) fail('There is no open transaction.'); this.saved = null; return { msg: 'COMMIT: the changes are final.' };
                case 'rollback': if (!this.saved) fail('There is no open transaction to roll back.'); this.tables = this.saved; this.saved = null; return { msg: 'ROLLBACK: everything since BEGIN is undone.' };
                case 'create': {
                    if (this.tables[s.n]) fail('Table "' + s.n + '" already exists.');
                    const t = { cols: s.cols, uniq: s.uniq, rows: [] };
                    s.cols.forEach(c => { this.column(c); if (c.uniq) t.uniq.push([c.n]); });
                    t.uniq.flat().forEach(n => index(t, n));
                    (s.pk || []).forEach(n => { t.cols[index(t, n)].notnull = true; });
                    this.tables[s.n] = t;
                    return { msg: 'Table ' + s.n + ' created.' };
                }
                case 'alter': {
                    const t = this.table(s.n), c = s.col;
                    if (t.cols.some(k => k.n === c.n)) fail('Column "' + c.n + '" already exists.');
                    this.column(c);
                    const v = c.def ? cast(this.comp(c.def, { cols: [], ctes: {} }).f({}), c.type) : null;
                    if (c.notnull && v === null && t.rows.length) fail('The ' + rows(t.rows.length) + ' already in "' + s.n + '" would have NULL in "' + c.n + '". Add a DEFAULT, or allow NULL first.');
                    t.cols.push(c);
                    t.rows.forEach(r => r.push(v));
                    if (c.uniq) t.uniq.push([c.n]);
                    this.verify(s.n);
                    return { msg: 'Column ' + c.n + ' added to ' + s.n + '.' };
                }
                case 'drop': {
                    this.table(s.n);
                    const user = Object.keys(this.tables).find(n => n !== s.n && this.tables[n].cols.some(c => c.ref && c.ref.t === s.n));
                    if (user) fail('Table "' + user + '" still points to "' + s.n + '".');
                    delete this.tables[s.n];
                    return { msg: 'Table ' + s.n + ' is gone, with all its rows.' };
                }
                case 'index': { const t = this.table(s.n); s.cols.forEach(c => index(t, c)); if (s.u) { t.uniq.push(s.cols); this.verify(s.n); } return { msg: 'Index ' + s.i + ' created.' }; }
                case 'insert': return this.insert(s, rows);
                default: {
                    const t = this.table(s.n), scope = { cols: t.cols.map(c => ({ n: c.n, t: s.n, dec: DEC.test(c.type) })), ctes: {} };
                    const w = s.where && this.comp(s.where, scope, { where: 'WHERE' }), hit = t.rows.filter(r => !w || truth(w.f({ r })) === true);
                    if (s.t === 'delete') { const gone = new Set(hit); t.rows = t.rows.filter(r => !gone.has(r)); }
                    else {
                        const set = s.set.map(([c, e]) => [index(t, c), this.comp(e, scope, { where: 'SET' })]);
                        const done = hit.map(r => [r, set.map(([i, c]) => [i, cast(c.f({ r }), t.cols[i].type)])]);
                        done.forEach(([r, v]) => v.forEach(([i, x]) => { r[i] = x; }));
                    }
                    this.verify(s.n);
                    return { msg: rows(hit.length) + (s.t === 'delete' ? ' deleted.' : ' updated.'), n: hit.length };
                }
            }
        }
        column(c) { cast(null, c.type); if (!INT.test(c.type) && !DEC.test(c.type) && !TIME.test(c.type) && !/^(text|varchar|char|bool|boolean)$/.test(c.type)) fail('Unknown type: ' + c.type); if (c.ref) index(this.table(c.ref.t), c.ref.c); if (/serial/.test(c.type)) c.auto = true; }
        insert(s, say) {
            const t = this.table(s.n), cols = s.cols || t.cols.map(c => c.n), at = cols.map(c => index(t, c));
            const none = { cols: [], ctes: {} }, list = s.q ? (q => q.run())(this.query(s.q)) : s.rows.map(r => r.map(e => this.comp(e, none, { where: 'VALUES' }).f({})));
            let added = 0, changed = 0;
            for (const v of list) {
                if (v.length !== cols.length) fail('You named ' + cols.length + ' columns but gave ' + v.length + ' values.');
                const row = t.cols.map((c, i) => {
                    const k = at.indexOf(i);
                    if (k >= 0) return cast(v[k], c.type);
                    if (c.def) return cast(this.comp(c.def, none).f({}), c.type);
                    return c.auto ? Math.max(0, ...t.rows.map(r => r[i])) + 1 : null;
                });
                const u = s.conflict && t.uniq.filter(k => !s.conflict.length || key([...k].sort()) === key([...s.conflict].sort()));
                if (u && !u.length) fail('ON CONFLICT needs columns that are UNIQUE or the PRIMARY KEY.');
                const old = u && t.rows.find(r => u.some(k => k.every(c => r[index(t, c)] !== null && r[index(t, c)] === row[index(t, c)])));
                if (!old) { t.rows.push(row); added++; continue; }
                if (!s.set) continue;
                const scope = { cols: [...t.cols.map(c => ({ n: c.n, t: s.n })), ...t.cols.map(c => ({ n: c.n, t: 'excluded' }))], ctes: {} };
                // A plain column name means the row that is already there.
                const own = e => e && typeof e === 'object' ? e.t === 'col' && !e.q ? { ...e, q: s.n } : Array.isArray(e) ? e.map(own) : Object.fromEntries(Object.entries(e).map(([k, y]) => [k, own(y)])) : e;
                const set = s.set.map(([c, e]) => [index(t, c), this.comp(own(e), scope, { where: 'SET' }).f({ r: [...old, ...row] })]);
                set.forEach(([i, x]) => { old[i] = cast(x, t.cols[i].type); });
                changed++;
            }
            this.verify(s.n);
            return { msg: (added || !changed ? say(added) + ' added. ' : '') + (changed ? say(changed) + ' updated.' : ''), n: added + changed };
        }
        // Check every rule of the table after a change.
        verify(n) {
            const t = this.tables[n];
            t.cols.forEach((c, i) => {
                const chk = c.check && this.comp(c.check, { cols: t.cols.map(k => ({ n: k.n, t: n })), ctes: {} });
                t.rows.forEach(r => {
                    if (r[i] === null && c.notnull) fail('"' + c.n + '" cannot be NULL (NOT NULL rule).');
                    if (chk && truth(chk.f({ r })) === false) fail('"' + c.n + '" breaks the CHECK rule of table "' + n + '": ' + r[i] + '.');
                    if (c.ref && r[i] !== null) { const o = this.tables[c.ref.t], k = index(o, c.ref.c); if (!o.rows.some(y => y[k] === r[i])) fail('There is no row in "' + c.ref.t + '" with ' + c.ref.c + ' ' + r[i] + ' (FOREIGN KEY rule).'); }
                });
            });
            for (const u of t.uniq) {
                const seen = new Set(), ix = u.map(c => index(t, c));
                t.rows.forEach(r => { const v = ix.map(i => r[i]); if (v.includes(null)) return; const k = key(v); if (seen.has(k)) fail('Duplicate: "' + u.join(', ') + '" = ' + v.join(', ') + ' already exists (UNIQUE rule).'); seen.add(k); });
            }
            for (const [m, o] of Object.entries(this.tables)) o.cols.forEach((c, i) => {
                if (!c.ref || c.ref.t !== n) return;
                const k = index(t, c.ref.c), have = new Set(t.rows.map(r => r[k]));
                o.rows.forEach(r => { if (r[i] !== null && !have.has(r[i])) fail('Table "' + m + '" still points to ' + n + ' ' + r[i] + ' (FOREIGN KEY rule).'); });
            });
        }
    }
    DB.TODAY = '2026-03-16';
    const comp = DB.prototype.comp;
    DB.prototype.comp = function (e, scope, x) { return e.t === 'raw' ? x.raw : comp.call(this, e, scope, x); };
    const index = (t, n) => { const i = t.cols.findIndex(c => c.n === n); return i < 0 ? fail('Column "' + n + '" does not exist. The columns are: ' + t.cols.map(c => c.n).join(', ') + '.') : i; };
    const unique = rows => { const seen = new Set(); return rows.filter(r => { const k = key(r); return !seen.has(k) && seen.add(k); }); };
    const nameOf = e => e.t === 'col' ? e.n : e.t === 'fn' ? e.n : e.t === 'win' ? e.f.n : e.t === 'case' ? 'case' : e.t === 'cast' ? nameOf(e.a) : '?column?';
    const allCols = s => s ? [...s.cols, ...allCols(s.up)] : [];

    // ---------- The shop ----------
    DB.SHOP = `
CREATE TABLE customers (id INT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, city TEXT, joined_on DATE NOT NULL);
CREATE TABLE products (id INT PRIMARY KEY, name TEXT NOT NULL, price INT NOT NULL CHECK (price >= 0), stock INT NOT NULL CHECK (stock >= 0));
CREATE TABLE orders (id INT PRIMARY KEY, customer_id INT NOT NULL REFERENCES customers (id), status TEXT NOT NULL, created_at TIMESTAMP NOT NULL);
CREATE TABLE order_items (id INT PRIMARY KEY, order_id INT NOT NULL REFERENCES orders (id), product_id INT NOT NULL REFERENCES products (id), quantity INT NOT NULL, unit_price INT NOT NULL);
CREATE TABLE payments (id INT PRIMARY KEY, order_id INT NOT NULL REFERENCES orders (id), amount INT NOT NULL, status TEXT NOT NULL, paid_at TIMESTAMP NOT NULL);
INSERT INTO customers VALUES (1, 'Asha', 'asha@mail.example', 'Delhi', '2025-11-02'), (2, 'Ravi', 'ravi@mail.example', 'Pune', '2025-12-10'), (3, 'Meera', 'meera@mail.example', NULL, '2026-01-05'), (4, 'John', 'john@work.example', 'Delhi', '2026-01-20'), (5, 'Fatima', 'fatima@mail.example', 'Mumbai', '2026-02-14'), (6, 'Arjun', 'arjun@work.example', NULL, '2026-03-01');
INSERT INTO products VALUES (1, 'Notebook', 120, 40), (2, 'Pen set', 250, 15), (3, 'Desk lamp', 900, 0), (4, 'Backpack', 1500, 6), (5, 'Mug', 300, 22), (6, 'Sticker pack', 80, 100);
INSERT INTO orders VALUES (101, 1, 'paid', '2026-01-08 10:15:00'), (102, 2, 'paid', '2026-01-19 09:05:00'), (103, 1, 'paid', '2026-02-03 20:45:00'), (104, 3, 'cancelled', '2026-02-11 13:00:00'), (105, 4, 'paid', '2026-02-14 08:20:00'), (106, 2, 'pending', '2026-02-21 17:10:00'), (107, 1, 'paid', '2026-02-28 18:30:00'), (108, 4, 'paid', '2026-03-02 11:00:00'), (109, 3, 'pending', '2026-03-10 15:25:00'), (110, 2, 'paid', '2026-03-15 23:40:00');
INSERT INTO order_items VALUES (1, 101, 1, 2, 120), (2, 101, 2, 1, 250), (3, 102, 4, 1, 1400), (4, 103, 5, 2, 300), (5, 104, 3, 1, 900), (6, 105, 3, 1, 900), (7, 105, 1, 1, 120), (8, 106, 2, 2, 250), (9, 107, 4, 1, 1500), (10, 107, 5, 1, 300), (11, 108, 1, 5, 110), (12, 109, 2, 1, 250), (13, 110, 5, 4, 300);
INSERT INTO payments VALUES (1, 101, 490, 'success', '2026-01-08 10:16:00'), (2, 102, 1400, 'failed', '2026-01-19 09:06:00'), (3, 102, 1400, 'success', '2026-01-19 09:08:00'), (4, 103, 600, 'success', '2026-02-03 20:46:00'), (5, 105, 1020, 'success', '2026-02-14 08:21:00'), (6, 106, 500, 'failed', '2026-02-21 17:11:00'), (7, 107, 1800, 'success', '2026-02-28 18:31:00'), (8, 108, 550, 'success', '2026-03-02 11:01:00'), (9, 108, 550, 'success', '2026-03-02 11:01:05');`;
    let shop;
    DB.shop = () => { if (!shop) { shop = new DB(); shop.run(DB.SHOP); } return shop.clone(); };
    root.PracticeDB = DB;
})(typeof window === 'undefined' ? globalThis : window);
