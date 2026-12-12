(() => {
  'use strict';

  const theme = document.querySelector('#theme');
  const root = document.documentElement;
  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function setTheme(mode) {
    root.dataset.theme = mode;
    theme.setAttribute('aria-pressed', mode === 'dark');
    theme.title = mode === 'dark' ? 'Use light mode' : 'Use dark mode';
  }
  setTheme(root.dataset.theme || (systemDark.matches ? 'dark' : 'light'));
  theme.hidden = false;
  theme.onclick = () => {
    setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
    try { localStorage.setItem('theme', root.dataset.theme); } catch {}
  };

  // Each link chooses one disjunct. The derivation above it proves that choice.
  const proof = document.querySelector('#proof');
  const choices = document.querySelector('.choices');
  const formula = f => Logic.show(f, { atom: x => ({p: '𝑝', q: '𝑞', r: '𝑟'})[x] || x });
  const piece = (tag, cls, text = '') => {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    return el;
  };

  const home = document.querySelector('#home');
  const fresh = document.querySelector('#new-lemma');
  const links = [...choices.querySelectorAll('a')];
  const contact = links.findIndex(link => link.hash === '#contact');
  const lemmas = links.map(link => Logic.parse(link.dataset.lemma));
  const secret = piece('a', 'secret');
  secret.href = '#lemma';
  secret.title = 'Prove φ by hand';
  secret.setAttribute('aria-label', secret.title);
  secret.append(piece('span', '', '?'));
  choices.append(secret);
  const fifth = links.length;
  links.push(secret);
  const pages = links.map(link => document.querySelector(link.hash));
  const goal = { t: 'or', xs: lemmas };
  const lastRule = piece('button', 'rule');
  lastRule.title = 'Return home';
  lastRule.setAttribute('aria-label', lastRule.title);
  lastRule.onclick = () => visit(-1);
  choices.append(lastRule);

  let puzzle, tree, selected = -1;
  const hole = seq => ({ seq, rule: null, kids: [] });
  const done = node => !!node.rule && node.kids.every(done);
  const steps = node => 1 + node.kids.reduce((sum, child) => sum + steps(child), 0);

  links.forEach((link, i) => {
    const item = piece('div', 'choice-formula');
    item.textContent = i === fifth ? 'φ' : '(' + formula(lemmas[i]) + ')';
    item.setAttribute('aria-hidden', 'true');
    link.prepend(item);
    const op = piece('div', 'join', i ? '∨' : '⊢');
    op.setAttribute('aria-hidden', 'true');
    link.before(op);
  });

  function newLemma() {
    const f = Deduction.generate(lemmas[fifth]);
    lemmas[fifth] = f;
    puzzle = hole({hyps: [], goal: f});
  }
  newLemma();
  fresh.onclick = () => { newLemma(); navigate(fifth); };

  // Show the exact premises of a move without touching the proof or moving
  // the formula out from under the pointer. A closing move has just a rule.
  const preview = piece('div', 'preview');
  preview.setAttribute('aria-hidden', 'true');

  function previewMove(action, step) {
    function show() {
      preview.replaceChildren(...step.prem.map(seq => {
        const context = seq.hyps.map(h => formula(h.f)).join(', ');
        return piece('span', '', (context ? context + ' ' : '') + '⊢ ' + formula(seq.goal));
      }), piece('span', 'rule', step.rule));
      action.after(preview);
      fitPreview();
    }
    function hide() {
      if (action.nextSibling === preview) preview.remove();
    }
    action.onpointerenter = e => { if (e.pointerType === 'mouse') show(); };
    action.onpointerleave = hide;
    action.onfocus = () => { if (action.matches(':focus-visible')) show(); };
    action.onblur = hide;
    action.onkeydown = e => { if (e.key === 'Escape') hide(); };
  }

  function fitPreview() {
    if (!preview.isConnected) return;
    preview.style.transform = '';
    const area = proof.getBoundingClientRect();
    const rect = preview.getBoundingClientRect();
    const anchor = preview.parentElement.getBoundingClientRect();
    let left = area.left, right = area.right;
    // A neighbouring branch can already extend above the open goal.
    for (const other of proof.querySelectorAll('.conclusion')) {
      const box = other.getBoundingClientRect();
      if (box.bottom <= rect.top || box.top >= anchor.top) continue;
      if (box.right <= anchor.left) {
        const label = other.querySelector('.undo span, .rule');
        left = Math.max(left, label?.getBoundingClientRect().right ?? box.right);
      }
      if (box.left >= anchor.right) right = Math.min(right, box.left);
    }
    const width = preview.lastElementChild.getBoundingClientRect().right - rect.left;
    const scale = Math.min(1, (right - left) / width);
    const x = Math.max(left, Math.min(rect.left, right - width * scale));
    const shift = (x - rect.left) / rect.width * 100;
    preview.style.transform = `translateX(${shift}%) scale(${scale})`;
  }

  // Every branch is edited in place. Retracting an inference removes only
  // its premises, including the assumptions introduced in those premises.
  function inference(node, level = 0) {
    const box = piece('div', 'inference');
    const line = piece('div', 'conclusion');
    line.style.setProperty('--level', level);
    const { seq, rule } = node;

    function replace(step, event) {
      preview.remove();
      node.rule = step?.rule || null;
      node.kids = step ? step.prem.map(hole) : [];
      proof.classList.remove('build');
      const replacement = inference(node, level);
      box.replaceWith(replacement);
      fit();
      showPage();
      if (!event.detail) {
        const next = replacement.querySelector('.action') || proof.querySelector('.action') || links[selected];
        next.focus({preventScroll: true});
      }
    }

    function term(f, move) {
      const apply = selected === fifth ? Deduction.step : Deduction.compactStep;
      const step = !rule && apply(seq, move);
      if (!step) return formula(f);
      const action = piece('button', 'action', formula(f));
      action.setAttribute('aria-label', 'Apply ' + step.rule + ' to ' + formula(f));
      if (selected === fifth) previewMove(action, step);
      else action.title = 'Apply ' + step.rule;
      action.onclick = e => replace(step, e);
      return action;
    }

    if (node.kids.length) {
      const premises = piece('div', 'premises');
      node.kids.forEach(child => premises.append(inference(child, level + 1)));
      box.append(premises);
    }
    seq.hyps.forEach(({ f }, k) => {
      if (k) line.append(', ');
      line.append(term(f, {side: 'L', k}));
    });
    line.append(seq.hyps.length ? ' ⊢ ' : '⊢ ');
    if (!rule && seq.goal.t === 'or') {
      seq.goal.xs.forEach((f, i) => {
        if (i) line.append(' ∨ ');
        line.append(term(f, {side: 'R', i}));
      });
    } else {
      line.append(term(seq.goal, {side: 'R'}));
    }
    if (rule) {
      const undo = piece('button', 'undo');
      undo.append(piece('span', '', rule));
      undo.title = 'Undo ' + rule;
      undo.setAttribute('aria-label', undo.title);
      undo.onclick = e => replace(null, e);
      line.append(undo);
    } else {
      line.classList.add('open');
      if (!line.querySelector('button')) {
        const back = piece('button', 'rule', '↶');
        back.title = 'Undo the previous inference';
        back.setAttribute('aria-label', back.title);
        back.onclick = () => box.parentElement.closest('.inference').querySelector(':scope > .conclusion .undo').click();
        line.append(back);
      }
    }
    box.append(line);
    return box;
  }

  // Fit the drawing inside the proof area without resizing the disjunction.
  function fit() {
    const drawing = proof.firstElementChild;
    if (!drawing) return;
    const scale = Math.min(1, proof.clientWidth / drawing.offsetWidth, proof.clientHeight / drawing.offsetHeight);
    drawing.style.transform = 'scale(' + scale + ')';
    fitPreview();
  }
  new ResizeObserver(fit).observe(proof);
  document.fonts.ready.then(fit);

  function showPage() {
    const complete = tree && done(tree);
    const i = complete ? selected : -1;
    pages.forEach((section, k) => { section.hidden = i !== k; });
    home.hidden = i !== -1;
    const pageTitle = i === fifth ? 'The fifth page' : links[i]?.lastElementChild.textContent;
    document.title = pageTitle ? pageTitle + ' · Roberto Pettinau' : 'Roberto Pettinau';
    if (i === fifth) {
      const paper = document.querySelector('#paper').content.cloneNode(true);
      paper.querySelector('span').textContent = steps(tree);
      pages[fifth].replaceChildren(paper);
    } else {
      pages[fifth].replaceChildren();
    }
    if (i === contact) solve();
    else finish();

    // An unfinished derivation lives on Home. Its fragment is earned
    // only by closing every leaf, including on direct visits and Back.
    const hash = i < 0 ? '' : links[i].hash;
    const solving = selected === fifth && !complete;
    if (location.hash !== hash || solving !== !!history.state?.solving) {
      history.replaceState({solving}, '', location.pathname + location.search + hash);
    }
  }

  function navigate(i) {
    selected = i;
    links.forEach((link, k) => {
      if (k === i) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    fresh.hidden = i !== fifth;
    lastRule.hidden = i < 0;
    proof.classList.toggle('manual', i === fifth);
    proof.classList.toggle('build', i >= 0 && i !== fifth);
    preview.remove();
    proof.replaceChildren();
    tree = null;
    lastRule.textContent = '';
    if (i >= 0) {
      const step = Deduction.step({hyps: [], goal}, {side: 'R', i});
      lastRule.textContent = step.rule;
      tree = i === fifth ? puzzle : Logic.prove(step.prem[0], 2, Deduction.compactStep);
      const drawing = piece('div', 'drawing');
      drawing.append(inference(tree));
      proof.append(drawing);
      fit();
    }
    showPage();
  }

  function fromHash() {
    if (!location.hash && history.state?.solving) navigate(fifth);
    else navigate(links.findIndex(link => link.hash === location.hash));
  }
  function visit(i) {
    if (i !== selected) {
      const solving = i === fifth && !done(puzzle);
      const hash = i < 0 || solving ? '' : links[i].hash;
      history.pushState({solving}, '', location.pathname + location.search + hash);
    }
    navigate(i);
  }
  document.addEventListener('click', e => {
    const link = e.target.closest('a');
    if (!link || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const isHome = link.closest('h1');
    const i = isHome ? -1 : links.findIndex(item => item.hash === link.getAttribute('href'));
    if (!isHome && i < 0) return;
    e.preventDefault();
    visit(i);
  });
  window.addEventListener('popstate', fromHash);

  // The trace and mailto link come from the same search. The link and copy
  // button work as soon as the section opens, even while the trace plays.
  const email = document.querySelector('#email');
  const solver = document.querySelector('#solver');
  const pre = solver.querySelector('pre');
  const feedback = document.querySelector('#feedback');
  let set, address, timer, feedbackTimer;

  function finish() {
    clearTimeout(timer);
    if (!solver.classList.contains('solving')) return;
    solver.classList.remove('solving');
    email.textContent = address;
    for (const line of pre.children) line.className = 'fixed';
  }

  function solve() {
    clearTimeout(timer);
    const available = EMAIL_SETS.filter(candidate => candidate !== set);
    set = available[Math.floor(Math.random() * available.length)] || EMAIL_SETS[0];
    const events = [...SMTStr.search(set)];
    // Keep the uniqueness check internal. Only the solved link shows the address.
    const {models} = events.at(-1);
    if (!models.length || models.some(e => e !== models[0])) {
      throw new Error('Expected a unique email address');
    }
    address = models[0];
    email.href = 'mailto:' + address;
    email.setAttribute('aria-label', address);
    email.parentElement.hidden = solver.hidden = false;
    const commands = ['(declare-const e String)', ...set.map(SMTStr.smt)];
    const lines = commands.map(command => piece('span', '', command));
    const check = piece('span', '', '(check-sat)   ');
    check.append(piece('span', 'result', '; sat'));
    solver.classList.add('solving');
    pre.replaceChildren(...lines, check, piece('span', '', '(get-value (e))'));
    if (reducedMotion.matches) return finish();

    const delay = Math.min(155, 2350 / events.length);
    let cursor = 0;
    function advance() {
      const event = events[cursor++];
      if (event.t === 'model' || event.t === 'done') return finish();
      email.textContent = event.cells.map(c => c ?? '·').join('');
      for (const line of lines) {
        if (line.className === 'active') line.className = 'fixed';
      }
      lines[event.k + 1].className = 'active';
      timer = setTimeout(advance, delay);
    }
    advance();
  }

  document.querySelector('#again').onclick = solve;
  reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) finish(); });
  document.querySelector('#copy-email').onclick = async () => {
    finish();
    clearTimeout(feedbackTimer);
    try {
      await navigator.clipboard.writeText(address);
      feedback.textContent = 'Copied';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(email);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      feedback.textContent = 'Address selected';
    }
    feedbackTimer = setTimeout(() => { feedback.textContent = ''; }, 2000);
  };
  window.addEventListener('beforeprint', () => {
    if (!address) solve();
    finish();
  });
  fromHash();
})();
