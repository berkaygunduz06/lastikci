(function () {
  const PHONE_LABEL = window.__DJL_ADS__?.phoneLabel || '';
  const WHATSAPP_LABEL = window.__DJL_ADS__?.whatsappLabel || '';
  const SEND_TO = window.__DJL_ADS__?.sendTo || 'AW-18288308276';

  function trackConversion(type) {
    if (typeof window.gtag !== 'function') return;
    const consent = window.DjlConsent?.get?.();
    if (!consent?.ads) return;

    const label = type === 'phone' ? PHONE_LABEL : type === 'whatsapp' ? WHATSAPP_LABEL : '';
    if (!label) return;

    window.gtag('event', 'conversion', {
      send_to: `${SEND_TO}/${label}`,
    });
  }

  window.DjlAds = { trackConversion };
})();
