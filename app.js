import { TRADITIONS, THEMES } from './data/traditions.js';
import { STORIES } from './data/stories.js';
import { CHARACTERS } from './data/characters.js';

const STORAGE_KEYS = {
  read: 'mythLibrary.readIds.v1',
  bookmarks: 'mythLibrary.bookmarkIds.v1',
  lastStory: 'mythLibrary.lastStoryId.v1',
  theme: 'mythLibrary.theme.v1',
  fontSize: 'mythLibrary.fontSize.v1',
};

const traditionMap = new Map(TRADITIONS.map((t) => [t.id, t]));
const themeMap = new Map(THEMES.map((t) => [t.id, t]));
const storyMap = new Map(STORIES.map((s) => [s.id, s]));
const characterMap = new Map(CHARACTERS.map((c) => [c.id, c]));

const state = {
  view: 'library',
  traditionFilter: 'all',
  themeFilter: 'all',
  onlyMode: 'all', // 'all' | 'unread' | 'bookmarked'
  query: '',
  activeStoryId: null,
  selectedMapTraditionId: 'old-testament',
  characterTraditionFilter: 'all',
  characterQuery: '',
  selectedCharacterId: CHARACTERS[0]?.id ?? null,
  readIds: loadIdSet(STORAGE_KEYS.read),
  bookmarkIds: loadIdSet(STORAGE_KEYS.bookmarks),
  lastStoryId: localStorage.getItem(STORAGE_KEYS.lastStory) || 'ot-noah',
  darkMode: localStorage.getItem(STORAGE_KEYS.theme) === 'dark',
  largeFont: localStorage.getItem(STORAGE_KEYS.fontSize) === 'large',
};

const appEl = document.getElementById('app');
const progressBarEl = document.getElementById('reading-progress');
const darkModeToggle = document.getElementById('dark-mode-toggle');
const darkModeLabel = document.getElementById('dark-mode-label');

function loadIdSet(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
}

