/* Ömer Mat — online çok oyunculu
 * Kendi sunucumuz yok: hamleler herkese açık bir MQTT (WebSocket) mesaj sunucusu üzerinden iletilir.
 * Odanın son durumu "retained" mesaj olarak saklanır; böylece geç katılan ya da sayfayı yenileyen
 * oyuncu kaldığı yerden devam eder. Konu adı rastgele oda koduyla oluşturulur.
 *
 * Konular:
 *   omermat/v1/<KOD>/state          oyun durumu (JSON, retained)
 *   omermat/v1/<KOD>/presence/<id>  "1" bağlı / "0" ayrıldı (retained + last will)
 */
(function () {
  'use strict';
  const DEFAULT_BROKERS = [
    'wss://broker.hivemq.com:8884/mqtt',
    'wss://broker.emqx.io:8084/mqtt',
    'wss://test.mosquitto.org:8081/mqtt',
  ];
  const PREFIX = 'omermat/v1/';
  const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

  function brokers() {
    // Geliştirme/test için: ?broker=ws://localhost:8888
    try {
      const b = new URLSearchParams(location.search).get('broker');
      if (b) return [b];
    } catch (e) { /* yok say */ }
    return DEFAULT_BROKERS;
  }

  function randomString(n, alphabet = ALPHABET) {
    const a = new Uint32Array(n);
    (window.crypto || window.msCrypto).getRandomValues(a);
    let s = '';
    for (let i = 0; i < n; i++) s += alphabet[a[i] % alphabet.length];
    return s;
  }

  const newCode = () => randomString(6);
  const normalizeCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

  function playerId() {
    let id = null;
    try { id = localStorage.getItem('omermat:pid'); } catch (e) { /* gizli pencere */ }
    if (!id) {
      id = randomString(12, 'abcdefghijklmnopqrstuvwxyz0123456789');
      try { localStorage.setItem('omermat:pid', id); } catch (e) { /* yok say */ }
    }
    return id;
  }

  class Room {
    constructor({ code, brokerIdx, me, onState, onPresence, onStatus }) {
      this.code = code;
      this.brokerIdx = brokerIdx;
      this.me = me;
      this.onState = onState || (() => {});
      this.onPresence = onPresence || (() => {});
      this.onStatus = onStatus || (() => {});
      this.base = PREFIX + code;
      this.gotState = false;
      this.closed = false;
    }

    get urls() { return brokers(); }

    _try(url) {
      return new Promise((resolve, reject) => {
        if (!window.mqtt) { reject(new Error('mqtt kütüphanesi yok')); return; }
        const client = window.mqtt.connect(url, {
          clientId: 'om_' + this.me.id + '_' + randomString(4, 'abcdef0123456789'),
          clean: true,
          connectTimeout: 7000,
          reconnectPeriod: 0,
          keepalive: 30,
          will: { topic: this.base + '/presence/' + this.me.id, payload: '0', qos: 1, retain: true },
        });
        const fail = (e) => { client.end(true); reject(e || new Error('bağlanamadı')); };
        const timer = setTimeout(() => fail(new Error('zaman aşımı')), 8000);
        client.once('connect', () => { clearTimeout(timer); resolve(client); });
        client.once('error', (e) => { clearTimeout(timer); fail(e); });
      });
    }

    // brokerIdx verilmişse yalnızca o sunucu denenir (iki oyuncu aynı sunucuda olmalı).
    async connect() {
      const urls = this.urls;
      const order = this.brokerIdx !== null && this.brokerIdx !== undefined && urls[this.brokerIdx]
        ? [this.brokerIdx] : urls.map((_, i) => i);
      let lastErr;
      for (const i of order) {
        if (this.closed) throw new Error('kapalı');
        try {
          this.onStatus('connecting');
          const client = await this._try(urls[i]);
          this.brokerIdx = i;
          this._attach(client);
          return i;
        } catch (e) { lastErr = e; }
      }
      this.onStatus('failed');
      throw lastErr || new Error('bağlanamadı');
    }

    _attach(client) {
      this.client = client;
      client.options.reconnectPeriod = 3000; // bağlandıktan sonra kopmalarda otomatik yeniden bağlan
      const subscribe = () => {
        client.subscribe([this.base + '/state', this.base + '/presence/+'], { qos: 1 });
        client.publish(this.base + '/presence/' + this.me.id, '1', { qos: 1, retain: true });
        this.onStatus('connected');
      };
      subscribe();
      client.on('connect', subscribe);
      client.on('reconnect', () => this.onStatus('reconnecting'));
      client.on('offline', () => this.onStatus('offline'));
      client.on('message', (topic, payload) => {
        const text = payload ? payload.toString() : '';
        if (topic === this.base + '/state') {
          if (!text) return;
          let st;
          try { st = JSON.parse(text); } catch (e) { return; }
          this.gotState = true;
          this.onState(st);
        } else if (topic.startsWith(this.base + '/presence/')) {
          this.onPresence(topic.slice((this.base + '/presence/').length), text === '1');
        }
      });
    }

    publishState(st) {
      if (!this.client) return;
      this.client.publish(this.base + '/state', JSON.stringify(st), { qos: 1, retain: true });
    }

    leave() {
      this.closed = true;
      if (!this.client) return;
      try {
        this.client.publish(this.base + '/presence/' + this.me.id, '0', { qos: 1, retain: true }, () => this.client.end());
        setTimeout(() => this.client && this.client.end(true), 1500);
      } catch (e) { /* yok say */ }
    }
  }

  window.OmerOnline = { Room, newCode, normalizeCode, playerId, brokers };
})();
