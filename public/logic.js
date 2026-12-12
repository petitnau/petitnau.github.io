/* Propositional logic shared by the experiments: parsing, printing,
   intuitionistic sequent rules (G3i-style) and a small proof search. */
(function () {
  'use strict';

  const BOT = { t: 'bot' };
  const PREC = { imp: 1, or: 2, and: 3, not: 4, var: 5, bot: 5 };
  const SUB = '₀₁₂₃₄₅₆₇₈₉';

  // Formulas: {t:'var',n} | {t:'bot'} | {t:'not',a} | {t:'and',xs} | {t:'or',xs} | {t:'imp',a,b}
  function parse(src) {
    const toks = [];
    for (let i = 0; i < src.length; ) {
      const c = src[i];
      if (/\s/.test(c)) { i++; continue; }
      if (src.startsWith('->', i)) { toks.push('→'); i += 2; continue; }
      const ascii = { '~': '¬', '&': '∧', '|': '∨' };
      if (ascii[c]) { toks.push(ascii[c]); i++; continue; }
      if ('()¬∧∨→⊥'.includes(c) || /[a-z]/.test(c)) { toks.push(c); i++; continue; }
      throw new Error('unexpected character ' + c);
    }
    let pos = 0;
    const peek = () => toks[pos];
    const expect = (t) => { if (toks[pos] !== t) throw new Error('expected ' + t); pos++; };
    const nary = (t, op, next) => {
      const xs = [next()];
      while (peek() === op) { pos++; xs.push(next()); }
      return xs.length === 1 ? xs[0] : { t, xs };
    };
    function imp() {
      const a = disj();
      if (peek() === '→') { pos++; return { t: 'imp', a, b: imp() }; }
      return a;
    }
    function disj() { return nary('or', '∨', conj); }
    function conj() { return nary('and', '∧', unary); }
    function unary() {
      const t = peek();
      if (t === '¬') { pos++; return { t: 'not', a: unary() }; }
      if (t === '⊥') { pos++; return BOT; }
      if (t === '(') { pos++; const f = imp(); expect(')'); return f; }
      if (t && /^[a-z]$/.test(t)) { pos++; return { t: 'var', n: t }; }
      throw new Error('unexpected ' + t);
    }
    const f = imp();
    if (pos !== toks.length) throw new Error('trailing input');
    return f;
  }

  function show(f, opt) {
    opt = opt || {};
    const atom = opt.atom || ((n) => n);
    const bot = opt.bot || '⊥';
    const wrap = (x, p) => (p ? '(' + go(x) + ')' : go(x));
    function go(f) {
      switch (f.t) {
        case 'var': return atom(f.n);
        case 'bot': return bot;
        case 'not': return '¬' + wrap(f.a, PREC[f.a.t] < 4);
        case 'and': return f.xs.map((x) => wrap(x, PREC[x.t] <= 3)).join(' ∧ ');
        case 'or': return f.xs.map((x) => wrap(x, PREC[x.t] <= 2)).join(' ∨ ');
        case 'imp': return wrap(f.a, PREC[f.a.t] <= 1) + ' → ' + go(f.b);
      }
    }
    return go(f);
  }

  function eq(f, g) {
    if (f.t !== g.t) return false;
    switch (f.t) {
      case 'var': return f.n === g.n;
      case 'bot': return true;
      case 'not': return eq(f.a, g.a);
      case 'imp': return eq(f.a, g.a) && eq(f.b, g.b);
      default: return f.xs.length === g.xs.length && f.xs.every((x, i) => eq(x, g.xs[i]));
    }
  }

  function atoms(f, acc) {
    acc = acc || [];
    if (f.t === 'var') { if (!acc.includes(f.n)) acc.push(f.n); }
    else if (f.t === 'not') atoms(f.a, acc);
    else if (f.t === 'imp') { atoms(f.a, acc); atoms(f.b, acc); }
    else if (f.xs) f.xs.forEach((x) => atoms(x, acc));
    return acc;
  }

  const splice = (arr, k, items) => arr.slice(0, k).concat(items, arr.slice(k + 1));
  const sub = (i) => String(i).split('').map((d) => SUB[+d]).join('');

  // A sequent is {hyps: [{f}], goal: f}. Rules return {rule, prem: [sequent]} or null.
  function rightRule(s, i) {
    const g = s.goal;
    switch (g.t) {
      case 'imp': return { rule: '→R', prem: [{ hyps: s.hyps.concat({ f: g.a }), goal: g.b }] };
      case 'not': return { rule: '¬R', prem: [{ hyps: s.hyps.concat({ f: g.a }), goal: BOT }] };
      case 'and': return { rule: '∧R', prem: g.xs.map((x) => ({ hyps: s.hyps, goal: x })) };
      case 'or':
        if (i == null || i < 0 || i >= g.xs.length) return null;
        return { rule: '∨R' + sub(i + 1), prem: [{ hyps: s.hyps, goal: g.xs[i] }] };
      case 'var': return s.hyps.some((h) => eq(h.f, g)) ? { rule: 'Ax', prem: [] } : null;
      default: return null;
    }
  }

  function leftRule(s, k) {
    const h = s.hyps[k].f;
    const without = (items) => splice(s.hyps, k, items.map((f) => ({ f })));
    switch (h.t) {
      case 'and': return { rule: '∧L', prem: [{ hyps: without(h.xs), goal: s.goal }] };
      case 'or': return { rule: '∨L', prem: h.xs.map((x) => ({ hyps: without([x]), goal: s.goal })) };
      case 'imp': return { rule: '→L', prem: [{ hyps: without([]), goal: h.a }, { hyps: without([h.b]), goal: s.goal }] };
      case 'not': return { rule: '¬L', prem: [{ hyps: without([]), goal: h.a }] };
      case 'bot': return { rule: '⊥L', prem: [] };
      case 'var': return eq(h, s.goal) ? { rule: 'Ax', prem: [] } : null;
    }
    return null;
  }

  function apply(s, mv) {
    return mv.side === 'R' ? rightRule(s, mv.i) : leftRule(s, mv.k);
  }

  // Depth-bounded search: closing rules, then invertible rules, then choices.
  function prove(s, depth, infer = apply) {
    if (depth == null) depth = 14;
    if (depth < 0) return null;
    const attempt = (mv) => {
      const r = infer(s, mv);
      if (!r) return null;
      const kids = [];
      for (const p of r.prem) {
        const k = prove(p, depth - 1, infer);
        if (!k) return null;
        kids.push(k);
      }
      return { seq: s, move: mv, rule: r.rule, kids };
    };
    if (s.goal.t === 'var') { const r = attempt({ side: 'R' }); if (r) return r; }
    const b = s.hyps.findIndex((h) => h.f.t === 'bot');
    if (b >= 0) return attempt({ side: 'L', k: b });
    if (['imp', 'not', 'and'].includes(s.goal.t)) return attempt({ side: 'R' });
    for (let k = 0; k < s.hyps.length; k++) {
      if (['and', 'or'].includes(s.hyps[k].f.t)) return attempt({ side: 'L', k });
    }
    if (s.goal.t === 'or') {
      for (let i = 0; i < s.goal.xs.length; i++) { const r = attempt({ side: 'R', i }); if (r) return r; }
    }
    for (let k = 0; k < s.hyps.length; k++) {
      if (['imp', 'not'].includes(s.hyps[k].f.t)) { const r = attempt({ side: 'L', k }); if (r) return r; }
    }
    return null;
  }

  window.Logic = { BOT, PREC, parse, show, eq, atoms, splice, sub, rightRule, leftRule, apply, prove };
})();