function saveIdSet(key, set) {
  try {
    localStorage.setItem(key, JSON.stringify([...set]));
  } catch {
    // Ignore storage quota issues in restricted modes
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function applyTheme() {
  document.documentElement.dataset.theme = state.darkMode ? 'dark' : 'light';
  darkModeToggle.checked = state.darkMode;
  darkModeLabel.textContent = state.darkMode ? '夜' : '昼';
}

function updateNavActive() {
  const navKey = state.view === 'story' ? 'library' : state.view;
  document.querySelectorAll('.nav-link').forEach((link) => {
    link.classList.toggle('is-active', link.dataset.nav === navKey);
  });
}

function updateReadingProgress() {
  if (state.view !== 'story') {
    progressBarEl.classList.remove('is-visible');
    progressBarEl.style.transform = 'scaleX(0)';
    return;
  }
  const doc = document.documentElement;
  const scrollable = doc.scrollHeight - window.innerHeight;
  const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 1;
  progressBarEl.classList.add('is-visible');
  progressBarEl.style.transform = `scaleX(${ratio})`;
}

function parseRoute() {
  const hash = (window.location.hash || '#library').replace(/^#/, '');
  const [segment, param] = hash.split('/');

  if (segment === 'story' && param && storyMap.has(param)) {
    state.view = 'story';
    state.activeStoryId = param;
    state.lastStoryId = param;
    try {
      localStorage.setItem(STORAGE_KEYS.lastStory, param);
    } catch {
      // ignore
    }
    return;
  }

  if (segment === 'map') {
    state.view = 'map';
    if (param && traditionMap.has(param)) {
      state.selectedMapTraditionId = param;
    }
    return;
  }

  if (segment === 'characters') {
    state.view = 'characters';
    if (param && characterMap.has(param)) {
      state.selectedCharacterId = param;
    }
    return;
  }

  state.view = 'library';
  if (param && traditionMap.has(param)) {
    state.traditionFilter = param;
  }
}

function navigate(hash) {
  if (window.location.hash === hash) {
    render();
    return;
  }
  window.location.hash = hash;
}

function getFilteredStories() {
  const q = state.query.trim().toLowerCase();
  return STORIES.filter((story) => {
    if (state.traditionFilter !== 'all' && story.traditionId !== state.traditionFilter) {
      return false;
    }
    if (state.themeFilter !== 'all' && !story.themeIds.includes(state.themeFilter)) {
      return false;
    }
    if (state.onlyMode === 'unread' && state.readIds.has(story.id)) {
      return false;
    }
    if (state.onlyMode === 'bookmarked' && !state.bookmarkIds.has(story.id)) {
      return false;
    }
    if (!q) return true;

    const tradition = traditionMap.get(story.traditionId);
    const charNames = story.characterIds
      .map((id) => characterMap.get(id)?.name || '')
      .join(' ');
    const haystack = [
      story.title,
      story.subtitle,
      story.summary,
      story.source,
      story.place,
      tradition?.name || '',
      charNames,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function renderLibrary() {
  const totalCount = STORIES.length;
  const readCount = STORIES.filter((s) => state.readIds.has(s.id)).length;
  const progressPct = totalCount > 0 ? Math.round((readCount / totalCount) * 100) : 0;
  const resumeStory = storyMap.get(state.lastStoryId) || STORIES[0];
  const filtered = getFilteredStories();
  const activeTradition = state.traditionFilter !== 'all' ? traditionMap.get(state.traditionFilter) : null;

  const tabsHtml = [
    `<button type="button" class="tab-item" role="tab" data-tradition="all" aria-selected="${state.traditionFilter === 'all'}">すべて（${totalCount}）</button>`,
    ...TRADITIONS.map((t) => {
      const count = STORIES.filter((s) => s.traditionId === t.id).length;
      const selected = state.traditionFilter === t.id;
      return `<button type="button" class="tab-item" role="tab" data-tradition="${escapeHtml(t.id)}" style="--tab-accent: ${t.accent}" aria-selected="${selected}">${escapeHtml(t.shortName)}（${count}）</button>`;
    }),
  ].join('');

  const themeOptionsHtml = [
    `<option value="all" ${state.themeFilter === 'all' ? 'selected' : ''}>すべての共通テーマ</option>`,
    ...THEMES.map(
      (th) =>
        `<option value="${escapeHtml(th.id)}" ${state.themeFilter === th.id ? 'selected' : ''}>${escapeHtml(th.name)}</option>`,
    ),
  ].join('');

  const traditionBriefHtml = activeTradition
    ? `
      <section class="tradition-brief" style="--brief-accent: ${activeTradition.accent}" aria-label="選択中の体系の概要">
        <h2 class="tradition-brief-title">${escapeHtml(activeTradition.name)}</h2>
        <p class="tradition-brief-meta">${escapeHtml(activeTradition.region)} ・ ${escapeHtml(activeTradition.era)}</p>
        <p class="tradition-brief-body">${escapeHtml(activeTradition.summary)}</p>
      </section>
    `
    : '';

  const storiesHtml =
    filtered.length > 0
      ? `<section class="story-list" aria-label="物語一覧">${filtered
          .map((story) => {
            const tradition = traditionMap.get(story.traditionId);
            const isRead = state.readIds.has(story.id);
            const isBookmarked = state.bookmarkIds.has(story.id);
            const themeNames = story.themeIds
              .map((id) => themeMap.get(id)?.name)
              .filter(Boolean)
              .join('・');
            const statusText = [isRead ? '読了' : '', isBookmarked ? 'しおり' : '']
              .filter(Boolean)
              .join('・');

            return `
              <article class="story-entry" data-story-id="${escapeHtml(story.id)}" style="--entry-accent: ${tradition?.accent || '#1D3E6E'}" tabindex="0" role="link" aria-label="${escapeHtml(story.title)}を読む">
                <div class="story-entry-meta">
                  <span class="story-entry-tradition">${escapeHtml(tradition?.shortName || '')}</span>
                  <span>・</span>
                  <span>約${story.readingMinutes}分</span>
                  ${statusText ? `<span>・</span><span class="story-entry-read">${escapeHtml(statusText)}</span>` : ''}
                </div>
                <h2 class="story-entry-title">${escapeHtml(story.title)}</h2>
                <p class="story-entry-subtitle">${escapeHtml(story.subtitle)}</p>
                <p class="story-entry-summary">${escapeHtml(story.summary)}</p>
                <p class="story-entry-footer">${escapeHtml(story.source)}${themeNames ? ` ・ ${escapeHtml(themeNames)}` : ''}</p>
              </article>
            `;
          })
          .join('')}</section>`
      : `<p class="empty-state">条件に合う物語が見つかりませんでした。絞り込みや検索語を変えてみてください。</p>`;

  appEl.innerHTML = `
    <div class="view-fade">
      <section class="page-head">
        <h1 class="page-title">世界の神話と聖典を読む</h1>
        <p class="page-summary">
          旧約聖書・ギリシャ・北欧・日本・仏教・インドの6大体系から、物語の骨格となる21話を1話3〜5分で読める長さにまとめました。
        </p>
        <div class="status-bar">
          <div class="status-progress">
            <span>読了 ${readCount} / ${totalCount}話</span>
            <div class="progress-track" aria-hidden="true">
              <div class="progress-fill" style="width: ${progressPct}%"></div>
            </div>
          </div>
          ${
            resumeStory
              ? `<a href="#story/${escapeHtml(resumeStory.id)}" class="resume-link">${
                  state.readIds.size > 0 ? '前回開いた物語：' : 'おすすめの1話目：'
                }${escapeHtml(resumeStory.title)} を読む</a>`
              : ''
          }
        </div>
      </section>

      <section class="controls-stack" aria-label="物語の絞り込み">
        <div class="tab-strip" role="tablist" aria-label="体系を選択">${tabsHtml}</div>
        <div class="filter-row">
          <div class="search-field">
            <input type="search" id="story-search" class="search-input" placeholder="物語・神様・出典で検索（例：ノア、冥界、古事記）" value="${escapeHtml(state.query)}" aria-label="物語を検索">
          </div>
          <div class="select-field">
            <select id="theme-select" class="filter-select" aria-label="共通テーマで絞り込み">
              ${themeOptionsHtml}
            </select>
          </div>
          <div class="segment-control" role="group" aria-label="読書状態で絞り込み">
            <button type="button" class="segment-option" data-only="all" aria-pressed="${state.onlyMode === 'all'}">すべて</button>
            <button type="button" class="segment-option" data-only="unread" aria-pressed="${state.onlyMode === 'unread'}">未読</button>
            <button type="button" class="segment-option" data-only="bookmarked" aria-pressed="${state.onlyMode === 'bookmarked'}">しおり</button>
          </div>
        </div>
      </section>

      ${traditionBriefHtml}
      ${storiesHtml}
    </div>
  `;

  appEl.querySelectorAll('.tab-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.traditionFilter = btn.dataset.tradition;
      renderLibrary();
    });
  });

  const searchInput = document.getElementById('story-search');
  searchInput.addEventListener('input', (e) => {
    state.query = e.target.value;
    const cursorPos = e.target.selectionStart;
    renderLibrary();
    const nextInput = document.getElementById('story-search');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(cursorPos, cursorPos);
    }
  });

  document.getElementById('theme-select').addEventListener('change', (e) => {
    state.themeFilter = e.target.value;
    renderLibrary();
  });

  appEl.querySelectorAll('.segment-option').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.onlyMode = btn.dataset.only;
      renderLibrary();
    });
  });

  appEl.querySelectorAll('.story-entry').forEach((entry) => {
    const open = () => navigate(`#story/${entry.dataset.storyId}`);
    entry.addEventListener('click', open);
    entry.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
  });
}

