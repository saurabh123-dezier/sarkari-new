// Shared rendering, search, Gemini Smart AI Search, clock, navigation, and back-to-top utilities.
(function () {
  const MAX_HOME_ITEMS = 20;
  const GEMINI_PROXY_ENDPOINT = '/api/gemini';

  function createUpdateListItem(item) {
    const li = document.createElement('li');
    li.dataset.terms = item.terms || item.title || '';

    const link = document.createElement('a');
    link.href = item.href || '#info';
    if (item.href && item.href !== '#info') {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    link.appendChild(document.createTextNode(item.title || ''));

    if (item.tag) {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = item.tag;
      link.appendChild(document.createTextNode(' '));
      link.appendChild(tag);
    }

    li.appendChild(link);
    return li;
  }

  function renderCategoryList(ulElement, items, limit) {
    if (!ulElement || !Array.isArray(items)) return 0;
    const visibleItems = typeof limit === 'number' ? items.slice(0, limit) : items;
    const fragment = document.createDocumentFragment();
    visibleItems.forEach((item) => fragment.appendChild(createUpdateListItem(item)));
    ulElement.innerHTML = '';
    ulElement.appendChild(fragment);
    return visibleItems.length;
  }

  function initHeaderAndFooter() {
    const now = new Date();
    const todayEl = document.getElementById('today');
    if (todayEl) {
      todayEl.textContent = now.toLocaleDateString('en-IN', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    }

    const digitalClock = document.getElementById('digitalClock');
    if (digitalClock) {
      const updateClock = () => {
        digitalClock.textContent = new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false
        });
      };
      updateClock();
      setInterval(updateClock, 1000);
    }

    const yearEl = document.getElementById('year');
    if (yearEl) {
      yearEl.textContent = now.getFullYear();
    }
  }

  function initNavigationAndScroll() {
    const menu = document.getElementById('menu');
    const nav = document.getElementById('navLinks');
    if (menu && nav) {
      menu.addEventListener('click', () => {
        const open = nav.classList.toggle('open');
        menu.setAttribute('aria-expanded', open);
      });
      nav.querySelectorAll('a').forEach((a) =>
        a.addEventListener('click', () => {
          nav.classList.remove('open');
          menu.setAttribute('aria-expanded', 'false');
        })
      );
    }

    const back = document.getElementById('back');
    if (back) {
      window.addEventListener('scroll', () => back.classList.toggle('show', window.scrollY > 350));
      back.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    }
  }

  const BILINGUAL_STOP_WORDS = new Set([
    'ka', 'ki', 'ke', 'ko', 'me', 'mein', 'se', 'par', 'pe', 'aur', 'ya',
    'hai', 'hain', 'ho', 'kaunsi', 'kaunsa', 'kaun', 'kya', 'kab', 'kahan',
    'batao', 'bataiye', 'dikhao', 'dikhaiye', 'chahiye', 'karo', 'karen',
    'search', 'find', 'show', 'give', 'tell', 'about', 'latest', 'new',
    'update', 'updates', 'for', 'the', 'and', 'in', 'of', 'to', 'is', 'are',
    'please', 'wale', 'wala', 'wali',
    'का', 'की', 'के', 'को', 'में', 'से', 'पर', 'और', 'या', 'है', 'हैं', 'हो',
    'कौन', 'कौनसी', 'कौनसा', 'क्या', 'कब', 'कहाँ', 'कहां', 'बताओ', 'बताइए',
    'दिखाओ', 'दिखाइए', 'चाहिए', 'करो', 'करें', 'सर्च', 'खोजो', 'खोजें',
    'नया', 'नए', 'नई', 'लेटेस्ट', 'अपडेट', 'अपडेट्स', 'कृपया', 'वाला', 'वाली', 'वाले'
  ]);

  const BILINGUAL_SYNONYMS = {
    // English / Hinglish
    bank: ['sbi', 'banking', 'bank'],
    banking: ['sbi', 'banking', 'bank'],
    sbi: ['sbi', 'banking', 'bank'],
    police: ['police', 'constable', 'uksssc'],
    constable: ['police', 'constable', 'uksssc'],
    sipahi: ['police', 'constable', 'uksssc'],
    teacher: ['uptet', 'tgt', 'professor', 'upessc'],
    shikshak: ['uptet', 'tgt', 'professor', 'upessc'],
    tet: ['uptet'],
    uptet: ['uptet'],
    admit: ['admit', 'card'],
    card: ['admit', 'card'],
    pravesh: ['admit', 'card', 'admission'],
    result: ['result', 'results', 'merit', 'answer'],
    results: ['result', 'results', 'merit', 'answer'],
    parinam: ['result', 'results', 'merit', 'answer'],
    natija: ['result', 'results', 'merit', 'answer'],
    job: ['job', 'recruitment', 'form', 'apply'],
    jobs: ['job', 'recruitment', 'form', 'apply'],
    naukri: ['job', 'recruitment', 'form', 'apply'],
    bharti: ['job', 'recruitment', 'form', 'apply'],
    vacancy: ['job', 'recruitment', 'form', 'apply'],
    railway: ['railway'],
    rail: ['railway'],
    ssc: ['ssc'],
    board: ['board'],
    college: ['college', 'admission'],
    admission: ['admission', 'college'],
    scholarship: ['scholarship', 'scholarships'],
    scholarships: ['scholarship', 'scholarships'],
    chhatravritti: ['scholarship', 'scholarships'],
    sarkari: ['government', 'job', 'recruitment'],
    // Hindi (Devanagari)
    'बैंक': ['sbi', 'banking', 'bank'],
    'बैंकिंग': ['sbi', 'banking', 'bank'],
    'एसबीआई': ['sbi', 'banking', 'bank'],
    'पुलिस': ['police', 'constable', 'uksssc'],
    'कांस्टेबल': ['police', 'constable', 'uksssc'],
    'सिपाही': ['police', 'constable', 'uksssc'],
    'शिक्षक': ['uptet', 'tgt', 'professor', 'upessc'],
    'टीचर': ['uptet', 'tgt', 'professor', 'upessc'],
    'टीजीटी': ['tgt', 'upessc'],
    'यूपीटीईटी': ['uptet'],
    'यूपीटेट': ['uptet'],
    'टेट': ['uptet'],
    'टीईटी': ['uptet'],
    'एडमिट': ['admit', 'card'],
    'कार्ड': ['admit', 'card'],
    'प्रवेश': ['admit', 'card', 'admission'],
    'हॉल': ['admit', 'card'],
    'रिजल्ट': ['result', 'results', 'merit', 'answer'],
    'रिज़ल्ट': ['result', 'results', 'merit', 'answer'],
    'परिणाम': ['result', 'results', 'merit', 'answer'],
    'नतीजा': ['result', 'results', 'merit', 'answer'],
    'आंसर': ['answer', 'key'],
    'उत्तर': ['answer', 'key'],
    'मेरिट': ['merit', 'list'],
    'लिस्ट': ['list', 'merit'],
    'जॉब': ['job', 'recruitment', 'form', 'apply'],
    'जॉब्स': ['job', 'recruitment', 'form', 'apply'],
    'नौकरी': ['job', 'recruitment', 'form', 'apply'],
    'नौकरियां': ['job', 'recruitment', 'form', 'apply'],
    'नौकरियाँ': ['job', 'recruitment', 'form', 'apply'],
    'भर्ती': ['job', 'recruitment', 'form', 'apply'],
    'वैकेंसी': ['job', 'recruitment', 'form', 'apply'],
    'रिक्ति': ['job', 'recruitment', 'form', 'apply'],
    'फॉर्म': ['form', 'application', 'apply'],
    'आवेदन': ['application', 'form', 'apply'],
    'रेलवे': ['railway'],
    'रेल': ['railway'],
    'एसएससी': ['ssc'],
    'बोर्ड': ['board'],
    'कॉलेज': ['college', 'admission'],
    'एडमिशन': ['admission', 'college'],
    'दाखिला': ['admission', 'college'],
    'छात्रवृत्ति': ['scholarship', 'scholarships'],
    'स्कॉलरशिप': ['scholarship', 'scholarships'],
    'वजीफा': ['scholarship', 'scholarships'],
    'सरकारी': ['government'],
    'गवर्नमेंट': ['government'],
    'परीक्षा': ['exam', 'examination'],
    'एग्जाम': ['exam', 'examination'],
    'प्रबंधक': ['manager'],
    'मैनेजर': ['manager'],
    'एंट्रेंस': ['entrance'],
    'इंट्रेंस': ['entrance']
  };

  function normalizeQueryTerms(query) {
    const q = (query || '').trim().toLocaleLowerCase('en');
    if (!q) return { raw: '', tokens: [], groups: [], expanded: new Set() };

    const rawTokens = q
      .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !BILINGUAL_STOP_WORDS.has(w));

    const expanded = new Set();
    const groups = [];

    rawTokens.forEach((tok) => {
      const mapped = BILINGUAL_SYNONYMS[tok];
      const groupTerms = new Set([tok]);
      if (mapped) {
        mapped.forEach((m) => groupTerms.add(m));
      }
      groupTerms.forEach((t) => expanded.add(t));
      groups.push([...groupTerms]);
    });

    return { raw: q, tokens: rawTokens, groups, expanded };
  }

  function initSearchFilter() {
    const search = document.getElementById('searchInput');
    const searchForm = document.getElementById('searchForm');
    const entries = [...document.querySelectorAll('.panel li')];
    const panels = [...document.querySelectorAll('.panel')];
    const empty = document.getElementById('empty');

    if (!search || !panels.length) return;

    function filter() {
      const q = search.value.trim().toLocaleLowerCase('en');
      const normalized = normalizeQueryTerms(q);
      let count = 0;

      entries.forEach((item) => {
        const panelHeading = item.closest('.panel')?.querySelector('h3')?.textContent || '';
        const text = `${item.textContent} ${item.dataset.terms || ''} ${panelHeading}`.toLocaleLowerCase('en');
        let show = !q || text.includes(q);
        if (!show && normalized.groups.length) {
          show = normalized.groups.every((group) => group.some((term) => text.includes(term)));
        }
        item.hidden = !show;
        if (show) count++;
      });
      panels.forEach((panel) => {
        panel.hidden = !panel.querySelector('li:not([hidden])');
      });
      if (empty) {
        empty.style.display = count ? 'none' : 'block';
      }
      return count;
    }

    search.addEventListener('input', filter);
    if (searchForm) {
      searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        filter();
        const updatesEl = document.getElementById('updates');
        if (updatesEl) {
          updatesEl.scrollIntoView({ behavior: 'smooth' });
        }
      });
    }

    return { filter };
  }

  function buildCatalogLookup() {
    const data = window.PORTAL_DATA || {};
    const catalog = [];
    const byHref = new Map();

    const groups = [
      { key: 'jobs', label: 'Jobs' },
      { key: 'results', label: 'Results' },
      { key: 'admitCards', label: 'Admit Cards' }
    ];

    groups.forEach(({ key, label }) => {
      const list = Array.isArray(data[key]) ? data[key] : [];
      list.forEach((item) => {
        const entry = {
          category: label,
          title: item.title || '',
          href: item.href || '',
          terms: item.terms || '',
          tag: item.tag || ''
        };
        catalog.push(entry);
        if (entry.href && !byHref.has(entry.href)) {
          byHref.set(entry.href, entry);
        }
      });
    });

    return { catalog, byHref };
  }

  function parseGeminiPayload(rawText) {
    const cleaned = rawText
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();

    try {
      const parsed = JSON.parse(cleaned);
      if (parsed && typeof parsed === 'object') {
        return {
          answer: typeof parsed.answer === 'string' ? parsed.answer : rawText,
          matches: Array.isArray(parsed.matches) ? parsed.matches : []
        };
      }
    } catch (_) {
      // Fallback to raw text when response is plain text.
    }
    return { answer: rawText, matches: [] };
  }

  function runLocalSmartFallback(query, catalog) {
    const normalized = normalizeQueryTerms(query);
    const q = normalized.raw;
    const expanded = normalized.expanded;

    const scored = catalog
      .map((item) => {
        const hay = `${item.title} ${item.terms} ${item.category}`.toLocaleLowerCase('en');
        let score = 0;
        expanded.forEach((tok) => {
          if (hay.includes(tok)) {
            score += item.title.toLocaleLowerCase('en').includes(tok) ? 3 : 1;
          }
        });
        if ((q.includes('admit') || q.includes('एडमिट') || q.includes('प्रवेश')) && item.category === 'Admit Cards') score += 2;
        if ((q.includes('result') || q.includes('रिजल्ट') || q.includes('रिज़ल्ट') || q.includes('परिणाम') || q.includes('नतीजा')) && item.category === 'Results') score += 2;
        if ((q.includes('job') || q.includes('bharti') || q.includes('vacancy') || q.includes('भर्ती') || q.includes('नौकरी') || q.includes('जॉब')) && item.category === 'Jobs') score += 2;
        return { item, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    if (!scored.length) {
      return {
        answer: `"${query}" ke liye seedhe match wale links nahi mile. Aap Jobs, Results, ya Admit Cards sections browse kar sakte hain. Official department website par final details zaroor verify karein.`,
        matches: []
      };
    }

    return {
      answer: `"${query}" se jude ${scored.length} matching updates portal par mile hain. Neeche diye gaye links par click karke poori jaankari dekh sakte hain (apply karne se pehle official website zaroor check karein):`,
      matches: scored.map(({ item }) => ({
        href: item.href,
        reason: `${item.category} section me uplabdh`
      }))
    };
  }

  function initGeminiSmartSearch(searchControls) {
    const searchForm = document.getElementById('searchForm');
    const searchInput = document.getElementById('searchInput');
    const hero = document.querySelector('.hero');
    if (!searchForm || !searchInput || !hero) return;

    const { catalog, byHref } = buildCatalogLookup();

    // Add "Ask Gemini" button inside the search bar (no API key prompt for visitors)
    const askBtn = document.createElement('button');
    askBtn.type = 'button';
    askBtn.className = 'ai-ask-btn';
    askBtn.id = 'askGeminiBtn';
    askBtn.textContent = '✨ Ask Gemini';
    searchForm.appendChild(askBtn);

    // Quick sample chips under the search bar
    const toolsBar = document.createElement('div');
    toolsBar.className = 'ai-tools';

    const sampleQueries = [
      'SBI & Bank jobs kaunsi hain?',
      'UPTET exam update batao',
      'Latest Admit Cards dikhao'
    ];
    sampleQueries.forEach((sample) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'ai-chip';
      chip.textContent = sample;
      chip.addEventListener('click', () => {
        searchInput.value = sample;
        if (searchControls && searchControls.filter) searchControls.filter();
        askGemini(sample);
      });
      toolsBar.appendChild(chip);
    });

    searchForm.insertAdjacentElement('afterend', toolsBar);

    // Build AI Result Panel right below the hero
    const aiPanel = document.createElement('section');
    aiPanel.className = 'ai-panel';
    aiPanel.id = 'aiPanel';
    aiPanel.hidden = true;
    aiPanel.setAttribute('aria-live', 'polite');

    const panelHead = document.createElement('div');
    panelHead.className = 'ai-panel-head';

    const panelTitle = document.createElement('strong');
    panelTitle.textContent = '✨ Gemini Smart AI Search';

    const panelActions = document.createElement('div');
    panelActions.className = 'ai-panel-actions';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ai-close-btn';
    closeBtn.textContent = 'Close ✕';
    closeBtn.addEventListener('click', () => {
      aiPanel.hidden = true;
    });

    panelActions.appendChild(closeBtn);
    panelHead.appendChild(panelTitle);
    panelHead.appendChild(panelActions);

    const responseBox = document.createElement('div');
    responseBox.className = 'ai-response';
    responseBox.id = 'aiResponse';

    aiPanel.appendChild(panelHead);
    aiPanel.appendChild(responseBox);
    hero.insertAdjacentElement('afterend', aiPanel);

    function showError(message) {
      aiPanel.hidden = false;
      responseBox.innerHTML = '';
      const err = document.createElement('div');
      err.className = 'ai-error';
      err.textContent = message;
      responseBox.appendChild(err);
    }

    function showAnswer(answerText, matches) {
      aiPanel.hidden = false;
      responseBox.innerHTML = '';

      const p = document.createElement('p');
      p.className = 'ai-answer';
      p.textContent = answerText;
      responseBox.appendChild(p);

      const validMatches = [];
      const seen = new Set();
      (matches || []).forEach((m) => {
        if (!m || typeof m.href !== 'string') return;
        const known = byHref.get(m.href);
        if (known && !seen.has(known.href)) {
          seen.add(known.href);
          validMatches.push({ ...known, reason: m.reason || '' });
        }
      });

      if (validMatches.length) {
        const wrap = document.createElement('div');
        wrap.className = 'ai-matches';
        const heading = document.createElement('h4');
        heading.textContent = 'Matching Links on Portal';
        wrap.appendChild(heading);

        const list = document.createElement('div');
        list.className = 'ai-match-list';

        validMatches.forEach((item) => {
          const card = document.createElement('div');
          card.className = 'ai-match-item';

          const a = document.createElement('a');
          a.href = item.href;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = `${item.title} (${item.category})`;

          card.appendChild(a);
          if (item.reason) {
            const meta = document.createElement('span');
            meta.className = 'ai-match-meta';
            meta.textContent = item.reason;
            card.appendChild(meta);
          }
          list.appendChild(card);
        });

        wrap.appendChild(list);
        responseBox.appendChild(wrap);
      }
    }

    async function askGemini(rawQuery) {
      const query = (rawQuery || searchInput.value).trim();
      if (!query) {
        aiPanel.hidden = false;
        showError('Kripya search box me apna sawal ya keyword likhein (jaise: "UPTET" ya "Bank job").');
        searchInput.focus();
        return;
      }

      aiPanel.hidden = false;
      responseBox.innerHTML = '';
      const loading = document.createElement('p');
      loading.className = 'ai-answer';
      loading.textContent = '✨ Smart Search aapke liye updates dhoondh raha hai...';
      responseBox.appendChild(loading);
      askBtn.disabled = true;

      try {
        if (window.location.protocol === 'file:') {
          const fallback = runLocalSmartFallback(query, catalog);
          showAnswer(fallback.answer, fallback.matches);
          return;
        }

        const res = await fetch(GEMINI_PROXY_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query, catalog })
        });

        const payload = await res.json();
        if (!res.ok) {
          // If server key isn't set or backend is busy, seamlessly fall back to portal smart matching
          if (res.status === 503 || res.status === 502 || res.status === 404) {
            const fallback = runLocalSmartFallback(query, catalog);
            showAnswer(fallback.answer, fallback.matches);
            return;
          }
          throw new Error(payload?.message || `HTTP ${res.status}`);
        }

        const parsed = parseGeminiPayload(payload?.raw_text || '');
        showAnswer(parsed.answer, parsed.matches);
      } catch (_) {
        const fallback = runLocalSmartFallback(query, catalog);
        showAnswer(fallback.answer, fallback.matches);
      } finally {
        askBtn.disabled = false;
      }
    }

    askBtn.addEventListener('click', () => askGemini());

    // Also add an "Ask Gemini instead" shortcut inside #empty when local filter has 0 matches
    const emptyEl = document.getElementById('empty');
    if (emptyEl) {
      const emptyBtn = document.createElement('button');
      emptyBtn.type = 'button';
      emptyBtn.className = 'ai-save-btn';
      emptyBtn.style.marginLeft = '10px';
      emptyBtn.textContent = '✨ Ask Gemini AI';
      emptyBtn.addEventListener('click', () => askGemini());
      emptyEl.appendChild(emptyBtn);
    }
  }

  function initToast() {
    const toast = document.getElementById('toast');
    if (!toast) return;
    let timer;
    document.querySelectorAll('.panel a[href="#info"]').forEach((a) =>
      a.addEventListener('click', (e) => {
        e.preventDefault();
        toast.classList.add('show');
        clearTimeout(timer);
        timer = setTimeout(() => toast.classList.remove('show'), 2400);
      })
    );
  }

  function renderPortalLists() {
    const data = window.PORTAL_DATA;
    if (!data) return;

    const lists = document.querySelectorAll('[data-category]');
    lists.forEach((ul) => {
      const category = ul.dataset.category;
      const items = data[category];
      if (!Array.isArray(items)) return;

      const limitAttr = ul.dataset.limit;
      const limit = limitAttr === 'all' ? undefined : Number(limitAttr) || MAX_HOME_ITEMS;
      const renderedCount = renderCategoryList(ul, items, limit);

      const countTargetId = ul.dataset.countTarget;
      if (countTargetId) {
        const countEl = document.getElementById(countTargetId);
        if (countEl) {
          countEl.textContent = `${renderedCount} Updates`;
        }
      }
    });
  }

  function initHero3DScene() {
    const hero = document.querySelector('.hero');
    if (!hero) return;

    // Normalize hero into a balanced 2-column 3D stage (.hero-main + .hero-3d-stage)
    let heroMain = hero.querySelector('.hero-main');
    if (!heroMain) {
      heroMain = document.createElement('div');
      heroMain.className = 'hero-main';
      while (hero.firstChild) {
        heroMain.appendChild(hero.firstChild);
      }
      hero.appendChild(heroMain);
    }

    if (!heroMain.querySelector('.hero-badge')) {
      const badge = document.createElement('div');
      badge.className = 'hero-badge';
      badge.textContent = '✨ 3D Interactive Portal • Gemini AI Powered';
      heroMain.prepend(badge);
    }

    const stage = document.createElement('div');
    stage.className = 'hero-3d-stage';
    stage.setAttribute('aria-hidden', 'true');

    const canvas = document.createElement('canvas');
    canvas.className = 'hero-3d-canvas';
    stage.appendChild(canvas);

    const data = window.PORTAL_DATA || {};
    const jobsCount = Array.isArray(data.jobs) ? data.jobs.length : 0;
    const resultsCount = Array.isArray(data.results) ? data.results.length : 0;
    const admitCount = Array.isArray(data.admitCards) ? data.admitCards.length : 0;

    const floatChips = [
      { cls: 'chip-top', text: `💼 ${jobsCount} Jobs` },
      { cls: 'chip-left', text: `📊 ${resultsCount} Results` },
      { cls: 'chip-bottom', text: `🎫 ${admitCount} Admit Cards` }
    ];
    floatChips.forEach(({ cls, text }) => {
      const chip = document.createElement('div');
      chip.className = `hero-float-chip ${cls}`;
      chip.textContent = text;
      stage.appendChild(chip);
    });

    hero.appendChild(stage);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let mouseX = 0;
    let mouseY = 0;
    let smoothX = 0;
    let smoothY = 0;

    function resize() {
      const rect = stage.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener('resize', resize);

    hero.addEventListener('pointermove', (e) => {
      const rect = hero.getBoundingClientRect();
      mouseX = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      mouseY = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
    });
    hero.addEventListener('pointerleave', () => {
      mouseX = 0;
      mouseY = 0;
    });

    // Lit 3D Icosahedron geometry (12 vertices, 20 triangular faces)
    const phi = (1 + Math.sqrt(5)) / 2;
    const rawVerts = [
      [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
      [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
      [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]
    ].map(([x, y, z]) => {
      const len = Math.hypot(x, y, z);
      return [x / len, y / len, z / len];
    });

    const icoFaces = [
      [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
      [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
      [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
    ];

    const particles = Array.from({ length: 24 }, (_, idx) => ({
      angle: (idx / 24) * Math.PI * 2,
      radius: 0.72 + (idx % 4) * 0.16,
      yOffset: ((idx % 5) - 2) * 0.22,
      size: 1.5 + (idx % 3) * 0.8
    }));

    function rotateVec(v, rx, ry) {
      const cosY = Math.cos(ry);
      const sinY = Math.sin(ry);
      const cosX = Math.cos(rx);
      const sinX = Math.sin(rx);

      const x1 = v[0] * cosY - v[2] * sinY;
      const z1 = v[0] * sinY + v[2] * cosY;
      const y2 = v[1] * cosX - z1 * sinX;
      const z2 = v[1] * sinX + z1 * cosX;
      return [x1, y2, z2];
    }

    function project3D(v, cx, cy, scale) {
      const fov = 3.8;
      const factor = fov / (fov - v[2]);
      return {
        x: cx + v[0] * scale * factor,
        y: cy + v[1] * scale * factor,
        z: v[2]
      };
    }

    function drawOrbitRing(cx, cy, radius, tiltX, tiltY, rotZ, strokeStyle) {
      ctx.beginPath();
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const p = [Math.cos(a) * radius, Math.sin(a) * radius * 0.36, Math.sin(a) * radius * 0.92];
        const r1 = [p[0] * Math.cos(rotZ) - p[1] * Math.sin(rotZ), p[0] * Math.sin(rotZ) + p[1] * Math.cos(rotZ), p[2]];
        const rotated = rotateVec(r1, tiltX, tiltY);
        const projected = project3D(rotated, cx, cy, 1);
        if (i === 0) ctx.moveTo(projected.x, projected.y);
        else ctx.lineTo(projected.x, projected.y);
      }
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    let spinX = 0.45;
    let spinY = 0.25;

    function renderFrame(time) {
      ctx.clearRect(0, 0, width, height);

      smoothX += (mouseX - smoothX) * 0.08;
      smoothY += (mouseY - smoothY) * 0.08;

      if (!reducedMotion) {
        spinY += 0.008;
        spinX += 0.004;
      }

      const cx = width * 0.5 + smoothX * 10;
      const cy = height * 0.5 + Math.sin(time * 0.0018) * 5 + smoothY * 8;
      const scale = Math.min(width, height) * 0.30;

      // Ambient glow behind 3D crystal
      const glow = ctx.createRadialGradient(cx, cy, scale * 0.1, cx, cy, scale * 1.9);
      glow.addColorStop(0, 'rgba(92, 200, 255, 0.42)');
      glow.addColorStop(0.55, 'rgba(118, 86, 247, 0.16)');
      glow.addColorStop(1, 'rgba(16, 55, 101, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, scale * 1.9, 0, Math.PI * 2);
      ctx.fill();

      const rx = spinX + smoothY * 0.45;
      const ry = spinY + smoothX * 0.55;

      // Outer 3D orbital rings
      drawOrbitRing(cx, cy, scale * 1.48, rx * 0.5 + 0.5, ry * 0.4, 0.35, 'rgba(138, 214, 255, 0.42)');
      drawOrbitRing(cx, cy, scale * 1.26, -rx * 0.4 - 0.6, ry * 0.5, -0.55, 'rgba(184, 152, 255, 0.36)');

      // Orbiting 3D glowing particles
      particles.forEach((p, idx) => {
        const a = p.angle + (reducedMotion ? 0 : time * 0.00055 * (idx % 2 === 0 ? 1 : -1));
        const pos = [Math.cos(a) * p.radius, p.yOffset, Math.sin(a) * p.radius];
        const rot = rotateVec(pos, rx * 0.5, ry * 0.5);
        const proj = project3D(rot, cx, cy, scale * 1.35);
        const alpha = Math.max(0.18, Math.min(0.9, (proj.z + 1.2) * 0.45));
        ctx.fillStyle = idx % 2 === 0
          ? `rgba(148, 224, 255, ${alpha.toFixed(2)})`
          : `rgba(211, 184, 255, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      });

      // Transform icosahedron vertices and shade visible faces with directional light
      const transformed = rawVerts.map((v) => rotateVec(v, rx, ry));
      const lightDir = [-0.45, -0.65, 0.61];
      const lightLen = Math.hypot(...lightDir);
      const lx = lightDir[0] / lightLen;
      const ly = lightDir[1] / lightLen;
      const lz = lightDir[2] / lightLen;

      const visibleFaces = icoFaces
        .map((face) => {
          const a = transformed[face[0]];
          const b = transformed[face[1]];
          const c = transformed[face[2]];

          // Face normal via cross product
          const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
          const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
          let nx = uy * vz - uz * vy;
          let ny = uz * vx - ux * vz;
          let nz = ux * vy - uy * vx;
          const nLen = Math.hypot(nx, ny, nz) || 1;
          nx /= nLen; ny /= nLen; nz /= nLen;

          const avgZ = (a[2] + b[2] + c[2]) / 3;
          return { face, nx, ny, nz, avgZ };
        })
        .filter((f) => f.nz > -0.15)
        .sort((f1, f2) => f1.avgZ - f2.avgZ);

      const projected = transformed.map((v) => project3D(v, cx, cy, scale));

      visibleFaces.forEach(({ face, nx, ny, nz }) => {
        const diff = Math.max(0.15, nx * lx + ny * ly + nz * lz);
        const r = Math.round(28 + diff * 95);
        const g = Math.round(105 + diff * 125);
        const b = Math.round(215 + diff * 40);

        ctx.beginPath();
        face.forEach((idx, i) => {
          const p = projected[idx];
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.84)`;
        ctx.fill();
        ctx.strokeStyle = 'rgba(215, 242, 255, 0.65)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      });

      if (!reducedMotion) {
        requestAnimationFrame(renderFrame);
      }
    }

    requestAnimationFrame(renderFrame);
  }

  function init3DTiltCards() {
    const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!canHover || reducedMotion) return;

    function attachTilt(selector, maxAngle, liftPx) {
      document.querySelectorAll(selector).forEach((el) => {
        el.addEventListener('pointermove', (e) => {
          const rect = el.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const px = (e.clientX - rect.left) / rect.width;
          const py = (e.clientY - rect.top) / rect.height;
          const rx = (0.5 - py) * maxAngle * 2;
          const ry = (px - 0.5) * maxAngle * 2;

          el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
          el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
          el.style.transform = `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(${-liftPx}px)`;
        });

        el.addEventListener('pointerleave', () => {
          el.style.transform = '';
        });
      });
    }

    attachTilt('.logo', 14, 2);
    attachTilt('.quick a', 9, 4);
    attachTilt('.panel', 2.2, 3);
    attachTilt('.info', 1.6, 2);
  }

  initHeaderAndFooter();
  initNavigationAndScroll();
  renderPortalLists();
  const searchControls = initSearchFilter();
  initGeminiSmartSearch(searchControls);
  initToast();
  initHero3DScene();
  init3DTiltCards();
})();
