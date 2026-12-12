/* A tiny solver for one string variable e under a few SMT-LIB string constraints.
   Propagation fixes characters; str.contains with several possible places is a case split.
   search() is a generator of events, so the page can animate it and node can just run it. */
(function (root) {
  const q = (s) => JSON.stringify(s);
  function smt(c) {
    switch (c.k) {
      case 'len': return `(assert (= (str.len e) ${c.n}))`;
      case 'prefix': return `(assert (str.prefixof ${q(c.s)} e))`;
      case 'suffix': return `(assert (str.suffixof ${q(c.s)} e))`;
      case 'at': return `(assert (= (str.at e ${c.i}) ${q(c.s)}))`;
      case 'substr': return `(assert (= (str.substr e ${c.i} ${c.s.length}) ${q(c.s)}))`;
      case 'contains': return `(assert (str.contains e ${q(c.s)}))`;
      case 'indexof': return `(assert (= (str.indexof e ${q(c.s)} 0) ${c.i}))`;
    }
  }

  // Characters a constraint fixes outright, as [position, char] pairs.
  function fixes(c, n) {
    const at = (i) => [...c.s].map((ch, j) => [i + j, ch]);
    switch (c.k) {
      case 'prefix': return at(0);
      case 'suffix': return at(n - c.s.length);
      case 'at': case 'substr': case 'indexof': return at(c.i);
      default: return null;
    }
  }
  function holds(c, s) {
    switch (c.k) {
      case 'len': return s.length === c.n;
      case 'prefix': return s.startsWith(c.s);
      case 'suffix': return s.endsWith(c.s);
      case 'at': case 'substr': return s.substr(c.i, c.s.length) === c.s;
      case 'contains': return s.includes(c.s);
      case 'indexof': return s.indexOf(c.s) === c.i;
    }
  }
  function places(s, cells) {
    const list = [];
    let full = false;
    for (let o = 0; o + s.length <= cells.length; o++) {
      let ok = true, all = true;
      for (let j = 0; j < s.length; j++) {
        const x = cells[o + j];
        if (x == null) all = false; else if (x !== s[j]) { ok = false; break; }
      }
      if (ok && all) full = true;
      if (ok) list.push(o);
    }
    return { full, list };
  }

  function* search(cons) {
    const n = cons.find((c) => c.k === 'len').n;
    const models = [];
    const lenK = cons.findIndex((c) => c.k === 'len');
    yield { t: 'len', k: lenK, cells: Array(n).fill(null) };

    function* prop(cells) {
      for (let changed = true; changed;) {
        changed = false;
        for (let k = 0; k < cons.length; k++) {
          const c = cons[k];
          const f = fixes(c, n);
          let put = null;
          if (f) {
            const bad = f.filter(([i, ch]) => cells[i] != null && cells[i] !== ch).map(([i]) => i);
            if (bad.length) { yield { t: 'conflict', k, at: bad, cells: cells.slice() }; return false; }
            put = f.filter(([i]) => cells[i] == null);
          } else if (c.k === 'contains') {
            const p = places(c.s, cells);
            if (p.full) continue;
            if (!p.list.length) { yield { t: 'conflict', k, at: [], cells: cells.slice() }; return false; }
            if (p.list.length === 1) put = [...c.s].map((ch, j) => [p.list[0] + j, ch]).filter(([i]) => cells[i] == null);
          }
          if (put && put.length) {
            put.forEach(([i, ch]) => (cells[i] = ch));
            changed = true;
            yield { t: 'fix', k, at: put.map(([i]) => i), cells: cells.slice() };
          }
        }
      }
      return true;
    }

    function* dfs(cells) {
      if (!(yield* prop(cells))) return;
      let best = null;
      cons.forEach((c, k) => {
        if (c.k !== 'contains') return;
        const p = places(c.s, cells);
        if (!p.full && (!best || p.list.length < best.list.length)) best = { k, list: p.list };
      });
      if (!best) {
        if (cells.some((x) => x == null)) {
          // No constraint reaches the empty cells. Two characters that no constant uses fill them two ways, so two models.
          const used = cons.map((c) => c.s || '').join('');
          const [f1, f2] = [...'#_~^|'].filter((ch) => !used.includes(ch));
          const s = cells.map((x) => x ?? f1).join('');
          const k = cons.findIndex((c) => !holds(c, s));
          if (k >= 0) { yield { t: 'conflict', k, at: [], cells: cells.slice() }; return; }
          models.push(s, cells.map((x) => x ?? f2).join(''));
          yield { t: 'model', s, cells: [...s] };
          return;
        }
        const s = cells.join('');
        const k = cons.findIndex((c) => !holds(c, s));
        if (k >= 0) { yield { t: 'conflict', k, at: [], cells: cells.slice() }; return; }
        models.push(s);
        yield { t: 'model', s, cells: cells.slice() };
        return;
      }
      const s = cons[best.k].s;
      for (const o of best.list) {
        const copy = cells.slice();
        yield { t: 'split', k: best.k, off: o, of: best.list.length, cells: copy.slice() };
        const put = [];
        for (let j = 0; j < s.length; j++) if (copy[o + j] == null) { copy[o + j] = s[j]; put.push(o + j); }
        yield { t: 'fix', k: best.k, at: put, cells: copy.slice() };
        yield* dfs(copy);
        yield { t: 'back', k: best.k, cells: cells.slice() };
      }
    }

    yield* dfs(Array(n).fill(null));
    yield { t: 'done', models };
  }

  const api = { smt, search, holds };
  if (typeof module !== 'undefined') module.exports = api; else root.SMTStr = api;
})(this);
