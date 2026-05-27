/**
 * inject.js — Diinjeksi ke dalam page context GeoGuessr
 * Berjalan di scope halaman, sehingga bisa akses window.google, fetch, XHR
 */
(function () {
  'use strict';

  const send = (type, payload) =>
    window.dispatchEvent(new CustomEvent('__geo_detector__', { detail: { type, payload } }));

  // ─── 1. Intercept fetch ────────────────────────────────────────────────────
  const _fetch = window.fetch;
  window.fetch = async function (...args) {
    const res = await _fetch.apply(this, args);
    try {
      const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
      // GeoGuessr API endpoints yang mengandung koordinat ronde
      if (/geoguessr\.com\/api\/(v3\/(games|challenges)|v4\/(games|feeds\/map))/.test(url)) {
        const clone = res.clone();
        clone.json().then(data => {
          const loc = extractFromAPI(data);
          if (loc) send('api_location', loc);
        }).catch(() => {});
      }
    } catch (_) {}
    return res;
  };

  // ─── 2. Intercept XMLHttpRequest ──────────────────────────────────────────
  const _open = XMLHttpRequest.prototype.open;
  const _send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__url = url;
    return _open.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener('load', function () {
      try {
        if (/geoguessr\.com\/api/.test(this.__url || '')) {
          const data = JSON.parse(this.responseText);
          const loc = extractFromAPI(data);
          if (loc) send('api_location', loc);
        }
      } catch (_) {}
    });
    return _send.apply(this, args);
  };

  // ─── 3. Hook Google Street View panorama ──────────────────────────────────
  let svHooked = false;
  function hookStreetView() {
    if (svHooked || !window.google?.maps?.StreetViewPanorama) return;
    svHooked = true;

    const proto = window.google.maps.StreetViewPanorama.prototype;

    // Hook setPosition
    const _setPos = proto.setPosition;
    proto.setPosition = function (latLng) {
      const result = _setPos.apply(this, arguments);
      try {
        const pos = typeof latLng?.lat === 'function'
          ? { lat: latLng.lat(), lng: latLng.lng() }
          : { lat: latLng?.lat, lng: latLng?.lng };
        if (pos.lat && pos.lng) send('sv_position', pos);
      } catch (_) {}
      return result;
    };

    // Hook setPano
    const _setPano = proto.setPano;
    proto.setPano = function (panoId) {
      const result = _setPano.apply(this, arguments);
      try {
        setTimeout(() => {
          const pos = this.getPosition?.();
          if (pos) send('sv_position', { lat: pos.lat(), lng: pos.lng() });
        }, 300);
      } catch (_) {}
      return result;
    };
  }

  // Polling untuk hook Street View saat google maps dimuat
  const svInterval = setInterval(() => {
    hookStreetView();
    if (svHooked) clearInterval(svInterval);
  }, 500);

  // ─── 4. Scan Next.js / Redux state ────────────────────────────────────────
  function scanNextData() {
    try {
      const d = window.__NEXT_DATA__?.props?.pageProps;
      if (!d) return;
      const loc = extractFromAPI(d);
      if (loc) send('api_location', loc);
    } catch (_) {}
  }
  setTimeout(scanNextData, 1000);
  setTimeout(scanNextData, 3000);

  // ─── 5. Watch URL changes (SPA navigation) ────────────────────────────────
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      send('url_change', { url: lastUrl });
      setTimeout(scanNextData, 800);
    }
  }).observe(document, { subtree: true, childList: true });

  // ─── Helpers ──────────────────────────────────────────────────────────────
  function extractFromAPI(data) {
    if (!data) return null;

    // Format: { rounds: [{ lat, lng }], currentRoundNumber }
    if (Array.isArray(data.rounds)) {
      const idx = (data.currentRoundNumber ?? data.round ?? 1) - 1;
      const r = data.rounds[Math.max(0, idx)];
      if (r?.lat && r?.lng) return { lat: r.lat, lng: r.lng, source: 'rounds' };
    }

    // Format: { player: { guesses: [], ... } }
    if (data.player?.guesses) {
      const rounds = data.rounds;
      const idx = data.player.guesses.length;
      const r = rounds?.[idx];
      if (r?.lat && r?.lng) return { lat: r.lat, lng: r.lng, source: 'rounds_player' };
    }

    // Format: { lat, lng } langsung
    if (typeof data.lat === 'number' && typeof data.lng === 'number')
      return { lat: data.lat, lng: data.lng, source: 'direct' };

    // Format GeoGuessr v4: { game: { rounds: [...] } }
    if (data.game?.rounds) return extractFromAPI(data.game);

    // Rekursif cari di nested object (max 3 level)
    for (const key of Object.keys(data)) {
      if (typeof data[key] === 'object' && data[key] !== null && !Array.isArray(data[key])) {
        const found = extractFromAPIShallow(data[key]);
        if (found) return found;
      }
    }

    return null;
  }

  function extractFromAPIShallow(data) {
    if (!data) return null;
    if (Array.isArray(data.rounds)) {
      const idx = (data.currentRoundNumber ?? 1) - 1;
      const r = data.rounds[Math.max(0, idx)];
      if (r?.lat && r?.lng) return { lat: r.lat, lng: r.lng, source: 'nested_rounds' };
    }
    if (typeof data.lat === 'number' && typeof data.lng === 'number')
      return { lat: data.lat, lng: data.lng, source: 'nested_direct' };
    return null;
  }

  send('inject_ready', { ts: Date.now() });
})();
