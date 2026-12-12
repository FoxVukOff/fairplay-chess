(function () {
  'use strict';

  const Core = window.ChessCore;
  const Stats = window.ChessStats;
  const FairPlay = window.FairPlayLab;
  const BOT_PROFILES = [
    { level: 1, name: 'Пешка', style: 'Начинающий', tagline: 'Спокойный старт', note: 'Мягкая игра и немного случайности', description: 'Подходит, чтобы освоиться с доской и спокойно продумать план. Играет проще остальных и иногда выбирает неожиданный ход.', rating: 400, piece: 'P' },
    { level: 2, name: 'Конь', style: 'Любитель', tagline: 'Чуть больше тактики', note: 'Замечает простые тактические удары', description: 'Уже замечает очевидные взятия и короткие угрозы. Хороший следующий шаг, если хочется тренировать внимание без слишком жёсткого давления.', rating: 800, piece: 'N' },
    { level: 3, name: 'Слон', style: 'Стратег', tagline: 'Ровный соперник', note: 'Сбалансированная игра на несколько ходов', description: 'Сочетает тактику с развитием фигур и умеет просчитывать короткие варианты. Универсальный выбор для регулярных партий.', rating: 1400, piece: 'B' },
    { level: 4, name: 'Ладья', style: 'Эксперт', tagline: 'Точная защита', note: 'Глубже считает и бережёт материал', description: 'Лучше замечает опасности, считает глубже и наказывает за неточные размены. Потребует аккуратной игры и хорошего плана.', rating: 1900, piece: 'R' },
    { level: 5, name: 'Ферзь', style: 'Мастер', tagline: 'Серьёзный вызов', note: 'Глубокий поиск, минимум случайности', description: 'Самый сильный соперник: глубже анализирует варианты и почти не полагается на случайность. Проверь с ним тактику, терпение и точность.', rating: 2300, piece: 'Q' }
  ];
  const PIECE_NAMES = { p: 'пешка', n: 'конь', b: 'слон', r: 'ладья', q: 'ферзь', k: 'король' };
  const SAN_LETTERS = { n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' };

  const boardElement = document.getElementById('board');
  const botListElement = document.getElementById('botList');
  const rivalShowcaseElement = document.getElementById('rivalShowcase');
  const moveHistoryElement = document.getElementById('moveHistory');
  const toastElement = document.getElementById('toast');
  const promotionModal = document.getElementById('promotionModal');
  const promotionOptionsElement = document.getElementById('promotionOptions');
  const infoModal = document.getElementById('infoModal');
  const statsResetModal = document.getElementById('statsResetModal');
  const versionChipElement = document.getElementById('versionChip');
  const footerVersionElement = document.getElementById('footerVersion');
  const faviconSvgElement = document.getElementById('siteFaviconSvg');
  const faviconIcoElement = document.getElementById('siteFaviconIco');
  const fairplayDevPanelElement = document.getElementById('fairplayDevPanel');
  const devModeWelcomeElement = document.getElementById('devModeWelcome');
  const fairplayAuditStatusElement = document.getElementById('fairplayAuditStatus');
  const fairplayAuditStateLabel = document.getElementById('fairplayAuditStateLabel');
  const fairplayAuditSummary = document.getElementById('fairplayAuditSummary');
  const fairplayMonitorStatusElement = document.getElementById('fairplayMonitorStatus');
  const fairplayMonitorGamesElement = document.getElementById('fairplayMonitorGames');
  const fairplayMonitorMovesElement = document.getElementById('fairplayMonitorMoves');
  const fairplayMonitorTopRateElement = document.getElementById('fairplayMonitorTopRate');
  const fairplayMonitorNearRateElement = document.getElementById('fairplayMonitorNearRate');
  const fairplayMonitorSummaryElement = document.getElementById('fairplayMonitorSummary');
  const fairplayMonitorRecentElement = document.getElementById('fairplayMonitorRecent');
  const fairplayStatusTitleElement = document.getElementById('fairplayStatusTitle');
  const fairplayStatusDescriptionElement = document.getElementById('fairplayStatusDescription');
  const fairplayPlayDisclaimerElement = document.getElementById('fairplayPlayDisclaimer');
  const visibilityAuditStatusElement = document.getElementById('visibilityAuditStatus');
  const visibilityAuditFlagLabel = document.getElementById('visibilityAuditFlagLabel');
  const visibilityAuditFlagElement = document.getElementById('visibilityAuditFlag');
  const visibilityAuditCountElement = document.getElementById('visibilityAuditCount');
  const visibilityAuditSummaryElement = document.getElementById('visibilityAuditSummary');
  const visibilityGameFlagElement = document.getElementById('visibilityGameFlag');
  const visibilityGameCountElement = document.getElementById('visibilityGameCount');
  const visibilityAuditLogElement = document.getElementById('visibilityAuditLog');
  const devModeExitButton = document.getElementById('exitDevMode');
  const DEV_MODE_STORAGE_KEY = 'fairplay-chess-dev-mode';
  const DEV_MODE_SEQUENCE = 'devmode';

  let game = Core.createGame();
  let userColor = 'w';
  let botColor = 'b';
  let selectedLevel = 3;
  let timeSetting = 600;
  let clocks = { w: 600, b: 600 };
  let clockStarted = false;
  let gameOver = null;
  let thinking = false;
  let hintBusy = false;
  let selectedSquare = null;
  let selectedMoves = [];
  let orientation = 'w';
  let hintMove = null;
  let pendingPromotion = null;
  let moveRecords = [];
  let undoStack = [];
  let worker = null;
  let requestNumber = 0;
  let pendingBotRequest = 0;
  let pendingHintRequest = 0;
  let hintPosition = '';
  let toastTimer = null;
  let fallbackBotTimer = null;
  let soundEnabled = true;
  let audioContext = null;
  let animateLatestMove = false;
  let announcementIndex = 0;
  let announcementTimer = null;
  let lastOutcome = null;
  let localGameStats = [];
  let statsStorageAvailable = true;
  let gameStartedAt = null;
  let savedResultId = null;
  let savedFairplayGameId = null;
  let resetFocusTarget = null;
  let devModeActive = false;
  let devCodeBuffer = '';
  let visibilitySwitchCount = 0;
  let visibilityAuditLog = [];
  let openVisibilityEntry = null;
  let localFairplayGames = [];
  let fairplayHistoryStorageAvailable = true;
  let fairplayAnalysisQueue = [];
  let fairplayAnalysisWorker = null;
  let fairplayActiveAnalysisJob = null;
  let fairplayAnalysisJobCounter = 0;
  let fairplayAnalysisWorkerError = false;
  let activeFairplayGameId = null;

  function readPreferences() {
    try {
      const stored = JSON.parse(localStorage.getItem('fairplay-chess-preferences') || '{}');
      if (stored.level >= 1 && stored.level <= 5) selectedLevel = Number(stored.level);
      if (stored.color === 'w' || stored.color === 'b') userColor = stored.color;
      if ([0, 180, 300, 600].includes(Number(stored.time))) timeSetting = Number(stored.time);
      if (typeof stored.sound === 'boolean') soundEnabled = stored.sound;
    } catch (_) { /* preferences are optional */ }
    botColor = opposite(userColor);
    orientation = userColor;
    document.getElementById('timeControl').value = String(timeSetting);
  }

  function readDevModePreference() {
    try {
      devModeActive = window.sessionStorage.getItem(DEV_MODE_STORAGE_KEY) === '1';
    } catch (_) {
      devModeActive = false;
    }
  }

  function renderDevMode() {
    document.documentElement.classList.toggle('is-dev-mode', devModeActive);
    if (versionChipElement) {
      versionChipElement.innerHTML = `<span aria-hidden="true"></span> ${devModeActive ? 'АЛЬФА · DEV MODE' : 'АЛЬФА · В БРАУЗЕРЕ'}`;
    }
    if (footerVersionElement) {
      footerVersionElement.textContent = devModeActive ? 'FAIRPLAY CHESS · АЛЬФА DEV MODE' : 'FAIRPLAY CHESS · АЛЬФА';
    }
    if (faviconSvgElement) faviconSvgElement.href = devModeActive ? './favicon-dev.svg' : './favicon.svg';
    if (faviconIcoElement) faviconIcoElement.href = devModeActive ? './favicon-dev.ico' : './favicon.ico';
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.setAttribute('content', devModeActive ? '#fff8f2' : '#f5f6f2');
    if (fairplayDevPanelElement) fairplayDevPanelElement.hidden = !devModeActive;
    if (devModeWelcomeElement) devModeWelcomeElement.hidden = !devModeActive;
    if (visibilityGameFlagElement) visibilityGameFlagElement.hidden = !devModeActive || visibilitySwitchCount === 0;
    if (fairplayStatusTitleElement) {
      fairplayStatusTitleElement.textContent = devModeActive
        ? 'Fair Play Lab — локальная проверка.'
        : 'Локальный монитор Fair Play.';
    }
    if (fairplayStatusDescriptionElement) {
      fairplayStatusDescriptionElement.textContent = devModeActive
        ? 'Монитор сравнивает историю партий с локальным движком и ищет повторяющийся статистический шаблон. Он не может увидеть запущенный Stockfish; результат не является доказательством или санкцией.'
        : 'Завершённые партии анализируются на этом устройстве. Монитор может отметить устойчивый движковый шаблон, но не видит процесс Stockfish и не доказывает нарушение.';
    }
    if (fairplayPlayDisclaimerElement) {
      fairplayPlayDisclaimerElement.textContent = devModeActive
        ? 'Fair Play анализирует историю партий только локально; внешние программы браузеру не видны.'
        : 'Локальный монитор анализирует завершённые партии; его сигнал не является доказательством нечестной игры.';
    }
    refreshFairplayAudit();
    renderLocalFairplayMonitor();
    document.title = devModeActive ? 'FairPlay Chess · Alpha Dev Mode' : 'FairPlay Chess — играй честно';
  }

  function toggleDevMode() {
    devModeActive = !devModeActive;
    try {
      if (devModeActive) window.sessionStorage.setItem(DEV_MODE_STORAGE_KEY, '1');
      else window.sessionStorage.removeItem(DEV_MODE_STORAGE_KEY);
    } catch (_) { /* the mode still works until this page is closed */ }
    renderDevMode();
    if (devModeActive) navigateTo('fairplay');
    showToast(devModeActive ? 'Alpha Dev Mode включён. Fair Play Lab открыт.' : 'Dev Mode выключен.');
  }

  function trackDevModeSequence(event) {
    if (event.key === 'Shift' || event.code === 'ShiftLeft' || event.code === 'ShiftRight') return;
    if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) {
      devCodeBuffer = '';
      return;
    }
    const target = event.target;
    const editable = target && (target.isContentEditable || (target.closest && target.closest('input, textarea, select, [contenteditable="true"]')));
    if (editable) {
      devCodeBuffer = '';
      return;
    }
    const letter = event.code && /^Key[A-Z]$/.test(event.code)
      ? event.code.slice(-1).toLowerCase()
      : /^[a-z]$/i.test(event.key || '') ? event.key.toLowerCase() : '';
    if (!letter) {
      devCodeBuffer = '';
      return;
    }
    devCodeBuffer = (devCodeBuffer + letter).slice(-DEV_MODE_SEQUENCE.length);
    if (devCodeBuffer === DEV_MODE_SEQUENCE) {
      devCodeBuffer = '';
      toggleDevMode();
    }
  }

  function savePreferences() {
    try {
      localStorage.setItem('fairplay-chess-preferences', JSON.stringify({ level: selectedLevel, color: userColor, time: timeSetting, sound: soundEnabled }));
    } catch (_) { /* private browsing may disable storage */ }
  }

  function readLocalStats() {
    try {
      return Stats.load(window.localStorage);
    } catch (_) {
      statsStorageAvailable = false;
      return [];
    }
  }

  function parseLocalStats(serialized) {
    return Stats.parse(serialized);
  }

  function saveLocalStats() {
    try {
      Stats.save(window.localStorage, localGameStats);
      statsStorageAvailable = true;
      return true;
    } catch (_) {
      statsStorageAvailable = false;
      return false;
    }
  }

  function createStatsId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    } catch (_) { /* use a local fallback where crypto is unavailable */ }
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function recordCompletedGame(outcome) {
    if (!outcome || !outcome.over || !moveRecords.length || savedResultId || savedFairplayGameId) return false;
    const id = activeFairplayGameId || createStatsId();
    const playedAt = new Date().toISOString();
    const record = {
      id,
      playedAt,
      result: outcome.winner === null ? 'draw' : outcome.winner === userColor ? 'win' : 'loss',
      reason: outcome.reason,
      level: selectedLevel,
      plies: moveRecords.length,
      durationSeconds: gameStartedAt ? Math.min(31536000, Math.max(0, Math.floor((Date.now() - gameStartedAt) / 1000))) : 0,
      userColor
    };
    try {
      localGameStats = Stats.append(localGameStats, record);
      savedResultId = id;
      saveLocalStats();
      renderStats();
    } catch (_) {
      statsStorageAvailable = false;
    }

    const fairplayRecord = {
      id,
      playedAt,
      result: record.result,
      reason: record.reason,
      level: selectedLevel,
      userColor,
      moves: moveRecords.map(move => Object.assign({}, move))
    };
    try {
      localFairplayGames = FairPlay.appendHistory(localFairplayGames, fairplayRecord);
      savedFairplayGameId = id;
      saveFairplayHistory();
      rebuildFairplayAnalysisQueue();
    } catch (_) {
      fairplayHistoryStorageAvailable = false;
    }
    renderLocalFairplayMonitor();
    return Boolean(savedResultId || savedFairplayGameId);
  }

  function removeSavedResult() {
    let removed = false;
    if (savedResultId) {
      const previousLength = localGameStats.length;
      localGameStats = Stats.remove(localGameStats, savedResultId);
      removed = localGameStats.length !== previousLength || removed;
      savedResultId = null;
      if (removed) {
        saveLocalStats();
        renderStats();
      }
    }
    if (savedFairplayGameId) {
      const previousLength = localFairplayGames.length;
      localFairplayGames = FairPlay.removeHistoryGame(localFairplayGames, savedFairplayGameId);
      removed = localFairplayGames.length !== previousLength || removed;
      fairplayAnalysisQueue = fairplayAnalysisQueue.filter(job => job.gameId !== savedFairplayGameId);
      savedFairplayGameId = null;
      saveFairplayHistory();
      renderLocalFairplayMonitor();
    }
    return removed;
  }

  function russianPlural(count, one, few, many) {
    return Stats.russianPlural(count, one, few, many);
  }

  function opposite(color) { return color === 'w' ? 'b' : 'w'; }
  function profileFor(level) { return BOT_PROFILES.find(profile => profile.level === Number(level)) || BOT_PROFILES[2]; }
  function colorName(color) { return color === 'w' ? 'белые' : 'чёрные'; }
  function colorUpper(color) { return color === 'w' ? 'БЕЛЫЕ' : 'ЧЁРНЫЕ'; }
  const SOLID_GLYPHS = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
  function glyph(piece) { return SOLID_GLYPHS[String(piece).toUpperCase()] || ''; }
  function cloneGame(state) {
    return {
      board: state.board.slice(),
      side: state.side,
      castling: state.castling,
      ep: state.ep,
      halfmove: state.halfmove,
      fullmove: state.fullmove,
      positionCounts: Object.assign({}, state.positionCounts || {})
    };
  }
  function cloneRecords(records) { return records.map(record => Object.assign({}, record)); }

  function createWorker() {
    if (!('Worker' in window)) return null;
    try {
      const nextWorker = new Worker('./engine-worker.js');
      nextWorker.addEventListener('message', onWorkerMessage);
      nextWorker.addEventListener('error', onWorkerError);
      return nextWorker;
    } catch (_) {
      return null;
    }
  }

  function restartWorker() {
    requestNumber++;
    pendingBotRequest = 0;
    pendingHintRequest = 0;
    hintBusy = false;
    if (fallbackBotTimer) {
      clearTimeout(fallbackBotTimer);
      fallbackBotTimer = null;
    }
    if (worker) {
      worker.removeEventListener('message', onWorkerMessage);
      worker.removeEventListener('error', onWorkerError);
      worker.terminate();
    }
    worker = createWorker();
  }

  function buildBotList() {
    botListElement.innerHTML = BOT_PROFILES.map(profile => {
      const bars = Array.from({ length: 5 }, (_, index) => `<i${index < profile.level ? ' class="filled"' : ''}></i>`).join('');
      return `<button class="bot-choice${profile.level === selectedLevel ? ' is-selected' : ''}" type="button" data-level="${profile.level}" aria-pressed="${profile.level === selectedLevel}">
        <span class="bot-avatar-mini" aria-hidden="true">${glyph(profile.piece)}</span>
        <span class="bot-choice-copy"><strong>${profile.name} <small>· ${profile.style}</small></strong><small>${profile.note}</small></span>
        <span class="bot-choice-side"><span class="bot-level-number">УРОВЕНЬ ${String(profile.level).padStart(2, '0')}</span><span class="bot-rating-mini">≈ ${profile.rating}</span><span class="bot-bars" aria-hidden="true">${bars}</span></span>
      </button>`;
    }).join('');
  }

  function buildRivalShowcase() {
    if (!rivalShowcaseElement) return;
    rivalShowcaseElement.innerHTML = BOT_PROFILES.map(profile => {
      const bars = Array.from({ length: 5 }, (_, index) => `<i${index < profile.level ? ' class="filled"' : ''}></i>`).join('');
      return `<article class="rival-profile-card rival-level-${profile.level}${profile.level === selectedLevel ? ' is-selected' : ''}" data-level="${profile.level}" role="listitem">
        <div class="rival-portrait-stage" aria-hidden="true">
          <span class="rival-portrait-index">СОПЕРНИК · ${String(profile.level).padStart(2, '0')}</span>
          <span class="rival-portrait-piece">${glyph(profile.piece)}</span>
          <span class="rival-rating-badge">≈ ${profile.rating}</span>
          <span class="rival-selected-flag"${profile.level === selectedLevel ? '' : ' hidden'}>ВЫБРАН</span>
        </div>
        <div class="rival-profile-copy">
          <div class="rival-style-line"><span>${profile.style.toUpperCase()}</span><span>УРОВЕНЬ ${String(profile.level).padStart(2, '0')}</span></div>
          <h2 id="rivalName${profile.level}">${profile.name}</h2>
          <strong class="rival-tagline">${profile.tagline}</strong>
          <p>${profile.description}</p>
          <div class="rival-strength"><span>СИЛА</span><span class="bot-bars" role="img" aria-label="Сила: ${profile.level} из 5">${bars}</span><span>${profile.level} / 5</span></div>
        </div>
      </article>`;
    }).join('');
  }

  function updateProfileDetails() {
    const profile = profileFor(selectedLevel);
    document.getElementById('botName').textContent = profile.name;
    document.getElementById('botSubtitle').textContent = `БОТ · ${profile.style.toUpperCase()}`;
    document.getElementById('botRating').textContent = `≈ ${profile.rating}`;
    document.getElementById('botAvatar').textContent = glyph(profile.piece);
    document.getElementById('userAvatar').textContent = glyph('P');
    document.getElementById('userSideLabel').textContent = `${colorUpper(userColor)} · БЕЗ АККАУНТА`;
    document.querySelectorAll('.bot-choice').forEach(button => {
      const selected = Number(button.dataset.level) === selectedLevel;
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', selected ? 'true' : 'false');
    });
    document.querySelectorAll('.rival-profile-card').forEach(card => {
      const cardProfile = profileFor(Number(card.dataset.level));
      const selected = cardProfile.level === selectedLevel;
      card.classList.toggle('is-selected', selected);
      card.setAttribute('aria-label', `${cardProfile.name}, ${cardProfile.style}, уровень ${cardProfile.level} из 5${selected ? ', выбран на вкладке «Играть»' : ''}`);
      const flag = card.querySelector('.rival-selected-flag');
      if (flag) flag.hidden = !selected;
    });
    document.querySelectorAll('.color-option').forEach(button => {
      const selected = button.dataset.color === userColor;
      const pieceIcon = button.querySelector('.color-piece');
      if (pieceIcon) pieceIcon.textContent = button.dataset.color === 'w' ? '♙' : '♟';
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', selected ? 'true' : 'false');
    });
  }

  function updateSoundButton() {
    const button = document.getElementById('soundToggle');
    if (!button) return;
    button.classList.toggle('is-muted', !soundEnabled);
    button.setAttribute('aria-pressed', soundEnabled ? 'true' : 'false');
    button.setAttribute('aria-label', soundEnabled ? 'Выключить звук' : 'Включить звук');
    button.title = soundEnabled ? 'Звук включён' : 'Звук выключен';
  }

  function displaySquareOrder() {
    const order = [];
    for (let displayRank = 0; displayRank < 8; displayRank++) {
      const rank = orientation === 'w' ? 7 - displayRank : displayRank;
      for (let displayFile = 0; displayFile < 8; displayFile++) {
        const file = orientation === 'w' ? displayFile : 7 - displayFile;
        order.push({ square: rank * 8 + file, rank, file, displayRank, displayFile });
      }
    }
    return order;
  }

  function pieceDescription(piece) {
    if (!piece) return 'пусто';
    const color = Core.pieceColor(piece);
    return `${color === 'w' ? 'белая' : 'чёрная'} ${PIECE_NAMES[piece.toLowerCase()]}`;
  }

  function renderBoard() {
    const legalByTarget = new Map();
    if (selectedSquare !== null) {
      for (const move of selectedMoves) {
        const current = legalByTarget.get(move.to) || [];
        current.push(move);
        legalByTarget.set(move.to, current);
      }
    }
    const lastMove = moveRecords.length ? moveRecords[moveRecords.length - 1] : null;
    const matedKing = gameOver && gameOver.reason === 'mate' ? Core.findKing(game.board, game.side) : -1;
    const resigningColor = gameOver && gameOver.reason === 'resign' ? (gameOver.resignedBy || userColor) : null;
    const resignedKing = resigningColor ? Core.findKing(game.board, resigningColor) : -1;
    const checkedKing = Core.isInCheck(game, game.side) ? Core.findKing(game.board, game.side) : -1;
    const allowUserInput = !gameOver && !thinking && game.side === userColor;

    boardElement.innerHTML = displaySquareOrder().map(item => {
      const square = item.square;
      const piece = game.board[square];
      const isLight = ((item.file + item.rank) & 1) === 1;
      const isSelected = selectedSquare === square;
      const targets = legalByTarget.get(square) || [];
      const canCapture = targets.some(move => game.board[move.to] || move.enPassant);
      const isHint = hintMove && (hintMove.from === square || hintMove.to === square);
      const classes = ['square', isLight ? 'light' : 'dark'];
      if (piece) classes.push('has-piece');
      if (isSelected) classes.push('is-selected');
      if (lastMove && (lastMove.from === square || lastMove.to === square)) classes.push('last-move');
      if (checkedKing === square) classes.push('in-check');
      if (matedKing === square) classes.push('king-mated');
      if (resignedKing === square) classes.push('king-resigned');
      if (targets.length) classes.push('legal-target');
      if (targets.length && canCapture) classes.push('capture-target');
      if (isHint) classes.push('hint-square');
      if (lastMove && lastMove.to === square && lastMove.capture) classes.push('capture-impact');

      let content = '';
      if (item.displayFile === 0) content += `<span class="coordinate rank">${item.rank + 1}</span>`;
      if (item.displayRank === 7) content += `<span class="coordinate file">${String.fromCharCode(97 + item.file)}</span>`;
      if (targets.length) content += `<span class="move-dot${canCapture ? ' capture' : ''}"></span>`;
      if (piece) {
        const color = Core.pieceColor(piece);
        const pieceClass = color === 'w' ? 'white-piece' : 'black-piece';
        const draggable = allowUserInput && color === userColor;
        const arrivalClass = animateLatestMove && lastMove && lastMove.to === square ? ' piece-arrived' : '';
        content += `<span class="piece ${pieceClass}${arrivalClass}" draggable="${draggable ? 'true' : 'false'}" data-from="${square}" aria-hidden="true">${glyph(piece)}</span>`;
      }
      if (square === matedKing) {
        content += '<span class="king-result-marker is-mate" aria-hidden="true">#</span>';
      } else if (square === resignedKing) {
        content += '<span class="king-result-marker is-resign" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="M5 2.5v15"/><path d="M5.5 3.5c4-1 6 1.5 10 .5v7c-4 1-6-1.5-10-.5z"/></svg></span>';
      }
      const stateLabel = square === matedKing ? ', шах и мат' : square === resignedKing ? ', игрок сдался' : checkedKing === square ? ', шах' : '';
      const label = `${Core.squareName(square)}, ${pieceDescription(piece)}${isSelected ? ', выбрана' : ''}${stateLabel}`;
      return `<button class="${classes.join(' ')}" type="button" role="gridcell" data-square="${square}" aria-label="${label}" aria-pressed="${isSelected ? 'true' : 'false'}">${content}</button>`;
    }).join('');
    animateLatestMove = false;

    const boardShell = document.getElementById('boardShell');
    boardShell.classList.toggle('is-disabled', Boolean(gameOver));
    renderToolButtons();
  }

  function renderPlayerBars() {
    const profile = profileFor(selectedLevel);
    document.getElementById('botAvatar').textContent = glyph(profile.piece);
    document.getElementById('userAvatar').textContent = glyph('P');
    document.getElementById('botRating').textContent = `≈ ${profile.rating}`;
    document.getElementById('botName').textContent = profile.name;
    document.getElementById('botSubtitle').textContent = `БОТ · ${profile.style.toUpperCase()}`;
    document.getElementById('userSideLabel').textContent = `${colorUpper(userColor)} · БЕЗ АККАУНТА`;
  }

  function formatClock(seconds) {
    const safe = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(safe / 60);
    const remainder = safe % 60;
    return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
  }

  function renderClocks() {
    const botClock = document.getElementById('botClock');
    const userClock = document.getElementById('userClock');
    const botValue = timeSetting === 0 ? '∞' : formatClock(clocks[botColor]);
    const userValue = timeSetting === 0 ? '∞' : formatClock(clocks[userColor]);
    botClock.textContent = botValue;
    userClock.textContent = userValue;
    botClock.classList.toggle('is-active', timeSetting > 0 && clockStarted && !gameOver && game.side === botColor);
    userClock.classList.toggle('is-active', timeSetting > 0 && clockStarted && !gameOver && game.side === userColor);
    botClock.classList.toggle('is-low', timeSetting > 0 && clocks[botColor] <= 20 && !gameOver);
    userClock.classList.toggle('is-low', timeSetting > 0 && clocks[userColor] <= 20 && !gameOver);
    botClock.setAttribute('aria-label', timeSetting === 0 ? 'У соперника нет ограничения времени' : `Часы соперника: ${formatClock(clocks[botColor])}`);
    userClock.setAttribute('aria-label', timeSetting === 0 ? 'У тебя нет ограничения времени' : `Твои часы: ${formatClock(clocks[userColor])}`);
  }

  function getOutcome() {
    const legal = Core.getLegalMoves(game);
    if (legal.length === 0) {
      if (Core.isInCheck(game, game.side)) return { over: true, reason: 'mate', winner: opposite(game.side) };
      return { over: true, reason: 'stalemate', winner: null };
    }
    if (Core.insufficientMaterial(game)) return { over: true, reason: 'material', winner: null };
    if (game.halfmove >= 100) return { over: true, reason: 'fifty', winner: null };
    const repeats = game.positionCounts && game.positionCounts[Core.positionKey(game)] || 0;
    if (repeats >= 3) return { over: true, reason: 'repetition', winner: null };
    return { over: false, inCheck: Core.isInCheck(game, game.side), legal };
  }

  function replayCurrentGameForFairPlay() {
    return FairPlay.auditMoveLog(Core, moveRecords, game, chooseMoveSan);
  }

  function resetFairplayAudit() {
    if (!fairplayAuditStatusElement || !fairplayAuditStateLabel || !fairplayAuditSummary) return;
    fairplayAuditStatusElement.dataset.state = 'idle';
    fairplayAuditStateLabel.textContent = 'Автосверка ожидает Dev Mode';
    fairplayAuditSummary.textContent = 'В Dev Mode журнал будет сверяться сам после каждого хода.';
  }

  function runFairplayAudit() {
    if (!devModeActive || !fairplayAuditStatusElement || !fairplayAuditStateLabel || !fairplayAuditSummary) return;
    const result = replayCurrentGameForFairPlay();
    fairplayAuditStatusElement.dataset.state = result.ok ? 'ok' : 'mismatch';
    fairplayAuditStateLabel.textContent = result.ok ? 'Журнал и доска совпадают' : 'Найдено расхождение';
    fairplayAuditSummary.textContent = result.message;
  }

  function refreshFairplayAudit() {
    if (devModeActive) runFairplayAudit();
    else resetFairplayAudit();
  }

  function fairplayRecordKey(index, record) {
    if (!record) return `${index}|missing`;
    return `${index}|${record.color}|${record.from}|${record.to}|${record.promotion || ''}|${record.san || ''}`;
  }

  function fairplayAnalysisKey(gameId, index) {
    return `${gameId}|${index}`;
  }

  function fairplayStateSignature(state) {
    const repetitionHistory = Object.keys(state.positionCounts || {}).sort()
      .map(key => `${key}:${state.positionCounts[key]}`).join(';');
    return `${Core.positionKey(state)}|halfmove:${state.halfmove || 0}|${repetitionHistory}`;
  }

  function loadFairplayHistory() {
    try {
      localFairplayGames = FairPlay.loadHistory(window.localStorage);
      fairplayHistoryStorageAvailable = true;
    } catch (_) {
      localFairplayGames = [];
      fairplayHistoryStorageAvailable = false;
    }
  }

  function saveFairplayHistory() {
    try {
      localFairplayGames = FairPlay.saveHistory(window.localStorage, localFairplayGames);
      fairplayHistoryStorageAvailable = true;
      return true;
    } catch (_) {
      fairplayHistoryStorageAvailable = false;
      return false;
    }
  }

  function createFairplayAnalysisWorker() {
    if (!('Worker' in window)) return null;
    try {
      const nextWorker = new Worker('./fairplay-worker.js');
      nextWorker.addEventListener('message', onFairplayAnalysisMessage);
      nextWorker.addEventListener('error', onFairplayAnalysisError);
      return nextWorker;
    } catch (_) {
      return null;
    }
  }

  function ensureFairplayAnalysisWorker() {
    if (fairplayAnalysisWorker) return true;
    if (fairplayAnalysisWorkerError) return false;
    fairplayAnalysisWorker = createFairplayAnalysisWorker();
    if (!fairplayAnalysisWorker) {
      fairplayAnalysisWorkerError = true;
      return false;
    }
    return true;
  }

  function enqueueFairplayAnalysis(state, move, index, gameId, record, deferStart) {
    const savedGame = localFairplayGames.find(gameRecord => gameRecord.id === gameId);
    if (!state || !move || !record || !savedGame || record.color !== savedGame.userColor) return;
    const stateSignature = fairplayStateSignature(state);
    const positionFingerprint = FairPlay.positionFingerprint(stateSignature);
    const reviewIsCurrent = record.review && record.review.ok !== false &&
      record.review.analysisVersion === FairPlay.ANALYSIS_VERSION &&
      record.review.positionFingerprint === positionFingerprint;
    if (reviewIsCurrent) return;
    const key = fairplayAnalysisKey(gameId, index);
    if ((fairplayActiveAnalysisJob && fairplayAnalysisKey(fairplayActiveAnalysisJob.gameId, fairplayActiveAnalysisJob.plyIndex) === key) ||
        fairplayAnalysisQueue.some(job => fairplayAnalysisKey(job.gameId, job.plyIndex) === key)) return;

    fairplayAnalysisQueue.push({
      id: ++fairplayAnalysisJobCounter,
      gameId,
      plyIndex: index,
      recordKey: fairplayRecordKey(index, record),
      stateSignature,
      positionFingerprint,
      state: cloneGame(state),
      move: { from: move.from, to: move.to, promotion: move.promotion || null, castle: move.castle || null }
    });
    if (!deferStart) processFairplayAnalysisQueue();
  }

  function appendReplayedMove(state, move) {
    const next = Core.makeMove(state, move);
    next.positionCounts = Object.assign({}, state.positionCounts || {});
    const key = Core.positionKey(next);
    next.positionCounts[key] = (next.positionCounts[key] || 0) + 1;
    return next;
  }

  function enqueueSavedGameAnalysis(gameRecord) {
    if (!gameRecord || !Array.isArray(gameRecord.moves)) return false;
    let migratedReview = false;
    let replay = Core.createGame();
    for (let index = 0; index < gameRecord.moves.length; index++) {
      const record = gameRecord.moves[index];
      const legal = Core.getLegalMoves(replay);
      const move = record && legal.find(candidate => candidate.from === record.from && candidate.to === record.to &&
        (candidate.promotion || '') === (record.promotion || '') && (candidate.castle || '') === (record.castle || ''));
      if (!record || record.color !== replay.side || !move) break;
      if (record.color === gameRecord.userColor) {
        const fingerprint = FairPlay.positionFingerprint(fairplayStateSignature(replay));
        if (record.review && record.review.ok !== false && record.review.analysisVersion < FairPlay.ANALYSIS_VERSION) {
          const migrated = Object.assign({}, record.review, {
            analysisVersion: FairPlay.ANALYSIS_VERSION,
            positionFingerprint: fingerprint
          });
          localFairplayGames = FairPlay.updateHistoryReview(localFairplayGames, gameRecord.id, index, migrated);
          migratedReview = true;
        } else {
          enqueueFairplayAnalysis(replay, move, index, gameRecord.id, record, true);
        }
      }
      replay = appendReplayedMove(replay, move);
    }
    return migratedReview;
  }

  function rebuildFairplayAnalysisQueue() {
    fairplayAnalysisQueue = [];
    let migratedReviews = false;
    localFairplayGames.forEach(gameRecord => {
      if (enqueueSavedGameAnalysis(gameRecord)) migratedReviews = true;
    });
    if (migratedReviews) saveFairplayHistory();
    processFairplayAnalysisQueue();
    renderLocalFairplayMonitor();
  }

  function normalizeFairplayReview(analysis) {
    const review = analysis && typeof analysis === 'object' ? analysis : {};
    const lossCp = review.lossCp === null || review.lossCp === undefined ? null : Number(review.lossCp);
    const scoreSpreadCp = review.scoreSpreadCp === null || review.scoreSpreadCp === undefined ? null : Number(review.scoreSpreadCp);
    return {
      ok: review.ok !== false,
      complete: Boolean(review.complete),
      forced: Boolean(review.forced),
      legalMoveCount: Math.max(0, Math.floor(Number(review.legalMoveCount) || 0)),
      comparedMoveCount: Math.max(0, Math.floor(Number(review.comparedMoveCount) || 0)),
      rank: Number.isInteger(Number(review.rank)) && Number(review.rank) > 0 ? Number(review.rank) : null,
      lossCp: Number.isFinite(lossCp) ? lossCp : null,
      scoreSpreadCp: Number.isFinite(scoreSpreadCp) ? scoreSpreadCp : null,
      depth: Math.max(0, Math.floor(Number(review.depth) || 0)),
      analysisVersion: Number.isInteger(Number(review.analysisVersion)) ? Number(review.analysisVersion) : 0,
      positionFingerprint: typeof review.positionFingerprint === 'string' && /^[0-9a-f]{16}$/i.test(review.positionFingerprint)
        ? review.positionFingerprint.toLowerCase() : null
    };
  }

  function applyFairplayAnalysisResult(job, review) {
    if (!job) return;
    const storedReview = Object.assign({}, review, {
      analysisVersion: FairPlay.ANALYSIS_VERSION,
      positionFingerprint: job.positionFingerprint
    });
    if (job.gameId === activeFairplayGameId) {
      const currentRecord = moveRecords[job.plyIndex];
      if (currentRecord && fairplayRecordKey(job.plyIndex, currentRecord) === job.recordKey &&
          currentRecord.stateSignature === job.stateSignature) {
        currentRecord.review = storedReview;
      }
    }
    if (localFairplayGames.some(gameRecord => gameRecord.id === job.gameId)) {
      localFairplayGames = FairPlay.updateHistoryReview(localFairplayGames, job.gameId, job.plyIndex, storedReview);
      saveFairplayHistory();
    }
    renderLocalFairplayMonitor();
  }

  function processFairplayAnalysisQueue() {
    if (fairplayActiveAnalysisJob || !fairplayAnalysisQueue.length || thinking || (moveRecords.length > 0 && !gameOver)) {
      renderLocalFairplayMonitor();
      return;
    }
    if (!ensureFairplayAnalysisWorker()) {
      renderLocalFairplayMonitor();
      return;
    }
    const job = fairplayAnalysisQueue.shift();
    fairplayActiveAnalysisJob = job;
    try {
      fairplayAnalysisWorker.postMessage({
        id: job.id,
        mode: 'analyze-move',
        state: job.state,
        move: job.move,
        options: { depth: 2, maxNodes: 120_000, timeMs: 500 }
      });
    } catch (_) {
      fairplayActiveAnalysisJob = null;
      fairplayAnalysisWorkerError = true;
      applyFairplayAnalysisResult(job, normalizeFairplayReview({ ok: false }));
      if (fairplayAnalysisWorker) {
        fairplayAnalysisWorker.removeEventListener('message', onFairplayAnalysisMessage);
        fairplayAnalysisWorker.removeEventListener('error', onFairplayAnalysisError);
        fairplayAnalysisWorker.terminate();
        fairplayAnalysisWorker = null;
      }
    }
    renderLocalFairplayMonitor();
  }

  function onFairplayAnalysisMessage(event) {
    const message = event.data || {};
    const job = fairplayActiveAnalysisJob;
    if (!job || message.id !== job.id) return;
    fairplayActiveAnalysisJob = null;
    const analysis = message.analysis || { ok: false, error: message.error || 'analysis-failed' };
    applyFairplayAnalysisResult(job, normalizeFairplayReview(analysis));
    processFairplayAnalysisQueue();
  }

  function onFairplayAnalysisError() {
    const job = fairplayActiveAnalysisJob;
    fairplayActiveAnalysisJob = null;
    fairplayAnalysisWorkerError = true;
    if (fairplayAnalysisWorker) {
      fairplayAnalysisWorker.removeEventListener('message', onFairplayAnalysisMessage);
      fairplayAnalysisWorker.removeEventListener('error', onFairplayAnalysisError);
      fairplayAnalysisWorker.terminate();
      fairplayAnalysisWorker = null;
    }
    if (job) applyFairplayAnalysisResult(job, normalizeFairplayReview({ ok: false }));
    renderLocalFairplayMonitor();
  }

  function restartFairplayAnalysisWorker() {
    if (fairplayAnalysisWorker) {
      fairplayAnalysisWorker.removeEventListener('message', onFairplayAnalysisMessage);
      fairplayAnalysisWorker.removeEventListener('error', onFairplayAnalysisError);
      fairplayAnalysisWorker.terminate();
      fairplayAnalysisWorker = null;
    }
    fairplayAnalysisQueue = [];
    fairplayActiveAnalysisJob = null;
    fairplayAnalysisWorkerError = false;
  }

  function clearFairplayHistory() {
    if (!localFairplayGames.length) return;
    if (typeof window.confirm === 'function' &&
        !window.confirm('Очистить сохранённую историю локального Fair Play-анализа? Результаты партий в статистике не изменятся.')) return;
    restartFairplayAnalysisWorker();
    localFairplayGames = [];
    saveFairplayHistory();
    rebuildFairplayAnalysisQueue();
    showToast('История локального Fair Play-анализа очищена.');
  }

  function formatFairplayDate(timestamp) {
    const value = Date.parse(timestamp);
    return Number.isFinite(value) ? new Date(value).toLocaleDateString('ru-RU') : 'дата неизвестна';
  }

  function renderLocalFairplayMonitor() {
    if (!fairplayMonitorStatusElement || !fairplayMonitorGamesElement || !fairplayMonitorMovesElement ||
        !fairplayMonitorTopRateElement || !fairplayMonitorNearRateElement || !fairplayMonitorSummaryElement ||
        !fairplayMonitorRecentElement) return;

    const summary = FairPlay.summarizeLocalHistory(localFairplayGames);
    const pending = fairplayAnalysisQueue.length + (fairplayActiveAnalysisJob ? 1 : 0);
    const totalPending = summary.pendingMoves;
    fairplayMonitorGamesElement.textContent = String(summary.qualifyingGames);
    fairplayMonitorMovesElement.textContent = String(summary.sampleMoves);
    const clearButton = document.getElementById('clearFairplayHistory');
    if (clearButton) clearButton.disabled = summary.games === 0;
    fairplayMonitorTopRateElement.textContent = summary.topRate === null ? '—' : `${summary.topRate}%`;
    fairplayMonitorNearRateElement.textContent = summary.nearRate === null ? '—' : `${summary.nearRate}%`;

    let state = 'idle';
    let status = 'Недостаточно партий и решений';
    let message = `Для первичного сигнала нужны не менее ${FairPlay.LOCAL_SIGNAL_RULES.minimumGames} подходящих партий, минимум ${FairPlay.LOCAL_SIGNAL_RULES.minimumMovesPerGame} уникальных решений в каждой и ${FairPlay.LOCAL_SIGNAL_RULES.minimumComparableMoves} уникальных позиций в общей выборке.`;
    if (fairplayAnalysisWorkerError && pending) {
      state = 'error';
      status = 'Локальный анализ недоступен';
      message = `Не удалось запустить встроенный движок. ${totalPending} ходов пока не рассчитано; обнови страницу или проверь поддержку Web Worker.`;
    } else if (pending) {
      state = 'working';
      status = `Анализируется история · осталось ${pending}`;
      message = `Встроенный движок сравнивает легальные варианты в фоне; анализ не блокирует партию. Сейчас найдено ${summary.comparableMoves} уникальных содержательных позиций, из них ${summary.sampleMoves} вошли в выборку подходящих партий; ожидают анализа ${totalPending}.`;
    } else if (summary.patternSignal) {
      state = 'flagged';
      status = 'Устойчивый шаблон — нужна дополнительная проверка';
      message = `В ${summary.qualifyingGames} подходящих партиях собрано ${summary.sampleMoves} уникальных содержательных решений. В среднем по партиям ${summary.topRate}% решений были в пределах ${FairPlay.GAP_BANDS.top} cp от локального лидера, ${summary.nearRate}% — в пределах ${FairPlay.GAP_BANDS.near} cp; средний разрыв — ${summary.averageGapCp} cp. Это только статистический сигнал, не вывод об использовании Stockfish или доказательство нарушения.`;
    } else if (summary.enoughSample) {
      state = 'clear';
      status = 'Устойчивый шаблон не отмечен';
      message = `В выборке из ${summary.qualifyingGames} подходящих партий и ${summary.sampleMoves} уникальных сравнений заданный шаблон не отмечен. Это не подтверждает честность и не исключает внешнюю помощь.`;
    } else if (summary.games) {
      status = 'Пока недостаточно пригодных данных';
      message = `Сохранено ${summary.games} партий; движок сравнил ${summary.comparableMoves} уникальных содержательных позиций, ${summary.qualifyingGames} партий набрали минимум ${FairPlay.LOCAL_SIGNAL_RULES.minimumMovesPerGame} таких решений. Для сигнала нужны минимум ${FairPlay.LOCAL_SIGNAL_RULES.minimumGames} подходящих партий и ${FairPlay.LOCAL_SIGNAL_RULES.minimumComparableMoves} уникальных сравнений. Записи без сохранённого списка ходов анализировать нельзя.`;
    }
    if (summary.duplicateMoves) {
      message += ` ${summary.duplicateMoves} повторяющихся игровых контекста исключено из выборки; один и тот же контекст не считается независимым повтором.`;
    }
    if (summary.failedMoves) {
      message += ` ${summary.failedMoves} ходов не удалось полностью посчитать; они исключены из сравнения.`;
    }
    if (!fairplayHistoryStorageAvailable) {
      message += ' Не удалось сохранить историю в localStorage: после закрытия вкладки локальные данные могут пропасть.';
    } else {
      message += ' Ходы и результаты анализа хранятся только в localStorage этого браузера; на сервер ничего не отправляется.';
    }
    fairplayMonitorStatusElement.dataset.state = state;
    fairplayMonitorStatusElement.textContent = status;
    fairplayMonitorSummaryElement.textContent = message;

    fairplayMonitorRecentElement.textContent = '';
    const recentGames = localFairplayGames.slice(-5).reverse();
    if (!recentGames.length) {
      const empty = document.createElement('li');
      empty.className = 'fairplay-review-empty';
      empty.textContent = 'Заверши новую партию, чтобы добавить её ходы в локальную выборку.';
      fairplayMonitorRecentElement.appendChild(empty);
      return;
    }
    const resultLabels = { win: 'победа', draw: 'ничья', loss: 'поражение' };
    recentGames.forEach(gameRecord => {
      const gameSummary = FairPlay.summarizeLocalHistory([gameRecord]);
      const playerMoveCount = gameRecord.moves.filter(move => move.color === gameRecord.userColor).length;
      const analyzedMoveCount = gameRecord.moves.filter(move => move.color === gameRecord.userColor && move.review &&
        move.review.ok && move.review.analysisVersion === FairPlay.ANALYSIS_VERSION && move.review.positionFingerprint).length;
      const row = document.createElement('li');
      row.className = 'fairplay-review-row';
      const main = document.createElement('div');
      main.className = 'fairplay-review-main';
      const title = document.createElement('strong');
      title.className = 'fairplay-review-move';
      title.textContent = `${formatFairplayDate(gameRecord.playedAt)} · ${resultLabels[gameRecord.result] || 'партия'} · бот ${gameRecord.level}`;
      const badge = document.createElement('span');
      const hasComparable = gameSummary.comparableMoves > 0;
      badge.className = `fairplay-review-badge ${hasComparable ? 'is-neutral' : 'is-muted'}`;
      badge.textContent = hasComparable && gameSummary.topRate !== null ? `Топ-варианты ${gameSummary.topRate}%` : `${analyzedMoveCount}/${playerMoveCount} ходов рассчитано`;
      main.append(title, badge);
      const detail = document.createElement('span');
      detail.className = 'fairplay-review-detail';
      detail.textContent = `${gameSummary.comparableMoves} содержательных сравнений${gameSummary.averageGapCp === null ? '' : ` · среднее расхождение ${gameSummary.averageGapCp} cp`}. Эти показатели сами по себе не устанавливают причину ходов.`;
      row.append(main, detail);
      fairplayMonitorRecentElement.appendChild(row);
    });
  }

  function formatVisibilityTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function formatVisibilityDuration(milliseconds) {
    const seconds = Math.max(0, Math.round(milliseconds / 1000));
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    if (!minutes) return `${seconds} сек.`;
    return remainder ? `${minutes} мин. ${remainder} сек.` : `${minutes} мин.`;
  }

  function renderVisibilityAudit() {
    if (!visibilityAuditStatusElement || !visibilityAuditFlagLabel || !visibilityAuditFlagElement ||
        !visibilityAuditCountElement || !visibilityAuditSummaryElement || !visibilityAuditLogElement) return;

    visibilityAuditCountElement.textContent = String(visibilitySwitchCount);
    if (visibilityGameCountElement) visibilityGameCountElement.textContent = String(visibilitySwitchCount);
    if (visibilityGameFlagElement) visibilityGameFlagElement.hidden = !devModeActive || visibilitySwitchCount === 0;
    visibilityAuditStatusElement.dataset.state = visibilitySwitchCount ? 'flagged' : 'clear';
    visibilityAuditFlagElement.hidden = visibilitySwitchCount === 0;
    visibilityAuditFlagLabel.textContent = visibilitySwitchCount
      ? `Зафиксировано ${visibilitySwitchCount} ${russianPlural(visibilitySwitchCount, 'событие потери видимости/фокуса', 'события потери видимости/фокуса', 'событий потери видимости/фокуса')}`
      : 'Потерь видимости или фокуса не отмечено';
    visibilityAuditSummaryElement.textContent = visibilitySwitchCount
      ? `Счётчик за всю партию; в журнале последние ${visibilityAuditLog.length} ${russianPlural(visibilityAuditLog.length, 'событие', 'события', 'событий')}. Это нейтральные браузерные сигналы, они не влияют на игру.`
      : 'Сигналы visibility/focus записываются только в активной партии и при включённом Dev Mode; игра не ставится на паузу.';

    visibilityAuditLogElement.textContent = '';
    if (!visibilityAuditLog.length) {
      const empty = document.createElement('li');
      empty.className = 'visibility-audit-empty';
      empty.textContent = 'Пока журнал пуст.';
      visibilityAuditLogElement.appendChild(empty);
      return;
    }

    visibilityAuditLog.slice().reverse().forEach(entry => {
      const row = document.createElement('li');
      row.className = 'visibility-audit-entry';
      const label = document.createElement('strong');
      const sourceLabel = entry.source === 'window' ? 'окно' : 'страница';
      label.textContent = `#${entry.number} · ${formatVisibilityTime(entry.hiddenAt)} · ${sourceLabel}`;
      const detail = document.createElement('span');
      const sourceDescription = entry.source === 'window' ? 'Окно потеряло фокус' : 'Страница стала скрытой';
      detail.textContent = entry.durationMs === null
        ? `${sourceDescription}; возврат ещё не отмечен.`
        : `${entry.source === 'window' ? 'Фокус окна отсутствовал' : 'Страница была скрыта'} ${formatVisibilityDuration(entry.durationMs)}.`;
      row.append(label, detail);
      visibilityAuditLogElement.appendChild(row);
    });
  }

  function resetVisibilityAudit() {
    visibilitySwitchCount = 0;
    visibilityAuditLog = [];
    openVisibilityEntry = null;
    renderVisibilityAudit();
  }

  function beginVisibilityEntry(source) {
    if (!devModeActive || !moveRecords.length || gameOver || openVisibilityEntry) return;
    const entry = { number: ++visibilitySwitchCount, hiddenAt: Date.now(), durationMs: null, source };
    visibilityAuditLog.push(entry);
    if (visibilityAuditLog.length > 50) visibilityAuditLog.shift();
    openVisibilityEntry = entry;
    renderVisibilityAudit();
  }

  function finishVisibilityEntry() {
    if (!openVisibilityEntry) return;
    openVisibilityEntry.durationMs = Math.max(0, Date.now() - openVisibilityEntry.hiddenAt);
    openVisibilityEntry = null;
    renderVisibilityAudit();
  }

  function recordPageVisibility() {
    const isHidden = document.visibilityState === 'hidden' || document.hidden === true;
    if (isHidden) beginVisibilityEntry('page');
    else finishVisibilityEntry();
  }

  function recordWindowBlur() {
    const pageIsHidden = document.visibilityState === 'hidden' || document.hidden === true;
    beginVisibilityEntry(pageIsHidden ? 'page' : 'window');
  }

  function recordWindowFocus() {
    const pageIsHidden = document.visibilityState === 'hidden' || document.hidden === true;
    if (!pageIsHidden) finishVisibilityEntry();
  }

  function describeOutcome(outcome) {
    if (!outcome) return { title: 'Партия окончена', text: 'Можно сыграть ещё одну.', mark: '♔' };
    if (outcome.reason === 'mate') {
      const playerWon = outcome.winner === userColor;
      return playerWon
        ? { title: 'Мат! Ты победил', text: `${profileFor(selectedLevel).name} не нашёл защиты. Отличная партия!`, mark: '♔' }
        : { title: 'Мат. Победа бота', text: 'Хорошая партия — попробуй ещё раз или выбери другой уровень.', mark: '♚' };
    }
    if (outcome.reason === 'stalemate') return { title: 'Пат — ничья', text: 'У соперника нет легальных ходов, но шаха нет.', mark: '½' };
    if (outcome.reason === 'material') return { title: 'Ничья', text: 'Недостаточно фигур, чтобы поставить мат.', mark: '½' };
    if (outcome.reason === 'fifty') return { title: 'Ничья', text: 'Правило 50 ходов: пешки не двигались и взятий не было.', mark: '½' };
    if (outcome.reason === 'repetition') return { title: 'Ничья', text: 'Одна и та же позиция повторилась три раза.', mark: '½' };
    if (outcome.reason === 'timeout') return outcome.winner === userColor
      ? { title: 'Время! Победа за тобой', text: 'У соперника закончилось время.', mark: '♔' }
      : { title: 'Время вышло', text: 'Часы остановились. Попробуй сыграть ещё раз.', mark: '◷' };
    if (outcome.reason === 'resign') return outcome.winner === userColor
      ? { title: 'Соперник сдался', text: 'Партия завершена в твою пользу.', mark: '♔' }
      : { title: 'Партия завершена', text: 'Ты сдался. Можно сразу начать новую партию.', mark: '♟' };
    return { title: 'Партия окончена', text: 'Можно сыграть ещё одну.', mark: '♔' };
  }

  function renderStatus(outcome) {
    const indicator = document.getElementById('turnIndicator');
    const label = document.getElementById('turnLabel');
    indicator.classList.remove('is-thinking', 'is-check');
    if (gameOver) {
      label.textContent = gameOver.winner === null ? 'НИЧЬЯ' : 'ПАРТИЯ ОКОНЧЕНА';
      return;
    }
    const checked = outcome ? outcome.inCheck : Core.isInCheck(game, game.side);
    if (thinking) {
      label.textContent = 'БОТ ДУМАЕТ';
      indicator.classList.add('is-thinking');
    } else if (checked) {
      label.textContent = game.side === userColor ? 'ШАХ · ТВОЙ ХОД' : 'ШАХ СОПЕРНИКУ';
      indicator.classList.add('is-check');
    } else if (game.side === userColor) {
      label.textContent = 'ТВОЙ ХОД';
    } else {
      label.textContent = 'ХОД СОПЕРНИКА';
      indicator.classList.add('is-thinking');
    }
  }

  function renderHistory() {
    const count = moveRecords.length;
    document.getElementById('moveCount').textContent = String(count);
    if (!count) {
      moveHistoryElement.innerHTML = '<div class="empty-history" id="emptyHistory"><span class="empty-history-icon">♘</span><span>Первые ходы появятся здесь</span></div>';
      return;
    }
    const rows = [];
    for (let index = 0; index < count; index += 2) {
      const whiteRecord = moveRecords[index] && moveRecords[index].color === 'w' ? moveRecords[index] : null;
      const blackRecord = moveRecords[index + 1] && moveRecords[index + 1].color === 'b' ? moveRecords[index + 1] : null;
      const latestIndex = count - 1;
      const rowIsCurrent = Math.floor(latestIndex / 2) === Math.floor(index / 2);
      rows.push(`<div class="history-row${rowIsCurrent ? ' is-current' : ''}">
        <span class="history-number">${String(Math.floor(index / 2) + 1).padStart(2, '0')}.</span>
        <span class="history-san${index === latestIndex ? ' last-san' : ''}">${whiteRecord ? whiteRecord.san : '—'}</span>
        <span class="history-san${index + 1 === latestIndex ? ' last-san' : ''}">${blackRecord ? blackRecord.san : ''}</span>
      </div>`);
    }
    moveHistoryElement.innerHTML = rows.join('');
    moveHistoryElement.scrollTop = moveHistoryElement.scrollHeight;
  }

  function formatStatDate(value) {
    const date = new Date(value);
    try {
      return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(date);
    } catch (_) {
      return date.toLocaleString();
    }
  }

  function formatStatDuration(seconds) {
    const safe = Math.max(0, Math.floor(Number(seconds) || 0));
    if (safe < 60) return `${safe} с`;
    const minutes = Math.floor(safe / 60);
    const remainder = safe % 60;
    if (minutes < 60) return `${minutes}:${String(remainder).padStart(2, '0')}`;
    const hours = Math.floor(minutes / 60);
    return `${hours}:${String(minutes % 60).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
  }

  function formatStatMoves(plies) {
    const moves = Math.ceil(Math.max(0, Number(plies) || 0) / 2);
    return `${moves} ${russianPlural(moves, 'ход', 'хода', 'ходов')}`;
  }

  function statReasonLabel(reason) {
    const labels = {
      mate: 'Мат',
      stalemate: 'Пат',
      material: 'Недостаточно фигур',
      fifty: 'Правило 50 ходов',
      repetition: 'Повтор позиции',
      timeout: 'Время',
      resign: 'Сдача'
    };
    return labels[reason] || 'Партия завершена';
  }

  function renderLevelStats(summary) {
    const container = document.getElementById('levelStats');
    if (!container) return;
    container.innerHTML = BOT_PROFILES.map(profile => {
      const result = summary.levels[profile.level];
      const rate = result.total ? Math.round((result.wins / result.total) * 100) : 0;
      const gamesLabel = russianPlural(result.total, 'партия', 'партии', 'партий');
      const winsLabel = russianPlural(result.wins, 'победа', 'победы', 'побед');
      const drawsLabel = russianPlural(result.draws, 'ничья', 'ничьи', 'ничьих');
      const lossesLabel = russianPlural(result.losses, 'поражение', 'поражения', 'поражений');
      const description = `${profile.name}, уровень ${profile.level}: ${result.total} ${gamesLabel}; ${result.wins} ${winsLabel}, ${result.draws} ${drawsLabel}, ${result.losses} ${lossesLabel}.`;
      return `<article class="level-stat-row">
        <div class="level-stat-heading">
          <span class="bot-avatar-mini" aria-hidden="true">${glyph(profile.piece)}</span>
          <span class="level-stat-name"><strong>${profile.name}</strong><small>${profile.style}</small></span>
          <span class="level-stat-total">${result.total} ${gamesLabel}</span>
        </div>
        <div class="level-stat-progress" role="progressbar" aria-label="${description}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${rate}"><span style="width:${rate}%"></span></div>
        <div class="level-stat-detail"><span>${result.wins} ${winsLabel}</span><span>${result.draws} ${drawsLabel} · ${result.losses} ${lossesLabel}</span></div>
      </article>`;
    }).join('');
  }

  function renderRecentStats() {
    const container = document.getElementById('recentGames');
    if (!container) return;
    const recent = localGameStats.slice(-8).reverse();
    if (!recent.length) {
      container.innerHTML = `<div class="stats-empty-state">
        <span class="empty-history-icon" aria-hidden="true">♘</span>
        <strong>Здесь появятся завершённые партии</strong>
        <p>Сыграй с ботом и закончи партию — результат останется в этом браузере.</p>
        <button class="secondary-button" type="button" data-nav="play">Начать первую партию <span aria-hidden="true">↗</span></button>
      </div>`;
      return;
    }

    const resultLabels = { win: 'Победа', draw: 'Ничья', loss: 'Поражение' };
    const resultMarks = { win: '✓', draw: '½', loss: '×' };
    container.innerHTML = recent.map(record => {
      const profile = profileFor(record.level);
      return `<article class="recent-game-item" role="listitem">
        <span class="recent-result-icon is-${record.result}" aria-hidden="true">${resultMarks[record.result]}</span>
        <div class="recent-game-copy">
          <div class="recent-game-title-row"><strong>${resultLabels[record.result]}</strong><span>${statReasonLabel(record.reason)}</span></div>
          <p>${record.userColor === 'w' ? 'Белыми' : 'Чёрными'} · ${profile.name} · ${profile.style} · ${formatStatMoves(record.plies)} · ${formatStatDuration(record.durationSeconds)}</p>
        </div>
        <time class="recent-game-date" datetime="${record.playedAt}">${formatStatDate(record.playedAt)}</time>
      </article>`;
    }).join('');
  }

  function renderStats() {
    if (!Stats) return;
    const summary = Stats.summarize(localGameStats);
    document.getElementById('statGames').textContent = String(summary.total);
    document.getElementById('statWins').textContent = String(summary.wins);
    document.getElementById('statWinRate').textContent = `${summary.winRate}%`;
    document.getElementById('statDraws').textContent = String(summary.draws);
    document.getElementById('statLosses').textContent = String(summary.losses);
    document.getElementById('statStreak').textContent = String(summary.currentWinStreak);
    document.getElementById('statStreakLabel').textContent = russianPlural(summary.currentWinStreak, 'победа подряд', 'победы подряд', 'побед подряд');

    const note = document.getElementById('statsStorageNote');
    note.classList.toggle('is-warning', !statsStorageAvailable);
    note.querySelector('span').textContent = statsStorageAvailable
      ? `Результаты хранятся только в localStorage этого браузера. Сохраняются последние ${Stats.MAX_GAMES} завершённых партий.`
      : 'localStorage недоступен: результаты останутся только до закрытия вкладки. Никуда на сервер они не отправляются.';

    renderLevelStats(summary);
    renderRecentStats();
    document.getElementById('clearStats').disabled = summary.total === 0;
  }

  function renderResult() {
    const overlay = document.getElementById('resultOverlay');
    if (!gameOver) {
      overlay.classList.add('is-hidden');
      return;
    }
    const description = describeOutcome(gameOver);
    document.getElementById('resultMark').textContent = description.mark;
    document.getElementById('resultTitle').textContent = description.title;
    document.getElementById('resultText').textContent = description.text;
    document.getElementById('resultEyebrow').textContent = gameOver.reason === 'mate' ? 'МАТ' : gameOver.winner === null ? 'НИЧЬЯ' : 'ПАРТИЯ ОКОНЧЕНА';
    overlay.classList.remove('is-hidden');
  }

  function renderToolButtons() {
    const undoButton = document.querySelector('[data-action="undo"]');
    const flipButton = document.querySelector('[data-action="flip"]');
    const hintButton = document.querySelector('[data-action="hint"]');
    const resignButton = document.querySelector('[data-action="resign"]');
    undoButton.disabled = undoStack.length === 0;
    flipButton.disabled = false;
    hintButton.disabled = Boolean(gameOver) || thinking || game.side !== userColor || hintBusy;
    resignButton.disabled = Boolean(gameOver) || moveRecords.length === 0;
  }

  function renderAll(outcome) {
    if (outcome === undefined) outcome = gameOver ? null : getOutcome();
    lastOutcome = outcome;
    renderPlayerBars();
    renderBoard();
    renderClocks();
    renderStatus(outcome);
    renderHistory();
    renderResult();
    if (gameOver) document.getElementById('boardShell').classList.add('is-disabled');
  }

  function chooseMoveSan(state, move, legalBefore, nextState) {
    const piece = state.board[move.from];
    const type = piece.toLowerCase();
    const capture = Boolean(state.board[move.to] || move.enPassant);
    let san;
    if (move.castle) {
      san = move.castle === 'K' ? 'O-O' : 'O-O-O';
    } else {
      san = '';
      if (type !== 'p') {
        san += SAN_LETTERS[type] || '';
        const alternatives = legalBefore.filter(candidate => candidate.from !== move.from && candidate.to === move.to &&
          state.board[candidate.from] && state.board[candidate.from].toLowerCase() === type);
        if (alternatives.length) {
          const sameFile = alternatives.some(candidate => (candidate.from & 7) === (move.from & 7));
          const sameRank = alternatives.some(candidate => (candidate.from >> 3) === (move.from >> 3));
          if (!sameFile) san += String.fromCharCode(97 + (move.from & 7));
          else if (!sameRank) san += String((move.from >> 3) + 1);
          else san += Core.squareName(move.from);
        }
      } else if (capture) {
        san += String.fromCharCode(97 + (move.from & 7));
      }
      if (capture) san += 'x';
      san += Core.squareName(move.to);
      if (move.promotion) san += '=' + move.promotion.toUpperCase();
    }
    if (Core.isInCheck(nextState, nextState.side)) {
      san += Core.getLegalMoves(nextState).length === 0 ? '#' : '+';
    }
    return san;
  }

  function recordPosition(state) {
    const counts = Object.assign({}, state.positionCounts || {});
    const key = Core.positionKey(state);
    counts[key] = (counts[key] || 0) + 1;
    state.positionCounts = counts;
  }

  function applyMove(move, actor) {
    if (!move || gameOver) return false;
    const legalBefore = Core.getLegalMoves(game);
    const valid = legalBefore.some(candidate => candidate.from === move.from && candidate.to === move.to &&
      (candidate.promotion || '') === (move.promotion || '') && (candidate.castle || '') === (move.castle || ''));
    if (!valid) return false;

    const before = cloneGame(game);
    const captured = Boolean(game.board[move.to] || move.enPassant);
    const next = Core.makeMove(game, move);
    next.positionCounts = Object.assign({}, game.positionCounts || {});
    const san = chooseMoveSan(game, move, legalBefore, next);
    undoStack.push({ game: before, records: cloneRecords(moveRecords), clocks: Object.assign({}, clocks), clockStarted, gameStartedAt });
    const moveRecord = {
      san, color: game.side, from: move.from, to: move.to, capture: captured,
      promotion: move.promotion || null, castle: move.castle || null,
      stateSignature: game.side === userColor ? fairplayStateSignature(before) : null, review: null
    };
    moveRecords.push(moveRecord);
    recordPosition(next);
    game = next;
    refreshFairplayAudit();
    selectedSquare = null;
    selectedMoves = [];
    hintMove = null;
    pendingPromotion = null;
    hintBusy = false;
    animateLatestMove = true;
    if (actor === 'bot') thinking = false;
    if (!gameStartedAt) gameStartedAt = Date.now();
    if (timeSetting > 0) clockStarted = true;

    const outcome = getOutcome();
    if (outcome.over) {
      gameOver = outcome;
      thinking = false;
      pendingBotRequest = 0;
      pendingHintRequest = 0;
      recordCompletedGame(outcome);
    }
    if (outcome.over && outcome.reason === 'mate') playSound('mate');
    else if (outcome.over) playSound('draw');
    else if (outcome.inCheck) playSound('check');
    else if (move.promotion) playSound('promote');
    else if (move.castle) playSound('castle');
    else if (captured) playSound('capture');
    else playSound(actor === 'bot' ? 'botMove' : 'move');
    renderAll(outcome.over ? null : outcome);
    if (!gameOver && game.side === botColor) requestBotTurn();
    return true;
  }

  function openPromotion(move) {
    pendingPromotion = { from: move.from, to: move.to };
    const color = game.side;
    const options = [
      { type: 'Q', title: 'Ферзь' },
      { type: 'R', title: 'Ладья' },
      { type: 'B', title: 'Слон' },
      { type: 'N', title: 'Конь' }
    ];
    promotionOptionsElement.innerHTML = options.map(option => `<button class="promotion-choice" type="button" data-promotion="${option.type}"><span class="promo-piece ${color === 'w' ? 'white-piece' : 'black-piece'}">${glyph(option.type)}</span><small>${option.title}</small></button>`).join('');
    promotionModal.classList.remove('is-hidden');
    const firstButton = promotionOptionsElement.querySelector('button');
    if (firstButton) firstButton.focus();
  }

  function closePromotion() {
    promotionModal.classList.add('is-hidden');
    pendingPromotion = null;
    selectedSquare = null;
    selectedMoves = [];
    renderBoard();
  }

  function handleSquareClick(square) {
    if (gameOver || thinking || game.side !== userColor) return;
    const targets = selectedSquare === null ? [] : selectedMoves.filter(move => move.to === square);
    if (targets.length) {
      const move = targets[0];
      if (move.promotion) openPromotion(move);
      else applyMove(move, 'player');
      return;
    }
    const piece = game.board[square];
    if (piece && Core.pieceColor(piece) === userColor) {
      selectedSquare = square;
      selectedMoves = Core.getLegalMoves(game).filter(move => move.from === square);
      hintMove = null;
      playSound('select');
    } else {
      selectedSquare = null;
      selectedMoves = [];
    }
    renderBoard();
  }

  function onBoardClick(event) {
    const squareElement = event.target.closest('.square');
    if (!squareElement || !boardElement.contains(squareElement)) return;
    handleSquareClick(Number(squareElement.dataset.square));
  }

  function onDragStart(event) {
    const pieceElement = event.target.closest('.piece');
    if (!pieceElement || pieceElement.getAttribute('draggable') !== 'true' || gameOver || thinking || game.side !== userColor) {
      event.preventDefault();
      return;
    }
    const from = Number(pieceElement.dataset.from);
    if (Core.pieceColor(game.board[from]) !== userColor) { event.preventDefault(); return; }
    selectedSquare = from;
    selectedMoves = Core.getLegalMoves(game).filter(move => move.from === from);
    hintMove = null;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(from));
    }
  }

  function onDragOver(event) {
    if (event.target.closest('.square')) event.preventDefault();
  }

  function onDrop(event) {
    const targetElement = event.target.closest('.square');
    if (!targetElement) return;
    event.preventDefault();
    const from = event.dataTransfer ? Number(event.dataTransfer.getData('text/plain')) : selectedSquare;
    const to = Number(targetElement.dataset.square);
    const move = selectedMoves.find(candidate => candidate.from === from && candidate.to === to);
    if (move) {
      if (move.promotion) openPromotion(move);
      else applyMove(move, 'player');
    } else if (from >= 0 && from < 64 && game.board[from] && Core.pieceColor(game.board[from]) === userColor) {
      selectedSquare = from;
      selectedMoves = Core.getLegalMoves(game).filter(candidate => candidate.from === from);
      renderBoard();
    }
  }

  function onWorkerMessage(event) {
    const message = event.data || {};
    if (message.mode === 'hint' && message.id === pendingHintRequest) {
      pendingHintRequest = 0;
      hintBusy = false;
      if (message.id !== requestNumber || gameOver || game.side !== userColor || Core.positionKey(game) !== hintPosition) {
        renderToolButtons();
        return;
      }
      if (message.move) {
        hintMove = message.move;
        const from = Core.squareName(message.move.from);
        const to = Core.squareName(message.move.to);
        showToast(`Подсказка: попробуй ${from} → ${to}${message.move.promotion ? ` = ${message.move.promotion}` : ''}`);
        renderBoard();
      } else {
        showToast('Сейчас нет доступного хода.');
      }
      renderToolButtons();
      return;
    }
    if (message.id !== pendingBotRequest) return;
    pendingBotRequest = 0;
    if (gameOver || !thinking || game.side !== botColor) return;
    if (message.error) {
      thinking = false;
      renderAll();
      showToast('Бот не ответил. Попробуй начать новую партию.');
      return;
    }
    if (!message.move) {
      thinking = false;
      const outcome = getOutcome();
      if (outcome.over) {
        gameOver = outcome;
        recordCompletedGame(outcome);
      }
      renderAll(outcome.over ? null : outcome);
      return;
    }
    if (!applyMove(message.move, 'bot')) {
      thinking = false;
      renderAll();
      showToast('Ход локального бота не прошёл проверку на легальность. Начни новую партию.');
    }
  }

  function onWorkerError() {
    const botWasThinking = thinking && !gameOver && game.side === botColor;
    thinking = false;
    hintBusy = false;
    pendingBotRequest = 0;
    pendingHintRequest = 0;
    worker = null;
    showToast('Не удалось запустить шахматный движок. Обнови страницу и попробуй ещё раз.');
    if (botWasThinking) renderAll();
    else renderToolButtons();
  }

  function requestBotTurn() {
    if (gameOver || game.side !== botColor || thinking) return;
    thinking = true;
    selectedSquare = null;
    selectedMoves = [];
    hintMove = null;
    if (!gameStartedAt) gameStartedAt = Date.now();
    if (timeSetting > 0) clockStarted = true;
    const id = ++requestNumber;
    pendingBotRequest = id;
    renderAll();
    const message = { id, mode: 'move', level: selectedLevel, state: cloneGame(game) };
    if (worker) {
      worker.postMessage(message);
    } else {
      fallbackBotTimer = setTimeout(() => {
        fallbackBotTimer = null;
        if (id !== pendingBotRequest || gameOver || !thinking || game.side !== botColor) return;
        try {
          const move = Core.chooseMove(cloneGame(game), selectedLevel);
          onWorkerMessage({ data: { id, mode: 'move', move } });
        } catch (_) {
          thinking = false;
          renderAll();
          showToast('Не удалось запустить шахматный движок.');
        }
      }, 70);
    }
  }

  function requestHint() {
    if (gameOver || thinking || game.side !== userColor || hintBusy) return;
    if (!worker) {
      const legal = Core.getLegalMoves(game);
      const simple = legal[Math.floor(Math.random() * legal.length)];
      if (simple) {
        hintMove = simple;
        showToast(`Подсказка: попробуй ${Core.squareName(simple.from)} → ${Core.squareName(simple.to)}`);
        renderBoard();
      }
      return;
    }
    hintBusy = true;
    const id = ++requestNumber;
    pendingHintRequest = id;
    hintPosition = Core.positionKey(game);
    renderToolButtons();
    worker.postMessage({ id, mode: 'hint', level: Math.max(2, selectedLevel), state: cloneGame(game) });
  }

  function newGame(announce) {
    restartWorker();
    if (activeFairplayGameId && !localFairplayGames.some(record => record.id === activeFairplayGameId)) {
      fairplayAnalysisQueue = fairplayAnalysisQueue.filter(job => job.gameId !== activeFairplayGameId);
    }
    game = Core.createGame();
    botColor = opposite(userColor);
    orientation = userColor;
    activeFairplayGameId = createStatsId();
    clocks = { w: timeSetting, b: timeSetting };
    clockStarted = false;
    gameOver = null;
    thinking = false;
    hintBusy = false;
    selectedSquare = null;
    selectedMoves = [];
    hintMove = null;
    pendingPromotion = null;
    animateLatestMove = false;
    moveRecords = [];
    undoStack = [];
    lastOutcome = null;
    gameStartedAt = null;
    savedResultId = null;
    savedFairplayGameId = null;
    refreshFairplayAudit();
    resetVisibilityAudit();
    promotionModal.classList.add('is-hidden');
    buildBotList();
    updateProfileDetails();
    savePreferences();
    renderAll();
    if (announce) showToast(`Новая партия против бота «${profileFor(selectedLevel).name}».`);
    if (game.side === botColor) requestBotTurn();
  }

  function restoreOneMove() {
    const snapshot = undoStack.pop();
    if (!snapshot) return false;
    game = snapshot.game;
    moveRecords = snapshot.records;
    refreshFairplayAudit();
    clocks = Object.assign({}, snapshot.clocks || clocks);
    clockStarted = Boolean(snapshot.clockStarted);
    gameStartedAt = snapshot.gameStartedAt || null;
    return true;
  }

  function undoTurn() {
    if (!undoStack.length) return;
    restartWorker();
    thinking = false;
    hintBusy = false;
    if (gameOver) removeSavedResult();
    if (gameOver && gameOver.reason === 'resign') {
      gameOver = null;
      rebuildFairplayAnalysisQueue();
      renderAll();
      showToast('Сдача отменена.');
      if (game.side === botColor) requestBotTurn();
      return;
    }
    gameOver = null;
    pendingPromotion = null;
    promotionModal.classList.add('is-hidden');
    hintMove = null;
    animateLatestMove = false;
    const last = moveRecords[moveRecords.length - 1];
    if (last && last.color === botColor) {
      restoreOneMove();
      const previous = moveRecords[moveRecords.length - 1];
      if (previous && previous.color === userColor) restoreOneMove();
    } else {
      restoreOneMove();
    }
    selectedSquare = null;
    selectedMoves = [];
    rebuildFairplayAnalysisQueue();
    renderAll();
    showToast('Ход отменён.');
    if (!gameOver && game.side === botColor) requestBotTurn();
  }

  function resign() {
    if (gameOver || moveRecords.length === 0) return;
    gameOver = { over: true, reason: 'resign', winner: botColor, resignedBy: userColor };
    thinking = false;
    pendingBotRequest = 0;
    recordCompletedGame(gameOver);
    playSound('draw');
    renderAll(null);
  }

  function flipBoard() {
    orientation = opposite(orientation);
    renderBoard();
    showToast(orientation === userColor ? 'Доска ориентирована на тебя.' : 'Доска перевёрнута.');
  }

  function playSound(kind) {
    if (!soundEnabled) return;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    const patterns = {
      select: [{ frequency: 690, duration: .055, volume: .018, type: 'sine' }],
      move: [{ frequency: 360, endFrequency: 300, duration: .11, volume: .045, type: 'triangle' }],
      botMove: [{ frequency: 300, endFrequency: 250, duration: .12, volume: .042, type: 'triangle' }],
      capture: [{ frequency: 430, endFrequency: 180, duration: .16, volume: .055, type: 'triangle' }, { frequency: 640, delay: .035, duration: .07, volume: .018, type: 'sine' }],
      castle: [{ frequency: 360, duration: .09, volume: .038, type: 'sine' }, { frequency: 480, delay: .08, duration: .12, volume: .038, type: 'sine' }],
      promote: [{ frequency: 520, duration: .09, volume: .04, type: 'sine' }, { frequency: 660, delay: .07, duration: .1, volume: .045, type: 'sine' }, { frequency: 790, delay: .14, duration: .14, volume: .04, type: 'sine' }],
      check: [{ frequency: 560, endFrequency: 430, duration: .13, volume: .055, type: 'triangle' }, { frequency: 760, delay: .11, duration: .13, volume: .03, type: 'sine' }],
      mate: [{ frequency: 520, duration: .12, volume: .045, type: 'sine' }, { frequency: 650, delay: .1, duration: .14, volume: .045, type: 'sine' }, { frequency: 780, delay: .22, duration: .23, volume: .05, type: 'sine' }],
      draw: [{ frequency: 440, duration: .13, volume: .035, type: 'sine' }, { frequency: 370, delay: .12, duration: .18, volume: .035, type: 'sine' }],
      toggle: [{ frequency: 520, duration: .07, volume: .03, type: 'sine' }]
    };
    const notes = patterns[kind] || patterns.move;
    try {
      if (!audioContext) audioContext = new AudioCtor();
      if (audioContext.state === 'suspended') audioContext.resume();
      const now = audioContext.currentTime;
      for (const note of notes) {
        const start = now + (note.delay || 0);
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = note.type || 'sine';
        oscillator.frequency.setValueAtTime(note.frequency, start);
        if (note.endFrequency) oscillator.frequency.exponentialRampToValueAtTime(note.endFrequency, start + note.duration);
        gain.gain.setValueAtTime(.0001, start);
        gain.gain.exponentialRampToValueAtTime(note.volume || .04, start + .012);
        gain.gain.exponentialRampToValueAtTime(.0001, start + note.duration);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(start);
        oscillator.stop(start + note.duration + .015);
      }
    } catch (_) { /* audio is an enhancement; unsupported devices remain silent */ }
  }

  function setAnnouncement(index, restartTimer) {
    const carousel = document.getElementById('announcementCarousel');
    const track = carousel && carousel.querySelector('#announcementTrack');
    if (!carousel || !track) return;
    const slides = Array.from(track.querySelectorAll('.announcement-slide'));
    if (!slides.length) return;

    announcementIndex = (index + slides.length) % slides.length;
    track.style.transform = `translateX(-${announcementIndex * 100}%)`;
    const count = carousel.querySelector('#announcementCount');
    if (count) count.textContent = `${String(announcementIndex + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`;

    slides.forEach((slide, slideIndex) => {
      slide.setAttribute('aria-hidden', slideIndex === announcementIndex ? 'false' : 'true');
    });
    carousel.querySelectorAll('.announcement-dot').forEach((dot, dotIndex) => {
      const active = dotIndex === announcementIndex;
      dot.classList.toggle('is-active', active);
      dot.setAttribute('aria-current', active ? 'true' : 'false');
      dot.setAttribute('aria-label', `Объявление ${dotIndex + 1} из ${slides.length}`);
    });
    if (restartTimer) startAnnouncementRotation();
  }

  function stopAnnouncementRotation() {
    if (announcementTimer) {
      clearInterval(announcementTimer);
      announcementTimer = null;
    }
  }

  function startAnnouncementRotation() {
    stopAnnouncementRotation();
    const carousel = document.getElementById('announcementCarousel');
    const slides = carousel ? carousel.querySelectorAll('.announcement-slide') : [];
    const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!carousel || slides.length < 2 || !carousel.getClientRects().length || document.hidden || prefersReducedMotion || carousel.matches(':hover') || carousel.contains(document.activeElement)) return;
    announcementTimer = setInterval(() => setAnnouncement(announcementIndex + 1, false), 6500);
  }

  function positionAnnouncementCarousel() {
    const carousel = document.getElementById('announcementCarousel');
    const sidebar = document.querySelector('.sidebar');
    const pageWrap = document.querySelector('.page-wrap');
    const hero = pageWrap && pageWrap.querySelector('.hero');
    const promo = sidebar && sidebar.querySelector('.sidebar-promo');
    if (!carousel || !sidebar || !pageWrap || !hero || !promo) return;

    const isMobile = window.matchMedia
      ? window.matchMedia('(max-width: 760px)').matches
      : window.innerWidth <= 760;
    const anchor = isMobile ? hero : promo;
    if (anchor.nextElementSibling !== carousel) anchor.after(carousel);
  }

  function initAnnouncementCarousel() {
    const carousel = document.getElementById('announcementCarousel');
    const viewport = document.getElementById('announcementViewport');
    if (!carousel || !viewport) return;
    carousel.addEventListener('click', event => {
      const arrow = event.target.closest('[data-announcement]');
      if (arrow) {
        setAnnouncement(announcementIndex + (arrow.dataset.announcement === 'next' ? 1 : -1), true);
        return;
      }
      const dot = event.target.closest('[data-announcement-index]');
      if (dot) setAnnouncement(Number(dot.dataset.announcementIndex), true);
    });
    carousel.addEventListener('mouseenter', stopAnnouncementRotation);
    carousel.addEventListener('mouseleave', startAnnouncementRotation);
    carousel.addEventListener('focusin', stopAnnouncementRotation);
    carousel.addEventListener('focusout', event => {
      if (!carousel.contains(event.relatedTarget)) startAnnouncementRotation();
    });

    let touchStart = null;
    viewport.addEventListener('touchstart', event => {
      const touch = event.changedTouches[0];
      if (touch) touchStart = { x: touch.clientX, y: touch.clientY };
    }, { passive: true });
    viewport.addEventListener('touchend', event => {
      const touch = event.changedTouches[0];
      if (!touch || !touchStart) return;
      const deltaX = touch.clientX - touchStart.x;
      const deltaY = touch.clientY - touchStart.y;
      touchStart = null;
      if (Math.abs(deltaX) > 38 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
        setAnnouncement(announcementIndex + (deltaX < 0 ? 1 : -1), true);
      }
    }, { passive: true });
    viewport.addEventListener('touchcancel', () => { touchStart = null; }, { passive: true });

    document.addEventListener('visibilitychange', () => document.hidden ? stopAnnouncementRotation() : startAnnouncementRotation());
    window.addEventListener('resize', () => {
      positionAnnouncementCarousel();
      startAnnouncementRotation();
    }, { passive: true });
    const reducedMotionQuery = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotionQuery) {
      const updateMotionPreference = () => reducedMotionQuery.matches ? stopAnnouncementRotation() : startAnnouncementRotation();
      if (reducedMotionQuery.addEventListener) reducedMotionQuery.addEventListener('change', updateMotionPreference);
      else if (reducedMotionQuery.addListener) reducedMotionQuery.addListener(updateMotionPreference);
    }
    setAnnouncement(0, false);
    startAnnouncementRotation();
  }

  function showToast(message) {
    toastElement.textContent = message;
    toastElement.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastElement.classList.remove('is-visible');
      toastTimer = null;
    }, 2400);
  }

  function setGameOver(outcome) {
    gameOver = outcome;
    thinking = false;
    pendingBotRequest = 0;
    pendingHintRequest = 0;
    recordCompletedGame(outcome);
    playSound('draw');
    renderAll(null);
  }

  function tickClock() {
    if (!clockStarted || timeSetting <= 0 || gameOver) return;
    clocks[game.side] = Math.max(0, clocks[game.side] - 1);
    if (clocks[game.side] <= 0) {
      const loser = game.side;
      clocks[loser] = 0;
      setGameOver({ over: true, reason: 'timeout', winner: opposite(loser) });
      showToast('Время вышло.');
      return;
    }
    renderClocks();
  }

  function navigateTo(section) {
    const pageBySection = { play: 'playView', bots: 'botsView', fairplay: 'fairplayView', stats: 'statsView' };
    const labelBySection = { play: 'Игра против бота', bots: 'Соперники', fairplay: 'Fair Play', stats: 'Статистика' };
    const pageId = pageBySection[section];
    if (!pageId) return;

    document.querySelectorAll('.page-view').forEach(view => { view.hidden = view.id !== pageId; });
    document.querySelectorAll('.sidebar-nav [data-nav], .mobile-nav [data-nav]').forEach(button => {
      const active = button.dataset.nav === section;
      button.classList.toggle('is-active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    document.getElementById('breadcrumbCurrent').textContent = labelBySection[section];

    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    if (section === 'stats') renderStats();
    const focusId = { play: 'playTitle', bots: 'botsTitle', fairplay: 'fairplayTitle', stats: 'statsTitle' }[section];
    document.getElementById(focusId).focus({ preventScroll: true });
  }

  function openStatsReset() {
    if (!localGameStats.length) return;
    resetFocusTarget = document.activeElement;
    statsResetModal.classList.remove('is-hidden');
    document.getElementById('cancelStatsReset').focus();
  }

  function closeStatsReset(restoreFocus) {
    statsResetModal.classList.add('is-hidden');
    const target = resetFocusTarget;
    resetFocusTarget = null;
    if (restoreFocus && target && target.isConnected && !target.disabled) target.focus();
    else if (document.getElementById('statsView').hidden === false) document.getElementById('statsTitle').focus();
  }

  function clearLocalStats() {
    localGameStats = [];
    savedResultId = null;
    let saved = false;
    try {
      Stats.clear(window.localStorage);
      statsStorageAvailable = true;
      saved = true;
    } catch (_) {
      statsStorageAvailable = false;
    }
    renderStats();
    closeStatsReset(false);
    showToast(saved ? 'Локальная история очищена.' : 'История очищена в этой вкладке; localStorage недоступен.');
  }

  function openInfo(title) {
    document.getElementById('modalTitle').textContent = title || 'Честная игра — в основе.';
    infoModal.classList.remove('is-hidden');
    document.getElementById('modalOk').focus();
  }
  function closeInfo() { infoModal.classList.add('is-hidden'); }

  function bindEvents() {
    boardElement.addEventListener('click', onBoardClick);
    boardElement.addEventListener('dragstart', onDragStart);
    boardElement.addEventListener('dragover', onDragOver);
    boardElement.addEventListener('drop', onDrop);
    boardElement.addEventListener('dragend', () => { selectedSquare = null; selectedMoves = []; renderBoard(); });

    botListElement.addEventListener('click', event => {
      const button = event.target.closest('.bot-choice');
      if (!button) return;
      const level = Number(button.dataset.level);
      if (level === selectedLevel) return;
      selectedLevel = level;
      newGame(true);
    });

    document.querySelectorAll('.color-option').forEach(button => button.addEventListener('click', () => {
      const nextColor = button.dataset.color;
      if (nextColor === userColor) return;
      userColor = nextColor;
      botColor = opposite(userColor);
      newGame(true);
    }));

    document.getElementById('timeControl').addEventListener('change', event => {
      timeSetting = Number(event.target.value) || 0;
      newGame(true);
    });
    document.getElementById('startGame').addEventListener('click', () => {
      newGame(true);
      navigateTo('play');
    });
    document.getElementById('resultNewGame').addEventListener('click', () => {
      newGame(true);
      navigateTo('play');
    });

    document.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', () => {
      const action = button.dataset.action;
      if (action === 'undo') undoTurn();
      else if (action === 'flip') flipBoard();
      else if (action === 'hint') requestHint();
      else if (action === 'resign') resign();
      else if (action === 'sound') {
        soundEnabled = !soundEnabled;
        updateSoundButton();
        savePreferences();
        if (soundEnabled) playSound('toggle');
      }
      else if (action === 'help') openInfo();
    }));
    document.getElementById('closeModal').addEventListener('click', closeInfo);
    document.getElementById('modalOk').addEventListener('click', closeInfo);
    infoModal.addEventListener('click', event => { if (event.target === infoModal) closeInfo(); });
    document.getElementById('clearStats').addEventListener('click', openStatsReset);
    document.getElementById('closeStatsReset').addEventListener('click', () => closeStatsReset(true));
    document.getElementById('cancelStatsReset').addEventListener('click', () => closeStatsReset(true));
    document.getElementById('confirmStatsReset').addEventListener('click', clearLocalStats);
    statsResetModal.addEventListener('click', event => { if (event.target === statsResetModal) closeStatsReset(true); });
    if (devModeExitButton) devModeExitButton.addEventListener('click', toggleDevMode);
    window.addEventListener('storage', event => {
      if (event.key === Stats.STORAGE_KEY || event.key === null) {
        localGameStats = parseLocalStats(event.newValue);
        renderStats();
      }
      if (event.key === FairPlay.HISTORY_STORAGE_KEY || event.key === null) {
        localFairplayGames = FairPlay.parseHistory(event.newValue);
        fairplayHistoryStorageAvailable = true;
        rebuildFairplayAnalysisQueue();
      }
    });
    const clearFairplayHistoryButton = document.getElementById('clearFairplayHistory');
    if (clearFairplayHistoryButton) clearFairplayHistoryButton.addEventListener('click', clearFairplayHistory);
    promotionOptionsElement.addEventListener('click', event => {
      const button = event.target.closest('[data-promotion]');
      if (!button || !pendingPromotion) return;
      const type = button.dataset.promotion;
      const move = Core.getLegalMoves(game).find(candidate => candidate.from === pendingPromotion.from && candidate.to === pendingPromotion.to && candidate.promotion === type);
      promotionModal.classList.add('is-hidden');
      pendingPromotion = null;
      if (move) applyMove(move, 'player');
    });
    document.addEventListener('visibilitychange', recordPageVisibility);
    window.addEventListener('blur', recordWindowBlur);
    window.addEventListener('focus', recordWindowFocus);
    document.addEventListener('keydown', event => {
      trackDevModeSequence(event);
      if (event.key === 'Escape') {
        if (!infoModal.classList.contains('is-hidden')) closeInfo();
        if (!promotionModal.classList.contains('is-hidden')) closePromotion();
        if (!statsResetModal.classList.contains('is-hidden')) closeStatsReset(true);
      }
    });

    document.addEventListener('click', event => {
      const button = event.target.closest('[data-nav]');
      if (button) navigateTo(button.dataset.nav);
    });
  }

  function init() {
    readPreferences();
    readDevModePreference();
    localGameStats = readLocalStats();
    loadFairplayHistory();
    activeFairplayGameId = createStatsId();
    renderDevMode();
    buildBotList();
    buildRivalShowcase();
    updateProfileDetails();
    updateSoundButton();
    resetVisibilityAudit();
    bindEvents();
    positionAnnouncementCarousel();
    initAnnouncementCarousel();
    worker = createWorker();
    renderAll();
    renderStats();
    rebuildFairplayAnalysisQueue();
    if (game.side === botColor) requestBotTurn();
    window.setInterval(tickClock, 1000);
  }

  init();
})();
