/* Ömer Mat — oyun sonu analiz ve koçluk
 * Girdi: oyunun hamleleri + her pozisyon için motor değerlendirmesi.
 * Çıktı: hamle sınıfları, doğruluk yüzdeleri, evre analizi, kritik anlar,
 * hata türleri ve oyuncuya özel gelişim tavsiyeleri.
 */
(function () {
  'use strict';
  const { Chess } = window.ChessJS;

  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const NAME = { p: 'piyon', n: 'at', b: 'fil', r: 'kale', q: 'vezir', k: 'şah' };
  const NAME_ACC = { p: 'piyonunu', n: 'atını', b: 'filini', r: 'kaleni', q: 'vezirini', k: 'şahını' };

  const CLASSES = {
    parlak: { label: 'Parlak', sym: '!!', color: '#2fc7c0' },
    enIyi: { label: 'En iyi', sym: '★', color: '#6cc25a' },
    iyi: { label: 'İyi', sym: '✓', color: '#9bbf6a' },
    kitap: { label: 'Kitap', sym: '📖', color: '#b59b72' },
    zorunlu: { label: 'Zorunlu', sym: '□', color: '#8f9aa6' },
    belirsiz: { label: 'Belirsiz', sym: '?!', color: '#e8c547' },
    hata: { label: 'Hata', sym: '?', color: '#ef8b3a' },
    buyukHata: { label: 'Büyük hata', sym: '??', color: '#e5484d' },
  };

  const trSan = (san) => (san || '').replace(/[KQRBN]/g, (c) => ({ K: 'Ş', Q: 'V', R: 'K', B: 'F', N: 'A' }[c]));

  function cpOf(score) {
    if (!score) return 0;
    if (score.mate !== undefined) {
      if (score.mate === 0) return -10000;
      return score.mate > 0 ? 10000 - score.mate * 10 : -10000 - score.mate * 10;
    }
    return Math.max(-3000, Math.min(3000, score.cp));
  }
  const winPct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
  const moveAccuracy = (loss) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
  const fmtEval = (score, povWhite) => {
    if (!score) return '0.0';
    if (score.mate !== undefined) return (score.mate === 0 ? '#' : (score.mate * povWhite > 0 ? '+#' : '-#') + Math.abs(score.mate));
    const v = (score.cp * povWhite) / 100;
    return (v > 0 ? '+' : '') + v.toFixed(1);
  };

  function uciToMove(fen, uci) {
    if (!uci) return null;
    const c = new Chess(fen);
    try { return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch (e) { return null; }
  }

  // Bir karede duran taşın değeri, saldıranlar ve savunanlar
  function attackersOf(chess, sq, color) {
    try { return chess.attackers(sq, color); } catch (e) { return chess.isAttacked(sq, color) ? ['?'] : []; }
  }

  function minAttackerValue(chess, sq, color) {
    let min = Infinity;
    for (const a of attackersOf(chess, sq, color)) {
      const p = chess.get(a);
      if (p) min = Math.min(min, VAL[p.type]);
    }
    return min;
  }

  // Açılışı bul: oyunun başı ile en uzun eşleşen satır
  function detectOpening(sans) {
    let best = null;
    for (const [name, line] of window.OMER_OPENINGS || []) {
      const l = line.split(' ');
      if (l.length > sans.length) {
        // kısmi eşleşme: oyun daha kısa ise yine de oyunun tamamı satırın başıysa kabul
        if (!sans.every((s, i) => s === l[i]) || sans.length < 2) continue;
        const len = sans.length;
        if (!best || len > best.plies) best = { name, plies: len };
        continue;
      }
      if (l.every((s, i) => s === sans[i]) && (!best || l.length > best.plies)) best = { name, plies: l.length };
    }
    return best;
  }

  function phaseOf(fen) {
    const board = fen.split(' ')[0];
    let phase = 0, queens = 0;
    for (const ch of board) {
      const c = ch.toLowerCase();
      if (c === 'n' || c === 'b') phase += 1;
      else if (c === 'r') phase += 2;
      else if (c === 'q') { phase += 4; queens++; }
    }
    return { phase, queens };
  }

  /**
   * @param {object} game { startFen, moves: chess.js verbose history, playerColor, result, resultText, hintsUsed, level }
   * @param {Array} evals evals[i] = { score, best, pv } i. pozisyon için (sırası gelenin bakışı)
   */
  function analyzeGame(game, evals) {
    const { moves, playerColor } = game;
    const sans = moves.map((m) => m.san);
    const opening = detectOpening(sans);
    const bookPlies = opening ? Math.min(opening.plies, 16) : 0;

    const plies = [];
    let openingEnd = 0, endgameStart = Infinity;

    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const before = evals[i], after = evals[i + 1];
      const cpBefore = cpOf(before && before.score);
      const cpAfter = -cpOf(after && after.score);
      const wpB = winPct(cpBefore), wpA = winPct(cpAfter);
      const loss = Math.max(0, wpB - wpA);
      const cpLoss = Math.max(0, Math.min(cpBefore, 1000) - Math.max(cpAfter, -1000));
      const uci = m.from + m.to + (m.promotion || '');
      const ph = phaseOf(m.before);
      if (i < 20 && ph.phase >= 20) openingEnd = i + 1;
      if (endgameStart === Infinity && ph.phase <= 8) endgameStart = i;

      const pos = new Chess(m.before);
      const legalCount = pos.moves().length;

      let cls;
      if (i < bookPlies) cls = 'kitap';
      else if (legalCount === 1) cls = 'zorunlu';
      else if (before && uci === before.best) cls = 'enIyi';
      else if (loss < 3) cls = 'iyi';
      else if (loss < 7) cls = 'iyi';
      else if (loss < 13) cls = 'belirsiz';
      else if (loss < 22) cls = 'hata';
      else cls = 'buyukHata';

      // Parlak: en iyi hamle + taş fedası + kaybetmeyen pozisyon
      if (cls === 'enIyi' && m.piece !== 'p' && m.piece !== 'k' && wpA >= 45 && wpB < 97) {
        const after = new Chess(m.after);
        const opp = m.color === 'w' ? 'b' : 'w';
        const gave = VAL[m.piece] - (m.captured ? VAL[m.captured] : 0);
        if (gave >= 2 && after.isAttacked(m.to, opp)) {
          const minAtt = minAttackerValue(after, m.to, opp);
          const defended = after.isAttacked(m.to, m.color);
          if (!defended || minAtt < VAL[m.piece]) cls = 'parlak';
        }
      }

      const bestMove = before && before.best ? uciToMove(m.before, before.best) : null;
      plies.push({
        i, move: m, san: m.san, color: m.color, uci, cls, loss, cpLoss,
        acc: cls === 'kitap' || cls === 'zorunlu' ? 100 : moveAccuracy(loss),
        cpBefore, cpAfter, wpB, wpA,
        best: before && before.best, bestSan: bestMove ? bestMove.san : null,
        evalWhite: after ? (m.color === 'w' ? cpAfter : -cpAfter) : 0,
        scoreAfter: after && after.score,
        moveNo: Math.floor(i / 2) + 1,
        phase: null,
      });
    }

    if (!openingEnd) openingEnd = Math.min(moves.length, 16);
    for (const p of plies) {
      p.phase = p.i < Math.max(openingEnd, bookPlies) ? 'acilis' : p.i >= endgameStart ? 'oyunSonu' : 'ortaOyun';
    }

    // ---- hata türleri
    const motifs = [];
    for (const p of plies) {
      p.motif = null;
      if (!['belirsiz', 'hata', 'buyukHata'].includes(p.cls)) continue;
      const after = evals[p.i + 1];
      const before = evals[p.i];
      const m = p.move;
      // 1) Kaçırılan mat
      if (before && before.score && before.score.mate > 0 && !(after && after.score && after.score.mate < 0)) {
        p.motif = { id: 'kacirilanMat', text: `Burada ${before.score.mate} hamlede mat vardı (${trSan(p.bestSan)} ile başlıyordu).` };
      }
      // 2) Rakibe mat imkânı verildi
      else if (after && after.score && after.score.mate > 0) {
        p.motif = { id: 'matTehdidi', text: `Bu hamleden sonra rakibin ${after.score.mate} hamlede mat tehdidi vardı. Şahının çevresini kontrol etmeden oynadın.` };
      }
      // 3) Rakibin en iyi cevabı taş almak mı?
      else if (after && after.best) {
        const reply = uciToMove(m.after, after.best);
        const posAfter = new Chess(m.after);
        if (reply && reply.captured && VAL[reply.captured] >= 3) {
          const defended = posAfter.isAttacked(reply.to, m.color);
          const victimName = NAME_ACC[reply.captured];
          if (!defended || VAL[reply.piece] < VAL[reply.captured]) {
            p.motif = { id: 'asiliTas', text: `${victimName.charAt(0).toUpperCase() + victimName.slice(1)} ${reply.to} karesinde korumasız ya da değerinden ucuz bir taşın saldırısı altında bıraktın. Rakip ${trSan(reply.san)} ile kazanıyordu.` };
          } else {
            p.motif = { id: 'taktik', text: `Rakip ${trSan(reply.san)} ile bir taktik kombinasyon başlatabiliyordu.` };
          }
        } else if (reply) {
          // çatal kontrolü: rakibin hamlesinden sonra hamle yapan taş kaç değerli taşa saldırıyor?
          const c2 = new Chess(m.after);
          c2.move(reply);
          const attacked = [];
          for (const row of c2.board()) for (const sq of row) {
            if (!sq || sq.color !== m.color || VAL[sq.type] < 3) continue;
            if (attackersOf(c2, sq.square, reply.color).includes(reply.to)) attacked.push(sq);
          }
          if (attacked.length >= 2) {
            p.motif = { id: 'catal', text: `Rakip ${trSan(reply.san)} ile ${attacked.map((a) => NAME[a.type]).join(' ve ')} taşlarına aynı anda saldıran bir çatal yapabiliyordu.` };
          } else if (bestCapture(p)) {
            p.motif = bestCapture(p);
          } else {
            p.motif = { id: 'konum', text: 'Hamlen pozisyonunu belirgin şekilde zayıflattı.' };
          }
        }
      }
      if (p.motif) motifs.push({ ply: p, ...p.motif });
    }

    function bestCapture(p) {
      if (!p.best) return null;
      const bm = uciToMove(p.move.before, p.best);
      if (bm && bm.captured && VAL[bm.captured] >= 3) {
        return { id: 'kacirilanTas', text: `${trSan(bm.san)} ile ${NAME[bm.captured]} kazanma fırsatını kaçırdın.` };
      }
      return null;
    }

    // ---- taraf istatistikleri
    function sideStats(color) {
      const own = plies.filter((p) => p.color === color);
      const scored = own.filter((p) => p.cls !== 'kitap' && p.cls !== 'zorunlu');
      const counts = {};
      for (const k in CLASSES) counts[k] = 0;
      for (const p of own) counts[p.cls]++;
      // Aritmetik ve harmonik ortalamanın karışımı: tek bir büyük hata ortalamada kaybolmasın.
      const mean = scored.length ? scored.reduce((s, p) => s + p.acc, 0) / scored.length : 100;
      const harm = scored.length ? scored.length / scored.reduce((s, p) => s + 1 / Math.max(p.acc, 5), 0) : 100;
      const acc = (mean + harm) / 2;
      const acpl = scored.length ? scored.reduce((s, p) => s + Math.min(p.cpLoss, 600), 0) / scored.length : 0;
      const byPhase = {};
      for (const ph of ['acilis', 'ortaOyun', 'oyunSonu']) {
        const arr = scored.filter((p) => p.phase === ph);
        byPhase[ph] = arr.length
          ? { acc: arr.reduce((s, p) => s + p.acc, 0) / arr.length, n: arr.length, errors: arr.filter((p) => ['hata', 'buyukHata'].includes(p.cls)).length }
          : null;
      }
      return { counts, acc, acpl, byPhase, n: own.length };
    }
    const me = sideStats(playerColor);
    const opp = sideStats(playerColor === 'w' ? 'b' : 'w');

    // ---- alışkanlık analizi (açılış ve genel)
    const habits = analyzeHabits(game, plies);

    // ---- kritik anlar: oyuncunun en pahalı 3 hatası
    const keyMoments = plies
      .filter((p) => p.color === playerColor && ['belirsiz', 'hata', 'buyukHata'].includes(p.cls))
      .sort((a, b) => b.loss - a.loss)
      .slice(0, 4)
      .sort((a, b) => a.i - b.i);

    // ---- tavsiyeler
    const tips = buildTips({ game, plies, me, opp, motifs: motifs.filter((m) => m.ply.color === playerColor), habits });
    const strengths = buildStrengths({ game, plies, me, habits });

    return {
      opening, plies, me, opp, keyMoments, tips, strengths, habits,
      level: levelLabel(me.acc),
      motifCounts: countMotifs(motifs.filter((m) => m.ply.color === playerColor)),
    };
  }

  function countMotifs(list) {
    const c = {};
    for (const m of list) c[m.id] = (c[m.id] || 0) + 1;
    return c;
  }

  function levelLabel(acc) {
    if (acc >= 90) return { name: 'Usta seviyesi', note: 'Motor hamlelerine çok yakın oynadın.' };
    if (acc >= 80) return { name: 'İleri seviye', note: 'Sağlam bir oyun. Büyük hataları sıfırlamak sonraki adım.' };
    if (acc >= 68) return { name: 'Kulüp oyuncusu', note: 'Temel ilkeler yerinde, taktik dikkat gelişmeli.' };
    if (acc >= 52) return { name: 'Gelişen oyuncu', note: 'Hamle başına bir güvenlik kontrolü büyük fark yaratır.' };
    return { name: 'Başlangıç', note: 'Taşları korumaya ve tehditleri görmeye odaklan.' };
  }

  function analyzeHabits(game, plies) {
    const color = game.playerColor;
    const own = plies.filter((p) => p.color === color);
    const h = {};
    const backRank = color === 'w' ? '1' : '8';
    const minorStarts = color === 'w' ? ['b1', 'g1', 'c1', 'f1'] : ['b8', 'g8', 'c8', 'f8'];

    // erken vezir
    const firstQueen = own.findIndex((p) => p.move.piece === 'q');
    h.earlyQueen = firstQueen >= 0 && firstQueen < 5 && !own[firstQueen].move.captured ? firstQueen + 1 : 0;

    // rok
    const castleIdx = own.findIndex((p) => p.move.flags.includes('k') || p.move.flags.includes('q'));
    h.castledAt = castleIdx >= 0 ? castleIdx + 1 : 0;
    const kingMovedEarly = own.findIndex((p) => p.move.piece === 'k' && !p.move.flags.includes('k') && !p.move.flags.includes('q'));
    h.kingWalk = kingMovedEarly >= 0 && kingMovedEarly < 12 && (castleIdx < 0 || kingMovedEarly < castleIdx) ? kingMovedEarly + 1 : 0;

    // aynı taşı tekrar oynamak (ilk 8 hamle)
    let repeats = 0;
    const moved = new Set();
    for (const p of own.slice(0, 8)) {
      if (p.move.piece === 'p' || p.move.piece === 'k' || p.move.captured) { moved.add(p.move.to); continue; }
      if (moved.has(p.move.from)) repeats++;
      moved.add(p.move.to);
    }
    h.repeats = repeats;

    // gelişim: 10. hamlede yerinde kalan hafif taşlar
    const idx10 = Math.min(own.length, 10) - 1;
    if (own.length >= 8) {
      const fen = own[idx10].move.after;
      const c = new Chess(fen);
      h.undeveloped = minorStarts.filter((sq) => {
        const p = c.get(sq);
        return p && p.color === color && (p.type === 'n' || p.type === 'b');
      }).length;
    } else h.undeveloped = 0;

    // merkez
    const first6 = own.slice(0, 6);
    h.centerPawns = first6.filter((p) => p.move.piece === 'p' && 'de'.includes(p.move.from[0])).length;
    h.flankPawns = first6.filter((p) => p.move.piece === 'p' && 'abgh'.includes(p.move.from[0])).length;
    h.fPawnEarly = first6.some((p, k) => p.move.piece === 'p' && p.move.from[0] === 'f' && (!h.castledAt || h.castledAt > k + 1));

    // kaleler oyuna girdi mi?
    const rookIdx = own.findIndex((p) => p.move.piece === 'r' || p.move.flags.includes('k') || p.move.flags.includes('q'));
    h.rooksIdle = own.length >= 25 && (rookIdx < 0 || rookIdx > 22);

    // oyun sonunda şah aktifliği
    const egMoves = own.filter((p) => p.phase === 'oyunSonu');
    if (egMoves.length >= 6) {
      const passive = egMoves.filter((p) => {
        const c = new Chess(p.move.after);
        for (const row of c.board()) for (const sq of row) if (sq && sq.type === 'k' && sq.color === color) return sq.square[1] === backRank;
        return false;
      }).length;
      h.passiveKingEG = passive / egMoves.length > 0.6;
    } else h.passiveKingEG = false;

    // piyon yapısı (oyun sonu pozisyonu)
    const lastFen = plies.length ? plies[plies.length - 1].move.after : game.startFen;
    const c = new Chess(lastFen);
    const files = Array(8).fill(0);
    for (const row of c.board()) for (const sq of row) if (sq && sq.type === 'p' && sq.color === color) files[sq.square.charCodeAt(0) - 97]++;
    h.doubled = files.filter((n) => n > 1).length;
    h.isolated = files.filter((n, i) => n > 0 && !(files[i - 1] > 0) && !(files[i + 1] > 0)).length;

    // kazanılmış pozisyonu bırakmak
    let maxWp = 0;
    for (const p of own) maxWp = Math.max(maxWp, p.wpA);
    h.hadWinning = maxWp >= 88;
    h.threw = h.hadWinning && game.result !== 'win';

    // rakibin hatalarını cezalandırma
    let chances = 0, punished = 0;
    for (const p of plies) {
      if (p.color === color || !['hata', 'buyukHata'].includes(p.cls)) continue;
      const next = plies[p.i + 1];
      if (!next) continue;
      chances++;
      if (['enIyi', 'parlak', 'iyi'].includes(next.cls)) punished++;
    }
    h.punishChances = chances;
    h.punished = punished;
    return h;
  }

  function buildTips({ game, me, motifs, habits }) {
    const tips = [];
    const add = (weight, id, title, text, drill, theme) => tips.push({ weight, id, title, text, drill, theme });
    const mc = countMotifs(motifs);
    const blunders = me.counts.buyukHata, mistakes = me.counts.hata;

    if (mc.asiliTas) add(90 + mc.asiliTas * 5, 'asiliTas', 'Taşlarını korumasız bırakma',
      `Bu oyunda ${mc.asiliTas} kez rakibe bedava ya da ucuza taş verdin. Her hamleden önce kısa bir kontrol yap: "Taşımı oynattığım kare güvende mi? Bu taşın koruduğu bir şey var mıydı?"`,
      'Hamleni yapmadan önce rakibin tüm alım (x) hamlelerini say. Bir haftalık alışkanlık hedefi: her hamlede 3 saniyelik güvenlik kontrolü.', 'catal');
    if (mc.matTehdidi) add(95, 'matTehdidi', 'Şahının güvenliğini kontrol et',
      `Rakibe ${mc.matTehdidi} kez mat fırsatı tanıdın. Özellikle şahının önündeki piyonlar oynandıysa ve rakip taşlar şah kanadına yöneldiyse alarm ver.`,
      'Mat kalıplarını tanımak savunmayı da geliştirir. Koridor, Anastasia ve boğulmuş mat bulmacalarını çöz.', 'mat1');
    if (mc.kacirilanMat) add(85, 'kacirilanMat', 'Mat fırsatlarını kaçırma',
      `${mc.kacirilanMat} kez masada mat vardı ama farklı bir hamle seçtin. Rakip şaha yakın olduğunda önce tüm şah çekmeleri (+) dene.`,
      '"Önce şahlar, sonra alımlar, sonra tehditler" sırasıyla adayları tara. 2 hamlede mat bulmacaları bunun için ideal.', 'mat2');
    if (mc.catal) add(80, 'catal', 'Çatallara dikkat',
      `Rakip ${mc.catal} kez çift saldırı (çatal) yapabildi. Taşlarını rakip atın sıçrayabileceği karelerde ve aynı çizgide yan yana bırakma.`,
      'Rakip atın gidebileceği karelere ve aynı yatay/çapraz üzerindeki taşlarına bak.', 'catal');
    if (mc.kacirilanTas) add(70, 'kacirilanTas', 'Rakibin hatalarını cezalandır',
      `${mc.kacirilanTas} kez rakibin bıraktığı taşı almadın. Rakip her hamle yaptığında "Neye saldırdı, neyi korumasız bıraktı?" diye sor.`,
      'Taktik bulmacalarında ilk iş tüm alımları kontrol etmektir.', 'catal');
    if (blunders + mistakes >= 3 && !tips.length) add(75, 'genelTaktik', 'Taktik görüşünü güçlendir',
      `Bu oyunda ${blunders} büyük hata ve ${mistakes} hata yaptın. Çoğu oyun tek bir taktik hatayla kaybedilir.`,
      'Günde 10 dakika bulmaca çözmek en hızlı gelişme yoludur.', 'catal');

    // Açılış
    if (habits.earlyQueen) add(55, 'erkenVezir', 'Vezirini erken çıkarma',
      `Vezirini ${habits.earlyQueen}. hamlede oyuna soktun. Erken çıkan vezir rakibin hafif taşlarına hedef olur ve tempo kaybettirir.`,
      'İlk hamlelerde önce atları, sonra filleri geliştir; vezir genellikle rok ve gelişimden sonra oyuna girer.');
    if (habits.undeveloped >= 2) add(60, 'gelisim', 'Taşlarını geliştir',
      `10. hamlede ${habits.undeveloped} hafif taşın hâlâ başlangıç karesindeydi. Gelişmemiş taşlar savaşa katılmaz.`,
      'Açılış hedefi: ilk 8-10 hamlede iki at, iki fil oyunda ve rok yapılmış olsun.');
    if (habits.repeats >= 2) add(45, 'tekrar', 'Aynı taşı iki kez oynama',
      `Açılışta aynı taşı ${habits.repeats} kez yeniden oynattın. Bu, rakibe gelişim için bedava tempo verir.`,
      'Bir taşı ikinci kez oynatmadan önce, henüz hiç oynamamış taşlarına bak.');
    if (!habits.castledAt && game.moves.length > 30 && !habits.kingWalk) add(58, 'rok', 'Rok yapmayı unutma',
      'Bu oyunda hiç rok yapmadın. Merkezde kalan şah, hatlar açıldığında en kolay hedeftir.',
      'Genellikle ilk 10 hamle içinde rok yap ve kaleleri birbirine bağla.');
    else if (habits.castledAt > 12) add(42, 'gecRok', 'Roku geciktirme',
      `Rok ancak ${habits.castledAt}. hamlede geldi. Şahın uzun süre merkezde kaldı.`,
      'Şah tarafındaki at ve fili geliştirip erkenden rok yap.');
    if (habits.kingWalk) add(50, 'sahYuruyusu', 'Şahını gereksiz yere oynatma',
      `Açılışta şahını ${habits.kingWalk}. hamlede yürüttün ve rok hakkını kaybettin.`,
      'Şah açılış ve oyun ortasında güvende (rok yapmış) durmalı; asıl görevi oyun sonundadır.');
    if (habits.centerPawns === 0 && habits.flankPawns >= 2) add(48, 'merkez', 'Merkezi kontrol et',
      'İlk 6 hamlede merkez piyonlarına (d ve e) hiç dokunmadın ama kenar piyonlarını oynadın.',
      'e4/d4 (siyahla e5/d5) gibi merkez hamleleri taşlarına alan açar.');
    if (habits.fPawnEarly && (mc.matTehdidi || game.result === 'loss')) add(52, 'fPiyonu', 'Şahının önündeki piyonları koru',
      'f piyonunu rok yapmadan oynattın; bu, şahına giden e8-h5 / e1-h4 çaprazını açar.',
      'Şahının önündeki f, g ve h piyonlarına yalnızca bir planın varsa dokun.', 'mat1');

    // Evreler
    const ph = me.byPhase;
    const phases = [['acilis', 'açılışta'], ['ortaOyun', 'oyun ortasında'], ['oyunSonu', 'oyun sonunda']]
      .filter(([k]) => ph[k] && ph[k].n >= 3)
      .sort((a, b) => ph[a[0]].acc - ph[b[0]].acc);
    if (phases.length >= 2) {
      const [weakKey, weakName] = phases[0];
      const weak = ph[weakKey];
      const strong = ph[phases[phases.length - 1][0]];
      if (strong.acc - weak.acc > 8) {
        const advice = {
          acilis: 'Bir açılışı ilkeleriyle öğren: merkez, gelişim, rok. Ezber yerine hamlelerin amacını anla.',
          ortaOyun: 'Her hamlede bir plan sor: "En kötü duran taşım hangisi, onu nasıl iyileştiririm?" Rakibin tehditlerini ilk sıraya koy.',
          oyunSonu: 'Oyun sonunda şahını merkeze getir, geçer piyonlarını ilerlet ve temel kale oyun sonlarını çalış.',
        }[weakKey];
        add(50 + (strong.acc - weak.acc), 'evre-' + weakKey, `En zayıf evren: ${weakName}`,
          `Doğruluğun ${weakName} %${Math.round(weak.acc)}, en iyi evrende ise %${Math.round(strong.acc)}. Gelişim için en büyük alan burada.`,
          advice, weakKey === 'oyunSonu' ? 'mat1' : 'catal');
      }
    }
    if (habits.passiveKingEG) add(46, 'pasifSah', 'Oyun sonunda şahını aktifleştir',
      'Taşlar azaldığında şahın son yatayda bekledi. Oyun sonunda şah güçlü bir savaşçıdır.',
      'Vezirler değişildikten sonra şahını merkeze doğru yürüt.');
    if (habits.rooksIdle) add(40, 'kale', 'Kalelerini oyuna sok',
      'Kalelerin oyunun büyük bölümünde başlangıç karelerinde kaldı.',
      'Kaleleri açık hatlara (piyonsuz dikey hatlar) yerleştir; iki kaleyi aynı hatta yığmak çok güçlüdür.');
    if (habits.doubled + habits.isolated >= 3) add(35, 'piyon', 'Piyon yapını sağlam tut',
      `Oyun sonunda ${habits.doubled} katmerli ve ${habits.isolated} izole piyonun vardı. Zayıf piyonlar oyun sonunda kaybedilir.`,
      'Piyonla alırken merkeze doğru al ve piyonlarını zincir halinde tutmaya çalış.');
    if (habits.threw) add(88, 'kazanc', 'Kazanılmış oyunu bitir',
      'Bir noktada kesin kazanan pozisyondaydın ama sonucu alamadın.',
      'Önde olduğunda taş değiş, karşı oyunu kes ve acele etme. Rakibin tek umudu olan tehditleri önce engelle.');
    if (habits.punishChances >= 2 && habits.punished / habits.punishChances < 0.5) add(66, 'cezalandir', 'Rakibin hatalarına dikkat',
      `Rakip ${habits.punishChances} kez hata yaptı, sen bunların ${habits.punished} tanesini değerlendirdin.`,
      'Rakibin her hamlesinden sonra "Bu hamle neyi değiştirdi, neyi savunmasız bıraktı?" sorusunu sor.', 'catal');
    if (game.hintsUsed >= 3) add(30, 'ipucu', 'İpucunu azalt',
      `Bu oyunda ${game.hintsUsed} ipucu kullandın. İpucu almadan önce en az iki aday hamleyi kendin değerlendir.`,
      'Önce kendi seçimini yap, sonra ipucuyla karşılaştır.');

    if (!tips.length) add(10, 'genel', 'Seviyeni yükselt',
      'Bu oyunda belirgin bir zayıflık görünmüyor. Kendini zorlamanın zamanı.',
      'Bir üst zorluk seviyesini dene ve 2 hamlede mat bulmacalarıyla hesap gücünü artır.', 'mat2');

    tips.sort((a, b) => b.weight - a.weight);
    return tips.slice(0, 5);
  }

  function buildStrengths({ game, me, habits }) {
    const s = [];
    if (me.counts.buyukHata === 0 && me.n >= 10) s.push('Hiç büyük hata yapmadın.');
    if (me.counts.parlak) s.push(`${me.counts.parlak} parlak hamle buldun.`);
    if (me.byPhase.acilis && me.byPhase.acilis.acc >= 85) s.push('Açılışı sağlam oynadın.');
    if (me.byPhase.oyunSonu && me.byPhase.oyunSonu.acc >= 85) s.push('Oyun sonu tekniğin iyiydi.');
    if (habits.castledAt && habits.castledAt <= 10) s.push(`Erken rok yaptın (${habits.castledAt}. hamle).`);
    if (habits.punishChances >= 1 && habits.punished === habits.punishChances) s.push('Rakibin hatalarını cezalandırdın.');
    if (habits.hadWinning && game.result === 'win') s.push('Üstünlüğünü galibiyete çevirdin.');
    if (me.acc >= 80) s.push(`Doğruluğun yüksekti: %${Math.round(me.acc)}.`);
    return s.slice(0, 4);
  }

  window.OmerAnalysis = { analyzeGame, CLASSES, trSan, cpOf, winPct, fmtEval, detectOpening };
})();
