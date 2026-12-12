/* The extra disjunct is an exercise, with no automatic proof search. */
(() => {
  'use strict';
  const { eq, parse } = Logic;
  // Deal a different theorem each time, without repeating a proof shape
  // just by renaming its atoms. Every goal is intuitionistically provable.
  const theorems = [
    '¬¬(p ∨ ¬p)',
    '¬¬¬p → ¬p',
    '(p → ¬p) → ¬p',
    '¬(p → q) → ¬¬p ∧ ¬q',
    '¬(p ∨ q) → ¬p ∧ ¬q',
    '¬p ∧ ¬q → ¬(p ∨ q)',
    '¬(p ∧ q) → p → ¬q',
    '(p → q) → ¬¬p → ¬¬q',
    '(p → q) → (q → r) → p → r',
    '(p → q → r) → (p → q) → p → r',
    '(p ∧ q → r) → p → q → r',
    '(p → q → r) → p ∧ q → r',
    '(p → r) ∧ (q → r) → p ∨ q → r',
    'p ∧ (q ∨ r) → (p ∧ q) ∨ (p ∧ r)',
    '(p ∨ q) ∧ ¬p → q',
    '(p → q) ∨ (p → r) → p → q ∨ r'
  ].map(parse);
  let remaining = [];

  function generate(previous) {
    if (!remaining.length) remaining = theorems.slice();
    const options = remaining.filter(f => !previous || !eq(f, previous));
    const next = options[Math.floor(Math.random() * options.length)];
    remaining.splice(remaining.indexOf(next), 1);
    return next;
  }

  // Natural deduction in judgement form. The hypotheses on each premise
  // are its entire local context. An elimination using a hypothesis as
  // major premise need only ask for the remaining premises.
  function step(seq, move) {
    const { hyps, goal } = seq;
    const ax = () => ({rule: 'Ax', prem: []});
    if (move.side === 'R') {
      if (move.i == null && hyps.some(h => eq(h.f, goal))) return ax();
      const result = Logic.rightRule(seq, move.i);
      if (result) result.rule = result.rule.replace('R', 'I');
      return result;
    }

    const h = hyps[move.k].f;
    if (eq(h, goal)) return ax();
    if (h.t === 'bot') return { rule: '⊥E', prem: [] };
    if (h.t === 'and') {
      const i = h.xs.findIndex(x => eq(x, goal));
      if (i !== -1) return { rule: '∧E' + Logic.sub(i + 1), prem: [] };
    }
    const result = Logic.leftRule(seq, move.k);
    if (!result) return null;
    // Applying a function (including a negation) doesn't discharge it.
    // For example, ¬¬(p ∨ ¬p) needs ¬(p ∨ ¬p) again inside the proof of ¬p.
    if (h.t === 'imp' || h.t === 'not') {
      if (eq(h.a, goal)) return null; // Would ask for this very judgement.
      result.prem[0].hyps = hyps;
    }
    if (h.t === 'or') result.rule = '∨E';
    if (h.t === 'not' && goal.t === 'bot') result.rule = '¬E';
    if (h.t === 'imp' && eq(h.b, goal)) {
      return { rule: '→E', prem: [result.prem[0]] };
    }
    // A projection or application producing an intermediate lemma is
    // factored through the corresponding left rule of sequent calculus.
    return result;
  }

  // In the short navigation proofs, use assumptions directly when a
  // premise is already in the same context. Exercises keep every Ax click.
  function compactStep(seq, move) {
    const result = step(seq, move);
    if (result) {
      result.prem = result.prem.filter(p =>
        p.hyps !== seq.hyps || !seq.hyps.some(h => eq(h.f, p.goal)));
    }
    return result;
  }

  window.Deduction = { generate, step, compactStep };
})();
