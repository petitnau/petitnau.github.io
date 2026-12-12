(() => {
  'use strict';

  const cv = document.querySelector('#cv');
  const toggle = cv.querySelector('#toggle-map');
  const map = cv.querySelector('#trace-map');
  const showDegrees = cv.querySelector('#show-degrees');
  const showEvents = cv.querySelector('#show-events');
  const degrees = cv.querySelector('#degrees');
  const events = cv.querySelector('#events');
  const degreeCities = map.querySelector('#degree-cities');
  const eventCities = map.querySelector('#event-cities');
  const dot = map.querySelector('#trace-dot');
  const viewBox = map.querySelector('svg').viewBox.baseVal;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let selectedEvent;
  let currentDegree;

  // Match the newest-first list to the map's chronological order.
  const entries = [...degrees.querySelectorAll('article')].reverse();
  const edges = map.querySelectorAll('#degree-edges path');
  const loops = map.querySelectorAll('#degree-loops path');
  const guards = degreeCities.querySelectorAll('.guard');
  const states = [...degreeCities.querySelectorAll('.city')].map((city, i) => {
    const degree = entries[i];
    const start = degree.dataset.start;
    const jump = document.createElement('button');
    jump.className = 'jump';
    const label = 'Go to ' + city.textContent + ' in ' + start;
    jump.setAttribute('aria-label', label);
    city.setAttribute('aria-label', label);
    degree.append(jump);
    const t = document.createElement('i');
    t.textContent = 't';
    guards[i].append(t, ' = ' + start);
    jump.onclick = city.onclick = loops[i].onclick = () => selectDegree(i);
    return {degree, jump, city, edge: edges[i], loop: loops[i], guard: guards[i]};
  });

  // City centres in the same projection as europe.svg. Turin is shared.
  const crop = 32;
  const points = {
    Copenhagen:  [358, 51],
    Eindhoven:   [281, 126, 'west above'],
    Bochum:      [301, 126],
    Luxembourg:  [287, 159, 'west lower'],
    Turin:       [303, 242],
    Lisbon:      [66, 325],
    Pula:        [319, 351]
  };
  const groups = [
    {
      base: 'Oldenburg',
      visits: [
        {
          name: 'ROCKS', year: 2026, city: 'Bochum',
          title: 'ROCKS Workshop', url: 'https://www.modestchecker.net/rocks2026/'
        },
        {
          name: 'FLoC', year: 2026, city: 'Lisbon',
          title: 'Federated Logic Conference', url: 'https://www.floc26.org/'
        },
        {
          name: 'ETAPS', year: 2026, city: 'Turin',
          title: 'International Joint Conferences on Theory and Practice of Software',
          url: 'https://etaps.org/2026/'
        },
        {
          name: 'ROCKS', year: 2025, city: 'Eindhoven',
          title: 'ROCKS Workshop', url: 'https://www.modestchecker.net/rocks2025/'
        },
        {
          name: 'PICS', year: 2024, city: 'Copenhagen',
          title: 'Probability in Computer Science · FoPSS',
          url: 'https://etaps.org/about/fopss-schools/2024/'
        }
      ]
    },
    {
      base: 'Lyngby',
      visits: [
        {
          name: 'DLT', year: 2024, city: 'Turin',
          title: 'Distributed Ledger Technology Workshop',
          url: 'https://dlt2024.di.unito.it/program/'
        },
        {
          name: 'ETAPS', year: 2024, city: 'Luxembourg',
          title: 'European Joint Conferences on Theory and Practice of Software',
          url: 'https://etaps.org/2024/'
        }
      ]
    },
    {
      base: 'Cagliari',
      visits: [
        {
          name: 'DLT School', year: 2022, city: 'Pula',
          title: 'Scientific School on Blockchain & Distributed Ledger Technologies',
          url: 'https://dlt-school.github.io/2022/'
        }
      ]
    }
  ];

  const destinations = new Map();
  map.style.setProperty('--crop', crop);

  // The list and the map share a highlight.
  function highlight(visits = selectedEvent ? [selectedEvent] : []) {
    for (const {node, stops} of destinations.values()) {
      node.classList.toggle('highlight', stops.some(stop => visits.includes(stop)));
      for (const stop of stops) {
        const active = visits.includes(stop);
        stop.jump.classList.toggle('highlight', active);
        stop.caption.classList.toggle('highlight', active);
      }
    }
  }

  function preview(element, visits) {
    element.onpointerover = e => {
      if (e.pointerType === 'touch') return;
      const visit = visits.find(stop => stop.caption === e.target);
      highlight(visit ? [visit] : visits);
    };
    element.onpointerleave = element.onblur = () => highlight();
    element.onfocus = () => highlight(visits);
  }

  function destination(city) {
    const [x, y, side = ''] = points[city];
    const node = document.createElement('button');
    node.className = 'city ' + side;
    node.style.setProperty('--x', x - crop);
    node.style.setProperty('--y', y);

    const label = document.createElement('span');
    label.textContent = city;
    const editions = document.createElement('small');
    label.append(editions);
    node.append(label);
    eventCities.append(node);
    return {node, editions, stops: []};
  }

  for (const group of groups) {
    const section = document.createElement('div');
    section.className = 'event-group';
    const heading = document.createElement('h3');
    heading.textContent = group.base;
    const list = document.createElement('div');
    section.append(heading, list);
    events.append(section);

    for (const visit of group.visits) {
      if (!destinations.has(visit.city)) destinations.set(visit.city, destination(visit.city));
      const {node, editions, stops} = destinations.get(visit.city);
      stops.push(visit);
      visit.node = node;
      visit.base = group.base;
      visit.caption = document.createElement('span');
      visit.caption.textContent = visit.name + ' ’' + String(visit.year).slice(-2);
      if (editions.childNodes.length) editions.append(' · ');
      editions.append(visit.caption);

      const label = visit.name + ' ' + visit.year + ' in ' + visit.city + ' from ' + group.base;
      const row = document.createElement('div');
      row.className = 'event-row';
      const jump = document.createElement('button');
      jump.className = 'event-stop';
      jump.setAttribute('aria-label', 'Show ' + label);
      const edition = document.createElement('small');
      edition.textContent = visit.year;
      const city = document.createElement('span');
      city.textContent = visit.city;
      jump.append(visit.name, edition, city);
      jump.onclick = () => selectEvent(visit);
      visit.jump = jump;
      preview(jump, [visit]);

      const source = document.createElement('a');
      source.href = visit.url;
      source.title = visit.title + ' ' + visit.year;
      source.setAttribute('aria-label', source.title);
      source.innerHTML = '<svg class="arrow" aria-hidden="true"><use href="#arrow"/></svg>';
      row.append(jump, source);
      list.append(row);
    }
  }

  for (const [city, {node, stops}] of destinations) {
    const names = stops.map(v => v.name + ' ' + v.year + ' from ' + v.base);
    node.setAttribute('aria-label', city + ' · ' + names.join(' / '));
    preview(node, stops);
    node.onclick = e => {
      // The two Turin captions select their own event. The circle cycles.
      const clicked = stops.find(stop => stop.caption === e.target);
      const next = (stops.indexOf(selectedEvent) + 1) % stops.length;
      selectEvent(clicked || stops[next]);
    };
  }

  function selectEvent(visit) {
    if (selectedEvent) {
      selectedEvent.node.removeAttribute('aria-current');
      selectedEvent.jump.removeAttribute('aria-current');
    }
    selectedEvent = visit;
    highlight();
    if (!visit) return;

    visit.node.setAttribute('aria-current', 'true');
    visit.jump.setAttribute('aria-current', 'true');
  }

  map.addEventListener('click', e => {
    if (!events.hidden && !e.target.closest('.city')) selectEvent(null);
  });

  // Run a short flight on the actual SVG geometry. The resting position is
  // always the selected city, even if another click cancels motion.
  function moveDot(city, legs) {
    dot.getAnimations().forEach(animation => animation.cancel());
    dot.style.setProperty('--x', city.style.getPropertyValue('--x'));
    dot.style.setProperty('--y', city.style.getPropertyValue('--y'));
    if (!legs.length || reducedMotion.matches || map.hidden) return;

    const frames = [];
    for (const [path, backwards] of legs) {
      const length = path.getTotalLength();
      for (let i = 0; i <= 30; i++) {
        const t = (1 - Math.cos(Math.PI * i / 30)) / 2;
        const {x, y} = path.getPointAtLength(length * (backwards ? 1 - t : t));
        frames.push({left: x / viewBox.width * 100 + '%', top: y / viewBox.height * 100 + '%'});
      }
    }
    dot.animate(frames, {duration: legs.length === 1 ? 350 : 500});
  }

  function selectDegree(index) {
    if (currentDegree === index) {
      moveDot(states[index].city, [[states[index].loop]]);
      return;
    }
    for (const [i, {degree, jump, city, edge, loop, guard}] of states.entries()) {
      degree.classList.toggle('current', i === index);
      for (const button of [jump, city]) {
        if (i === index) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      }
      edge.classList.toggle('pending', i > index);
      loop.classList.toggle('pending', i > index);
      guard.classList.toggle('pending', i > index);
    }

    const legs = [];
    if (currentDegree != null) {
      for (let i = currentDegree; i < index; i++) legs.push([states[i + 1].edge]);
      for (let i = currentDegree; i > index; i--) legs.push([states[i].edge, true]);
    }
    moveDot(states[index].city, legs);
    currentDegree = index;
  }

  function setMap(open) {
    toggle.setAttribute('aria-expanded', open);
    toggle.querySelector('span').textContent = open ? 'Hide map' : 'Show map';
    map.hidden = !open;
    if (open) {
      map.scrollIntoView({
        block: 'nearest',
        behavior: reducedMotion.matches ? 'instant' : 'smooth'
      });
    }
  }

  function selectView(showVisits) {
    showEvents.setAttribute('aria-pressed', showVisits);
    showDegrees.setAttribute('aria-pressed', !showVisits);
    events.hidden = eventCities.hidden = !showVisits;
    degrees.hidden = degreeCities.hidden = showVisits;
    map.classList.toggle('visits', showVisits);
    if (showVisits) {
      map.hidden = false;
      toggle.hidden = true;
      map.setAttribute('aria-label', 'Events by city');
      highlight();
    } else {
      map.setAttribute('aria-label', 'Academic milestones by city');
      toggle.hidden = false;
      toggle.setAttribute('aria-expanded', !map.hidden);
      toggle.querySelector('span').textContent = map.hidden ? 'Show map' : 'Hide map';
      currentDegree = null;
      selectDegree(states.length - 1);
    }
  }

  toggle.onclick = () => setMap(map.hidden);
  showDegrees.onclick = () => selectView(false);
  showEvents.onclick = () => selectView(true);
  showDegrees.disabled = showEvents.hidden = toggle.hidden = false;
  selectView(false);
})();
