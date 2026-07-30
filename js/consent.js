(function () {
  const STORAGE_KEY = 'djl_consent_v1';

  function readConsent() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    } catch {
      return null;
    }
  }

  function writeConsent(value) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  }

  function ensureGtag() {
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function gtag() {
        window.dataLayer.push(arguments);
      };
    }
  }

  function applyConsent(consent) {
    ensureGtag();
    window.gtag('consent', 'update', {
      ad_storage: consent.ads ? 'granted' : 'denied',
      ad_user_data: consent.ads ? 'granted' : 'denied',
      ad_personalization: consent.ads ? 'granted' : 'denied',
      analytics_storage: consent.analytics ? 'granted' : 'denied',
    });
    window.dispatchEvent(new CustomEvent('djl:consent', { detail: consent }));
  }

  function renderBanner() {
    if (readConsent() || document.getElementById('djl-consent')) return;
    const banner = document.createElement('div');
    banner.id = 'djl-consent';
    banner.innerHTML = `
      <div class="djl-consent__card">
        <p>Deneyimi iyileştirmek ve reklam performansını ölçmek için çerez kullanıyoruz. Analitik ve reklam izinlerini seçebilirsiniz.</p>
        <div class="djl-consent__actions">
          <button type="button" data-consent="necessary">Yalnızca gerekli</button>
          <button type="button" data-consent="all" class="djl-consent__primary">Kabul et</button>
        </div>
      </div>`;
    document.body.appendChild(banner);
    banner.addEventListener('click', (event) => {
      const mode = event.target?.getAttribute?.('data-consent');
      if (!mode) return;
      const consent = {
        necessary: true,
        analytics: mode === 'all',
        ads: mode === 'all',
        updatedAt: new Date().toISOString(),
      };
      writeConsent(consent);
      applyConsent(consent);
      banner.remove();
    });
  }

  ensureGtag();
  window.gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
    wait_for_update: 500,
  });

  const existing = readConsent();
  if (existing) {
    applyConsent(existing);
  } else {
    document.addEventListener('DOMContentLoaded', renderBanner);
  }

  window.DjlConsent = {
    get: readConsent,
    set: (consent) => {
      writeConsent(consent);
      applyConsent(consent);
    },
  };
})();