function renderStory() {
  const story = storyMap.get(state.activeStoryId);
  if (!story) {
    navigate('#library');
    return;
  }

  const tradition = traditionMap.get(story.traditionId);
  const isRead = state.readIds.has(story.id);
  const isBookmarked = state.bookmarkIds.has(story.id);

  const sameTraditionStories = STORIES.filter((s) => s.traditionId === story.traditionId);
  const idxInTradition = sameTraditionStories.findIndex((s) => s.id === story.id);
  const nextStory =
    sameTraditionStories[idxInTradition + 1] ||
    STORIES[(STORIES.findIndex((s) => s.id === story.id) + 1) % STORIES.length];

  const sectionsHtml = story.sections
    .map(
      (sec) => `
      <section class="story-section">
        <h2 class="story-section-heading">${escapeHtml(sec.heading)}</h2>
        ${sec.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
      </section>
    `,
    )
    .join('');

  const glossaryHtml =
    story.glossary && story.glossary.length > 0
      ? `
      <section class="study-block">
        <h2 class="study-heading">背景と用語メモ</h2>
        <ul class="glossary-list">
          ${story.glossary
            .map(
              (item) => `
            <li class="glossary-item">
              <p class="glossary-term">${escapeHtml(item.term)}</p>
              <p class="glossary-note">${escapeHtml(item.note)}</p>
            </li>
          `,
            )
            .join('')}
        </ul>
      </section>
    `
      : '';

  const relatedCharacters = (story.characterIds || [])
    .map((id) => characterMap.get(id))
    .filter(Boolean);

  const charactersHtml =
    relatedCharacters.length > 0
      ? `
      <section class="study-block">
        <h2 class="study-heading">登場する神々・人物</h2>
        <ul class="inline-character-list">
          ${relatedCharacters
            .map(
              (ch) => `
            <li class="inline-character-item">
              <a href="#characters/${escapeHtml(ch.id)}" class="inline-character-link">
                <span class="inline-character-name">${escapeHtml(ch.name)}</span>
                <span class="inline-character-role">${escapeHtml(ch.role)}</span>
                <p class="inline-character-summary">${escapeHtml(ch.summary)}</p>
              </a>
            </li>
          `,
            )
            .join('')}
        </ul>
      </section>
    `
      : '';

  const validConnections = (story.connections || []).filter((c) => storyMap.has(c.targetStoryId));
  const connectionsHtml =
    validConnections.length > 0
      ? `
      <section class="study-block">
        <h2 class="study-heading">他の神話とのつながり</h2>
        <ul class="connection-list">
          ${validConnections
            .map((conn) => {
              const target = storyMap.get(conn.targetStoryId);
              const targetTradition = traditionMap.get(target.traditionId);
              return `
              <li class="connection-item">
                <a href="#story/${escapeHtml(target.id)}" class="connection-link" style="--conn-accent: ${targetTradition?.accent || '#1D3E6E'}">
                  <div class="connection-target-meta">${escapeHtml(targetTradition?.shortName || '')} ・ ${escapeHtml(target.title)}</div>
                  <p class="connection-title">${escapeHtml(conn.title)}</p>
                  <p class="connection-note">${escapeHtml(conn.note)}</p>
                </a>
              </li>
            `;
            })
            .join('')}
        </ul>
      </section>
    `
      : '';

  appEl.innerHTML = `
    <article class="reader-layout view-fade">
      <div class="reader-topbar">
        <a href="#library" class="back-link">書架へ戻る</a>
        <div class="reader-controls">
          <div class="segment-control" role="group" aria-label="文字の大きさ">
            <button type="button" class="segment-option" data-font="normal" aria-pressed="${!state.largeFont}">標準文字</button>
            <button type="button" class="segment-option" data-font="large" aria-pressed="${state.largeFont}">大きめ</button>
          </div>
        </div>
      </div>

      <header class="reader-header" style="--entry-accent: ${tradition?.accent || '#1D3E6E'}">
        <h1 class="reader-title">${escapeHtml(story.title)}</h1>
        <p class="reader-subtitle">${escapeHtml(story.subtitle)}</p>
        <p class="reader-meta-line">
          <a href="#map/${escapeHtml(story.traditionId)}" class="resume-link">${escapeHtml(tradition?.name || '')}</a>
          ・ 読了目安 約${story.readingMinutes}分 ・ ${escapeHtml(story.source)}
        </p>
      </header>

      <div class="reader-prose ${state.largeFont ? 'is-large' : ''}" id="reader-prose">
        ${sectionsHtml}
      </div>

      <div class="reader-actions">
        <button type="button" id="toggle-read-btn" class="primary-action ${isRead ? 'is-done' : ''}">
          ${isRead ? '読了済み（取り消す）' : 'この物語を読了にする'}
        </button>
        <label class="bookmark-toggle">
          <input type="checkbox" id="toggle-bookmark" ${isBookmarked ? 'checked' : ''}>
          <span>しおりをはさむ</span>
        </label>
      </div>

      <section class="study-block">
        <h2 class="study-heading">出典と舞台</h2>
        <dl class="source-dl">
          <dt>主な出典</dt>
          <dd>${escapeHtml(story.source)}</dd>
          <dt>時期の目安</dt>
          <dd>${escapeHtml(story.era)}</dd>
          <dt>物語の舞台</dt>
          <dd>${escapeHtml(story.place)}</dd>
        </dl>
      </section>

      ${glossaryHtml}
      ${charactersHtml}
      ${connectionsHtml}

      <nav class="reader-next-nav" aria-label="次の物語">
        <a href="#library" class="back-link">書架の一覧へ</a>
        ${
          nextStory
            ? `<a href="#story/${escapeHtml(nextStory.id)}" class="next-story-link">次を読む：${escapeHtml(nextStory.title)}</a>`
            : ''
        }
      </nav>
    </article>
  `;

  appEl.querySelectorAll('[data-font]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.largeFont = btn.dataset.font === 'large';
      try {
        localStorage.setItem(STORAGE_KEYS.fontSize, state.largeFont ? 'large' : 'normal');
      } catch {
        // ignore
      }
      const prose = document.getElementById('reader-prose');
      if (prose) prose.classList.toggle('is-large', state.largeFont);
      appEl.querySelectorAll('[data-font]').forEach((b) => {
        b.setAttribute('aria-pressed', String((b.dataset.font === 'large') === state.largeFont));
      });
    });
  });

  document.getElementById('toggle-read-btn').addEventListener('click', () => {
    if (state.readIds.has(story.id)) {
      state.readIds.delete(story.id);
    } else {
      state.readIds.add(story.id);
    }
    saveIdSet(STORAGE_KEYS.read, state.readIds);
    renderStory();
  });

  document.getElementById('toggle-bookmark').addEventListener('change', (e) => {
    if (e.target.checked) {
      state.bookmarkIds.add(story.id);
    } else {
      state.bookmarkIds.delete(story.id);
    }
    saveIdSet(STORAGE_KEYS.bookmarks, state.bookmarkIds);
  });

  updateReadingProgress();
}

