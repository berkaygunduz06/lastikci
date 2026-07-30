export function extractGeo(request, relayMatch = null) {
  const headers = request.headers;
  const city =
    headers.get('x-vercel-ip-city') ||
    headers.get('cf-ipcity') ||
    relayMatch?.city ||
    '';
  const region =
    headers.get('x-vercel-ip-country-region') ||
    headers.get('cf-region-code') ||
    relayMatch?.region ||
    '';
  const country =
    headers.get('x-vercel-ip-country') ||
    headers.get('cf-ipcountry') ||
    relayMatch?.country ||
    '';

  return {
    city: decodeUriComponentSafe(city),
    region: decodeUriComponentSafe(region),
    country: String(country || '').toUpperCase(),
    source: relayMatch ? 'apple_relay_or_edge' : 'edge_headers',
  };
}

export function isOutsideTarget(geo, config) {
  if (!geo?.country) return false;
  if (geo.country !== config.targetCountry) return true;
  if (config.targetCity && geo.city) {
    return normalizePlace(geo.city) !== normalizePlace(config.targetCity);
  }
  if (config.targetRegion && geo.region) {
    return normalizePlace(geo.region) !== normalizePlace(config.targetRegion);
  }
  return false;
}

function normalizePlace(value) {
  return String(value)
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim();
}

function decodeUriComponentSafe(value) {
  try {
    return decodeURIComponent(String(value || ''));
  } catch {
    return String(value || '');
  }
}
