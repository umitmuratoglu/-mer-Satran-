/* Ömer Mat — motor katmanı
 * Stockfish (lib/stockfish.js) bir Web Worker içinde çalışır. Worker açılamazsa
 * (dosya file:// ile açıldığında olduğu gibi) chess.js üzerine kurulu basit bir
 * alfa-beta motoruna geçilir. İki motor da aynı arayüzü sunar:
 *   analyse(fen, { depth, movetime, multipv, skill }) -> { best, lines: [{ pv, score, depth }] }
 * score: { cp } ya da { mate } — her zaman sırası gelen tarafın bakış açısından.
 */
(function () {
  'use strict';
  const { Chess } = window.ChessJS;

  function scoreToCp(s) {
    if (!s) return 0;
    if (s.mate !== undefined) return s.mate > 0 ? 10000 - s.mate * 10 : -10000 - s.mate * 10;
    return s.cp;
  }

  // ------------------------------------------------------------ Stockfish
  class StockfishEngine {
    constructor(url) {
      this.url = url;
      this.kind = 'stockfish';
      this.name = 'Stockfish 10';
      this.listeners = [];
      this.queue = Promise.resolve();
      this.generation = 0;
    }

    start(timeoutMs = 10000) {
      return new Promise((resolve, reject) => {
        let w;
        try { w = new Worker(this.url); } catch (e) { reject(e); return; }
        this.w = w;
        const timer = setTimeout(() => reject(new Error('Stockfish zaman aşımı')), timeoutMs);
        w.onmessage = (e) => this._line(String(e.data));
        w.onerror = (e) => { clearTimeout(timer); reject(e); };
        this._wait('uciok')
          .then(() => { this.send('isready'); return this._wait('readyok'); })
          .then(() => { clearTimeout(timer); resolve(this); });
        this.send('uci');
      });
    }

    send(cmd) { this.w.postMessage(cmd); }

    _line(line) {
      for (const fn of this.listeners.slice()) fn(line);
    }

    _wait(prefix) {
      return new Promise((resolve) => {
        const fn = (l) => {
          if (l.startsWith(prefix)) {
            this.listeners.splice(this.listeners.indexOf(fn), 1);
            resolve(l);
          }
        };
        this.listeners.push(fn);
      });
    }

    // İşleri sıraya koyar; motor aynı anda tek bir arama yapar.
    analyse(fen, opts = {}) {
      const gen = this.generation;
      const job = this.queue.then(() => (gen === this.generation ? this._analyse(fen, opts) : null));
      this.queue = job.catch(() => null);
      return job;
    }

    // Bekleyen tüm işleri iptal eder (yeni oyun, geri alma vb.)
    cancelAll() {
      this.generation++;
      this.send('stop');
    }

    async _analyse(fen, { depth = 12, movetime, multipv = 1, skill = 20 }) {
      this.send('setoption name Skill Level value ' + skill);
      this.send('setoption name MultiPV value ' + multipv);
      this.send('position fen ' + fen);
      const lines = {};
      const collect = (l) => {
        if (!l.startsWith('info ') || l.indexOf(' pv ') < 0) return;
        if (l.indexOf('lowerbound') >= 0 || l.indexOf('upperbound') >= 0) return;
        const t = l.split(' ');
        const info = { multipv: 1 };
        for (let i = 1; i < t.length; i++) {
          if (t[i] === 'depth') info.depth = +t[++i];
          else if (t[i] === 'multipv') info.multipv = +t[++i];
          else if (t[i] === 'score') {
            const kind = t[++i];
            const v = +t[++i];
            info.score = kind === 'mate' ? { mate: v } : { cp: v };
          } else if (t[i] === 'pv') {
            const pv = [];
            for (i++; i < t.length && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(t[i]); i++) pv.push(t[i]);
            info.pv = pv;
            break;
          }
        }
        if (info.score && info.pv && info.pv.length) lines[info.multipv] = info;
      };
      this.listeners.push(collect);
      let go = 'go depth ' + depth;
      if (movetime) go += ' movetime ' + movetime;
      this.send(go);
      const bm = await this._wait('bestmove');
      this.listeners.splice(this.listeners.indexOf(collect), 1);
      const best = bm.split(' ')[1];
      const list = Object.keys(lines).sort((a, b) => a - b).map((k) => lines[k]);
      if (!list.length && best && best !== '(none)') list.push({ pv: [best], score: { cp: 0 }, depth: 0 });
      return { best: best === '(none)' ? null : best, lines: list };
    }
  }

  // ------------------------------------------------------------ Yedek motor
  // Stockfish yüklenemediğinde oyun yine oynanabilsin diye küçük bir alfa-beta.
  const VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  const CENTER = [0, 1, 2, 3, 3, 2, 1, 0];

  class BasicEngine {
    constructor() {
      this.kind = 'basit';
      this.name = 'Yerleşik motor';
      this.generation = 0;
    }
    start() { return Promise.resolve(this); }
    cancelAll() { this.generation++; }

    evaluate(c) {
      let s = 0;
      const b = c.board();
      for (let r = 0; r < 8; r++) {
        for (let f = 0; f < 8; f++) {
          const p = b[r][f];
          if (!p) continue;
          let v = VAL[p.type];
          if (p.type === 'n' || p.type === 'b') v += (CENTER[r] + CENTER[f]) * 5;
          if (p.type === 'p') v += (p.color === 'w' ? 6 - r : r - 1) * 6 + (CENTER[f] * 3);
          s += p.color === 'w' ? v : -v;
        }
      }
      return c.turn() === 'w' ? s : -s;
    }

    order(moves) {
      return moves.sort((a, b) => (b.captured ? VAL[b.captured] * 10 - VAL[b.piece] : 0) - (a.captured ? VAL[a.captured] * 10 - VAL[a.piece] : 0));
    }

    quiesce(c, alpha, beta, depth) {
      const stand = this.evaluate(c);
      if (stand >= beta || depth <= 0) return stand;
      if (stand > alpha) alpha = stand;
      const moves = this.order(c.moves({ verbose: true }).filter((m) => m.captured));
      for (const m of moves) {
        c.move(m);
        const s = -this.quiesce(c, -beta, -alpha, depth - 1);
        c.undo();
        if (s >= beta) return s;
        if (s > alpha) alpha = s;
      }
      return alpha;
    }

    search(c, depth, alpha, beta, ply) {
      if (c.isCheckmate()) return -100000 + ply;
      if (c.isDraw()) return 0;
      if (depth <= 0) return this.quiesce(c, alpha, beta, 3);
      let best = -Infinity;
      for (const m of this.order(c.moves({ verbose: true }))) {
        c.move(m);
        const s = -this.search(c, depth - 1, -beta, -alpha, ply + 1);
        c.undo();
        if (s > best) best = s;
        if (s > alpha) alpha = s;
        if (alpha >= beta) break;
      }
      return best;
    }

    async analyse(fen, { depth = 2, multipv = 1 }) {
      const gen = this.generation;
      await new Promise((r) => setTimeout(r, 30));
      if (gen !== this.generation) return null;
      const d = Math.max(1, Math.min(depth, 3)) - 1;
      const c = new Chess(fen);
      const scored = [];
      for (const m of c.moves({ verbose: true })) {
        c.move(m);
        let s;
        if (c.isCheckmate()) s = { mate: 1 };
        else s = { cp: -this.search(c, d, -Infinity, Infinity, 1) };
        if (s.cp !== undefined && s.cp > 90000) s = { mate: Math.ceil((100000 - s.cp) / 2) + 1 };
        if (s.cp !== undefined && s.cp < -90000) s = { mate: -Math.ceil((100000 + s.cp) / 2) };
        c.undo();
        scored.push({ pv: [m.from + m.to + (m.promotion || '')], score: s, depth: d + 1 });
      }
      scored.sort((a, b) => scoreToCp(b.score) - scoreToCp(a.score));
      return { best: scored.length ? scored[0].pv[0] : null, lines: scored.slice(0, Math.max(1, multipv)) };
    }
  }

  async function createEngine() {
    try {
      const sf = new StockfishEngine('lib/stockfish.js');
      await sf.start();
      return sf;
    } catch (e) {
      console.warn('Stockfish başlatılamadı, yerleşik motora geçiliyor:', e && e.message);
      return new BasicEngine().start();
    }
  }

  window.OmerEngine = { createEngine, scoreToCp };
})();
