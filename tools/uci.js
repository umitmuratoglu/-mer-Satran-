// Node içinde Stockfish'i (lib/stockfish.js) çalıştıran küçük UCI sürücüsü.
const { spawn } = require('child_process');
const path = require('path');

class UCI {
  constructor() {
    this.p = spawn(process.execPath, [path.join(__dirname, '../lib/stockfish.js')], { cwd: path.join(__dirname, '../lib') });
    this.buf = '';
    this.waiters = [];
    this.lines = [];
    this.p.stdout.on('data', (d) => {
      this.buf += d.toString();
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        this.lines.push(line);
        this.waiters = this.waiters.filter((w) => !w(line));
      }
    });
  }
  send(cmd) { this.p.stdin.write(cmd + '\n'); }
  waitFor(prefix) {
    return new Promise((res) => this.waiters.push((l) => (l.startsWith(prefix) ? (res(l), true) : false)));
  }
  async init() { this.send('uci'); await this.waitFor('uciok'); this.send('isready'); await this.waitFor('readyok'); }
  async analyse(fen, go, multipv = 1) {
    this.send('setoption name MultiPV value ' + multipv);
    this.send('position fen ' + fen);
    const info = {};
    const collect = (l) => {
      const m = l.match(/^info .*?depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+).*? pv (.+)$/);
      if (m) info[m[2]] = { depth: +m[1], type: m[3], score: +m[4], pv: m[5].split(' ') };
      return false;
    };
    this.waiters.push(collect);
    this.send('go ' + go);
    const bm = await this.waitFor('bestmove');
    this.waiters = this.waiters.filter((w) => w !== collect);
    return { best: bm.split(' ')[1], lines: Object.keys(info).sort((a, b) => a - b).map((k) => info[k]) };
  }
  quit() { this.send('quit'); setTimeout(() => this.p.kill(), 200); }
}
module.exports = UCI;
