// node_modules içindeki kütüphaneleri tarayıcıda doğrudan kullanılacak şekilde lib/ klasörüne kopyalar.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const nm = path.join(root, 'node_modules');
const lib = path.join(root, 'lib');
fs.mkdirSync(lib, { recursive: true });

fs.copyFileSync(path.join(nm, 'three/build/three.min.js'), path.join(lib, 'three.min.js'));
fs.copyFileSync(path.join(nm, 'stockfish/src/stockfish.js'), path.join(lib, 'stockfish.js'));
fs.copyFileSync(path.join(nm, 'stockfish/src/stockfish.wasm'), path.join(lib, 'stockfish.wasm'));
fs.copyFileSync(path.join(nm, 'stockfish/Copying.txt'), path.join(lib, 'STOCKFISH-LICENSE.txt'));
fs.copyFileSync(path.join(nm, 'mqtt/dist/mqtt.min.js'), path.join(lib, 'mqtt.min.js'));
fs.copyFileSync(path.join(nm, 'qrcode-generator/qrcode.js'), path.join(lib, 'qrcode.js'));

// chess.js yalnızca CommonJS/ESM olarak geliyor; window.ChessJS global'i olarak sarmalıyoruz.
const cjs = fs.readFileSync(path.join(nm, 'chess.js/dist/cjs/chess.js'), 'utf8')
  .replace(/\n\/\/# sourceMappingURL=.*$/m, '');
const wrapped = `/* chess.js 1.4.0 — BSD-2-Clause — https://github.com/jhlywa/chess.js */\n` +
  `(function (global) {\nvar exports = {}; var module = { exports: exports };\n${cjs}\n` +
  `global.ChessJS = module.exports;\n})(typeof self !== 'undefined' ? self : this);\n`;
fs.writeFileSync(path.join(lib, 'chess.js'), wrapped);
console.log('lib/ hazır:', fs.readdirSync(lib).join(', '));
