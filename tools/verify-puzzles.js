// Bulmacaları Stockfish ile doğrular ve js/puzzles.js dosyasını üretir.
// Kullanım: node tools/verify-puzzles.js
global.self = global;
require('../lib/chess.js');
const { Chess } = self.ChessJS;
const fs = require('fs');
const path = require('path');
const UCI = require('./uci');
const source = require('./puzzle-source');

const MATE = 100000;
const val = (l) => (l.type === 'mate' ? (l.score > 0 ? MATE - l.score : -MATE - l.score) : l.score);
const uciOf = (m) => m.from + m.to + (m.promotion || '');

async function buildNode(uci, chess, goal, movesLeft, log) {
  const res = await uci.analyse(chess.fen(), 'depth 18', 10);
  const lines = res.lines;
  const best = lines[0];
  let accepted;
  if (goal.mate) {
    accepted = lines.filter((l) => l.type === 'mate' && l.score > 0 && l.score <= movesLeft);
  } else {
    const b = val(best);
    accepted = lines.filter((l) => val(l) >= b - 60 && val(l) >= 200);
  }
  if (!accepted.length) throw new Error('çözüm yok; en iyi: ' + JSON.stringify(best));
  const node = {};
  for (const l of accepted) {
    const mv = l.pv[0];
    const c = new Chess(chess.fen());
    const m = c.move({ from: mv.slice(0, 2), to: mv.slice(2, 4), promotion: mv[4] });
    const entry = { san: m.san };
    if (movesLeft > 1 && !c.isGameOver()) {
      const r = await uci.analyse(c.fen(), 'depth 16', 1);
      const rm = c.move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] });
      entry.reply = uciOf(rm);
      entry.replySan = rm.san;
      entry.next = await buildNode(uci, c, goal, movesLeft - 1, log);
    }
    node[mv] = entry;
  }
  log.push(`   ${movesLeft} kaldı: ${accepted.map((l) => l.pv[0] + '(' + (l.type === 'mate' ? '#' + l.score : l.score) + ')').join(', ')}` +
    (lines[accepted.length] ? `  | ilk ret: ${lines[accepted.length].pv[0]}(${lines[accepted.length].type === 'mate' ? '#' + lines[accepted.length].score : lines[accepted.length].score})` : ''));
  return node;
}

(async () => {
  const uci = new UCI();
  await uci.init();
  const out = [];
  let failed = 0;
  for (const p of source) {
    const chess = new Chess(p.fen);
    if (p.moves) { chess.reset(); for (const s of p.moves) chess.move(s); }
    const fen = chess.fen();
    const n = p.goal.mate || p.goal.win;
    const log = [];
    try {
      if (chess.isGameOver()) throw new Error('pozisyon zaten bitmiş');
      const tree = await buildNode(uci, chess, p.goal, n, log);
      // Hiç kabul edilmemiş bir mat-in-1 kısa yolu var mı? (mat2 bulmacasının aslında mat1 olması)
      if (p.goal.mate === 2) {
        const r = await uci.analyse(fen, 'depth 18', 1);
        if (r.lines[0].type === 'mate' && r.lines[0].score === 1) throw new Error('aslında 1 hamlede mat');
      }
      console.log(`✔ ${p.id} (${chess.turn() === 'w' ? 'Beyaz' : 'Siyah'} oynar)`);
      log.forEach((l) => console.log(l));
      const { moves, ...rest } = p;
      out.push({ ...rest, fen, tree });
    } catch (e) {
      failed++;
      console.log(`✘ ${p.id}: ${e.message}`);
      log.forEach((l) => console.log(l));
    }
  }
  uci.quit();
  const header = '// Bu dosya tools/verify-puzzles.js tarafından Stockfish ile üretildi. Elle düzenleme.\n' +
    '// tree: { kabulEdilenHamle(uci): { san, reply?, replySan?, next? } }\n';
  fs.writeFileSync(path.join(__dirname, '../js/puzzles.js'), header + 'window.OMER_PUZZLES = ' + JSON.stringify(out, null, 1) + ';\n');
  console.log(`\n${out.length} bulmaca yazıldı, ${failed} hatalı.`);
  process.exit(failed ? 1 : 0);
})();
