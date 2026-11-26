/* Ömer Mat — 3D tahta (three.js r149)
 * Taşlar torna (lathe) ve ekstrüzyon geometrileriyle kodla üretilir; dokular canvas üzerinde çizilir.
 * Harici model ya da görsel dosyası gerekmez.
 */
(function () {
  'use strict';
  const T = window.THREE;

  // ------------------------------------------------------------ yardımcılar
  function rng(seed) {
    let s = seed >>> 0 || 1;
    return () => {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
      return ((s >>> 0) % 100000) / 100000;
    };
  }
  const sqToXZ = (sq) => ({ x: sq.charCodeAt(0) - 97 - 3.5, z: 3.5 - (sq.charCodeAt(1) - 49) });
  const xzToSq = (x, z) => {
    const f = Math.floor(x + 4), r = Math.floor(4 - z);
    if (f < 0 || f > 7 || r < 0 || r > 7) return null;
    return String.fromCharCode(97 + f) + (r + 1);
  };
  const isLightSq = (f, r) => (f + r) % 2 === 1;

  function canvasTex(size, draw, repeat) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    draw(ctx, size);
    const t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding;
    t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat, repeat); }
    return t;
  }

  // Ahşap damarı
  function paintWood(ctx, x, y, w, h, base, grain, rand, vertical) {
    ctx.fillStyle = base;
    ctx.fillRect(x, y, w, h);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    const lines = 26;
    for (let i = 0; i < lines; i++) {
      ctx.strokeStyle = grain;
      ctx.globalAlpha = 0.08 + rand() * 0.22;
      ctx.lineWidth = 0.6 + rand() * 2.2;
      ctx.beginPath();
      const off = rand() * (vertical ? w : h);
      const amp = 2 + rand() * 6, freq = 0.01 + rand() * 0.03, ph = rand() * 6;
      for (let t = 0; t <= (vertical ? h : w); t += 4) {
        const d = off + Math.sin(t * freq + ph) * amp;
        if (vertical) ctx.lineTo(x + d, y + t); else ctx.lineTo(x + t, y + d);
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // Mermer damarı
  function paintMarble(ctx, x, y, w, h, base, vein, rand, veins = 5) {
    ctx.fillStyle = base;
    ctx.fillRect(x, y, w, h);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    for (let v = 0; v < veins; v++) {
      let px = x + rand() * w, py = y - 10;
      let ang = Math.PI / 2 + (rand() - 0.5) * 1.4;
      ctx.strokeStyle = vein;
      ctx.globalAlpha = 0.15 + rand() * 0.35;
      ctx.lineWidth = 0.5 + rand() * 1.8;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let s = 0; s < 80; s++) {
        ang += (rand() - 0.5) * 0.6;
        px += Math.cos(ang) * 5; py += Math.sin(ang) * 5;
        ctx.lineTo(px, py);
        if (py > y + h + 10) break;
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // İznik çini motifi (stilize lale + rozet)
  function paintTile(ctx, x, y, s, base, ink, accent, light) {
    ctx.fillStyle = base;
    ctx.fillRect(x, y, s, s);
    const cx = x + s / 2, cy = y + s / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = light ? 0.55 : 0.4;
    // köşe çeyrek daireleri komşu karelerle birleşip rozet oluşturur
    ctx.strokeStyle = ink;
    ctx.lineWidth = s * 0.025;
    for (const [qx, qy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.beginPath();
      ctx.arc(qx * s / 2, qy * s / 2, s * 0.22, 0, Math.PI * 2);
      ctx.stroke();
    }
    // merkezde lale
    ctx.globalAlpha = light ? 0.75 : 0.55;
    ctx.fillStyle = accent;
    const k = s * 0.14;
    ctx.beginPath();
    ctx.moveTo(0, k * 1.2);
    ctx.bezierCurveTo(-k * 1.3, k * 0.4, -k * 1.1, -k * 1.0, -k * 0.55, -k * 1.4);
    ctx.lineTo(-k * 0.2, -k * 0.6);
    ctx.lineTo(0, -k * 1.6);
    ctx.lineTo(k * 0.2, -k * 0.6);
    ctx.lineTo(k * 0.55, -k * 1.4);
    ctx.bezierCurveTo(k * 1.1, -k * 1.0, k * 1.3, k * 0.4, 0, k * 1.2);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = s * 0.02;
    ctx.beginPath(); ctx.moveTo(0, k * 1.2); ctx.lineTo(0, k * 2.2); ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function paintNeon(ctx, x, y, s, light) {
    ctx.fillStyle = light ? '#1b1830' : '#0a0912';
    ctx.fillRect(x, y, s, s);
    const g = ctx.createRadialGradient(x + s / 2, y + s / 2, 4, x + s / 2, y + s / 2, s * 0.75);
    g.addColorStop(0, light ? 'rgba(120,90,255,0.18)' : 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = light ? 'rgba(130,110,255,0.9)' : 'rgba(90,70,200,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 3, y + 3, s - 6, s - 6);
  }

  // ------------------------------------------------------------ temalar
  const THEMES = {
    klasik: {
      name: 'Klasik Ahşap',
      desc: 'Ceviz ve akçaağaç tahta, fildişi ve abanoz taşlar.',
      swatch: ['#e8cfa0', '#7b4a2a', '#f1e6cf', '#2b1c12'],
      bg: ['#2a1a10', '#0d0805'],
      fog: '#120b07',
      env: { top: '#fff1dc', bottom: '#2a1a10', panel: '#fff3e0' },
      hemi: ['#fff2dd', '#3a2414', 0.55], sun: ['#ffe2b8', 1.25], fill: ['#ffd9a8', 0.25],
      exposure: 0.98,
      square: (ctx, x, y, s, light, rand) =>
        paintWood(ctx, x, y, s, s, light ? '#e6cb98' : '#7a4727', light ? '#b98b55' : '#3e2010', rand, (x / s + y / s) % 2 === 0),
      frame: (ctx, size, rand) => paintWood(ctx, 0, 0, size, size, '#3b2314', '#170b05', rand, false),
      label: '#e8cfa0',
      white: () => new T.MeshPhysicalMaterial({ color: '#d9c49c', roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.35 }),
      outline: ['#3a2410', '#b88d5c'],
      black: () => new T.MeshPhysicalMaterial({ color: '#140c07', roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
      envPieces: [0.55, 0.22],
    },
    mermer: {
      name: 'Mermer Saray',
      desc: 'Beyaz ve yeşil mermer kareler, altın varaklı çerçeve.',
      swatch: ['#eeeae2', '#2f5446', '#f4f1ec', '#1d2124'],
      bg: ['#1c2b28', '#070b0a'],
      fog: '#0b1210',
      env: { top: '#ffffff', bottom: '#1d2b27', panel: '#ffffff' },
      hemi: ['#ffffff', '#1e2a26', 0.5], sun: ['#ffffff', 1.3], fill: ['#d6efe6', 0.3],
      exposure: 1.0,
      square: (ctx, x, y, s, light, rand) =>
        paintMarble(ctx, x, y, s, s, light ? '#ece8df' : '#2c5143', light ? '#8e8a80' : '#bfe0cf', rand, light ? 4 : 5),
      frame: (ctx, size) => {
        const g = ctx.createLinearGradient(0, 0, size, size);
        g.addColorStop(0, '#d9b25a'); g.addColorStop(0.5, '#a67c2e'); g.addColorStop(1, '#e8c879');
        ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
      },
      frameMetal: true,
      label: '#2a1d08',
      pieceMap: true,
      white: (tex) => new T.MeshPhysicalMaterial({ color: '#e8e2d6', map: tex.whiteMarble, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.12 }),
      outline: ['#1f2c27', '#8fa39a'], envPieces: [0.55, 0.5],
      black: (tex) => new T.MeshPhysicalMaterial({ color: '#ffffff', map: tex.blackMarble, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 }),
    },
    kristal: {
      name: 'Kristal',
      desc: 'Buzlu cam tahta, ışığı kıran saydam taşlar.',
      swatch: ['#dfe9f2', '#5f7690', '#e9f6ff', '#3b2a4f'],
      bg: ['#1b2534', '#06080d'],
      fog: '#0a0e15',
      env: { top: '#e8f4ff', bottom: '#151d2a', panel: '#ffffff' },
      hemi: ['#e8f4ff', '#18202c', 0.6], sun: ['#ffffff', 1.4], fill: ['#9fc4ff', 0.45],
      exposure: 1.1,
      square: (ctx, x, y, s, light) => {
        const g = ctx.createLinearGradient(x, y, x + s, y + s);
        if (light) { g.addColorStop(0, '#eef5fb'); g.addColorStop(1, '#c9d8e6'); }
        else { g.addColorStop(0, '#6d849e'); g.addColorStop(1, '#465a72'); }
        ctx.fillStyle = g; ctx.fillRect(x, y, s, s);
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
        ctx.strokeRect(x + 2, y + 2, s - 4, s - 4);
      },
      boardRough: 0.12, boardMetal: 0.15,
      frame: (ctx, size) => {
        const g = ctx.createLinearGradient(0, 0, size, 0);
        g.addColorStop(0, '#c7ced6'); g.addColorStop(0.5, '#8a96a3'); g.addColorStop(1, '#d5dbe1');
        ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
      },
      frameMetal: true,
      label: '#1a2330',
      outline: ['#15304d', '#d6c6f0'],
      white: () => new T.MeshPhysicalMaterial({ color: '#bfe3ff', roughness: 0.06, transmission: 0.7, thickness: 0.9, ior: 1.5, transparent: true, attenuationColor: new T.Color('#5aa7e6'), attenuationDistance: 1.2 }),
      envPieces: [1.0, 0.9],
      black: () => new T.MeshPhysicalMaterial({ color: '#6d4f96', roughness: 0.08, transmission: 0.75, thickness: 0.8, ior: 1.5, transparent: true, attenuationColor: new T.Color('#3a2357'), attenuationDistance: 0.8 }),
    },
    neon: {
      name: 'Neon Gece',
      desc: 'Karanlık ızgara, camgöbeği ve macenta ışıklı taşlar.',
      swatch: ['#1b1830', '#0a0912', '#22e4ff', '#ff3fd2'],
      bg: ['#140f2a', '#030207'],
      fog: '#05040b',
      env: { top: '#3b2e7a', bottom: '#020205', panel: '#7d6bff' },
      hemi: ['#6e5cff', '#05040b', 0.35], sun: ['#b9b0ff', 0.7], fill: ['#ff3fd2', 0.5],
      exposure: 1.15,
      square: (ctx, x, y, s, light) => paintNeon(ctx, x, y, s, light),
      boardEmissive: true,
      frame: (ctx, size) => { ctx.fillStyle = '#0b0a14'; ctx.fillRect(0, 0, size, size); },
      frameMetal: true,
      label: '#8f7dff',
      outline: ['#00161c', '#1c0016'],
      white: () => new T.MeshStandardMaterial({ color: '#0f2a33', emissive: '#22e4ff', emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.6 }),
      black: () => new T.MeshStandardMaterial({ color: '#33102c', emissive: '#ff3fd2', emissiveIntensity: 0.5, roughness: 0.25, metalness: 0.6 }),
      pointLights: [['#22e4ff', 6, 4], ['#ff3fd2', -6, -4]],
    },
    lale: {
      name: 'Lale Devri',
      desc: 'İznik çinisi kareler, altın ve kobalt taşlar.',
      swatch: ['#f3ead8', '#1f4e9c', '#d9b24c', '#1a2f6b'],
      bg: ['#13224a', '#050914'],
      fog: '#070d1c',
      env: { top: '#fff6e2', bottom: '#0f1a38', panel: '#fff0cc' },
      hemi: ['#fff4dc', '#0f1a38', 0.5], sun: ['#fff0d0', 1.3], fill: ['#7fb0ff', 0.3],
      exposure: 1.05,
      square: (ctx, x, y, s, light) =>
        paintTile(ctx, x, y, s, light ? '#f3ead8' : '#1f4e9c', light ? '#2a7f8f' : '#f3ead8', light ? '#c8432f' : '#40c0c8', light),
      boardRough: 0.25,
      frame: (ctx, size, rand) => paintWood(ctx, 0, 0, size, size, '#2a1810', '#0e0603', rand, false),
      label: '#d9b24c',
      outline: ['#3a2706', '#9fc0ff'],
      white: () => new T.MeshStandardMaterial({ color: '#e2bd5c', roughness: 0.28, metalness: 1 }),
      black: () => new T.MeshPhysicalMaterial({ color: '#1a3478', roughness: 0.22, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1 }),
    },
  };

  // ------------------------------------------------------------ taş geometrileri
  function lathe(points, seg = 48) {
    return new T.LatheGeometry(points.map(([r, y]) => new T.Vector2(r, y)), seg);
  }
  const BASE = [[0, 0], [0.36, 0], [0.37, 0.03], [0.37, 0.07], [0.34, 0.1], [0.3, 0.11], [0.3, 0.14], [0.26, 0.17]];

  function buildGeometries() {
    const G = {};
    G.p = [
      { g: lathe([...BASE, [0.2, 0.2], [0.15, 0.3], [0.11, 0.42], [0.1, 0.46], [0.17, 0.48], [0.17, 0.51], [0.1, 0.53], [0, 0.53]]) },
      { g: new T.SphereGeometry(0.15, 32, 20), y: 0.64 },
    ];
    G.r = [
      { g: lathe([...BASE, [0.24, 0.22], [0.21, 0.36], [0.2, 0.62], [0.26, 0.66], [0.28, 0.7], [0.28, 0.82], [0.2, 0.82], [0.2, 0.76], [0, 0.76]]) },
    ];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const box = new T.BoxGeometry(0.11, 0.1, 0.09);
      box.rotateY(-a);
      box.translate(Math.cos(a) * 0.235, 0.87, Math.sin(a) * 0.235);
      G.r.push({ g: box });
    }
    G.b = [
      { g: lathe([...BASE, [0.2, 0.22], [0.13, 0.42], [0.11, 0.56], [0.2, 0.6], [0.2, 0.63], [0.12, 0.65], [0.15, 0.7], [0.17, 0.78], [0.15, 0.88], [0.09, 0.96], [0.03, 0.99], [0, 0.99]]) },
      { g: new T.SphereGeometry(0.055, 20, 12), y: 1.03 },
    ];
    G.q = [
      { g: lathe([...BASE, [0.22, 0.22], [0.14, 0.45], [0.12, 0.7], [0.22, 0.75], [0.22, 0.78], [0.13, 0.8], [0.15, 0.86], [0.24, 1.02], [0.2, 1.04], [0.12, 1.0], [0, 1.0]]) },
      { g: new T.SphereGeometry(0.075, 20, 12), y: 1.1 },
    ];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const s = new T.SphereGeometry(0.04, 12, 8);
      s.translate(Math.cos(a) * 0.22, 1.04, Math.sin(a) * 0.22);
      G.q.push({ g: s });
    }
    G.k = [
      { g: lathe([...BASE, [0.23, 0.22], [0.15, 0.45], [0.13, 0.74], [0.23, 0.79], [0.23, 0.82], [0.14, 0.84], [0.16, 0.9], [0.23, 1.04], [0.18, 1.08], [0, 1.08]]) },
      { g: new T.BoxGeometry(0.07, 0.26, 0.07), y: 1.2 },
      { g: new T.BoxGeometry(0.2, 0.07, 0.07), y: 1.23 },
    ];
    // At: torna gövde + ekstrüde at başı silueti
    const sh = new T.Shape();
    sh.moveTo(-0.2, 0);
    sh.lineTo(0.22, 0);
    sh.quadraticCurveTo(0.12, 0.16, 0.14, 0.3);
    sh.lineTo(0.33, 0.42);
    sh.quadraticCurveTo(0.4, 0.47, 0.35, 0.53);
    sh.lineTo(0.2, 0.62);
    sh.quadraticCurveTo(0.14, 0.68, 0.12, 0.74);
    sh.lineTo(0.06, 0.84);
    sh.lineTo(0.0, 0.74);
    sh.quadraticCurveTo(-0.2, 0.7, -0.24, 0.42);
    sh.quadraticCurveTo(-0.26, 0.2, -0.2, 0);
    const head = new T.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.035, bevelSegments: 4, curveSegments: 18 });
    head.translate(0, 0, -0.1);
    G.n = [
      { g: lathe([...BASE, [0.22, 0.2], [0.2, 0.24], [0, 0.24]]) },
      { g: head, y: 0.2 },
    ];
    for (const k in G) for (const part of G[k]) part.g.computeVertexNormals();
    return G;
  }

  // ------------------------------------------------------------ ana sınıf
  class Board3D {
    constructor(container) {
      this.container = container;
      this.renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.outputEncoding = T.sRGBEncoding;
      this.renderer.toneMapping = T.ACESFilmicToneMapping;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = T.PCFSoftShadowMap;
      container.appendChild(this.renderer.domElement);
      this.renderer.domElement.setAttribute('aria-label', '3D satranç tahtası');

      this.scene = new T.Scene();
      this.camera = new T.PerspectiveCamera(38, 1, 0.1, 200);
      this.pmrem = new T.PMREMGenerator(this.renderer);

      this.geo = buildGeometries();
      this.pieces = new Map(); // kare -> mesh grubu
      this.captured = { w: [], b: [] };
      this.tweens = [];
      this.orientation = 'w';
      this.view = { theta: 0, phi: 0.78, radius: 1, zoom: 1 };
      this.viewTarget = null;
      this.selectedSq = null;
      this.onSquareClick = null;
      this.outlines = true;
      this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      this.root = new T.Group();
      this.scene.add(this.root);
      this.boardGroup = new T.Group();
      this.pieceGroup = new T.Group();
      this.hlGroup = new T.Group();
      this.arrowGroup = new T.Group();
      this.capGroup = new T.Group();
      this.root.add(this.boardGroup, this.pieceGroup, this.hlGroup, this.arrowGroup, this.capGroup);

      this._setupLights();
      this._setupInput();
      this._makeHighlightMaterials();
      this.setTheme('klasik');
      this.resize();
      window.addEventListener('resize', () => this.resize());
      if (window.ResizeObserver) new ResizeObserver(() => this.resize()).observe(container);
      this._loop = this._loop.bind(this);
      this.clock = new T.Clock();
      requestAnimationFrame(this._loop);
    }

    // -------------------------------------------------- sahne kurulumu
    _setupLights() {
      this.hemi = new T.HemisphereLight('#fff', '#333', 0.5);
      this.sun = new T.DirectionalLight('#fff', 1.2);
      this.sun.position.set(6, 9, 7.5);
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(2048, 2048);
      const sc = this.sun.shadow.camera;
      sc.left = -7; sc.right = 7; sc.top = 7; sc.bottom = -7; sc.near = 1; sc.far = 30;
      this.sun.shadow.bias = -0.0004;
      this.sun.shadow.normalBias = 0.02;
      this.sun.shadow.radius = 4;
      this.fill = new T.DirectionalLight('#fff', 0.3);
      this.fill.position.set(-6, 5, -5);
      this.scene.add(this.hemi, this.sun, this.fill);
      this.extraLights = [];
    }

    _envFor(theme) {
      const s = new T.Scene();
      const sphere = new T.Mesh(
        new T.SphereGeometry(20, 32, 16),
        new T.ShaderMaterial({
          side: T.BackSide,
          uniforms: { top: { value: new T.Color(theme.env.top) }, bottom: { value: new T.Color(theme.env.bottom) } },
          vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
          fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(normalize(vP).y*0.5+0.5,0.0,1.0); gl_FragColor = vec4(mix(bottom, top, pow(h,1.6)), 1.0); }',
        })
      );
      s.add(sphere);
      const panelMat = new T.MeshBasicMaterial({ color: theme.env.panel });
      const p1 = new T.Mesh(new T.PlaneGeometry(10, 4), panelMat);
      p1.position.set(0, 12, 6); p1.lookAt(0, 0, 0);
      const p2 = new T.Mesh(new T.PlaneGeometry(4, 8), panelMat);
      p2.position.set(-14, 6, -4); p2.lookAt(0, 0, 0);
      const p3 = new T.Mesh(new T.PlaneGeometry(4, 8), panelMat);
      p3.position.set(14, 4, -6); p3.lookAt(0, 0, 0);
      s.add(p1, p2, p3);
      const rt = this.pmrem.fromScene(s, 0.02);
      sphere.geometry.dispose(); sphere.material.dispose();
      return rt.texture;
    }

    setTheme(id) {
      const theme = THEMES[id] || THEMES.klasik;
      this.themeId = THEMES[id] ? id : 'klasik';
      this.theme = theme;
      const rand = rng(1234);

      // arka plan
      this.scene.background = canvasTex(512, (ctx, s) => {
        const g = ctx.createRadialGradient(s / 2, s * 0.35, s * 0.05, s / 2, s / 2, s * 0.75);
        g.addColorStop(0, theme.bg[0]); g.addColorStop(1, theme.bg[1]);
        ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
      });
      this.scene.fog = new T.Fog(theme.fog, 22, 48);
      if (this.envTex) this.envTex.dispose();
      this.envTex = this._envFor(theme);
      this.scene.environment = this.envTex;
      this.renderer.toneMappingExposure = theme.exposure;

      this.hemi.color.set(theme.hemi[0]); this.hemi.groundColor.set(theme.hemi[1]); this.hemi.intensity = theme.hemi[2];
      this.sun.color.set(theme.sun[0]); this.sun.intensity = theme.sun[1];
      this.fill.color.set(theme.fill[0]); this.fill.intensity = theme.fill[1];
      for (const l of this.extraLights) this.scene.remove(l);
      this.extraLights = [];
      for (const [c, x, z] of theme.pointLights || []) {
        const pl = new T.PointLight(c, 1.4, 16, 2);
        pl.position.set(x, 3, z);
        this.scene.add(pl);
        this.extraLights.push(pl);
      }

      this._buildBoard(theme, rand);

      // taş malzemeleri
      const tex = {};
      if (theme.pieceMap) {
        tex.whiteMarble = canvasTex(512, (ctx, s) => paintMarble(ctx, 0, 0, s, s, '#f4f1ec', '#9a958a', rng(7), 7));
        tex.blackMarble = canvasTex(512, (ctx, s) => paintMarble(ctx, 0, 0, s, s, '#1b1f22', '#c9c3b5', rng(9), 7));
      }
      if (this.mats) { this.mats.w.dispose(); this.mats.b.dispose(); }
      this.mats = { w: theme.white(tex), b: theme.black(tex) };
      const envI = theme.envPieces || [0.7, 0.45];
      this.mats.w.envMapIntensity = envI[0];
      this.mats.b.envMapIntensity = envI[1];
      if (this.outlineMats) { this.outlineMats.w.dispose(); this.outlineMats.b.dispose(); }
      const ol = theme.outline || ['#2a2018', '#a89a88'];
      this.outlineMats = { w: this._makeOutlineMat(ol[0]), b: this._makeOutlineMat(ol[1]) };
      for (const mesh of this.pieces.values()) this._applyMat(mesh);
      for (const c of ['w', 'b']) for (const mesh of this.captured[c]) this._applyMat(mesh);
    }

    _buildBoard(theme, rand) {
      for (const ch of this.boardGroup.children.slice()) {
        this.boardGroup.remove(ch);
        ch.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.map) m.map.dispose(); if (m.emissiveMap) m.emissiveMap.dispose(); m.dispose(); });
        });
      }
      const boardTex = canvasTex(1024, (ctx, size) => {
        const s = size / 8;
        for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
          theme.square(ctx, f * s, (7 - r) * s, s, isLightSq(f, r), rand);
        }
      });
      const topMat = new T.MeshStandardMaterial({
        map: boardTex,
        roughness: theme.boardRough !== undefined ? theme.boardRough : 0.45,
        metalness: theme.boardMetal || 0,
      });
      topMat.envMapIntensity = theme.boardEnv !== undefined ? theme.boardEnv : 0.5;
      if (theme.boardEmissive) { topMat.emissive = new T.Color('#ffffff'); topMat.emissiveMap = boardTex; topMat.emissiveIntensity = 0.55; }
      const top = new T.Mesh(new T.PlaneGeometry(8, 8), topMat);
      top.rotation.x = -Math.PI / 2;
      top.position.y = 0.002;
      top.receiveShadow = true;
      top.name = 'boardTop';
      this.boardTop = top;

      // çerçeve: kenar dokusu + koordinat yazıları
      const frameTex = canvasTex(1024, (ctx, size) => theme.frame(ctx, size, rand));
      const labelTex = canvasTex(1024, (ctx, size) => {
        theme.frame(ctx, size, rng(99));
        const u = size / 9.2;
        const off = u * 0.6;
        ctx.fillStyle = theme.label;
        ctx.font = `600 ${Math.round(u * 0.34)}px "Manrope", "Segoe UI", sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (let i = 0; i < 8; i++) {
          const file = 'abcdefgh'[i], rank = String(8 - i);
          const px = off + u * (i + 0.5);
          ctx.fillText(file, px, size - off / 2);
          ctx.fillText(file, px, off / 2);
          ctx.fillText(rank, off / 2, px);
          ctx.fillText(rank, size - off / 2, px);
        }
      });
      const frameMetal = theme.frameMetal ? 0.85 : 0.0;
      const frameRough = theme.frameMetal ? 0.32 : 0.55;
      const sideMat = new T.MeshStandardMaterial({ map: frameTex, metalness: frameMetal, roughness: frameRough });
      const topFrameMat = new T.MeshStandardMaterial({ map: labelTex, metalness: frameMetal * 0.8, roughness: frameRough });
      const frame = new T.Mesh(new T.BoxGeometry(9.2, 0.42, 9.2), [sideMat, sideMat, topFrameMat, sideMat, sideMat, sideMat]);
      frame.position.y = -0.21;
      frame.receiveShadow = true;
      frame.castShadow = true;

      // zemin
      const floor = new T.Mesh(
        new T.CircleGeometry(40, 64),
        new T.MeshStandardMaterial({ color: theme.fog, roughness: 1, envMapIntensity: 0.15 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.43;
      floor.receiveShadow = true;
      this.boardGroup.add(frame, top, floor);
    }

    _makeHighlightMaterials() {
      const m = (color, opacity) => new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
      this.hlMats = {
        selected: m('#ffd84a', 0.55),
        last: m('#ffe9a0', 0.32),
        target: m('#1d1d1d', 0.38),
        capture: m('#c0392b', 0.6),
        check: m('#ff2d2d', 0.6),
        hint: m('#3ecf8e', 0.45),
      };
      this.hlGeo = {
        square: new T.PlaneGeometry(0.96, 0.96),
        dot: new T.CircleGeometry(0.15, 32),
        ring: new T.RingGeometry(0.36, 0.46, 40),
        glow: new T.CircleGeometry(0.5, 40),
      };
      this.hl = { selected: [], last: [], targets: [], check: [], extra: [] };
    }

    // -------------------------------------------------- taşlar
    _applyMat(group) {
      const c = group.userData.color;
      group.traverse((o) => {
        if (!o.isMesh) return;
        if (o.userData.outline) { o.material = this.outlineMats[c]; o.visible = this.outlines; }
        else o.material = this.mats[c];
      });
    }

    // Ters çevrilmiş kabuk tekniğiyle kontur: taşı normalleri yönünde biraz şişirip yalnızca arka yüzünü çizer.
    _makeOutlineMat(color) {
      return new T.ShaderMaterial({
        side: T.BackSide,
        uniforms: { color: { value: new T.Color(color) }, thickness: { value: this.outlineWidth || 0.016 } },
        vertexShader: 'uniform float thickness; void main(){ vec3 p = position + normal * thickness; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
        fragmentShader: 'uniform vec3 color; void main(){ gl_FragColor = vec4(color, 1.0); }',
      });
    }

    setOutlines(on) {
      this.outlines = !!on;
      const all = [...this.pieces.values(), ...this.captured.w, ...this.captured.b];
      for (const g of all) g.traverse((o) => { if (o.userData.outline) o.visible = this.outlines; });
    }

    _makePiece(type, color) {
      const g = new T.Group();
      for (const part of this.geo[type]) {
        const mesh = new T.Mesh(part.g, this.mats[color]);
        if (part.y) mesh.position.y = part.y;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        g.add(mesh);
        const ol = new T.Mesh(part.g, this.outlineMats[color]);
        ol.userData.outline = true;
        ol.visible = this.outlines;
        if (part.y) ol.position.y = part.y;
        g.add(ol);
      }
      g.userData = { type, color };
      if (type === 'n') g.rotation.y = color === 'w' ? Math.PI : 0;
      if (type === 'b') g.rotation.y = color === 'w' ? 0 : Math.PI;
      g.scale.setScalar(0.92);
      return g;
    }

    _placeAt(group, sq) {
      const { x, z } = sqToXZ(sq);
      group.position.set(x, 0, z);
      group.userData.square = sq;
    }

    // chess.js board() dizisinden tüm taşları kur
    setPosition(board, capturedList) {
      this.tweens = this.tweens.filter((t) => t.keep);
      for (const g of this.pieces.values()) this.pieceGroup.remove(g);
      this.pieces.clear();
      for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
        const p = board[r][f];
        if (!p) continue;
        const g = this._makePiece(p.type, p.color);
        this._placeAt(g, p.square);
        this.pieceGroup.add(g);
        this.pieces.set(p.square, g);
      }
      this._rebuildCaptured(capturedList || { w: [], b: [] });
      this.selectedSq = null;
    }

    _rebuildCaptured(list) {
      for (const c of ['w', 'b']) {
        for (const g of this.captured[c]) this.capGroup.remove(g);
        this.captured[c] = [];
        for (const type of list[c]) {
          const g = this._makePiece(type, c);
          this.capGroup.add(g);
          this.captured[c].push(g);
          const p = this._capSlot(c, this.captured[c].length - 1);
          g.position.copy(p);
          g.scale.setScalar(0.62);
        }
      }
    }

    // Alınan taşlar tahtanın iki yanına dizilir
    _capSlot(color, i) {
      const side = color === 'b' ? 1 : -1; // siyah taşlar (beyazın aldıkları) sağda
      const col = Math.floor(i / 8), row = i % 8;
      return new T.Vector3(side * (5.05 + col * 0.55), -0.42, side * (3.5 - row * 0.62) * 1);
    }

    _tween(obj, to, dur, opts = {}) {
      if (this.reducedMotion) dur = Math.min(dur, 60);
      const from = obj.position.clone();
      return new Promise((resolve) => {
        this.tweens.push({
          obj, from, to: to.clone(), dur, t0: performance.now(), arc: opts.arc || 0, resolve,
          scaleTo: opts.scaleTo, scaleFrom: obj.scale.x,
        });
      });
    }

    // chess.js verbose hamlesini canlandır
    async animateMove(m) {
      this.setSelected(null);
      const mover = this.pieces.get(m.from);
      if (!mover) return;
      const jobs = [];
      let capSq = null;
      if (m.flags.indexOf('e') >= 0) capSq = m.to[0] + m.from[1];
      else if (m.captured) capSq = m.to;
      if (capSq) {
        const victim = this.pieces.get(capSq);
        if (victim) {
          this.pieces.delete(capSq);
          this.pieceGroup.remove(victim);
          this.capGroup.add(victim);
          const c = victim.userData.color;
          this.captured[c].push(victim);
          const slot = this._capSlot(c, this.captured[c].length - 1);
          jobs.push(this._tween(victim, slot, 520, { arc: 1.4, scaleTo: 0.62 }));
        }
      }
      this.pieces.delete(m.from);
      const { x, z } = sqToXZ(m.to);
      const dist = Math.hypot(mover.position.x - x, mover.position.z - z);
      const arc = m.piece === 'n' ? 0.9 : Math.min(0.5, 0.12 + dist * 0.06);
      jobs.push(this._tween(mover, new T.Vector3(x, 0, z), 260 + dist * 45, { arc }));
      mover.userData.square = m.to;
      this.pieces.set(m.to, mover);

      if (m.flags.indexOf('k') >= 0 || m.flags.indexOf('q') >= 0) {
        const rank = m.from[1];
        const rf = (m.flags.indexOf('k') >= 0 ? 'h' : 'a') + rank;
        const rt = (m.flags.indexOf('k') >= 0 ? 'f' : 'd') + rank;
        const rook = this.pieces.get(rf);
        if (rook) {
          this.pieces.delete(rf);
          const p = sqToXZ(rt);
          jobs.push(this._tween(rook, new T.Vector3(p.x, 0, p.z), 380, { arc: 0.35 }));
          rook.userData.square = rt;
          this.pieces.set(rt, rook);
        }
      }
      await Promise.all(jobs);
      if (m.promotion) {
        this.pieceGroup.remove(mover);
        const np = this._makePiece(m.promotion, m.color);
        this._placeAt(np, m.to);
        this.pieceGroup.add(np);
        this.pieces.set(m.to, np);
        np.scale.setScalar(0.2);
        this.tweens.push({ obj: np, from: np.position.clone(), to: np.position.clone(), dur: 300, t0: performance.now(), arc: 0, resolve: () => {}, scaleTo: 0.92, scaleFrom: 0.2 });
      }
    }

    // -------------------------------------------------- vurgular
    _clearHl(key) {
      for (const m of this.hl[key]) this.hlGroup.remove(m);
      this.hl[key] = [];
    }
    _addHl(key, geo, mat, sq, y = 0.006) {
      const mesh = new T.Mesh(geo, mat);
      const { x, z } = sqToXZ(sq);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y, z);
      mesh.renderOrder = 2;
      this.hlGroup.add(mesh);
      this.hl[key].push(mesh);
      return mesh;
    }

    setSelected(sq) {
      this._clearHl('selected');
      const prev = this.selectedSq && this.pieces.get(this.selectedSq);
      if (prev) prev.position.y = 0;
      this.selectedSq = sq;
      if (sq) this._addHl('selected', this.hlGeo.square, this.hlMats.selected, sq, 0.007);
    }

    setTargets(list) {
      this._clearHl('targets');
      for (const t of list || []) {
        if (t.capture) this._addHl('targets', this.hlGeo.ring, this.hlMats.capture, t.sq, 0.009);
        else this._addHl('targets', this.hlGeo.dot, this.hlMats.target, t.sq, 0.009);
      }
    }

    setLastMove(from, to) {
      this._clearHl('last');
      if (from) this._addHl('last', this.hlGeo.square, this.hlMats.last, from, 0.005);
      if (to) this._addHl('last', this.hlGeo.square, this.hlMats.last, to, 0.005);
    }

    setCheck(sq) {
      this._clearHl('check');
      if (sq) this._addHl('check', this.hlGeo.glow, this.hlMats.check, sq, 0.008);
    }

    setHintSquares(list) {
      this._clearHl('extra');
      for (const sq of list || []) this._addHl('extra', this.hlGeo.square, this.hlMats.hint, sq, 0.006);
    }

    // Oklar: [{from, to, color}]
    setArrows(list) {
      for (const ch of this.arrowGroup.children.slice()) {
        this.arrowGroup.remove(ch);
        ch.geometry.dispose();
        ch.material.dispose();
      }
      for (const a of list || []) {
        const p1 = sqToXZ(a.from), p2 = sqToXZ(a.to);
        const dx = p2.x - p1.x, dz = p2.z - p1.z;
        const len = Math.hypot(dx, dz);
        const headL = 0.42, w = 0.11, hw = 0.3;
        const shaft = len - headL - 0.08;
        const s = new T.Shape();
        s.moveTo(0, -w); s.lineTo(shaft, -w); s.lineTo(shaft, -hw); s.lineTo(shaft + headL, 0);
        s.lineTo(shaft, hw); s.lineTo(shaft, w); s.lineTo(0, w); s.lineTo(0, -w);
        const geo = new T.ShapeGeometry(s);
        const mat = new T.MeshBasicMaterial({ color: a.color || '#3ecf8e', transparent: true, opacity: a.opacity || 0.78, depthWrite: false, side: T.DoubleSide });
        const mesh = new T.Mesh(geo, mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.rotation.z = Math.atan2(-dz, dx);
        mesh.position.set(p1.x, 0.03 + (a.layer || 0) * 0.004, p1.z);
        mesh.renderOrder = 3;
        this.arrowGroup.add(mesh);
      }
    }

    clearMarks() {
      this.setSelected(null);
      this.setTargets([]);
      this.setHintSquares([]);
      this.setArrows([]);
    }

    // -------------------------------------------------- kamera
    setOrientation(color, animate = true) {
      this.orientation = color;
      const theta = color === 'w' ? 0 : Math.PI;
      this.setView({ theta, phi: 0.78, zoom: 1 }, animate);
    }

    setView(v, animate = true) {
      const target = Object.assign({}, this.view, v);
      if (!animate || this.reducedMotion) { Object.assign(this.view, target); this.viewTarget = null; }
      else {
        // en kısa yoldan dön
        let d = target.theta - this.view.theta;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        target.theta = this.view.theta + d;
        this.viewTarget = target;
      }
    }

    preset(name) {
      const base = this.orientation === 'w' ? 0 : Math.PI;
      if (name === 'top') this.setView({ theta: base, phi: 0.02, zoom: 1.0 });
      else if (name === 'side') this.setView({ theta: base + Math.PI / 2, phi: 0.95, zoom: 0.95 });
      else if (name === 'low') this.setView({ theta: base + 0.35, phi: 1.12, zoom: 0.82 });
      else this.setView({ theta: base, phi: 0.78, zoom: 1 });
    }

    _fitRadius() {
      const aspect = this.camera.aspect;
      const t = Math.tan(T.MathUtils.degToRad(this.camera.fov / 2));
      const needW = (aspect < 1 ? 4.75 : 6.1) / (t * aspect);
      const needH = 5.6 / t;
      return Math.max(needW, needH * 0.92);
    }

    _updateCamera() {
      const v = this.view;
      const r = this._fitRadius() * v.zoom;
      const sinP = Math.sin(v.phi);
      this.camera.position.set(r * sinP * Math.sin(v.theta), r * Math.cos(v.phi), r * sinP * Math.cos(v.theta));
      this.camera.up.set(0, 1, 0);
      if (v.phi < 0.05) this.camera.up.set(-Math.sin(v.theta), 0, -Math.cos(v.theta));
      this.camera.lookAt(0, -0.2, 0);
    }

    resize() {
      const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.compact = w < 700;
      this.outlineWidth = this.compact ? 0.024 : 0.017;
      if (this.outlineMats) for (const c of ['w', 'b']) this.outlineMats[c].uniforms.thickness.value = this.outlineWidth;
    }

    // -------------------------------------------------- girdi
    _setupInput() {
      const el = this.renderer.domElement;
      el.style.touchAction = 'none';
      const pointers = new Map();
      let drag = null, pinch = null;
      this.raycaster = new T.Raycaster();

      el.addEventListener('pointerdown', (e) => {
        el.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, moved: false, theta: this.view.theta, phi: this.view.phi, button: e.button };
        if (pointers.size === 2) {
          const [a, b] = [...pointers.values()];
          pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.view.zoom };
          drag = null;
        }
      });
      el.addEventListener('pointermove', (e) => {
        if (!pointers.has(e.pointerId)) return;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch && pointers.size === 2) {
          const [a, b] = [...pointers.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          this.view.zoom = T.MathUtils.clamp(pinch.zoom * (pinch.d / d), 0.55, 1.8);
          this.viewTarget = null;
          return;
        }
        if (!drag) return;
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) > 7) drag.moved = true;
        if (drag.moved) {
          this.viewTarget = null;
          this.view.theta = drag.theta - dx * 0.006;
          this.view.phi = T.MathUtils.clamp(drag.phi - dy * 0.005, 0.02, 1.3);
          el.style.cursor = 'grabbing';
        }
      });
      const end = (e) => {
        if (!pointers.has(e.pointerId)) return;
        pointers.delete(e.pointerId);
        if (pointers.size < 2) pinch = null;
        if (drag && !drag.moved && pointers.size === 0 && drag.button === 0) this._click(e);
        if (pointers.size === 0) drag = null;
        el.style.cursor = '';
      };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); drag = null; pinch = null; });
      el.addEventListener('wheel', (e) => {
        e.preventDefault();
        this.viewTarget = null;
        this.view.zoom = T.MathUtils.clamp(this.view.zoom * (1 + e.deltaY * 0.0012), 0.55, 1.8);
      }, { passive: false });
      el.addEventListener('contextmenu', (e) => e.preventDefault());
      el.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse' || pointers.size) return;
        const sq = this._pick(e);
        el.style.cursor = sq && this.isClickable && this.isClickable(sq) ? 'pointer' : '';
      });
    }

    _pick(e) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const ndc = new T.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      this.raycaster.setFromCamera(ndc, this.camera);
      const hits = this.raycaster.intersectObjects(this.pieceGroup.children, true);
      if (hits.length) {
        let o = hits[0].object;
        while (o && !o.userData.square) o = o.parent;
        if (o) return o.userData.square;
      }
      const bh = this.raycaster.intersectObject(this.boardTop, false);
      if (bh.length) return xzToSq(bh[0].point.x, bh[0].point.z);
      return null;
    }

    _click(e) {
      const sq = this._pick(e);
      if (sq && this.onSquareClick) this.onSquareClick(sq);
    }

    // -------------------------------------------------- döngü
    _loop(now) {
      requestAnimationFrame(this._loop);
      const t = performance.now();
      // geçişler
      this.tweens = this.tweens.filter((tw) => {
        const k = Math.min(1, (t - tw.t0) / tw.dur);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        tw.obj.position.lerpVectors(tw.from, tw.to, e);
        tw.obj.position.y += Math.sin(Math.PI * k) * tw.arc;
        if (tw.scaleTo) tw.obj.scale.setScalar(tw.scaleFrom + (tw.scaleTo - tw.scaleFrom) * e);
        if (k >= 1) { tw.resolve(); return false; }
        return true;
      });
      // seçili taşı hafifçe kaldır
      if (this.selectedSq) {
        const p = this.pieces.get(this.selectedSq);
        if (p && !this.tweens.some((tw) => tw.obj === p)) p.position.y = 0.12 + Math.sin(t / 260) * 0.03;
      }
      // kamera geçişi
      if (this.viewTarget) {
        const v = this.view, g = this.viewTarget;
        const a = 0.12;
        v.theta += (g.theta - v.theta) * a;
        v.phi += (g.phi - v.phi) * a;
        v.zoom += (g.zoom - v.zoom) * a;
        if (Math.abs(g.theta - v.theta) + Math.abs(g.phi - v.phi) + Math.abs(g.zoom - v.zoom) < 0.001) {
          Object.assign(v, g); this.viewTarget = null;
        }
      }
      this._updateCamera();
      this.renderer.render(this.scene, this.camera);
    }
  }

  window.Board3D = Board3D;
  window.BOARD_THEMES = THEMES;
})();
