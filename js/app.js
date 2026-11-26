/* Ömer Mat — uygulama mantığı */
(function () {
  'use strict';
  const { Chess } = window.ChessJS;
  const A = window.OmerAnalysis;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const toUci = (m) => m.from + m.to + (m.promotion || '');
  const fromUci = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });

  // ------------------------------------------------------------ zorluk seviyeleri
  // İlk üç seviye Stockfish'in çok satırlı çıktısından ağırlıklı rastgele seçim yapar,
  // üst seviyeler doğrudan Stockfish'in "Skill Level" ayarını kullanır.
  const LEVELS = [
    { id: 1, name: 'Çaylak', elo: '~600', desc: 'Sık sık taş bırakır. Kuralları öğrenirken ideal.', depth: 2, multipv: 8, temp: 240, random: 0.25, skill: 0, book: false, minDelay: 500 },
    { id: 2, name: 'Acemi', elo: '~900', desc: 'Basit tehditleri görür ama hata yapar.', depth: 4, multipv: 6, temp: 110, random: 0.07, skill: 3, book: true, minDelay: 600 },
    { id: 3, name: 'Kulüp', elo: '~1300', desc: 'Taşlarını korur, açık taktikleri cezalandırır.', depth: 7, multipv: 4, temp: 40, random: 0.015, skill: 7, book: true, minDelay: 650 },
    { id: 4, name: 'Usta adayı', elo: '~1700', desc: 'Sağlam oynar, iki üç hamlelik kombinasyon görür.', depth: 10, movetime: 500, skill: 11, book: true, minDelay: 500 },
    { id: 5, name: 'Usta', elo: '~2000', desc: 'Pozisyonel planlar yapar, hatanı hemen fark eder.', depth: 14, movetime: 1100, skill: 16, book: true, minDelay: 300 },
    { id: 6, name: 'Büyükusta', elo: '2400+', desc: 'Stockfish tam güçte. Yenmek gerçek bir başarı.', depth: 18, movetime: 2000, skill: 20, book: true, minDelay: 200 },
  ];
  const PUZZLE_THEMES = { mat1: '1 hamlede mat', mat2: '2 hamlede mat', catal: 'Çatal', sis: 'Şiş', acmaz: 'Açmaz', acik: 'Açık şah' };
  const PIECE_GLYPH = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' };
  const PIECE_VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };

  // ------------------------------------------------------------ kalıcı veri
  const STORE_KEY = 'omermat:v1';
  function defaults() {
    return {
      settings: { theme: 'klasik', sound: true, legal: true, last: true, outline: true, localFlip: true, nick: '', level: 2, color: 'w' },
      stats: { games: 0, win: 0, draw: 0, loss: 0 },
      puzzles: { rating: 1000, solved: {}, streak: 0, best: 0 },
      games: [],
      current: null,
    };
  }
  function loadStore() {
    const d = defaults();
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (!s) return d;
      return {
        settings: Object.assign(d.settings, s.settings),
        stats: Object.assign(d.stats, s.stats),
        puzzles: Object.assign(d.puzzles, s.puzzles),
        games: Array.isArray(s.games) ? s.games : [],
        current: s.current || null,
      };
    } catch (e) { return d; }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S.store)); } catch (e) { /* gizli pencere vb. */ }
  }

  // ------------------------------------------------------------ durum
  const S = {
    store: loadStore(),
    engine: null,
    board: null,
    tab: 'play',
    mode: 'play', // play | puzzle | review
    busy: false,
    selected: null,
    targets: [],
    thinkToken: 0,
    play: { chess: new Chess(), playerColor: 'w', level: 2, hintsUsed: 0, over: false, result: null, reason: null },
    pz: { chess: new Chess(), current: null, node: null, failed: false, hinted: false, done: false, locked: false, filter: 'all' },
    rv: { result: null, record: null, moves: [], evals: [], index: 0 },
    analysisToken: 0,
    online: null,
  };
  const cur = () => (S.mode === 'puzzle' ? S.pz.chess : S.mode === 'review' ? S.rv.chess : S.play.chess);

  // ------------------------------------------------------------ ses
  const Sound = {
    ctx: null,
    unlocked: false,
    ensure() {
      if (!this.unlocked) return null; // tarayıcılar ilk dokunuştan önce ses çalmaya izin vermez
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    noise(dur, freq, gain, when = 0) {
      const c = this.ctx;
      const len = Math.floor(c.sampleRate * dur);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
      const src = c.createBufferSource();
      src.buffer = buf;
      const f = c.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
      const g = c.createGain(); g.gain.value = gain;
      src.connect(f).connect(g).connect(c.destination);
      src.start(c.currentTime + when);
    },
    tone(freq, dur, gain, when = 0, type = 'sine') {
      const c = this.ctx;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type; o.frequency.value = freq;
      const t = c.currentTime + when;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination);
      o.start(t); o.stop(t + dur + 0.02);
    },
    play(kind) {
      if (!S.store.settings.sound) return;
      try {
        if (!this.ensure()) return;
        switch (kind) {
          case 'move': this.noise(0.07, 1400, 0.7); break;
          case 'capture': this.noise(0.06, 1100, 0.8); this.noise(0.08, 700, 0.7, 0.05); break;
          case 'check': this.noise(0.06, 1400, 0.6); this.tone(880, 0.18, 0.12, 0.03, 'triangle'); break;
          case 'win': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 0.12, i * 0.11, 'triangle')); break;
          case 'lose': [392, 330, 262].forEach((f, i) => this.tone(f, 0.4, 0.12, i * 0.15, 'triangle')); break;
          case 'draw': [440, 440].forEach((f, i) => this.tone(f, 0.25, 0.1, i * 0.18, 'triangle')); break;
          case 'good': [660, 880].forEach((f, i) => this.tone(f, 0.22, 0.12, i * 0.09, 'triangle')); break;
          case 'bad': this.tone(180, 0.25, 0.12, 0, 'sawtooth'); break;
        }
      } catch (e) { /* ses yoksa sessiz devam */ }
    },
  };

  // ------------------------------------------------------------ küçük yardımcılar
  let toastTimer = 0;
  function toast(text, kind = '') {
    const el = $('#toast');
    el.textContent = text;
    el.className = 'toast ' + kind;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }
  function setStatus(text, cls = '') {
    const el = $('#statusPill');
    el.textContent = text;
    el.className = 'status-pill ' + cls;
  }
  const levelOf = (id) => LEVELS.find((l) => l.id === id) || LEVELS[1];
  const colorName = (c) => (c === 'w' ? 'Beyaz' : 'Siyah');

  function capturedFrom(history) {
    const list = { w: [], b: [] };
    for (const m of history) if (m.captured) list[m.color === 'w' ? 'b' : 'w'].push(m.captured);
    return list;
  }

  function kingSquare(chess, color) {
    for (const row of chess.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
    return null;
  }

  function refreshMarks(chess) {
    const h = chess.history({ verbose: true });
    const last = h[h.length - 1];
    if (last && S.store.settings.last) S.board.setLastMove(last.from, last.to);
    else S.board.setLastMove(null, null);
    S.board.setCheck(chess.inCheck() ? kingSquare(chess, chess.turn()) : null);
  }

  function syncBoard(chess) {
    S.board.setPosition(chess.board(), capturedFrom(chess.history({ verbose: true })));
    refreshMarks(chess);
  }

  function deselect() {
    S.selected = null;
    S.targets = [];
    S.board.setSelected(null);
    S.board.setTargets([]);
  }

  async function animate(m) {
    S.busy = true;
    S.board.setArrows([]);
    S.board.setHintSquares([]);
    await S.board.animateMove(m);
    S.busy = false;
    const chess = cur();
    refreshMarks(chess);
    if (chess.inCheck()) Sound.play('check');
    else Sound.play(m.captured ? 'capture' : 'move');
  }

  // ------------------------------------------------------------ tahta tıklama
  // Sırası gelen taraf şu anda bu cihazdan hamle yapabilir mi?
  function canMoveNow() {
    const p = S.play;
    if (p.over) return false;
    const turn = p.chess.turn();
    if (p.kind === 'local') return true;
    if (p.kind === 'online') {
      const o = S.online;
      return !!(o && o.st && o.st.w && o.st.b && o.myColor === turn);
    }
    return turn === p.playerColor;
  }

  function onSquare(sq) {
    if (S.busy || S.mode === 'review') return;
    const chess = cur();
    if (S.mode === 'play' && !canMoveNow()) {
      if (S.play.kind === 'online' && S.online && S.online.st && !(S.online.st.w && S.online.st.b)) toast('Arkadaşın odaya katılınca oyun başlar.');
      return;
    }
    if (S.mode === 'puzzle' && (!S.pz.current || S.pz.done || S.pz.locked)) return;

    if (S.selected) {
      const options = S.targets.filter((m) => m.to === sq);
      if (options.length) {
        const from = S.selected;
        if (options.some((m) => m.promotion)) {
          askPromotion().then((p) => { if (p) userMove({ from, to: sq, promotion: p }); else deselect(); });
        } else userMove({ from, to: sq });
        return;
      }
    }
    const piece = chess.get(sq);
    if (piece && piece.color === chess.turn() && sq !== S.selected) {
      S.selected = sq;
      S.targets = chess.moves({ square: sq, verbose: true });
      S.board.setSelected(sq);
      S.board.setTargets(S.store.settings.legal ? S.targets.map((m) => ({ sq: m.to, capture: !!m.captured })) : []);
    } else deselect();
  }

  function isClickable(sq) {
    if (S.mode === 'review' || (S.mode === 'play' && !canMoveNow())) return false;
    const chess = cur();
    const p = chess.get(sq);
    return (p && p.color === chess.turn()) || S.targets.some((m) => m.to === sq);
  }

  function askPromotion() {
    const box = $('#promo');
    box.hidden = false;
    return new Promise((resolve) => {
      const done = (v) => { box.hidden = true; box.onclick = null; document.removeEventListener('keydown', esc); resolve(v); };
      const esc = (e) => { if (e.key === 'Escape') done(null); };
      document.addEventListener('keydown', esc);
      box.onclick = (e) => {
        const b = e.target.closest('button');
        if (b) done(b.dataset.p);
        else if (e.target === box) done(null);
      };
      box.querySelector('button').focus();
    });
  }

  async function userMove(input) {
    deselect();
    const chess = cur();
    let m;
    try { m = chess.move(input); } catch (e) { return; }
    if (S.mode === 'play') {
      if (S.play.kind === 'online') publishOnline(); // önce gönder, sonra canlandır
      await animate(m);
      afterPlayMove(true);
    } else if (S.mode === 'puzzle') {
      puzzleMove(m);
    }
  }

  // ------------------------------------------------------------ OYNA
  function newPlay(kind, playerColor, level) {
    const chess = new Chess();
    return { kind, chess, startFen: chess.fen(), playerColor, view: playerColor, level: level || 0, hintsUsed: 0, over: false, result: null, reason: null, winner: null };
  }

  function persistCurrent() {
    const p = S.play;
    if (p.kind === 'online') {
      S.store.current = S.online ? { kind: 'online', code: S.online.code, broker: S.online.broker } : null;
    } else {
      S.store.current = p.over ? null : {
        kind: p.kind,
        startFen: p.startFen,
        moves: p.chess.history({ verbose: true }).map(toUci),
        playerColor: p.playerColor,
        level: p.level,
        hintsUsed: p.hintsUsed,
      };
    }
    save();
  }

  function resetForNewGame() {
    leaveRoom();
    if (S.engine) S.engine.cancelAll();
    S.thinkToken++;
    $('#newGame').open = false;
    $('#confirmResign').hidden = true;
    $('#gameOver').hidden = true;
  }

  function startNewGame(color, level) {
    resetForNewGame();
    const pc = color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : color;
    S.play = newPlay('ai', pc, level);
    S.store.settings.level = level;
    S.store.settings.color = color;
    persistCurrent();
    switchTab('play');
    enterPlay();
    if (pc !== S.play.chess.turn()) engineMove();
  }

  function startLocalGame() {
    resetForNewGame();
    S.play = newPlay('local', 'w', 0);
    persistCurrent();
    switchTab('play');
    enterPlay();
    toast('İki kişilik oyun başladı. Beyaz başlar.');
  }

  function restoreGame() {
    const c = S.store.current;
    if (!c || c.kind === 'online') return false;
    try {
      const chess = new Chess(c.startFen);
      for (const u of c.moves) chess.move(fromUci(u));
      const kind = c.kind || 'ai';
      S.play = Object.assign(newPlay(kind, c.playerColor, c.level), { chess, startFen: c.startFen, hintsUsed: c.hintsUsed || 0 });
      if (kind === 'local' && S.store.settings.localFlip !== false) S.play.view = chess.turn();
      return true;
    } catch (e) { return false; }
  }

  function afterPlayMove() {
    const p = S.play;
    renderPlay();
    persistCurrent();
    if (checkGameOver()) return;
    if (p.kind === 'ai' && p.chess.turn() !== p.playerColor) engineMove();
    if (p.kind === 'local' && S.store.settings.localFlip !== false && S.mode === 'play') {
      p.view = p.chess.turn();
      setTimeout(() => { if (S.play === p && S.mode === 'play') S.board.setOrientation(p.view); }, 250);
    }
  }

  function bookMove(lv) {
    const chess = S.play.chess;
    const sans = chess.history();
    if (!lv.book || sans.length >= 12 || Math.random() > 0.9) return null;
    const cands = [];
    for (const [, line] of window.OMER_OPENINGS) {
      const l = line.split(' ');
      if (l.length > sans.length && sans.every((s, i) => s === l[i])) cands.push(l[sans.length]);
    }
    if (!cands.length) return null;
    const san = cands[Math.floor(Math.random() * cands.length)];
    const m = chess.moves({ verbose: true }).find((x) => x.san === san);
    return m ? toUci(m) : null;
  }

  function chooseMove(res, lv) {
    const chess = S.play.chess;
    const lines = (res.lines || []).filter((l) => l.pv && l.pv.length);
    if (!lines.length) return res.best;
    if (lv.random && Math.random() < lv.random) {
      const all = chess.moves({ verbose: true });
      return toUci(all[Math.floor(Math.random() * all.length)]);
    }
    if (!lv.temp || lines.length === 1) return lines[0].pv[0];
    const cps = lines.map((l) => A.cpOf(l.score));
    const best = Math.max(...cps);
    const w = cps.map((c) => Math.exp((c - best) / lv.temp));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < lines.length; i++) { r -= w[i]; if (r <= 0) return lines[i].pv[0]; }
    return lines[0].pv[0];
  }

  async function engineMove() {
    const p = S.play;
    if (p.kind !== 'ai') return;
    if (!S.engine || p.over) { renderStatus(); return; }
    const token = ++S.thinkToken;
    const lv = levelOf(p.level);
    renderStatus();
    const t0 = performance.now();
    let uci = bookMove(lv);
    if (!uci) {
      const res = await S.engine.analyse(p.chess.fen(), { depth: lv.depth, movetime: lv.movetime, multipv: lv.multipv || 1, skill: lv.skill });
      if (token !== S.thinkToken || !res) return;
      uci = chooseMove(res, lv);
    }
    await sleep(Math.max(0, lv.minDelay - (performance.now() - t0)));
    if (token !== S.thinkToken || !uci || S.play !== p) return;
    let m;
    try { m = p.chess.move(fromUci(uci)); } catch (e) { console.warn('Motor hamlesi uygulanamadı', uci); return; }
    if (S.mode === 'play') await animate(m);
    afterPlayMove();
  }

  function checkGameOver() {
    const c = S.play.chess;
    let reason = null, winner = null;
    if (c.isCheckmate()) { reason = 'Şah mat'; winner = c.turn() === 'w' ? 'b' : 'w'; }
    else if (c.isStalemate()) reason = 'Pat';
    else if (c.isInsufficientMaterial()) reason = 'Yetersiz materyal';
    else if (c.isThreefoldRepetition()) reason = 'Üç kez tekrar';
    else if (c.isDrawByFiftyMoves()) reason = '50 hamle kuralı';
    if (!reason) return false;
    endGame(winner, reason);
    return true;
  }

  function resign() {
    const p = S.play;
    if (p.over) return;
    if (p.kind === 'local') {
      const t = p.chess.turn();
      endGame(t === 'w' ? 'b' : 'w', `${colorName(t)} teslim oldu`);
    } else if (p.kind === 'online') {
      const o = S.online;
      if (!o || !o.myColor) return;
      endGame(o.myColor === 'w' ? 'b' : 'w', `${o.me.name} teslim oldu`, { publish: true });
    } else {
      endGame(p.playerColor === 'w' ? 'b' : 'w', 'Teslim oldun');
    }
  }

  function endGame(winner, reason, opts = {}) {
    const p = S.play;
    if (p.over) return;
    if (S.engine) S.engine.cancelAll();
    S.thinkToken++;
    p.over = true;
    p.reason = reason;
    p.winner = winner;
    p.result = winner ? (winner === p.playerColor ? 'win' : 'loss') : 'draw';
    const spectator = p.kind === 'online' && !(S.online && S.online.myColor);
    if (p.kind !== 'local' && !spectator) {
      const st = S.store.stats;
      st.games++;
      st[p.result]++;
    }
    if (p.kind === 'online' && opts.publish) publishOnline({ result: { winner, reason } });
    persistCurrent();
    renderPlay();
    renderRoom();
    Sound.play(p.kind === 'local' ? (winner ? 'win' : 'draw') : p.result === 'win' ? 'win' : p.result === 'loss' ? 'lose' : 'draw');

    const n = Math.ceil(p.chess.history().length / 2);
    const opp = oppName();
    let title, text;
    if (p.kind === 'local') {
      title = winner ? `${colorName(winner)} kazandı!` : 'Berabere';
      text = `Aynı cihazda ${n} hamlelik oyun.`;
    } else {
      title = p.result === 'win' ? 'Kazandın!' : p.result === 'loss' ? 'Kaybettin' : 'Berabere';
      if (spectator) title = winner ? `${colorName(winner)} kazandı` : 'Berabere';
      text = p.kind === 'online' ? `${opp} ile ${n} hamlelik online oyun.` : `${levelOf(p.level).name} seviyesindeki robota karşı ${n} hamlelik oyun.`;
    }
    $('#goReason').textContent = reason;
    $('#goTitle').textContent = title;
    $('#goAnalyze').textContent = 'Oyunumu analiz et';
    $('#goText').textContent = text + ' Analiz hazırlanıyor; her hamle Stockfish ile inceleniyor.';
    $('#gameOver').hidden = false;
    $('#goAnalyze').focus();

    const record = {
      id: Date.now(),
      date: new Date().toISOString(),
      kind: p.kind,
      oppName: p.kind === 'online' ? opp : null,
      startFen: p.startFen,
      moves: p.chess.history({ verbose: true }).map(toUci),
      playerColor: p.playerColor,
      level: p.level,
      result: p.result,
      reason,
      hintsUsed: p.hintsUsed,
    };
    if (record.moves.length >= 2) runAnalysis(record);
    else $('#goText').textContent = text + ' Oyun erken bittiği için analiz yapılmadı.';
  }

  async function giveHint() {
    const p = S.play;
    if (!S.engine || p.kind === 'online' || !canMoveNow() || S.busy) return;
    const fen = p.chess.fen();
    p.hintsUsed++;
    persistCurrent();
    setStatus('İpucu aranıyor…', 'thinking');
    const res = await S.engine.analyse(fen, { depth: 14, movetime: 900, skill: 20 });
    if (!res || !res.best || p.chess.fen() !== fen || S.mode !== 'play') { renderStatus(); return; }
    const m = fromUci(res.best);
    S.board.setArrows([{ from: m.from, to: m.to, color: '#3ecf8e' }]);
    const san = new Chess(fen).move(m).san;
    toast(`Önerilen hamle: ${A.trSan(san)}`, 'good');
    renderStatus();
  }

  function undoMove() {
    const p = S.play;
    if (p.over || S.busy || p.kind === 'online' || !p.chess.history().length) return;
    if (S.engine) S.engine.cancelAll();
    S.thinkToken++;
    p.chess.undo();
    if (p.kind === 'ai' && p.chess.turn() !== p.playerColor && p.chess.history().length) p.chess.undo();
    deselect();
    S.board.setArrows([]);
    syncBoard(p.chess);
    if (p.kind === 'local' && S.store.settings.localFlip !== false) { p.view = p.chess.turn(); S.board.setOrientation(p.view); }
    renderPlay();
    persistCurrent();
    if (p.kind === 'ai' && p.chess.turn() !== p.playerColor) engineMove();
  }

  function renderStatus() {
    if (S.mode === 'puzzle') return;
    if (S.mode === 'review') { setStatus('İnceleme modu'); return; }
    const p = S.play;
    const turn = p.chess.turn();
    const check = p.chess.inCheck();
    if (p.over) {
      let t = p.result === 'win' ? 'Kazandın' : p.result === 'loss' ? 'Kaybettin' : 'Berabere';
      if (p.kind === 'local' || (p.kind === 'online' && !(S.online && S.online.myColor))) t = p.winner ? `${colorName(p.winner)} kazandı` : 'Berabere';
      setStatus(`${t} · ${p.reason}`);
    } else if (p.kind === 'local') {
      setStatus(`${check ? 'Şah! ' : ''}${colorName(turn)} oynar`, check ? 'alert' : '');
    } else if (p.kind === 'online') {
      const o = S.online;
      if (!o || !o.st) setStatus('Odaya bağlanılıyor', 'thinking');
      else if (!(o.st.w && o.st.b)) setStatus('Arkadaşın bekleniyor', 'thinking');
      else if (!o.myColor) setStatus(`İzliyorsun · ${colorName(turn)} oynar`);
      else if (turn === o.myColor) setStatus(check ? 'Şah! Sıra sende' : 'Sıra sende', check ? 'alert' : '');
      else setStatus(`${oppName()} düşünüyor`, 'thinking');
    } else if (turn === p.playerColor) {
      setStatus(check ? 'Şah! Sıra sende' : 'Sıra sende', check ? 'alert' : '');
    } else {
      setStatus(S.engine ? 'Robot düşünüyor' : 'Motor yükleniyor', 'thinking');
    }
  }

  function renderMoveList(el, history, opts = {}) {
    el.innerHTML = '';
    if (!history.length) {
      const e = document.createElement('div');
      e.className = 'empty-moves';
      e.textContent = opts.empty || 'Henüz hamle yapılmadı.';
      el.appendChild(e);
      return;
    }
    const startBlack = history[0].color === 'b';
    let moveNo = Math.floor((opts.startMoveNo || 1));
    if (startBlack) el.insertAdjacentHTML('beforeend', `<span class="no">${moveNo}.</span><span class="mv">…</span>`);
    for (let i = 0; i < history.length; i++) {
      const m = history[i];
      if (m.color === 'w') el.insertAdjacentHTML('beforeend', `<span class="no">${moveNo}.</span>`);
      const span = document.createElement('span');
      span.className = 'mv';
      span.dataset.ply = i;
      span.textContent = A.trSan(m.san);
      if (opts.decorate) opts.decorate(span, i);
      el.appendChild(span);
      if (m.color === 'b') moveNo++;
    }
    const currentIdx = opts.current !== undefined ? opts.current : history.length - 1;
    const curEl = el.querySelector(`.mv[data-ply="${currentIdx}"]`);
    if (curEl) {
      curEl.classList.add('current');
      if (opts.scroll !== false) el.scrollTop = curEl.offsetTop - el.clientHeight / 2;
    }
  }

  function renderPlay() {
    const p = S.play;
    const me = p.playerColor, oc = me === 'w' ? 'b' : 'w';
    const turn = p.chess.turn();
    const avatar = $('#oppCard .avatar');
    if (p.kind === 'local') {
      $('#oppName').textContent = 'Siyah oyuncu';
      $('#oppLevel').textContent = 'Aynı cihazda';
      $('#meName').textContent = 'Beyaz oyuncu';
      $('#meColor').textContent = 'Aynı cihazda';
      avatar.className = 'avatar friend';
    } else if (p.kind === 'online') {
      const o = S.online;
      const st = o && o.st;
      const opp = st && st[oc];
      $('#oppName').textContent = opp ? opp.name : 'Arkadaşın bekleniyor…';
      $('#oppLevel').textContent = opp ? `${colorName(oc)} · ${o.presence[opp.id] ? 'bağlı' : 'çevrimdışı'}` : colorName(oc);
      $('#meName').textContent = o && o.myColor ? `${o.me.name} (sen)` : (st && st[me] ? st[me].name : 'Oyuncu');
      $('#meColor').textContent = colorName(me) + (o && !o.myColor ? ' · izleyici' : '');
      avatar.className = 'avatar friend';
    } else {
      const lv = levelOf(p.level);
      $('#oppName').textContent = 'Ömer Mat Robotu';
      $('#oppLevel').textContent = `${lv.name} · ${lv.elo} · ${colorName(oc)}`;
      $('#meName').textContent = 'Sen';
      $('#meColor').textContent = colorName(me);
      avatar.className = 'avatar robot';
    }
    const meTurn = !p.over && turn === me;
    $('#meCard').classList.toggle('turn', meTurn);
    $('#oppCard').classList.toggle('turn', !p.over && !meTurn);

    const hist = p.chess.history({ verbose: true });
    const cap = capturedFrom(hist);
    const myCap = cap[oc];
    const oppCap = cap[me];
    const score = (arr) => arr.reduce((s, t) => s + PIECE_VAL[t], 0);
    const diff = score(myCap) - score(oppCap);
    const glyphs = (arr) => arr.slice().sort((a, b) => PIECE_VAL[b] - PIECE_VAL[a]).map((t) => PIECE_GLYPH[t]).join('');
    $('#meMaterial').textContent = glyphs(myCap) + (diff > 0 ? ` +${diff}` : '');
    $('#oppMaterial').textContent = glyphs(oppCap) + (diff < 0 ? ` +${-diff}` : '');

    renderMoveList($('#moveList'), hist);
    const online = p.kind === 'online';
    $('#btnUndo').disabled = p.over || !hist.length || online;
    $('#btnUndo').hidden = online;
    $('#btnHint').disabled = p.over || !canMoveNow() || !S.engine || online;
    $('#btnHint').hidden = online;
    $('#btnResign').disabled = p.over || hist.length < 2 || (online && !(S.online && S.online.myColor));
    renderStatus();
  }

  // ------------------------------------------------------------ ONLINE
  const onlineName = () => (S.store.settings.nick || '').trim().slice(0, 16) || 'Misafir';
  const seatOf = (st, id) => (st && st.w && st.w.id === id ? 'w' : st && st.b && st.b.id === id ? 'b' : null);

  function oppName() {
    const o = S.online;
    if (!o || !o.st) return 'Rakip';
    const oc = (o.myColor || 'w') === 'w' ? 'b' : 'w';
    return o.st[oc] ? o.st[oc].name : 'Rakip';
  }

  function leaveRoom() {
    if (!S.online) return;
    if (S.online.room) S.online.room.leave();
    S.online = null;
    $('#roomCard').hidden = true;
  }

  function createRoom() {
    const choice = ($('#onlineColorSeg input:checked') || {}).value || 'w';
    const color = choice === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : choice;
    const st = { v: 1, g: 1, moves: [], w: null, b: null, result: null, ts: Date.now() };
    st[color] = { id: window.OmerOnline.playerId(), name: onlineName() };
    beginOnline(window.OmerOnline.newCode(), null, st);
  }

  function joinRoom(code, brokerIdx) {
    code = window.OmerOnline.normalizeCode(code);
    if (code.length !== 6) { toast('Oda kodu 6 karakter olmalı.', 'bad'); return; }
    beginOnline(code, brokerIdx, null);
  }

  async function beginOnline(code, brokerIdx, initial) {
    resetForNewGame();
    const me = { id: window.OmerOnline.playerId(), name: onlineName() };
    const myColor = initial ? seatOf(initial, me.id) : 'w';
    S.play = newPlay('online', myColor || 'w', 0);
    const o = S.online = { code, broker: brokerIdx, me, st: null, myColor: null, status: 'connecting', presence: {}, queue: Promise.resolve() };
    switchTab('play');
    enterPlay();
    renderRoom();
    const room = new window.OmerOnline.Room({
      code, brokerIdx, me,
      onState: (st) => { if (S.online === o) o.queue = o.queue.then(() => applyRemote(st)).catch((e) => console.warn(e)); },
      onPresence: (id, on) => { if (S.online !== o) return; o.presence[id] = on; renderRoom(); renderPlay(); },
      onStatus: (s) => { if (S.online !== o) return; o.status = s; renderRoom(); },
    });
    o.room = room;
    try {
      o.broker = await room.connect();
    } catch (e) {
      if (S.online === o) { o.status = 'failed'; renderRoom(); renderPlay(); }
      return;
    }
    if (S.online !== o) { room.leave(); return; }
    persistCurrent();
    if (initial) {
      room.publishState(initial);
      o.queue = o.queue.then(() => applyRemote(initial));
    } else {
      setTimeout(() => { if (S.online === o && !o.st) { o.status = 'notfound'; renderRoom(); } }, 8000);
    }
    renderRoom();
  }

  async function applyRemote(st) {
    const o = S.online;
    if (!o || !st || st.v !== 1 || !Array.isArray(st.moves)) return;
    if (o.st && st.g < o.st.g) return;
    // Boş koltuk varsa otur
    if (!seatOf(st, o.me.id) && (!st.w || !st.b)) {
      const free = !st.w ? 'w' : 'b';
      st = Object.assign({}, st, { [free]: o.me, ts: Date.now() });
      o.room.publishState(st);
    }
    const p = S.play;
    const newGame = !o.st || st.g !== o.st.g;
    const local = newGame ? [] : p.chess.history({ verbose: true }).map(toUci);
    const remote = st.moves;
    const isPrefix = local.every((u, i) => u === remote[i]);
    if (!newGame && isPrefix && remote.length < local.length) {
      // Kendi gönderdiğimiz hamleden önceki eski bir yankı: yalnızca koltuk bilgisini al
      o.st = Object.assign({}, st, { moves: local, result: o.st.result || st.result });
      renderRoom(); renderPlay();
      return;
    }
    const hadBoth = !!(o.st && o.st.w && o.st.b);
    o.st = st;
    o.myColor = seatOf(st, o.me.id);
    const color = o.myColor || 'w';
    if (newGame) {
      S.play = newPlay('online', color, 0);
      $('#gameOver').hidden = true;
      if (S.mode === 'play') { S.board.setOrientation(color); syncBoard(S.play.chess); }
    } else if (p.playerColor !== color) {
      p.playerColor = p.view = color;
      if (S.mode === 'play') S.board.setOrientation(color);
    }
    const play = S.play;
    if (!isPrefix && !newGame) {
      const chess = new Chess();
      for (const u of remote) { try { chess.move(fromUci(u)); } catch (e) { break; } }
      play.chess = chess;
      if (S.mode === 'play') syncBoard(chess);
      afterPlayMove();
    } else if (remote.length > local.length) {
      const extra = remote.slice(local.length);
      for (let i = 0; i < extra.length; i++) {
        let m;
        try { m = play.chess.move(fromUci(extra[i])); } catch (e) { break; }
        if (S.mode === 'play' && extra.length <= 2) await animate(m);
      }
      if (S.mode === 'play' && extra.length > 2) syncBoard(play.chess);
      if (S.mode !== 'play' && !newGame) { toast(`${oppName()} hamlesini yaptı`); Sound.play('move'); }
      afterPlayMove();
    }
    if (!hadBoth && st.w && st.b && o.myColor && !play.over) {
      toast(`${oppName()} odaya katıldı. ${colorName(o.myColor)} taşlarla oynuyorsun.`, 'good');
      Sound.play('good');
    }
    if (st.result && !play.over) endGame(st.result.winner, st.result.reason);
    renderRoom();
    renderPlay();
  }

  function publishOnline(extra = {}) {
    const o = S.online;
    if (!o || !o.st || !o.room) return;
    o.st = Object.assign({}, o.st, { moves: S.play.chess.history({ verbose: true }).map(toUci), ts: Date.now() }, extra);
    o.room.publishState(o.st);
  }

  function rematch() {
    const o = S.online;
    if (!o || !o.st || !o.myColor) return;
    const st = { v: 1, g: o.st.g + 1, moves: [], w: o.st.b, b: o.st.w, result: null, ts: Date.now() };
    o.room.publishState(st);
    o.queue = o.queue.then(() => applyRemote(st));
  }

  function inviteLink() {
    const o = S.online;
    const u = new URL(location.href);
    const dev = u.searchParams.get('broker');
    u.search = '';
    u.hash = '';
    u.searchParams.set('oda', o.code);
    if (o.broker !== null && o.broker !== undefined) u.searchParams.set('s', o.broker);
    if (dev) u.searchParams.set('broker', dev);
    return u.toString();
  }

  function renderRoom() {
    const o = S.online;
    const card = $('#roomCard');
    if (!o) { card.hidden = true; return; }
    card.hidden = false;
    $('#roomCode').textContent = o.code;
    const st = o.st;
    const full = !!(st && st.w && st.b);
    const oc = o.myColor === 'w' ? 'b' : 'w';
    const opp = st && o.myColor ? st[oc] : null;
    let text, dot;
    if (o.status === 'failed') { text = 'Sunucuya bağlanılamadı. İnternet bağlantını kontrol edip tekrar dene.'; dot = 'off'; }
    else if (o.status === 'connecting' || o.status === 'reconnecting') { text = 'Bağlanıyor…'; dot = 'wait'; }
    else if (o.status === 'offline') { text = 'Bağlantı koptu, yeniden deneniyor…'; dot = 'off'; }
    else if (!st && o.status === 'notfound') { text = 'Oda bulunamadı. Kodu kontrol et.'; dot = 'off'; }
    else if (!st) { text = 'Oda bilgisi alınıyor…'; dot = 'wait'; }
    else if (!o.myColor) { text = 'Oda dolu. İzleyici olarak bağlandın.'; dot = 'on'; }
    else if (!full) { text = 'Arkadaşın bekleniyor. Davet linkini gönder.'; dot = 'wait'; }
    else if (opp && o.presence[opp.id]) { text = `${opp.name} bağlı`; dot = 'on'; }
    else { text = `${opp ? opp.name : 'Rakip'} çevrimdışı. Hamlen kaydedilir, dönünce görür.`; dot = 'off'; }
    $('#roomStatus').textContent = text;
    $('#roomDot').className = 'dot ' + dot;
    const canInvite = o.broker !== null && o.broker !== undefined && !full && !!o.myColor;
    $('#roomInvite').hidden = !canInvite;
    $('#roomLink').hidden = !canInvite;
    if (!canInvite) $('#roomQr').hidden = true;
    if (canInvite) $('#roomLink').value = inviteLink();
    $('#btnRematch').hidden = !(S.play.over && o.myColor && full);
  }

  async function shareInvite() {
    const url = inviteLink();
    const text = `${S.online.me.name} seni Ömer Mat'ta satranç oynamaya çağırıyor! Oda kodu: ${S.online.code}`;
    if (navigator.share) {
      try { await navigator.share({ title: 'Ömer Mat', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    copyInvite();
  }

  async function copyInvite() {
    const url = inviteLink();
    try {
      await navigator.clipboard.writeText(url);
      toast('Davet linki kopyalandı', 'good');
    } catch (e) {
      const el = $('#roomLink');
      el.focus();
      el.select();
      toast('Linki seçtim, kopyalayıp gönderebilirsin.');
    }
  }

  function toggleQr() {
    const box = $('#roomQr');
    if (!box.hidden) { box.hidden = true; return; }
    if (!window.qrcode) { toast('QR kod oluşturulamadı.'); return; }
    const qr = window.qrcode(0, 'M');
    qr.addData(inviteLink());
    qr.make();
    box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true, alt: 'Davet linki QR kodu' });
    box.hidden = false;
  }

  function renderLevels() {
    const box = $('#levelList');
    box.querySelectorAll('label').forEach((l) => l.remove());
    for (const lv of LEVELS) {
      const label = document.createElement('label');
      label.innerHTML = `<input type="radio" name="level" value="${lv.id}" ${lv.id === S.store.settings.level ? 'checked' : ''}>` +
        `<span class="lv"><b>${lv.id}. ${lv.name}</b><em>${lv.elo}</em><small>${lv.desc}</small></span>`;
      box.appendChild(label);
    }
    const c = $(`#colorSeg input[value="${S.store.settings.color}"]`);
    if (c) c.checked = true;
  }

  // ------------------------------------------------------------ ANALİZ
  async function runAnalysis(record) {
    const token = ++S.analysisToken;
    $('#anEmpty').hidden = true;
    $('#anResult').hidden = true;
    $('#anProgress').hidden = false;
    const chess = new Chess(record.startFen);
    const fens = [record.startFen];
    for (const u of record.moves) { chess.move(fromUci(u)); fens.push(chess.fen()); }
    while (!S.engine) { await sleep(200); if (token !== S.analysisToken) return; }
    const sf = S.engine.kind === 'stockfish';
    const evals = [];
    for (let i = 0; i < fens.length; i++) {
      $('#anProgressText').textContent = `Hamleler inceleniyor… ${i}/${fens.length - 1}`;
      $('#anProgressBar').style.width = `${(i / fens.length) * 100}%`;
      const c = new Chess(fens[i]);
      if (c.isCheckmate()) evals.push({ score: { mate: 0 } });
      else if (c.isGameOver()) evals.push({ score: { cp: 0 } });
      else {
        const res = await S.engine.analyse(fens[i], { depth: sf ? 11 : 2, movetime: sf ? 700 : undefined, skill: 20 });
        if (token !== S.analysisToken) return;
        if (!res) { i--; await sleep(50); continue; }
        const l = res.lines[0];
        evals.push({ score: l ? l.score : { cp: 0 }, best: res.best });
      }
    }
    $('#anProgress').hidden = true;
    record.evals = evals.map((e) => [e.score.mate !== undefined ? 'm' + e.score.mate : 'c' + e.score.cp, e.best || '']);
    const res = buildAnalysis(record);
    record.acc = Math.round(res.me.acc);
    record.oppAcc = Math.round(res.opp.acc);
    record.tips = res.tips.map((t) => [t.id, t.title]);
    record.motifs = res.motifCounts;
    record.opening = res.opening ? res.opening.name : null;
    S.store.games.unshift(record);
    S.store.games = S.store.games.slice(0, 20);
    save();
    showAnalysis(res, record);
    renderProfile();
    $('#goText').textContent = `Analiz hazır: doğruluğun %${record.acc}. Koçun ${res.tips.length} önerisi var.`;
    $('#goAnalyze').textContent = 'Analizi gör';
  }

  function buildAnalysis(record) {
    const chess = new Chess(record.startFen);
    for (const u of record.moves) chess.move(fromUci(u));
    const moves = chess.history({ verbose: true });
    const evals = record.evals.map(([s, b]) => ({
      score: s[0] === 'm' ? { mate: +s.slice(1) } : { cp: +s.slice(1) },
      best: b || null,
    }));
    S.rv.moves = moves;
    S.rv.evals = evals;
    return A.analyzeGame({ startFen: record.startFen, moves, playerColor: record.playerColor, result: record.result, hintsUsed: record.hintsUsed || 0 }, evals);
  }

  function showAnalysis(res, record) {
    S.rv.result = res;
    S.rv.record = record;
    S.rv.chess = new Chess(record.startFen);
    S.rv.index = S.rv.moves.length;
    $('#anEmpty').hidden = true;
    $('#anProgress').hidden = true;
    $('#anResult').hidden = false;

    const lv = levelOf(record.level);
    const kind = record.kind || 'ai';
    let resText = record.result === 'win' ? 'Kazandın' : record.result === 'loss' ? 'Kaybettin' : 'Berabere';
    if (kind === 'local') resText = record.result === 'win' ? 'Beyaz kazandı' : record.result === 'loss' ? 'Siyah kazandı' : 'Berabere';
    const vs = kind === 'local' ? 'Aynı cihazda' : kind === 'online' ? `${record.oppName || 'Arkadaşınla'} ile online` : `${lv.name} robota karşı`;
    $('#anTitle').textContent = `${resText} · ${record.reason}`;
    $('#anOpening').textContent = `${res.opening ? res.opening.name : 'Açılış tanımlanamadı'} · ${vs}`;
    $('#anAccMeLabel').textContent = kind === 'local' ? 'Beyaz oyuncu' : 'Senin doğruluğun';
    $('#anAccOppLabel').textContent = kind === 'local' ? 'Siyah oyuncu' : kind === 'online' ? `${record.oppName || 'Rakibin'} doğruluğu` : 'Robotun doğruluğu';
    $('#anAccMe').textContent = Math.round(res.me.acc);
    $('#anAccOpp').textContent = Math.round(res.opp.acc);
    $('#anLevel').textContent = res.level.name + '.';
    $('#anLevelNote').textContent = res.level.note + ` Ortalama santipiyon kaybın: ${Math.round(res.me.acpl)}.`;

    // tavsiyeler
    const tips = $('#anTips');
    tips.innerHTML = '';
    for (const t of res.tips) {
      const li = document.createElement('li');
      li.innerHTML = `<h4></h4><p></p><p class="drill"></p>`;
      li.querySelector('h4').textContent = t.title;
      li.querySelector('p').textContent = t.text;
      li.querySelector('.drill').textContent = 'Çalışma önerisi: ' + t.drill;
      if (t.theme) {
        const b = document.createElement('button');
        b.className = 'btn sm';
        b.textContent = `${PUZZLE_THEMES[t.theme]} bulmacalarını çöz`;
        b.onclick = () => { S.pz.filter = t.theme; switchTab('puzzles'); loadPuzzle(nextPuzzle(null)); };
        li.appendChild(b);
      }
      tips.appendChild(li);
    }
    const st = $('#anStrengths');
    st.innerHTML = '';
    for (const s of res.strengths.length ? res.strengths : ['Bu oyunda öne çıkan bir güçlü yön bulunamadı. Bir sonrakinde olacak!']) {
      const li = document.createElement('li');
      li.textContent = s;
      st.appendChild(li);
    }

    // kritik anlar
    const mo = $('#anMoments');
    mo.innerHTML = '';
    if (!res.keyMoments.length) mo.innerHTML = '<li class="muted">Belirgin bir hata yok. Harika!</li>';
    for (const p of res.keyMoments) {
      const c = A.CLASSES[p.cls];
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.innerHTML = `<span><b></b> <span class="cls"></span></span><small></small>`;
      b.querySelector('b').textContent = `${p.moveNo}${p.color === 'w' ? '.' : '…'} ${A.trSan(p.san)}${c.sym}`;
      const cl = b.querySelector('.cls');
      cl.textContent = c.label;
      cl.style.color = c.color;
      b.querySelector('small').textContent = (p.motif ? p.motif.text : '') + (p.bestSan ? ` Daha iyisi: ${A.trSan(p.bestSan)}.` : '');
      b.onclick = () => reviewGoto(p.i + 1);
      li.appendChild(b);
      mo.appendChild(li);
    }

    // evreler
    const ph = $('#anPhases');
    ph.innerHTML = '';
    for (const [k, name] of [['acilis', 'Açılış'], ['ortaOyun', 'Oyun ortası'], ['oyunSonu', 'Oyun sonu']]) {
      const d = res.me.byPhase[k];
      const row = document.createElement('div');
      row.className = 'phase';
      const acc = d ? Math.round(d.acc) : null;
      row.innerHTML = `<span>${name}</span><div class="bar"><span style="width:${acc || 0}%"></span></div><span class="num">${acc !== null ? '%' + acc : '–'}</span>`;
      if (acc !== null) row.querySelector('.bar span').style.background = acc >= 80 ? 'var(--good)' : acc >= 60 ? 'var(--warn)' : 'var(--bad)';
      ph.appendChild(row);
    }

    // sınıf tablosu
    const order = ['parlak', 'enIyi', 'iyi', 'kitap', 'zorunlu', 'belirsiz', 'hata', 'buyukHata'];
    let html = '<tr><th>Hamle türü</th><th>Sen</th><th>Robot</th></tr>';
    for (const k of order) {
      const c = A.CLASSES[k];
      if (!res.me.counts[k] && !res.opp.counts[k]) continue;
      html += `<tr><td><span class="sym" style="color:${c.color}">${c.sym}</span>${c.label}</td><td>${res.me.counts[k]}</td><td>${res.opp.counts[k]}</td></tr>`;
    }
    $('#anCounts').innerHTML = html;

    renderReviewList();
    if (S.tab === 'analysis') enterReview();
    requestAnimationFrame(drawGraph);
  }

  function renderReviewList() {
    const res = S.rv.result;
    renderMoveList($('#anMoves'), S.rv.moves, {
      current: S.rv.index - 1,
      decorate: (span, i) => {
        const p = res.plies[i];
        const c = A.CLASSES[p.cls];
        if (['parlak', 'belirsiz', 'hata', 'buyukHata'].includes(p.cls)) {
          const s = document.createElement('span');
          s.className = 'sym';
          s.style.color = c.color;
          s.textContent = c.sym;
          span.appendChild(s);
          span.style.color = c.color;
        }
        span.title = c.label;
        span.onclick = () => reviewGoto(i + 1);
      },
    });
  }

  function enterReview() {
    if (!S.rv.result) return;
    S.mode = 'review';
    deselect();
    S.board.setOrientation(S.rv.record.playerColor, false);
    $('#evalBar').hidden = false;
    $('#evalBar').classList.toggle('flipped', S.rv.record.playerColor === 'b');
    reviewGoto(S.rv.index, true);
  }

  async function reviewGoto(k, force) {
    if (!S.rv.result || S.busy) return;
    const n = S.rv.moves.length;
    k = Math.max(0, Math.min(n, k));
    const prev = S.rv.index;
    S.rv.index = k;
    if (S.mode !== 'review') { if (S.tab !== 'analysis') switchTab('analysis'); else enterReview(); return; }
    const rec = S.rv.record;
    const chess = new Chess(rec.startFen);
    for (let i = 0; i < k; i++) chess.move(S.rv.moves[i]);
    S.rv.chess = chess;
    if (!force && k === prev + 1) {
      // bir adım ileri: önceki pozisyondan canlandır
      S.busy = true;
      await S.board.animateMove(S.rv.moves[k - 1]);
      S.busy = false;
      Sound.play(S.rv.moves[k - 1].captured ? 'capture' : 'move');
    } else {
      S.board.setPosition(chess.board(), capturedFrom(S.rv.moves.slice(0, k)));
    }
    refreshMarks(chess);

    const res = S.rv.result;
    const arrows = [];
    let comment = 'Başlangıç pozisyonu. İleri giderek hamleleri incele.';
    let evalWhite = A.cpOf(S.rv.evals[0] && S.rv.evals[0].score);
    if (k > 0) {
      const p = res.plies[k - 1];
      const c = A.CLASSES[p.cls];
      evalWhite = p.evalWhite;
      arrows.push({ from: p.uci.slice(0, 2), to: p.uci.slice(2, 4), color: c.color, opacity: 0.85 });
      const who = p.color === rec.playerColor ? 'Senin hamlen' : 'Robotun hamlesi';
      comment = `<b>${p.moveNo}${p.color === 'w' ? '.' : '…'} ${A.trSan(p.san)}</b> · ${who}: <span class="cls" style="color:${c.color}">${c.label}${c.sym && !['enIyi', 'iyi', 'kitap', 'zorunlu'].includes(p.cls) ? ' (' + c.sym + ')' : ''}</span>.`;
      if (p.best && p.best !== p.uci && !['kitap', 'zorunlu', 'enIyi'].includes(p.cls)) {
        arrows.push({ from: p.best.slice(0, 2), to: p.best.slice(2, 4), color: '#3ecf8e', opacity: 0.7, layer: 1 });
        if (p.bestSan) comment += ` En iyisi <b>${A.trSan(p.bestSan)}</b> (yeşil ok).`;
      }
      if (p.motif) comment += ' ' + escapeHtml(p.motif.text);
      if (p.cls === 'parlak') comment += ' Taş fedası içeren en iyi hamle!';
    }
    S.board.setArrows(arrows);
    $('#rvComment').innerHTML = comment;
    $('#rvPos').textContent = `${k} / ${n}`;
    const wp = A.winPct(evalWhite);
    $('#evalFill').style.height = wp + '%';
    const sc = k > 0 ? res.plies[k - 1].scoreAfter : S.rv.evals[0] && S.rv.evals[0].score;
    const stmWhite = chess.turn() === 'w' ? 1 : -1;
    $('#evalNum').textContent = sc ? A.fmtEval(sc, stmWhite) : '0.0';
    $('#evalNum').style.top = `${Math.max(4, Math.min(96, rec.playerColor === 'b' ? wp : 100 - wp))}%`;
    renderReviewList();
    drawGraph();
  }

  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function drawGraph() {
    const cv = $('#anGraph');
    const res = S.rv.result;
    if (!res || cv.offsetParent === null) return;
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    const vals = [A.winPct(A.cpOf(S.rv.evals[0] && S.rv.evals[0].score))].concat(res.plies.map((p) => A.winPct(p.evalWhite)));
    const n = vals.length - 1 || 1;
    const X = (i) => 6 + (i / n) * (w - 12);
    const Y = (v) => 6 + (1 - v / 100) * (h - 12);
    ctx.fillStyle = '#2a2d33';
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.moveTo(X(0), h);
    vals.forEach((v, i) => ctx.lineTo(X(i), Y(v)));
    ctx.lineTo(X(n), h);
    ctx.closePath();
    ctx.fillStyle = '#e9e3d6';
    ctx.fill();
    ctx.strokeStyle = 'rgba(207,164,90,.5)';
    ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.moveTo(0, Y(50)); ctx.lineTo(w, Y(50)); ctx.stroke();
    ctx.setLineDash([]);
    // mevcut konum
    ctx.strokeStyle = '#cfa45a';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(X(S.rv.index), 0); ctx.lineTo(X(S.rv.index), h); ctx.stroke();
    // oyuncunun hataları
    for (const p of res.plies) {
      if (p.color !== S.rv.record.playerColor || !['hata', 'buyukHata', 'belirsiz', 'parlak'].includes(p.cls)) continue;
      ctx.fillStyle = A.CLASSES[p.cls].color;
      ctx.beginPath(); ctx.arc(X(p.i + 1), Y(A.winPct(p.evalWhite)), p.cls === 'belirsiz' ? 3 : 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#16191d'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    cv.onclick = (e) => {
      const r = cv.getBoundingClientRect();
      const i = Math.round(((e.clientX - r.left - 6) / (r.width - 12)) * n);
      reviewGoto(i, true);
    };
  }

  // ------------------------------------------------------------ BULMACA
  const PUZZLES = window.OMER_PUZZLES || [];
  const filteredPuzzles = () => PUZZLES.filter((p) => S.pz.filter === 'all' || p.theme === S.pz.filter);

  function nextPuzzle(after) {
    const list = filteredPuzzles();
    if (!list.length) return null;
    const start = after ? list.indexOf(after) + 1 : 0;
    for (let k = 0; k < list.length; k++) {
      const p = list[(start + k) % list.length];
      if (!S.store.puzzles.solved[p.id]) return p;
    }
    return list[start % list.length];
  }

  function renderPuzzleFilters() {
    const box = $('#pzFilters');
    box.innerHTML = '';
    for (const [id, name] of [['all', 'Hepsi'], ...Object.entries(PUZZLE_THEMES)]) {
      const b = document.createElement('button');
      b.textContent = name;
      b.setAttribute('aria-pressed', String(S.pz.filter === id));
      b.onclick = () => { S.pz.filter = id; renderPuzzleFilters(); renderPuzzleList(); };
      box.appendChild(b);
    }
  }

  function renderPuzzleList() {
    const ul = $('#pzList');
    ul.innerHTML = '';
    for (const p of filteredPuzzles()) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      const solved = !!S.store.puzzles.solved[p.id];
      if (solved) li.className = 'done';
      if (S.pz.current === p) b.classList.add('active');
      b.innerHTML = `<span class="tick">${solved ? '✓' : ''}</span><span></span><small>${p.rating}</small>`;
      b.children[1].textContent = `${p.title} · ${PUZZLE_THEMES[p.theme]}`;
      b.onclick = () => loadPuzzle(p);
      li.appendChild(b);
      ul.appendChild(li);
    }
    const pz = S.store.puzzles;
    $('#pzRating').textContent = Math.round(pz.rating);
    $('#pzSolved').textContent = `${Object.keys(pz.solved).filter((id) => PUZZLES.some((p) => p.id === id)).length}/${PUZZLES.length}`;
    $('#pzStreak').textContent = pz.streak;
  }

  function puzzleGoal(p) {
    const side = p.fen.split(' ')[1] === 'w' ? 'Beyaz' : 'Siyah';
    if (p.goal.mate) return `${side} oynar ve ${p.goal.mate} hamlede mat eder.`;
    return `${side} oynar ve taş kazanır.`;
  }

  function loadPuzzle(p) {
    if (!p) return;
    S.mode = 'puzzle';
    $('#evalBar').hidden = true;
    S.pz = Object.assign(S.pz, { current: p, chess: new Chess(p.fen), node: p.tree, failed: false, hinted: false, done: false, locked: false });
    deselect();
    S.board.setArrows([]);
    S.board.setHintSquares([]);
    S.board.setOrientation(p.fen.split(' ')[1], true);
    S.board.setPosition(S.pz.chess.board(), { w: [], b: [] });
    S.board.setLastMove(null, null);
    S.board.setCheck(S.pz.chess.inCheck() ? kingSquare(S.pz.chess, S.pz.chess.turn()) : null);
    $('#pzTitle').textContent = p.title;
    $('#pzTheme').textContent = PUZZLE_THEMES[p.theme];
    $('#pzItemRating').textContent = `Puan ${p.rating}`;
    $('#pzGoal').textContent = puzzleGoal(p);
    setFeedback('', '');
    $('#pzLesson').hidden = true;
    setStatus(puzzleGoal(p));
    renderPuzzleList();
  }

  function setFeedback(text, cls) {
    const el = $('#pzFeedback');
    el.textContent = text;
    el.className = 'pz-feedback ' + cls;
  }

  function ratePuzzle(success) {
    const pz = S.store.puzzles;
    const pr = S.pz.current.rating;
    const exp = 1 / (1 + Math.pow(10, (pr - pz.rating) / 400));
    pz.rating = Math.max(100, pz.rating + 28 * ((success ? 1 : 0) - exp));
    save();
  }

  async function puzzleMove(m) {
    const pz = S.pz;
    const entry = pz.node && pz.node[toUci(m)];
    pz.locked = true;
    await animate(m);
    if (entry) {
      if (entry.reply) {
        setFeedback('Doğru! Rakip cevap veriyor…', 'good');
        await sleep(450);
        if (S.pz !== pz || pz.current !== S.pz.current) return;
        const r = pz.chess.move(fromUci(entry.reply));
        await animate(r);
        pz.node = entry.next;
        pz.locked = false;
        setFeedback('Doğru! Devam et.', 'good');
        setStatus('Devam et: kombinasyonu tamamla');
      } else {
        puzzleSolved();
      }
    } else {
      Sound.play('bad');
      setFeedback('Bu hamle çözüm değil. Tekrar dene.', 'bad');
      if (!pz.failed) { pz.failed = true; S.store.puzzles.streak = 0; ratePuzzle(false); renderPuzzleList(); }
      await sleep(750);
      pz.chess.undo();
      syncPuzzleBoard();
      pz.locked = false;
    }
  }

  function syncPuzzleBoard() {
    const c = S.pz.chess;
    const hist = c.history({ verbose: true });
    S.board.setPosition(c.board(), capturedFrom(hist));
    refreshMarks(c);
  }

  function puzzleSolved(viaSolution) {
    const pz = S.pz;
    pz.done = true;
    pz.locked = false;
    const store = S.store.puzzles;
    if (!viaSolution) {
      store.solved[pz.current.id] = true;
      if (!pz.failed && !pz.hinted) {
        store.streak++;
        store.best = Math.max(store.best, store.streak);
        ratePuzzle(true);
      }
      Sound.play('good');
      setFeedback(pz.chess.isCheckmate() ? 'Şah mat! Bulmaca çözüldü.' : 'Harika! Bulmaca çözüldü.', 'good');
      toast(pz.failed || pz.hinted ? 'Çözüldü' : 'İlk denemede çözdün!', 'good');
    } else {
      setFeedback('Çözüm gösterildi. Bir sonrakinde sen bul!', '');
    }
    $('#pzLesson').textContent = pz.current.lesson;
    $('#pzLesson').hidden = false;
    setStatus(viaSolution ? 'Çözüm gösterildi' : 'Çözüldü!');
    save();
    renderPuzzleList();
  }

  function puzzleHint() {
    const pz = S.pz;
    if (!pz.current || pz.done || !pz.node) return;
    const key = Object.keys(pz.node)[0];
    pz.hinted = true;
    S.board.setHintSquares([key.slice(0, 2)]);
    const piece = pz.chess.get(key.slice(0, 2));
    const names = { p: 'piyonla', n: 'atla', b: 'fille', r: 'kaleyle', q: 'vezirle', k: 'şahla' };
    setFeedback(`İpucu: ${names[piece.type]} oyna (yeşil kare).`, '');
  }

  async function puzzleShow() {
    const pz = S.pz;
    if (!pz.current || pz.done || pz.locked || S.busy) return;
    pz.failed = true;
    pz.locked = true;
    S.store.puzzles.streak = 0;
    deselect();
    let node = pz.node;
    while (node) {
      const key = Object.keys(node)[0];
      const m = pz.chess.move(fromUci(key));
      await animate(m);
      const e = node[key];
      if (!e.reply) break;
      await sleep(400);
      const r = pz.chess.move(fromUci(e.reply));
      await animate(r);
      await sleep(300);
      node = e.next;
    }
    puzzleSolved(true);
  }

  // ------------------------------------------------------------ TEMALAR
  function renderThemes() {
    const grid = $('#themeGrid');
    grid.innerHTML = '';
    for (const [id, t] of Object.entries(window.BOARD_THEMES)) {
      const b = document.createElement('button');
      b.className = 'theme-card';
      b.setAttribute('aria-pressed', String(S.store.settings.theme === id));
      b.innerHTML = `<span class="sw">${t.swatch.map((c) => `<i style="background:${c}"></i>`).join('')}</span><b></b><small></small>`;
      b.querySelector('b').textContent = t.name;
      b.querySelector('small').textContent = t.desc;
      b.onclick = () => {
        S.store.settings.theme = id;
        save();
        S.board.setTheme(id);
        renderThemes();
        toast(`${t.name} teması`);
      };
      grid.appendChild(b);
    }
  }

  // ------------------------------------------------------------ PROFİL
  function renderProfile() {
    const st = S.store.stats;
    const games = S.store.games;
    $('#prGames').textContent = st.games;
    $('#prWdl').textContent = `${st.win} / ${st.draw} / ${st.loss}`;
    const accs = games.filter((g) => g.acc !== undefined).map((g) => g.acc);
    $('#prAcc').textContent = accs.length ? '%' + Math.round(accs.slice(0, 10).reduce((a, b) => a + b, 0) / Math.min(10, accs.length)) : '–';

    // eğilim çizgisi (eskiden yeniye)
    const spark = $('#prSpark');
    const series = accs.slice(0, 15).reverse();
    if (series.length >= 2) {
      const pts = series.map((v, i) => `${(i / (series.length - 1)) * 290 + 5},${65 - (v / 100) * 60}`).join(' ');
      const last = pts.split(' ').pop().split(',');
      spark.innerHTML = `<line x1="0" x2="300" y1="${65 - 48}" y2="${65 - 48}" stroke="#2b3038" stroke-dasharray="3 4"/>` +
        `<polyline points="5,65 ${pts} 295,65" fill="rgba(207,164,90,.12)" stroke="none"/>` +
        `<polyline points="${pts}" fill="none" stroke="#cfa45a" stroke-width="2" vector-effect="non-scaling-stroke"/>` +
        `<circle cx="${last[0]}" cy="${last[1]}" r="3.5" fill="#e8c787"/>`;
    } else {
      spark.innerHTML = '<text x="150" y="40" text-anchor="middle" fill="#9c9587" font-size="12">En az iki analizli oyun gerekli</text>';
    }

    // zayıflıklar: son 10 oyundaki tavsiyeler
    const counts = {};
    for (const g of games.slice(0, 10)) for (const [id, title] of g.tips || []) {
      counts[id] = counts[id] || { title, n: 0 };
      counts[id].n++;
    }
    const weak = Object.values(counts).sort((a, b) => b.n - a.n).slice(0, 5);
    const wl = $('#prWeak');
    wl.innerHTML = '';
    if (!weak.length) wl.innerHTML = '<li><span>Oyun oynadıkça burada sık tekrarlanan hataların görünecek.</span><span></span></li>';
    for (const w of weak) {
      const li = document.createElement('li');
      li.innerHTML = '<span></span><span></span>';
      li.children[0].textContent = w.title;
      li.children[1].textContent = `${w.n} oyunda`;
      wl.appendChild(li);
    }

    const hl = $('#prHistory');
    hl.innerHTML = '';
    if (!games.length) hl.innerHTML = '<li class="muted">Henüz tamamlanmış oyun yok.</li>';
    for (const g of games.slice(0, 12)) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      const d = new Date(g.date);
      const res = g.result === 'win' ? 'Galibiyet' : g.result === 'loss' ? 'Mağlubiyet' : 'Beraberlik';
      const vs = g.kind === 'local' ? 'Aynı cihaz' : g.kind === 'online' ? (g.oppName || 'Online') : levelOf(g.level).name;
      b.innerHTML = `<span><span class="res ${g.result}">${res}</span> · ${escapeHtml(vs)}</span><span>${g.acc !== undefined ? '%' + g.acc : ''}</span><small></small><small></small>`;
      b.children[2].textContent = `${d.toLocaleDateString('tr-TR')} · ${Math.ceil(g.moves.length / 2)} hamle`;
      b.children[3].textContent = g.opening || '';
      b.onclick = () => {
        if (!g.evals) return;
        const res2 = buildAnalysis(g);
        showAnalysis(res2, g);
        switchTab('analysis');
      };
      li.appendChild(b);
      hl.appendChild(li);
    }
  }

  // ------------------------------------------------------------ sekmeler
  function switchTab(tab) {
    S.tab = tab;
    $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    $$('.view').forEach((v) => { v.hidden = v.dataset.view !== tab; });
    if (tab === 'play' && S.mode !== 'play') enterPlay();
    if (tab === 'puzzles' && S.mode !== 'puzzle') {
      if (S.pz.current) loadPuzzle(S.pz.current);
      else loadPuzzle(nextPuzzle(null));
    }
    if (tab === 'analysis') {
      if (S.rv.result) { enterReview(); requestAnimationFrame(drawGraph); }
    }
    if (tab === 'profile') renderProfile();
    if (tab === 'themes') renderThemes();
  }

  function enterPlay() {
    S.mode = 'play';
    $('#evalBar').hidden = true;
    deselect();
    S.board.setArrows([]);
    S.board.setHintSquares([]);
    S.board.setOrientation(S.play.view || S.play.playerColor);
    syncBoard(S.play.chess);
    renderPlay();
    renderRoom();
  }

  // ------------------------------------------------------------ olaylar
  function bind() {
    $$('.tabs button').forEach((b) => (b.onclick = () => switchTab(b.dataset.tab)));
    $('#btnStart').onclick = () => {
      const color = $('#colorSeg input:checked').value;
      const level = +$('#levelList input:checked').value;
      startNewGame(color, level);
    };
    $('#btnUndo').onclick = undoMove;
    $('#btnHint').onclick = giveHint;
    $('#btnResign').onclick = () => { $('#confirmResign').hidden = false; $('#btnResignNo').focus(); };
    $('#btnResignNo').onclick = () => { $('#confirmResign').hidden = true; };
    $('#btnResignYes').onclick = () => { $('#confirmResign').hidden = true; resign(); };

    // oyun türü sekmeleri
    $$('.mode-tabs button').forEach((b) => (b.onclick = () => {
      $$('.mode-tabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
      $$('.mode-pane').forEach((pane) => { pane.hidden = pane.dataset.pane !== b.dataset.mode; });
    }));
    $('#btnStartLocal').onclick = startLocalGame;
    $('#localFlip').checked = S.store.settings.localFlip !== false;
    $('#localFlip').onchange = (e) => { S.store.settings.localFlip = e.target.checked; save(); };
    $('#nick').value = S.store.settings.nick || '';
    $('#nick').oninput = (e) => { S.store.settings.nick = e.target.value.slice(0, 16); save(); };
    $('#btnCreateRoom').onclick = createRoom;
    $('#btnJoin').onclick = () => joinRoom($('#joinCode').value, null);
    $('#joinCode').onkeydown = (e) => { if (e.key === 'Enter') joinRoom($('#joinCode').value, null); };
    $('#btnShare').onclick = shareInvite;
    $('#btnCopyLink').onclick = copyInvite;
    $('#btnQr').onclick = toggleQr;
    $('#btnRematch').onclick = rematch;
    $('#btnLeave').onclick = () => {
      leaveRoom();
      S.play = newPlay('ai', 'w', S.store.settings.level);
      persistCurrent();
      enterPlay();
      $('#newGame').open = true;
      toast('Odadan çıktın');
    };
    $('#goAnalyze').onclick = () => { $('#gameOver').hidden = true; switchTab('analysis'); };
    $('#goNew').onclick = () => { $('#gameOver').hidden = true; switchTab('play'); $('#newGame').open = true; $('#newGame').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
    $('#goClose').onclick = () => { $('#gameOver').hidden = true; };
    $('#anNewGame').onclick = () => { switchTab('play'); $('#newGame').open = true; };

    $('#pzHint').onclick = puzzleHint;
    $('#pzShow').onclick = puzzleShow;
    $('#pzNext').onclick = () => loadPuzzle(nextPuzzle(S.pz.current));

    $('#rvFirst').onclick = () => reviewGoto(0, true);
    $('#rvPrev').onclick = () => reviewGoto(S.rv.index - 1, true);
    $('#rvNext').onclick = () => reviewGoto(S.rv.index + 1);
    $('#rvLast').onclick = () => reviewGoto(S.rv.moves.length, true);
    document.addEventListener('keydown', (e) => {
      if (e.target.closest('input, textarea')) return;
      if (e.key === 'Escape' && !$('#gameOver').hidden) $('#gameOver').hidden = true;
      if (S.mode !== 'review') return;
      if (e.key === 'ArrowLeft') { reviewGoto(S.rv.index - 1, true); e.preventDefault(); }
      if (e.key === 'ArrowRight') { reviewGoto(S.rv.index + 1); e.preventDefault(); }
    });

    $$('[data-cam]').forEach((b) => (b.onclick = () => {
      const v = b.dataset.cam;
      if (v === 'flip') S.board.setOrientation(S.board.orientation === 'w' ? 'b' : 'w');
      else S.board.preset(v);
    }));

    const st = S.store.settings;
    $('#setSound').checked = st.sound;
    $('#setLegal').checked = st.legal;
    $('#setLast').checked = st.last;
    $('#setSound').onchange = (e) => { st.sound = e.target.checked; save(); };
    $('#setLegal').onchange = (e) => { st.legal = e.target.checked; save(); };
    $('#setLast').onchange = (e) => { st.last = e.target.checked; save(); refreshMarks(cur()); };
    $('#setOutline').checked = st.outline !== false;
    $('#setOutline').onchange = (e) => { st.outline = e.target.checked; save(); S.board.setOutlines(st.outline); };

    $('#btnReset').onclick = () => { $('#confirmReset').hidden = false; };
    $('#btnResetNo').onclick = () => { $('#confirmReset').hidden = true; };
    $('#btnResetYes').onclick = () => {
      const keep = S.store.settings;
      S.store = defaults();
      S.store.settings = keep;
      persistCurrent();
      $('#confirmReset').hidden = true;
      renderProfile();
      renderPuzzleList();
      toast('İstatistikler sıfırlandı');
    };
    window.addEventListener('resize', () => { if (S.tab === 'analysis') drawGraph(); });
  }

  // ------------------------------------------------------------ telefona yükleme (PWA)
  let installPrompt = null;
  function setupInstall() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('sw.js').catch(() => { /* çerçeve içinde ya da desteklenmiyorsa sessiz geç */ });
    }
    const inFrame = (() => { try { return window.top !== window.self; } catch (e) { return true; } })();
    const standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
    if (inFrame || standalone || S.store.settings.installDismissed) return;
    const card = $('#installCard');
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      installPrompt = e;
      $('#btnInstall').hidden = false;
      card.hidden = false;
    });
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
      $('#btnInstall').hidden = true;
      $('#installText').textContent = 'Safari’de alttaki Paylaş düğmesine, sonra “Ana Ekrana Ekle”ye dokun.';
      card.hidden = false;
    }
    $('#btnInstall').onclick = async () => {
      if (!installPrompt) return;
      installPrompt.prompt();
      try { await installPrompt.userChoice; } catch (e) { /* yok say */ }
      installPrompt = null;
      card.hidden = true;
    };
    $('#btnInstallClose').onclick = () => { card.hidden = true; S.store.settings.installDismissed = true; save(); };
    window.addEventListener('appinstalled', () => { card.hidden = true; toast('Ömer Mat yüklendi. Ana ekrandan açabilirsin.', 'good'); });
  }

  // ------------------------------------------------------------ başlat
  function init() {
    if (!window.THREE || !window.ChessJS) {
      document.body.innerHTML = '<p style="padding:24px;color:#ede7da;font-family:sans-serif">Kütüphaneler yüklenemedi. lib/ klasörünün index.html ile aynı yerde olduğundan emin ol.</p>';
      return;
    }
    const unlock = () => { Sound.unlocked = true; };
    document.addEventListener('pointerdown', unlock, { once: true, capture: true });
    document.addEventListener('keydown', unlock, { once: true, capture: true });
    S.board = new window.Board3D($('#canvasHost'));
    S.board.setTheme(S.store.settings.theme);
    S.board.onSquareClick = onSquare;
    S.board.isClickable = isClickable;
    S.board.setOutlines(S.store.settings.outline !== false);

    renderLevels();
    renderPuzzleFilters();
    bind();

    // Davet linkiyle mi açıldı? (?oda=KOD&s=SUNUCU)
    const params = new URLSearchParams(location.search);
    const invite = params.get('oda');
    const saved = S.store.current;
    if (!restoreGame()) {
      S.play = newPlay('ai', 'w', S.store.settings.level);
      if (!(saved && saved.kind === 'online')) persistCurrent();
    }
    S.board.setOrientation(S.play.view || S.play.playerColor, false);
    syncBoard(S.play.chess);
    renderPlay();
    renderPuzzleList();
    renderProfile();
    setupInstall();

    if (invite) {
      const sIdx = params.get('s');
      const dev = params.get('broker');
      try { history.replaceState(null, '', location.pathname + (dev ? '?broker=' + encodeURIComponent(dev) : '')); } catch (e) { /* yok say */ }
      joinRoom(invite, sIdx !== null && sIdx !== '' ? +sIdx : null);
    } else if (saved && saved.kind === 'online' && saved.code) {
      joinRoom(saved.code, saved.broker);
    }

    window.OmerEngine.createEngine().then((engine) => {
      S.engine = engine;
      $('#engineChip').textContent = engine.kind === 'stockfish' ? 'Stockfish 10 · hazır' : 'Yerleşik motor · basit mod';
      if (engine.kind !== 'stockfish') toast('Stockfish yüklenemedi; basit motor kullanılıyor. En iyi deneyim için sayfayı bir web sunucusundan aç.');
      renderPlay();
      if (!S.play.over && S.play.chess.turn() !== S.play.playerColor) engineMove();
    });

    // geliştirici / test erişimi
    window.OmerMat = { S, startNewGame, startLocalGame, createRoom, joinRoom, loadPuzzle, reviewGoto, switchTab, LEVELS };
  }

  init();
})();