function getConnectedTraditionPairs(selectedId) {
  const connected = new Set();
  STORIES.filter((s) => s.traditionId === selectedId).forEach((story) => {
    (story.connections || []).forEach((c) => {
      const target = storyMap.get(c.targetStoryId);
      if (target && target.traditionId !== selectedId) {
        connected.add(target.traditionId);
      }
    });
  });
  return [...connected];
}

function buildCurvedPath(from, to) {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2 - Math.min(70, Math.abs(to.x - from.x) * 0.18 + 20);
  return `M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`;
}

function renderMap() {
  const selected = traditionMap.get(state.selectedMapTraditionId) || TRADITIONS[0];
  const storiesInRegion = STORIES.filter((s) => s.traditionId === selected.id);
  const connectedTraditionIds = getConnectedTraditionPairs(selected.id);

  const arcsHtml = connectedTraditionIds
    .map((targetId) => {
      const target = traditionMap.get(targetId);
      if (!target) return '';
      return `<path class="map-connection-arc" d="${buildCurvedPath(selected.mapPoint, target.mapPoint)}" />`;
    })
    .join('');

  const nodesHtml = TRADITIONS.map((t) => {
    const isSel = t.id === selected.id;
    const count = STORIES.filter((s) => s.traditionId === t.id).length;
    return `
      <g class="map-node ${isSel ? 'is-selected' : ''}" data-map-tradition="${escapeHtml(t.id)}" tabindex="0" role="button" aria-label="${escapeHtml(t.name)}（${count}話）を表示">
        <circle class="map-node-ring" cx="${t.mapPoint.x}" cy="${t.mapPoint.y}" r="18" stroke="${t.accent}" />
        <circle class="map-node-dot" cx="${t.mapPoint.x}" cy="${t.mapPoint.y}" r="${isSel ? 9 : 7}" fill="${t.accent}" />
        <text class="map-node-label" x="${t.mapPoint.labelX}" y="${t.mapPoint.labelY}">${escapeHtml(t.shortName)}</text>
      </g>
    `;
  }).join('');

  const regionTabsHtml = TRADITIONS.map(
    (t) =>
      `<button type="button" class="tab-item" role="tab" data-map-tab="${escapeHtml(t.id)}" style="--tab-accent: ${t.accent}" aria-selected="${t.id === selected.id}">${escapeHtml(t.shortName)}</button>`,
  ).join('');

  appEl.innerHTML = `
    <div class="view-fade">
      <section class="page-head">
        <h1 class="page-title">世界神話マップ</h1>
        <p class="page-summary">
          それぞれの物語が生まれた地域をユーラシア地図でたどれます。文化圏を選ぶと、物語同士のつながりが破線で結ばれます。
        </p>
      </section>

      <div class="controls-stack">
        <div class="tab-strip" role="tablist" aria-label="地域を選択">${regionTabsHtml}</div>
      </div>

      <div class="map-stage">
        <div class="map-canvas-wrap">
          <svg class="world-map-svg" viewBox="0 0 920 430" role="img" aria-label="ユーラシアと日本の神話文化圏マップ">
            <!-- Latitude / Longitude subtle grid -->
            <line class="map-grid-line" x1="0" y1="108" x2="920" y2="108" />
            <line class="map-grid-line" x1="0" y1="215" x2="920" y2="215" />
            <line class="map-grid-line" x1="0" y1="322" x2="920" y2="322" />
            <line class="map-grid-line" x1="230" y1="0" x2="230" y2="430" />
            <line class="map-grid-line" x1="460" y1="0" x2="460" y2="430" />
            <line class="map-grid-line" x1="690" y1="0" x2="690" y2="430" />

            <!-- Stylized Eurasia, North Africa, Scandinavia, India, Japan silhouettes -->
            <!-- Scandinavia & Iceland -->
            <path class="map-land" d="M 244 88 L 266 84 L 272 95 L 250 100 Z" />
            <path class="map-land" d="M 312 134 L 304 112 L 320 84 L 352 64 L 382 70 L 392 94 L 368 122 L 348 144 L 330 144 Z" />

            <!-- British Isles -->
            <path class="map-land" d="M 252 146 L 268 134 L 278 156 L 260 172 L 246 164 Z" />

            <!-- Main Europe + Asia continent -->
            <path class="map-land" d="M 244 198 L 268 180 L 302 162 L 344 152 L 390 120 L 448 86 L 542 74 L 664 78 L 774 102 L 826 128 L 792 166 L 762 204 L 748 242 L 718 282 L 692 316 L 672 292 L 642 276 L 614 316 L 584 352 L 556 308 L 538 268 L 496 266 L 468 292 L 446 318 L 418 292 L 408 262 L 386 244 L 358 232 L 332 216 L 302 222 L 270 218 Z" />

            <!-- Greece / Aegean peninsula accent -->
            <path class="map-land" d="M 344 206 L 364 204 L 368 228 L 352 234 L 340 220 Z" />

            <!-- North Africa edge -->
            <path class="map-land" d="M 232 248 L 328 246 L 388 264 L 414 294 L 400 374 L 232 374 Z" />

            <!-- Sri Lanka -->
            <path class="map-land" d="M 594 356 L 604 358 L 602 372 L 592 368 Z" />

            <!-- Japanese Archipelago -->
            <path class="map-land" d="M 812 164 L 832 170 L 824 188 L 806 184 Z" />
            <path class="map-land" d="M 818 192 L 832 204 L 814 232 L 786 242 L 776 232 L 798 214 Z" />
            <path class="map-land" d="M 768 242 L 780 246 L 774 262 L 762 258 Z" />

            <!-- Connection arcs -->
            ${arcsHtml}

            <!-- Interactive nodes -->
            ${nodesHtml}
          </svg>
          <p class="map-caption">
            地図上の点を選ぶか、上の地域タブから文化圏を切り替えられます。破線は共通モチーフで響き合う他体系を示しています。
          </p>
        </div>

        <aside class="map-panel" style="--panel-accent: ${selected.accent}">
          <h2 class="map-panel-title">${escapeHtml(selected.name)}</h2>
          <p class="map-panel-meta">${escapeHtml(selected.region)} ・ ${escapeHtml(selected.era)}</p>
          <p class="map-panel-summary">${escapeHtml(selected.summary)}</p>

          <p class="map-panel-subhead">主な古典・聖典</p>
          <p class="map-panel-meta">${escapeHtml(selected.keyTexts.join(' ／ '))}</p>

          <p class="map-panel-subhead">この地域の物語（${storiesInRegion.length}話）</p>
          <ul class="map-story-list">
            ${storiesInRegion
              .map((s) => {
                const done = state.readIds.has(s.id) ? ' ・ 読了' : '';
                return `
                <li class="map-story-item">
                  <a href="#story/${escapeHtml(s.id)}" class="map-story-link">
                    <div class="map-story-title">${escapeHtml(s.title)}</div>
                    <div class="map-story-sub">約${s.readingMinutes}分 ・ ${escapeHtml(s.source)}${done}</div>
                  </a>
                </li>
              `;
              })
              .join('')}
          </ul>
        </aside>
      </div>
    </div>
  `;

  appEl.querySelectorAll('[data-map-tradition]').forEach((node) => {
    const select = () => {
      state.selectedMapTraditionId = node.dataset.mapTradition;
      renderMap();
    };
    node.addEventListener('click', select);
    node.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        select();
      }
    });
  });

  appEl.querySelectorAll('[data-map-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.selectedMapTraditionId = tab.dataset.mapTab;
      renderMap();
    });
  });
}

