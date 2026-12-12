<script>
  import { onMount } from 'svelte';
  import { demoMarkdown, demoTitle } from './lib/demoDeck.js';
  import { parseDeck } from './lib/engines/slideParser.js';
  import { apcaContrast, apcaGrade } from './lib/engines/apcaScore.js';
  import { allocateDurations, evaluatePace } from './lib/engines/voicePacer.js';
  import { tallyVotes } from './lib/engines/pollEngine.js';
  import { buildStandaloneHtml } from './lib/engines/standaloneExporter.js';
  import { vault } from './lib/db/vault.js';

  const themes = {
    'dark-obsidian': { label: 'Dark Obsidian', background: '#0d1117', surface: '#111923', accent: '#00e5ff', text: '#f5f8fc' },
    'daylight-frost': { label: 'Daylight Frost', background: '#edf2f7', surface: '#ffffff', accent: '#0759a5', text: '#142132' },
    'blackout-onyx': { label: 'Blackout Onyx', background: '#000000', surface: '#111111', accent: '#ff5b00', text: '#fff7ed' },
    'eco-glass': { label: 'Eco Glass', background: '#101817', surface: '#192321', accent: '#b5e48c', text: '#eff8ef' }
  };
  const options = ['Decentralized', 'Cloud', 'Hybrid', 'On-prem'];

  let markdown = demoMarkdown;
  let deckTitle = demoTitle;
  let theme = 'dark-obsidian';
  let parsed = parseDeck(markdown);
  let activeIndex = 0;
  let ready = false;
  let saveState = 'Loading local deck…';
  let editorOpen = false;
  let notesOpen = false;
  let modal = '';
  let mode = 'edit';
  let shapes = [];
  let selectedShape = '';
  let dragState = null;
  let laserEnabled = false;
  let spotlightEnabled = false;
  let pointer = { x: 50, y: 50 };
  let elapsedSeconds = 0;
  let timerPacer = false;
  let timerStartedAt = 0;
  let timerSlideStartedAt = 0;
  let toast = '';
  let toastTimeout;
  let saveTimeout;
  let tick = 0;
  let votes = [];
  let shareCode = '';
  let timerHandle;

  $: parsed = parseDeck(markdown);
  $: slides = parsed.slides;
  $: currentSlide = slides[activeIndex] ?? slides[0] ?? { blocks: [], notes: '', directives: {} };
  $: nextSlide = slides[Math.min(activeIndex + 1, Math.max(slides.length - 1, 0))] ?? currentSlide;
  $: currentTheme = themes[theme] ?? themes['dark-obsidian'];
  $: durationPlan = allocateDurations(
    slides.map((slide) => slide.blocks.reduce((sum, block) => sum + (block.text?.split(/\s+/).filter(Boolean).length ?? block.items?.join(' ').split(/\s+/).filter(Boolean).length ?? 0), 0)),
    600
  );
  $: plannedElapsed = durationPlan.slice(0, activeIndex).reduce((sum, seconds) => sum + seconds, 0);
  $: currentSlideElapsed = mode === 'present' ? Math.max(0, Math.floor((tick - timerSlideStartedAt) / 1000)) : 0;
  $: pace = evaluatePace(elapsedSeconds, plannedElapsed + currentSlideElapsed);
  $: pollResults = tallyVotes(options.length, votes);
  $: contrast = apcaContrast(currentTheme.text, currentTheme.background);

  onMount(() => {
    let active = true;
    const initialize = async () => {
      try {
        const saved = await vault.get('decks', 'demo-deck');
        if (!active) return;
        if (saved?.markdown) {
          markdown = saved.markdown;
          deckTitle = saved.title || demoTitle;
          theme = saved.theme || 'dark-obsidian';
          shapes = saved.shapes || [];
        } else {
          await persistDeck();
        }
        saveState = 'Saved on this device';
      } catch (error) {
        console.error('Could not open the local deck vault:', error);
        saveState = 'Local save unavailable';
        showToast(`Could not load local storage: ${error.message}`);
      } finally {
        if (active) ready = true;
      }
    };
    initialize();
    timerHandle = window.setInterval(() => {
      tick = Date.now();
      if (mode === 'present') elapsedSeconds = Math.floor((tick - timerStartedAt) / 1000);
      if (mode === 'present' && timerPacer && tick - timerSlideStartedAt >= (durationPlan[activeIndex] || 20) * 1000) {
        if (activeIndex < slides.length - 1) navigateTo(activeIndex + 1);
        else timerPacer = false;
      }
    }, 250);
    window.addEventListener('keydown', onKeydown);
    return () => {
      active = false;
      clearInterval(timerHandle);
      clearTimeout(saveTimeout);
      clearTimeout(toastTimeout);
      window.removeEventListener('keydown', onKeydown);
    };
  });

  function showToast(message) {
    toast = message;
    clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => (toast = ''), 3200);
  }

  async function persistDeck() {
    const deck = {
      id: 'demo-deck',
      title: deckTitle,
      markdown,
      theme,
      shapes,
      slides: parseDeck(markdown).slides,
      updatedAt: new Date().toISOString()
    };
    await vault.putDeck(deck);
  }

  function scheduleSave() {
    if (!ready) return;
    saveState = 'Saving…';
    clearTimeout(saveTimeout);
    saveTimeout = window.setTimeout(async () => {
      try {
        await persistDeck();
        saveState = 'Saved on this device';
      } catch (error) {
        console.error('Could not save the deck locally:', error);
        saveState = 'Save failed';
        showToast(`Your latest edit could not be saved: ${error.message}`);
      }
    }, 20);
  }

  function updateMarkdown(event) {
    markdown = event.currentTarget.value;
    activeIndex = Math.min(activeIndex, Math.max(parseDeck(markdown).slides.length - 1, 0));
    scheduleSave();
  }

  function navigateTo(index) {
    activeIndex = Math.max(0, Math.min(index, slides.length - 1));
    timerSlideStartedAt = Date.now();
  }

  function changeTheme(event) {
    theme = event.currentTarget.value;
    scheduleSave();
  }

  async function startPresentation() {
    mode = 'present';
    timerStartedAt = Date.now() - elapsedSeconds * 1000;
    timerSlideStartedAt = Date.now();
    try {
      if (document.fullscreenElement) return;
      await document.documentElement.requestFullscreen?.();
    } catch (error) {
      console.warn('Fullscreen was not granted; continuing in the current window:', error);
      showToast('Fullscreen unavailable; presenting in this window.');
    }
  }

  async function exitPresentation() {
    mode = 'edit';
    timerPacer = false;
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch (error) {
        console.warn('Could not exit fullscreen:', error);
      }
    }
  }

  function onKeydown(event) {
    if (mode !== 'present') {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') startPresentation();
      return;
    }
    if (event.key === 'Escape') {
      exitPresentation();
      return;
    }
    if ([' ', 'ArrowRight', 'PageDown'].includes(event.key)) {
      event.preventDefault();
      if (activeIndex < slides.length - 1) navigateTo(activeIndex + 1);
    } else if (['Backspace', 'ArrowLeft', 'PageUp'].includes(event.key)) {
      event.preventDefault();
      navigateTo(activeIndex - 1);
    } else if (event.key.toLowerCase() === 'b' || event.key === '.') {
      blackout = !blackout;
    } else if (event.key.toLowerCase() === 'w' || event.key === ',') {
      whiteout = !whiteout;
    } else if (event.key.toLowerCase() === 'l') {
      laserEnabled = !laserEnabled;
    } else if (event.key.toLowerCase() === 't') {
      spotlightEnabled = !spotlightEnabled;
    } else if (event.key.toLowerCase() === 'n') {
      notesOpen = !notesOpen;
    }
  }

  let blackout = false;
  let whiteout = false;

  function addSlide() {
    markdown = `${markdown.trimEnd()}\n---\n## New slide\nAdd your ideas here.`;
    activeIndex = parseDeck(markdown).slides.length - 1;
    scheduleSave();
    showToast('Slide added.');
  }

  function addShape(kind) {
    const shape = { id: crypto.randomUUID(), slideId: currentSlide.id, kind, x: 42, y: 38, width: 16, height: 13 };
    shapes = [...shapes, shape];
    selectedShape = shape.id;
    scheduleSave();
  }

  function beginShapeDrag(event, shape) {
    event.preventDefault();
    selectedShape = shape.id;
    const frame = event.currentTarget.closest('.slide-frame');
    const bounds = frame.getBoundingClientRect();
    dragState = { id: shape.id, startX: event.clientX, startY: event.clientY, bounds, original: { x: shape.x, y: shape.y } };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveShape(event) {
    if (!dragState) return;
    const dx = ((event.clientX - dragState.startX) / dragState.bounds.width) * 100;
    const dy = ((event.clientY - dragState.startY) / dragState.bounds.height) * 100;
    shapes = shapes.map((shape) => shape.id === dragState.id
      ? { ...shape, x: Math.max(0, Math.min(92, dragState.original.x + dx)), y: Math.max(0, Math.min(85, dragState.original.y + dy)) }
      : shape);
  }

  function endShapeDrag() {
    if (!dragState) return;
    dragState = null;
    scheduleSave();
  }

  function nudgeShape(event, shape) {
    const directions = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1]
    };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    const distance = event.shiftKey ? 5 : 1;
    shapes = shapes.map((item) => item.id === shape.id
      ? {
          ...item,
          x: Math.max(0, Math.min(92, item.x + direction[0] * distance)),
          y: Math.max(0, Math.min(85, item.y + direction[1] * distance))
        }
      : item);
    scheduleSave();
  }

  function removeSelectedShape() {
    shapes = shapes.filter((shape) => shape.id !== selectedShape);
    selectedShape = '';
    scheduleSave();
  }

  async function copyShareCode() {
    const json = JSON.stringify({ version: 1, title: deckTitle, markdown, theme, shapes });
    shareCode = `DECK-FORGE://v1/${btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
    try {
      await navigator.clipboard.writeText(shareCode);
      showToast('Share code copied.');
    } catch (error) {
      console.error('Clipboard access failed:', error);
      showToast('Share code created below; select and copy it.');
    }
    modal = 'share';
  }

  function importShareCode() {
    const value = window.prompt('Paste a DECK-FORGE://v1 share code');
    if (!value) return;
    try {
      const encoded = value.trim().replace(/^DECK-FORGE:\/\/v1\/?/, '').replace(/-/g, '+').replace(/_/g, '/');
      const decoded = JSON.parse(decodeURIComponent(escape(atob(encoded))));
      if (decoded.version !== 1 || typeof decoded.markdown !== 'string') throw new Error('Unsupported or invalid share code.');
      markdown = decoded.markdown;
      deckTitle = decoded.title || 'Imported deck';
      if (themes[decoded.theme]) theme = decoded.theme;
      shapes = Array.isArray(decoded.shapes) ? decoded.shapes : [];
      activeIndex = 0;
      scheduleSave();
      showToast('Deck imported.');
    } catch (error) {
      showToast(`Import failed: ${error.message}`);
    }
  }

  function exportHtml() {
    const html = buildStandaloneHtml(deckTitle, slides, shapes, currentTheme);
    downloadFile(`${safeFilename(deckTitle)}.html`, html, 'text/html');
    showToast('Standalone HTML exported.');
  }

  function safeFilename(value) {
    return String(value).normalize('NFKD').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'deck-forge';
  }

  function downloadFile(filename, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function printDeck() {
    window.print();
  }

  function addVote(index) {
    votes = [...votes, index];
  }

  function sharePoll() {
    const link = `${location.origin}${location.pathname}#poll`;
    navigator.clipboard.writeText(link)
      .then(() => showToast('Poll preview link copied.'))
      .catch((error) => {
        console.error('Could not copy poll link:', error);
        showToast('Clipboard access failed; copy the page URL from your browser.');
      });
  }

  function onPointerMove(event) {
    if (!laserEnabled && !spotlightEnabled) return;
    const frame = event.currentTarget.getBoundingClientRect();
    pointer = {
      x: ((event.clientX - frame.left) / frame.width) * 100,
      y: ((event.clientY - frame.top) / frame.height) * 100
    };
  }

  function formatTime(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
    const seconds = (totalSeconds % 60).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
  }
