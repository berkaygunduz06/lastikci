(function () {
  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function getOrCreate(key) {
    try {
      const existing = localStorage.getItem(key);
      if (existing) return existing;
      const created = uuid();
      localStorage.setItem(key, created);
      return created;
    } catch {
      return uuid();
    }
  }

  function campaignParams() {
    const params = new URLSearchParams(window.location.search);
    return {
      gclid: params.get('gclid') || '',
      wbraid: params.get('wbraid') || '',
      gbraid: params.get('gbraid') || '',
      utmSource: params.get('utm_source') || '',
      utmMedium: params.get('utm_medium') || '',
      utmCampaign: params.get('utm_campaign') || '',
    };
  }

  function consentFlags() {
    const consent = window.DjlConsent?.get?.();
    return {
      consentAnalytics: Boolean(consent?.analytics),
      consentAds: Boolean(consent?.ads),
    };
  }

  const state = {
    sessionId: getOrCreate('djl_session_id'),
    visitorId: getOrCreate('djl_visitor_id'),
    scrollDepth: 0,
    engagedSeconds: 0,
    visible: !document.hidden,
    campaign: campaignParams(),
  };

  function payload(type, extra = {}) {
    return {
      type,
      sessionId: state.sessionId,
      visitorId: state.visitorId,
      path: window.location.pathname + window.location.search,
      referrer: document.referrer || '',
      userAgent: navigator.userAgent || '',
      language: navigator.language || '',
      scrollDepth: state.scrollDepth,
      engagedSeconds: state.engagedSeconds,
      ...state.campaign,
      ...consentFlags(),
      ...extra,
    };
  }

  function send(type, extra) {
    const body = JSON.stringify(payload(type, extra));
    const blob = new Blob([body], { type: 'application/json' });
    if (navigator.sendBeacon) {
      navigator.sendBeacon('/api/collect', blob);
      return;
    }
    fetch('/api/collect', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      keepalive: true,
      credentials: 'same-origin',
    }).catch(() => {});
  }

  function updateScroll() {
    const doc = document.documentElement;
    const total = doc.scrollHeight - window.innerHeight;
    if (total <= 0) {
      state.scrollDepth = 100;
      return;
    }
    state.scrollDepth = Math.max(
      state.scrollDepth,
      Math.round((window.scrollY / total) * 100),
    );
  }

  setInterval(() => {
    if (state.visible) state.engagedSeconds += 1;
  }, 1000);

  document.addEventListener('visibilitychange', () => {
    state.visible = !document.hidden;
  });
  window.addEventListener('scroll', updateScroll, { passive: true });

  function onReady() {
    if (!consentFlags().consentAnalytics) return;
    updateScroll();
    send('page_view');
  }

  window.addEventListener('djl:consent', (event) => {
    if (event.detail?.analytics) onReady();
  });

  if (consentFlags().consentAnalytics) {
    document.addEventListener('DOMContentLoaded', onReady);
  }

  window.addEventListener('pagehide', () => {
    if (!consentFlags().consentAnalytics) return;
    send('engagement');
  });

  document.addEventListener('click', (event) => {
    const link = event.target?.closest?.('a[data-conversion]');
    if (!link) return;
    if (!consentFlags().consentAnalytics) return;
    send('conversion', {
      conversionType: link.getAttribute('data-conversion'),
      placement: link.getAttribute('data-placement') || '',
    });
    if (window.DjlAds?.trackConversion) {
      window.DjlAds.trackConversion(link.getAttribute('data-conversion'));
    }
  });

  window.DjlTracking = {
    send,
    getState: () => ({ ...state }),
  };
})();