function getFilteredCharacters() {
  const q = state.characterQuery.trim().toLowerCase();
  return CHARACTERS.filter((ch) => {
    if (state.characterTraditionFilter !== 'all' && ch.traditionId !== state.characterTraditionFilter) {
      return false;
    }
    if (!q) return true;
    const tr = traditionMap.get(ch.traditionId);
    const haystack = [ch.name, ch.reading, ch.role, ch.symbol, ch.summary, tr?.name || '']
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function renderCharacters() {
  const filtered = getFilteredCharacters();
  let selected = characterMap.get(state.selectedCharacterId);
  if (!selected || !filtered.some((c) => c.id === selected.id)) {
    selected = filtered[0] || CHARACTERS[0];
    state.selectedCharacterId = selected?.id ?? null;
  }

  const tabsHtml = [
    `<button type="button" class="tab-item" role="tab" data-char-tradition="all" aria-selected="${state.characterTraditionFilter === 'all'}">すべて（${CHARACTERS.length}）</button>`,
    ...TRADITIONS.map((t) => {
      const count = CHARACTERS.filter((c) => c.traditionId === t.id).length;
      return `<button type="button" class="tab-item" role="tab" data-char-tradition="${escapeHtml(t.id)}" style="--tab-accent: ${t.accent}" aria-selected="${state.characterTraditionFilter === t.id}">${escapeHtml(t.shortName)}（${count}）</button>`;
    }),
  ].join('');

  const listHtml =
    filtered.length > 0
      ? `<div class="character-grid">${filtered
          .map((ch) => {
            const tr = traditionMap.get(ch.traditionId);
            const isSel = selected && ch.id === selected.id;
            return `
              <div class="character-row ${isSel ? 'is-selected' : ''}" data-char-id="${escapeHtml(ch.id)}" style="--char-accent: ${tr?.accent || '#1D3E6E'}" tabindex="0" role="button" aria-pressed="${isSel}">
                <div class="character-row-tradition">${escapeHtml(tr?.shortName || '')}</div>
                <div class="character-row-name">${escapeHtml(ch.name)}</div>
                <p class="character-row-role">${escapeHtml(ch.role)}</p>
              </div>
            `;
          })
          .join('')}</div>`
      : `<p class="empty-state">条件に合う人物が見つかりませんでした。</p>`;

  const detailHtml = selected
    ? (() => {
        const tr = traditionMap.get(selected.traditionId);
        const stories = (selected.storyIds || []).map((id) => storyMap.get(id)).filter(Boolean);
        const related = (selected.relatedIds || []).map((id) => characterMap.get(id)).filter(Boolean);

        return `
          <aside class="character-detail" style="--char-accent: ${tr?.accent || '#1D3E6E'}">
            <h2 class="character-detail-name">${escapeHtml(selected.name)}</h2>
            <p class="character-detail-reading">${escapeHtml(selected.reading)} ・ ${escapeHtml(tr?.shortName || '')}</p>
            <div class="character-detail-meta">
              <div><strong>役割：</strong>${escapeHtml(selected.role)}</div>
              <div><strong>象徴：</strong>${escapeHtml(selected.symbol)}</div>
            </div>
            <p class="character-detail-summary">${escapeHtml(selected.summary)}</p>

            ${
              stories.length > 0
                ? `
              <div class="map-panel-subhead">登場する物語</div>
              <ul class="detail-link-list">
                ${stories
                  .map(
                    (s) =>
                      `<li class="detail-link-item"><a href="#story/${escapeHtml(s.id)}" class="detail-link">${escapeHtml(s.title)}</a></li>`,
                  )
                  .join('')}
              </ul>
            `
                : ''
            }

            ${
              related.length > 0
                ? `
              <div class="map-panel-subhead">関わりの深い神々・人物</div>
              <ul class="detail-link-list">
                ${related
                  .map((r) => {
                    const rTr = traditionMap.get(r.traditionId);
                    return `<li class="detail-link-item"><a href="#characters/${escapeHtml(r.id)}" class="detail-link">${escapeHtml(r.name)}（${escapeHtml(rTr?.shortName || '')}）</a></li>`;
                  })
                  .join('')}
              </ul>
            `
                : ''
            }
          </aside>
        `;
      })()
    : '';

  appEl.innerHTML = `
    <div class="view-fade">
      <section class="page-head">
        <h1 class="page-title">人物・神々図鑑</h1>
        <p class="page-summary">
          物語に登場する主要な神々、英雄、聖人の役割と象徴を一覧できます。名前を選ぶと登場エピソードや他体系の似た人物へたどれます。
        </p>
      </section>

      <section class="controls-stack" aria-label="人物の絞り込み">
        <div class="tab-strip" role="tablist" aria-label="体系を選択">${tabsHtml}</div>
        <div class="filter-row">
          <div class="search-field">
            <input type="search" id="char-search" class="search-input" placeholder="名前・役割・象徴で検索（例：オーディン、竪琴、太陽）" value="${escapeHtml(state.characterQuery)}" aria-label="人物を検索">
          </div>
        </div>
      </section>

      <div class="character-layout">
        ${listHtml}
        ${detailHtml}
      </div>
    </div>
  `;

  appEl.querySelectorAll('[data-char-tradition]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.characterTraditionFilter = btn.dataset.charTradition;
      renderCharacters();
    });
  });

  const searchInput = document.getElementById('char-search');
  searchInput.addEventListener('input', (e) => {
    state.characterQuery = e.target.value;
    const pos = e.target.selectionStart;
    renderCharacters();
    const nextInput = document.getElementById('char-search');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(pos, pos);
    }
  });

  appEl.querySelectorAll('[data-char-id]').forEach((row) => {
    const pick = () => {
      state.selectedCharacterId = row.dataset.charId;
      renderCharacters();
    };
    row.addEventListener('click', pick);
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        pick();
      }
    });
  });
}

function render() {
  parseRoute();
  updateNavActive();

  if (state.view === 'story') {
    renderStory();
  } else if (state.view === 'map') {
    renderMap();
  } else if (state.view === 'characters') {
    renderCharacters();
  } else {
    renderLibrary();
  }

  window.scrollTo({ top: 0, behavior: 'instant' });
  updateReadingProgress();
}

darkModeToggle.addEventListener('change', () => {
  state.darkMode = darkModeToggle.checked;
  try {
    localStorage.setItem(STORAGE_KEYS.theme, state.darkMode ? 'dark' : 'light');
  } catch {
    // ignore
  }
  applyTheme();
});

window.addEventListener('hashchange', render);
window.addEventListener('scroll', updateReadingProgress, { passive: true });

applyTheme();
render();