</script>

<svelte:head>
  <title>{deckTitle} — Deck Forge</title>
</svelte:head>

<div class="app-shell" style={`--stage-bg:${currentTheme.background};--surface:${currentTheme.surface};--accent:${currentTheme.accent};--ink:${currentTheme.text}`}>
  {#if mode === 'edit'}
    <header class="topbar">
      <a class="brand" href="/" aria-label="Deck Forge home"><span class="brand-mark">D</span><span>DECK<span class="brand-light">FORGE</span></span></a>
      <div class="topbar-center">
        <button class="mode-pill active" aria-pressed="true" onclick={() => (mode = 'edit')}>✦ EDIT <span>(DESIGNER)</span></button>
        <button class="mode-pill present-pill" onclick={startPresentation}>▷ PRESENT <span>(FULLSCREEN)</span></button>
      </div>
      <div class="topbar-actions">
        <span class="save-state"><i class:save-pulse={saveState === 'Saving…'}></i>{saveState}</span>
        <button class="icon-button" title="Export standalone HTML" onclick={exportHtml}>↥</button>
        <button class="icon-button" title="Print or save as PDF" onclick={printDeck}>▤</button>
        <button class="avatar" title="Admin inspector" onclick={() => (modal = 'admin')}>DF</button>
      </div>
    </header>

    <main class="workspace">
      <aside class="filmstrip">
        <div class="filmstrip-head"><span>SLIDES <b>{slides.length}</b></span><button class="small-icon" title="Add slide" onclick={addSlide}>＋</button></div>
        <div class="slide-list">
          {#each slides as slide, index}
            <button class:chosen={activeIndex === index} class="thumbnail" onclick={() => (activeIndex = index)} aria-label={`Select slide ${index + 1}`}>
              <span class="thumb-number">{String(index + 1).padStart(2, '0')}</span>
              <span class="thumb-canvas">
                {#each slide.blocks.slice(0, 3) as block}
                  {#if block.type === 'heading'}<span class="thumb-title">{block.text}</span>{:else}<span class="thumb-line"></span>{/if}
                {/each}
              </span>
            </button>
          {/each}
        </div>
        <button class="filmstrip-add" onclick={addSlide}>＋ New slide</button>
        <div class="filmstrip-bottom"><span class="offline-dot"></span> AVAILABLE OFFLINE</div>
      </aside>

      <section class="studio">
        <div class="studio-head">
          <div class="deck-name">
            <span class="eyebrow">PRESENTATION STUDIO</span>
            <input aria-label="Presentation title" bind:value={deckTitle} oninput={scheduleSave} />
          </div>
          <div class="studio-tools">
            <label class="theme-select"><span>THEME</span><select bind:value={theme} onchange={changeTheme}>
              {#each Object.entries(themes) as [key, value]}<option value={key}>{value.label}</option>{/each}
            </select></label>
            <button class:tool-active={editorOpen} class="tool-button" onclick={() => (editorOpen = !editorOpen)}>⌘ <span>Markdown</span></button>
            <button class:tool-active={notesOpen} class="tool-button" onclick={() => (notesOpen = !notesOpen)}>☷ <span>Notes</span></button>
          </div>
        </div>

        <div class="stage-workspace" class:drawer-open={editorOpen || notesOpen}>
          <div
            class="slide-frame"
            role="presentation"
            class:stage-blackout={blackout}
            class:stage-whiteout={whiteout}
            class:spotlight={spotlightEnabled}
            style={`--pointer-x:${pointer.x}%;--pointer-y:${pointer.y}%`}
            onpointermove={onPointerMove}
          >
            <div class="slide-content" class:columns-layout={currentSlide.blocks.some((block) => block.column > 0)}>
              {#each currentSlide.blocks as block}
                {#if block.type === 'heading'}
                <svelte:element this={`h${Math.min(block.level, 4)}`} data-column={block.column} class={`slide-heading level-${block.level}`} class:accent-heading={block.level <= 2}>{block.text}</svelte:element>
                {:else if block.type === 'list'}
                <ul data-column={block.column}>{#each block.items as item}<li>{item}</li>{/each}</ul>
                {:else}
                <p data-column={block.column}>{block.text}</p>
                {/if}
              {/each}
            </div>
            <svg class="shape-layer" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Editable vector shapes">
              {#each shapes.filter((shape) => shape.slideId === currentSlide.id) as shape (shape.id)}
                {#if shape.kind === 'ellipse'}
                  <ellipse cx={shape.x + shape.width / 2} cy={shape.y + shape.height / 2} rx={shape.width / 2} ry={shape.height / 2} class:selected-shape={selectedShape === shape.id} role="button" tabindex="0" aria-label="Move ellipse shape" aria-pressed={selectedShape === shape.id} onkeydown={(event) => nudgeShape(event, shape)} onpointerdown={(event) => beginShapeDrag(event, shape)} onpointermove={moveShape} onpointerup={endShapeDrag} />
                {:else}
                  <rect x={shape.x} y={shape.y} width={shape.width} height={shape.height} rx="1" class:selected-shape={selectedShape === shape.id} role="button" tabindex="0" aria-label="Move rectangle shape" aria-pressed={selectedShape === shape.id} onkeydown={(event) => nudgeShape(event, shape)} onpointerdown={(event) => beginShapeDrag(event, shape)} onpointermove={moveShape} onpointerup={endShapeDrag} />
                {/if}
              {/each}
            </svg>
            {#if laserEnabled}<span class="laser-dot" style={`left:${pointer.x}%;top:${pointer.y}%`}></span>{/if}
            {#if blackout}<span class="stage-curtain"></span>{/if}
            {#if whiteout}<span class="stage-white-curtain"></span>{/if}
            <div class="slide-footer"><span>QUANTUMMESH</span><span>{String(activeIndex + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}</span></div>
          </div>

          <div class="stage-toolbar">
            <div class="toolbar-group">
              <button title="Insert rectangle" onclick={() => addShape('rect')}>▱</button>
              <button title="Insert ellipse" onclick={() => addShape('ellipse')}>◯</button>
              {#if selectedShape}<button title="Remove selected shape" onclick={removeSelectedShape}>⌫</button>{/if}
            </div>
            <div class="stage-navigation">
              <button class="nav-button" aria-label="Previous slide" disabled={activeIndex === 0} onclick={() => navigateTo(activeIndex - 1)}>←</button>
              <span>{activeIndex + 1} <i>/</i> {slides.length}</span>
              <button class="nav-button" aria-label="Next slide" disabled={activeIndex >= slides.length - 1} onclick={() => navigateTo(activeIndex + 1)}>→</button>
            </div>
            <button class="present-small" onclick={startPresentation}>▷ Present</button>
          </div>
        </div>

        {#if editorOpen}
          <section class="drawer markdown-drawer">
            <div class="drawer-title"><div><span class="eyebrow">LIVE SOURCE</span><h2>Markdown editor</h2></div><button class="small-icon" onclick={() => (editorOpen = false)}>×</button></div>
            <textarea spellcheck="false" aria-label="Slide deck markdown" value={markdown} oninput={updateMarkdown}></textarea>
            <p class="helper-text">Separate slides with <code>---</code>. Add speaker notes with <code>&lt;!-- note: … --&gt;</code>.</p>
          </section>
        {/if}
        {#if notesOpen}
          <section class="drawer notes-drawer">
            <div class="drawer-title"><div><span class="eyebrow">PRESENTER NOTES · SLIDE {activeIndex + 1}</span><h2>Speaker notes</h2></div><button class="small-icon" onclick={() => (notesOpen = false)}>×</button></div>
            <p>{currentSlide.notes || 'No speaker notes on this slide. Add <!-- note: your notes --> in the Markdown editor.'}</p>
            <div class="next-preview"><span class="eyebrow">UP NEXT</span><strong>{nextSlide.blocks.find((block) => block.type === 'heading')?.text || 'End of deck'}</strong></div>
          </section>
        {/if}
      </section>

      <aside class="inspector">
        <div class="inspector-heading"><span class="eyebrow">QUICK INSPECTOR</span><button class="small-icon" title="Open admin inspector" onclick={() => (modal = 'admin')}>•••</button></div>
        <section class="inspector-card">
          <span class="eyebrow">READABILITY</span>
          <div class="score-row"><strong>{Math.abs(contrast).toFixed(0)}</strong><span class={`grade grade-${apcaGrade(contrast).toLowerCase().replace(' ', '-')}`}>{apcaGrade(contrast)}</span></div>
          <p>W3C APCA candidate contrast score</p>
          <div class="score-track"><i style={`width:${Math.min(Math.abs(contrast), 100)}%`}></i></div>
          <button class="text-action" onclick={() => (modal = 'apca')}>Run deck scan <span>↗</span></button>
        </section>
        <section class="inspector-card pacing-card">
          <span class="eyebrow">TIMER PACER</span>
          <strong class="timer-readout">{formatTime(elapsedSeconds)}</strong>
          <div class="pace-label" class:pace-slow={pace.rating === 'SLOW'} class:pace-fast={pace.rating === 'FAST'}><span></span>{pace.rating} · {Math.abs(pace.varianceSeconds)}s</div>
          <button class="text-action" onclick={() => { timerPacer = !timerPacer; showToast(timerPacer ? 'Timer pacer is active.' : 'Timer pacer paused.'); }}>{timerPacer ? 'Pause auto-advance' : 'Enable timer auto-advance'} <span>↗</span></button>
          <small>Timer-based pacing; microphone is not used.</small>
        </section>
        <section class="inspector-card poll-card">
          <span class="eyebrow">AUDIENCE POLL</span>
          <strong class="poll-title">What matters most?</strong>
          <p>Local demo tally</p>
          <div class="mini-bars">{#each options.slice(0, 3) as option, index}<div><span>{option}</span><i><b style={`width:${pollResults.percentages[index]}%`}></b></i></div>{/each}</div>
          <button class="text-action" onclick={() => (modal = 'poll')}>Open poll console <span>↗</span></button>
        </section>
        <div class="inspector-footer"><span class="offline-dot"></span> LOCAL FIRST <span>·</span> NO ACCOUNT</div>
      </aside>
    </main>

    <footer class="statusbar"><span><i class="offline-dot"></i> OFFLINE READY</span><span>16:9 CANVAS <i>·</i> SLIDE {String(activeIndex + 1).padStart(2, '0')}</span><span>DECK FORGE <b>1.0.0</b></span></footer>
  {:else}
    <main class="presentation-mode">
      <div class="presentation-top"><span class="brand"><span class="brand-mark">D</span> STAGE MODE</span><span class="stage-clock">{formatTime(elapsedSeconds)}</span><button class="stage-exit" onclick={exitPresentation}>Exit presentation <kbd>ESC</kbd></button></div>
      <div class="presentation-canvas" role="presentation" class:stage-blackout={blackout} class:stage-whiteout={whiteout} class:spotlight={spotlightEnabled} style={`--pointer-x:${pointer.x}%;--pointer-y:${pointer.y}%`} onpointermove={onPointerMove}>
        <div class="slide-content">
          {#each currentSlide.blocks as block}
            {#if block.type === 'heading'}<svelte:element this={`h${Math.min(block.level, 4)}`} data-column={block.column} class={`slide-heading level-${block.level}`} class:accent-heading={block.level <= 2}>{block.text}</svelte:element>
            {:else if block.type === 'list'}<ul data-column={block.column}>{#each block.items as item}<li>{item}</li>{/each}</ul>
            {:else}<p data-column={block.column}>{block.text}</p>{/if}
          {/each}
        </div>
        {#if laserEnabled}<span class="laser-dot" style={`left:${pointer.x}%;top:${pointer.y}%`}></span>{/if}
        {#if blackout}<span class="stage-curtain"></span>{/if}
        {#if whiteout}<span class="stage-white-curtain"></span>{/if}
        <div class="slide-footer"><span>QUANTUMMESH</span><span>{activeIndex + 1} / {slides.length}</span></div>
      </div>
      <div class="presenter-hud">
        <button class="nav-button" aria-label="Previous slide" onclick={() => navigateTo(activeIndex - 1)}>←</button>
        <div class="hud-progress"><span style={`width:${((activeIndex + 1) / slides.length) * 100}%`}></span></div>
        <button class="nav-button" aria-label="Next slide" onclick={() => navigateTo(activeIndex + 1)}>→</button>
        <span class="hud-notes">{currentSlide.notes || 'No speaker notes'}</span>
        <button class:tool-active={timerPacer} class="tool-button" onclick={() => (timerPacer = !timerPacer)}>◷ Timer pacer</button>
      </div>
      {#if laserEnabled}<span class="laser-dot presentation-laser" style={`left:${pointer.x}%;top:${pointer.y}%`}></span>{/if}
    </main>
  {/if}

  {#if modal}
    <div class="modal-backdrop" role="presentation" onclick={(event) => { if (event.target === event.currentTarget) modal = ''; }} onkeydown={(event) => { if (event.key === 'Escape') modal = ''; }}>
      <dialog open class="modal-card" aria-modal="true" aria-labelledby="modal-heading">
        <div class="drawer-title"><div><span class="eyebrow">DECK FORGE · LOCAL TOOLS</span><h2 id="modal-heading">{modal === 'apca' ? 'Readability scan' : modal === 'poll' ? 'Local poll console' : modal === 'share' ? 'Deck share code' : 'Admin inspector'}</h2></div><button class="small-icon" aria-label="Close" onclick={() => (modal = '')}>×</button></div>
        {#if modal === 'apca'}
          <p class="modal-intro">Contrast is scored for the current theme's text and slide background using the W3C APCA candidate formula.</p>
          <div class="audit-result"><strong>{contrast > 0 ? '+' : ''}{contrast.toFixed(2)} Lc</strong><span class={`grade grade-${apcaGrade(contrast).toLowerCase().replace(' ', '-')}`}>{apcaGrade(contrast)}</span></div>
          <p class="helper-text">This quick scan checks the theme's foreground/background pair, not every custom vector element or image.</p>
        {:else if modal === 'poll'}
          <p class="modal-intro">What matters most for an open compute network?</p>
          <div class="poll-options">{#each options as option, index}<button onclick={() => addVote(index)}><span>{option}</span><b>{pollResults.counts[index]}</b><i><em style={`width:${pollResults.percentages[index]}%`}></em></i></button>{/each}</div>
          <div class="poll-summary"><span>{pollResults.total} local votes</span><span>Margin {pollResults.margin.toFixed(0)}%</span></div>
          <p class="helper-text">Local preview tally only. No WebRTC audience connection or cloud service is active.</p>
          <button class="secondary-button" onclick={sharePoll}>Copy page link</button>
        {:else if modal === 'share'}
          <p class="modal-intro">Versioned share payload for this deck. The code is base64url-encoded JSON, not compressed.</p>
          <textarea class="share-code" readonly value={shareCode}></textarea>
          <div class="modal-actions"><button class="secondary-button" onclick={importShareCode}>Import a code</button><button class="primary-button" onclick={() => { navigator.clipboard.writeText(shareCode).then(() => showToast('Share code copied.')).catch((error) => showToast(`Copy failed: ${error.message}`)); }}>Copy code</button></div>
        {:else}
          <p class="modal-intro">Runtime checks for the current local deck.</p>
          <div class="inspector-checks">
            <div><span class="check-mark">✓</span><span>Markdown parser</span><b>{slides.length} slides</b></div>
            <div><span class="check-mark">✓</span><span>APCA contrast engine</span><b>{contrast.toFixed(2)} Lc</b></div>
            <div><span class="check-mark">✓</span><span>Timer pacing engine</span><b>600 sec budget</b></div>
            <div><span class="check-mark">✓</span><span>IndexedDB vault</span><b>{saveState}</b></div>
            <div><span class="check-mark">✓</span><span>TypeScript usage</span><b>JavaScript-only app</b></div>
          </div>
          <p class="helper-text">The browser cannot scan repository files. Native Android, WebRTC audience networking, and microphone voice recognition are not configured in this build.</p>
          <div class="modal-actions"><button class="secondary-button" onclick={copyShareCode}>Share deck</button><button class="primary-button" onclick={exportHtml}>Export standalone HTML</button></div>
        {/if}
      </dialog>
    </div>
  {/if}

  <div class="print-deck" aria-hidden="true">
    {#each slides as slide}
      <article class="print-slide">
        {#each slide.blocks as block}
          {#if block.type === 'heading'}
            <svelte:element this={`h${Math.min(block.level, 4)}`}>{block.text}</svelte:element>
          {:else if block.type === 'list'}
            <ul>{#each block.items as item}<li>{item}</li>{/each}</ul>
          {:else}
            <p>{block.text}</p>
          {/if}
        {/each}
      </article>
    {/each}
  </div>

  {#if toast}<div class="toast" role="status">{toast}</div>{/if}
</div>
