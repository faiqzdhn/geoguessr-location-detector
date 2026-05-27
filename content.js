/**
 * content.js — Content script GeoGuessr Location Detector
 * Meng-inject inject.js ke page context, membuat overlay HUD, mengelola state.
 */
(function () {
  'use strict';

  // ─── Inject page script ───────────────────────────────────────────────────
  function injectScript(file) {
    const s = document.createElement('script');
    s.src = chrome.runtime.getURL(file);
    s.onload = () => s.remove();
    (document.head || document.documentElement).appendChild(s);
  }
  injectScript('inject.js');

  // ─── State ────────────────────────────────────────────────────────────────
  let state = {
    lat: null,
    lng: null,
    country: null,
    region: null,
    loading: false,
    visible: true,
    minimized: false,
    source: null,
    lastUpdate: null,
    history: []   // [{lat, lng, country, ts}]
  };

  // ─── Overlay DOM ──────────────────────────────────────────────────────────
  let overlay = null;

  function createOverlay() {
    if (document.getElementById('geo-detector-hud')) return;

    overlay = document.createElement('div');
    overlay.id = 'geo-detector-hud';
    overlay.innerHTML = `
      <div class="gd-header">
        <span class="gd-icon">◈</span>
        <span class="gd-title">LOCATION DETECTOR</span>
        <div class="gd-controls">
          <button class="gd-btn" id="gd-minimize" title="Minimize">─</button>
          <button class="gd-btn" id="gd-toggle" title="Hide (Alt+G)">✕</button>
        </div>
      </div>
      <div class="gd-body" id="gd-body">
        <div class="gd-status" id="gd-status">
          <span class="gd-dot idle" id="gd-dot"></span>
          <span id="gd-status-text">Menunggu game dimulai…</span>
        </div>
        <div class="gd-coords" id="gd-coords" style="display:none">
          <div class="gd-coord-row">
            <span class="gd-label">LAT</span>
            <span class="gd-value" id="gd-lat">—</span>
          </div>
          <div class="gd-coord-row">
            <span class="gd-label">LNG</span>
            <span class="gd-value" id="gd-lng">—</span>
          </div>
          <div class="gd-divider"></div>
          <div class="gd-coord-row gd-location-row">
            <span class="gd-label">LOC</span>
            <span class="gd-value gd-location" id="gd-location">…</span>
          </div>
        </div>
        <div class="gd-actions" id="gd-actions" style="display:none">
          <a id="gd-maps-link" class="gd-action-btn" target="_blank" rel="noopener">
            <span>🗺</span> Google Maps
          </a>
          <button class="gd-action-btn" id="gd-copy">
            <span>⎘</span> Copy
          </button>
        </div>
        <div class="gd-history" id="gd-history" style="display:none">
          <div class="gd-history-title">RIWAYAT RONDE</div>
          <div id="gd-history-list"></div>
        </div>
        <div class="gd-source" id="gd-source"></div>
      </div>
    `;
    document.body.appendChild(overlay);

    // Make draggable
    makeDraggable(overlay, overlay.querySelector('.gd-header'));

    // Controls
    document.getElementById('gd-minimize').addEventListener('click', () => {
      state.minimized = !state.minimized;
      document.getElementById('gd-body').style.display = state.minimized ? 'none' : '';
      document.getElementById('gd-minimize').textContent = state.minimized ? '▢' : '─';
    });

    document.getElementById('gd-toggle').addEventListener('click', hideOverlay);

    document.getElementById('gd-copy').addEventListener('click', () => {
      if (state.lat == null) return;
      const txt = `${state.lat.toFixed(6)}, ${state.lng.toFixed(6)}`;
      navigator.clipboard.writeText(txt).then(() => {
        const btn = document.getElementById('gd-copy');
        btn.innerHTML = '<span>✓</span> Copied!';
        setTimeout(() => { btn.innerHTML = '<span>⎘</span> Copy'; }, 1500);
      });
    });
  }

  function hideOverlay() {
    state.visible = false;
    if (overlay) overlay.style.display = 'none';
    showToggleBadge();
  }

  function showToggleBadge() {
    let badge = document.getElementById('geo-detector-badge');
    if (!badge) {
      badge = document.createElement('button');
      badge.id = 'geo-detector-badge';
      badge.title = 'Tampilkan GeoDetector (Alt+G)';
      badge.innerHTML = '◈';
      badge.addEventListener('click', () => {
        state.visible = true;
        overlay.style.display = '';
        badge.remove();
      });
      document.body.appendChild(badge);
    }
  }

  // Keyboard shortcut Alt+G
  document.addEventListener('keydown', (e) => {
    if (e.altKey && e.key.toLowerCase() === 'g') {
      state.visible = !state.visible;
      if (overlay) overlay.style.display = state.visible ? '' : 'none';
      const badge = document.getElementById('geo-detector-badge');
      if (state.visible && badge) badge.remove();
      if (!state.visible) showToggleBadge();
    }
  });

  // ─── Update UI ─────────────────────────────────────────────────────────────
  function updateOverlay() {
    if (!overlay) return;

    const dot = document.getElementById('gd-dot');
    const statusText = document.getElementById('gd-status-text');
    const coords = document.getElementById('gd-coords');
    const actions = document.getElementById('gd-actions');
    const historyEl = document.getElementById('gd-history');

    if (state.loading) {
      dot.className = 'gd-dot loading';
      statusText.textContent = 'Memuat lokasi…';
      return;
    }

    if (state.lat == null) {
      dot.className = 'gd-dot idle';
      statusText.textContent = 'Menunggu game dimulai…';
      coords.style.display = 'none';
      actions.style.display = 'none';
      historyEl.style.display = 'none';
      return;
    }

    // Has location
    dot.className = 'gd-dot active';
    statusText.textContent = 'Lokasi terdeteksi';
    coords.style.display = '';
    actions.style.display = '';

    document.getElementById('gd-lat').textContent = state.lat.toFixed(6);
    document.getElementById('gd-lng').textContent = state.lng.toFixed(6);

    const locEl = document.getElementById('gd-location');
    if (state.country) {
      locEl.textContent = state.region
        ? `${state.region}, ${state.country}`
        : state.country;
      locEl.style.color = 'var(--accent)';
    } else {
      locEl.textContent = 'Memuat…';
      locEl.style.color = 'var(--text-dim)';
    }

    // Maps link
    const mapsLink = document.getElementById('gd-maps-link');
    mapsLink.href = `https://www.google.com/maps?q=${state.lat},${state.lng}&z=8`;

    // Source
    document.getElementById('gd-source').textContent = state.source
      ? `src: ${state.source}`
      : '';

    // History
    if (state.history.length > 0) {
      historyEl.style.display = '';
      const list = document.getElementById('gd-history-list');
      list.innerHTML = state.history.slice(-5).reverse().map((h, i) => `
        <a class="gd-history-item" href="https://www.google.com/maps?q=${h.lat},${h.lng}&z=8" target="_blank" rel="noopener">
          <span class="gd-history-num">${state.history.length - i}</span>
          <span class="gd-history-loc">${h.country || `${h.lat.toFixed(3)}, ${h.lng.toFixed(3)}`}</span>
          <span class="gd-history-coords">${h.lat.toFixed(4)}, ${h.lng.toFixed(4)}</span>
        </a>
      `).join('');
    }
  }

  // ─── Reverse Geocoding ────────────────────────────────────────────────────
  let geocodeDebounce = null;
  function reverseGeocode(lat, lng) {
    clearTimeout(geocodeDebounce);
    state.country = null;
    state.region = null;
    geocodeDebounce = setTimeout(async () => {
      try {
        const r = await fetch(
          `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&zoom=8`,
          { headers: { 'Accept-Language': 'en' } }
        );
        const data = await r.json();
        state.country = data.address?.country || data.display_name?.split(',').pop()?.trim() || null;
        state.region = data.address?.state || data.address?.region || null;
        updateOverlay();
      } catch (_) {
        state.country = 'Unknown';
        updateOverlay();
      }
    }, 400);
  }

  // ─── Handle location updates ──────────────────────────────────────────────
  function onLocationDetected(lat, lng, source) {
    // Deduplicate — jangan update kalau koordinat sama persis
    if (state.lat === lat && state.lng === lng) return;

    // Jika lokasi berubah signifikan → tambah ke history
    if (state.lat !== null) {
      const dist = Math.sqrt(
        Math.pow(lat - state.lat, 2) + Math.pow(lng - state.lng, 2)
      );
      if (dist > 0.01) {
        state.history.push({ lat: state.lat, lng: state.lng, country: state.country, ts: state.lastUpdate });
      }
    }

    state.lat = lat;
    state.lng = lng;
    state.source = source;
    state.lastUpdate = Date.now();
    state.loading = false;

    updateOverlay();
    reverseGeocode(lat, lng);
  }

  // ─── Listen events dari inject.js ─────────────────────────────────────────
  window.addEventListener('__geo_detector__', (e) => {
    const { type, payload } = e.detail;

    switch (type) {
      case 'inject_ready':
        console.log('[GeoDetector] Injected script ready');
        break;

      case 'api_location':
        if (payload?.lat && payload?.lng)
          onLocationDetected(payload.lat, payload.lng, payload.source || 'api');
        break;

      case 'sv_position':
        if (payload?.lat && payload?.lng)
          onLocationDetected(payload.lat, payload.lng, 'streetview');
        break;

      case 'url_change':
        // Reset state saat navigasi ke ronde baru
        if (/\/game\/|\/challenge\/|\/battle-royale\//.test(payload.url)) {
          state.lat = null;
          state.lng = null;
          state.country = null;
          state.region = null;
          state.loading = true;
          updateOverlay();
        }
        break;
    }
  });

  // ─── Draggable helper ─────────────────────────────────────────────────────
  function makeDraggable(el, handle) {
    let ox = 0, oy = 0, startX = 0, startY = 0;
    handle.style.cursor = 'grab';

    handle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      startX = e.clientX;
      startY = e.clientY;
      const rect = el.getBoundingClientRect();
      ox = rect.left;
      oy = rect.top;
      handle.style.cursor = 'grabbing';

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        el.style.left = (ox + dx) + 'px';
        el.style.top = (oy + dy) + 'px';
        el.style.right = 'auto';
        el.style.bottom = 'auto';
      };
      const onUp = () => {
        handle.style.cursor = 'grab';
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
  }

  // ─── Init ─────────────────────────────────────────────────────────────────
  function init() {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', init);
      return;
    }
    createOverlay();
    updateOverlay();

    // Cek URL saat pertama load
    if (!/\/game\/|\/challenge\/|\/battle-royale\//.test(location.href)) {
      // Bukan halaman game, tapi tetap tampil overlay
    }
  }
  init();
})();
