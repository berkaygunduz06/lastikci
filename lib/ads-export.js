export function prioritizeIpsForAdsExport(candidates, { limit = 500 } = {}) {
  const rank = {
    gclid_multi_ip: 100,
    relay_ads_outside_target: 90,
    fingerprint_multi_ip: 80,
    repeat_ip_ads: 70,
    ads_vpn_proxy_datacenter: 60,
    ads_outside_target: 50,
  };

  const scored = candidates.map((item) => {
    const signalScore = (item.signals || []).reduce(
      (sum, signal) => sum + (rank[signal] || 10),
      0,
    );
    return {
      ...item,
      priority: (item.riskScore || 0) + signalScore,
    };
  });

  scored.sort((a, b) => b.priority - a.priority || String(a.ip).localeCompare(String(b.ip)));

  const selected = [];
  const seen = new Set();
  for (const item of scored) {
    if (!item.ip || seen.has(item.ip)) continue;
    seen.add(item.ip);
    selected.push(item);
    if (selected.length >= limit) break;
  }
  return selected;
}

export function toCsv(rows) {
  const header = ['ip', 'risk_score', 'signals', 'reason'];
  const escape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  return [
    header.join(','),
    ...rows.map((row) =>
      [
        escape(row.ip),
        escape(row.riskScore ?? ''),
        escape((row.signals || []).join('|')),
        escape((row.reasons || []).join('|')),
      ].join(','),
    ),
  ].join('\n');
}

export function toTxt(rows) {
  return rows.map((row) => row.ip).join('\n');
}
