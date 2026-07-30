const state = {
  csrf: '',
  tab: 'summary',
};

async function api(action, { method = 'GET', body, query = '' } = {}) {
  const options = {
    method,
    credentials: 'same-origin',
    headers: {},
  };
  if (body) {
    options.headers['content-type'] = 'application/json';
    options.body = JSON.stringify({ ...body, csrf: state.csrf });
  }
  const suffix = query ? `&${query}` : '';
  const response = await fetch(`/api/admin?action=${encodeURIComponent(action)}${suffix}`, options);
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'İstek başarısız');
    return data;
  }
  if (!response.ok) throw new Error('İstek başarısız');
  return response.text();
}

function showLoginError(message) {
  const el = document.getElementById('loginError');
  el.hidden = !message;
  el.textContent = message || '';
}

function setAuthed(isAuthed) {
  document.getElementById('loginView').hidden = isAuthed;
  document.getElementById('appView').hidden = !isAuthed;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatList(value) {
  if (Array.isArray(value)) return value.join(', ');
  return value ?? '';
}

function renderTable(headers, rowsHtml) {
  return `<table>
    <thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
    <tbody>${rowsHtml || `<tr><td colspan="${headers.length}">Kayıt yok</td></tr>`}</tbody>
  </table>`;
}

function panel(html) {
  document.getElementById('panel').innerHTML = html;
}

async function renderSummary() {
  const { summary } = await api('summary');
  panel(`
    <h2>Özet</h2>
    <div class="grid">
      <div class="stat"><span class="muted">Ziyaret 24s</span><strong>${summary.visits24h || 0}</strong></div>
      <div class="stat"><span class="muted">Ads 24s</span><strong>${summary.ads24h || 0}</strong></div>
      <div class="stat"><span class="muted">Dönüşüm 24s</span><strong>${summary.conversions24h || 0}</strong></div>
      <div class="stat"><span class="muted">Karantina 24s</span><strong>${summary.quarantines24h || 0}</strong></div>
    </div>`);
}

async function renderVisits() {
  const { visits } = await api('visits');
  const rows = (visits || [])
    .map(
      (visit) => `<tr>
        <td>${escapeHtml(visit.occurred_at || '')}</td>
        <td>${escapeHtml(visit.path || '')}</td>
        <td>${escapeHtml([visit.city, visit.region, visit.country].filter(Boolean).join(', '))}</td>
        <td>${visit.is_ads ? 'Ads' : 'Organik'}</td>
        <td>${visit.is_private_relay ? 'Relay' : '-'}</td>
        <td>${escapeHtml(visit.ip_hash_prefix || '')}…</td>
      </tr>`,
    )
    .join('');
  panel(`
    <h2>Ziyaretler</h2>
    ${renderTable(['Tarih', 'Sayfa', 'Konum', 'Kaynak', 'Relay', 'IP'], rows)}`);
}

async function renderActors() {
  const { rows } = await api('actors');
  const body = (rows || [])
    .map(
      (row) => `<tr>
        <td>${escapeHtml(row.visitor_id || '')}</td>
        <td>${escapeHtml(row.ip_hash_prefix || '')}…</td>
        <td>${escapeHtml(row.max_score)}</td>
        <td>${escapeHtml(row.assessments)}</td>
        <td>${escapeHtml(row.last_decision || '')}</td>
        <td>${escapeHtml(row.last_seen_at || '')}</td>
      </tr>`,
    )
    .join('');
  panel(`
    <h2>Şüpheli aktörler</h2>
    <p class="muted">Son 7 günde skoru ≥40 olan fingerprint/IP grupları.</p>
    ${renderTable(['Visitor', 'IP', 'Max skor', 'Değerlendirme', 'Karar', 'Son'], body)}`);
}

async function renderGclid() {
  const { rows } = await api('gclid');
  const body = (rows || [])
    .map(
      (row) => `<tr>
        <td>${escapeHtml(row.gclid_hash_prefix || '')}…</td>
        <td>${escapeHtml(row.ip_count)}</td>
        <td>${escapeHtml(row.click_count)}</td>
        <td>${escapeHtml(row.first_seen_at || '')}</td>
        <td>${escapeHtml(row.last_seen_at || '')}</td>
      </tr>`,
    )
    .join('');
  panel(`
    <h2>gclid çoğaltma</h2>
    <p class="muted">Aynı gclid’nin birden fazla IP’de görüldüğü kayıtlar.</p>
    ${renderTable(['gclid', 'IP sayısı', 'Tıklama', 'İlk', 'Son'], body)}`);
}

async function renderRelay() {
  const { rows } = await api('relay');
  const body = (rows || [])
    .map(
      (row) => `<tr>
        <td>${escapeHtml(row.occurred_at || '')}</td>
        <td>${escapeHtml(row.method || '')}</td>
        <td>${escapeHtml([row.apple_city, row.apple_region, row.apple_country].filter(Boolean).join(', '))}</td>
        <td>${escapeHtml(row.ip_hash_prefix || '')}…</td>
      </tr>`,
    )
    .join('');
  panel(`
    <h2>Private Relay</h2>
    <p class="muted">Relay tek başına karantina sebebi değildir.</p>
    ${renderTable(['Tarih', 'Yöntem', 'Apple konum', 'IP'], body)}`);
}

async function renderConversions() {
  const { rows } = await api('conversions');
  const body = (rows || [])
    .map(
      (row) => `<tr>
        <td>${escapeHtml(row.occurred_at || '')}</td>
        <td>${escapeHtml(row.conversion_type || '')}</td>
        <td>${escapeHtml(row.placement || '')}</td>
        <td>${row.is_ads ? 'Ads' : 'Organik'}</td>
        <td>${escapeHtml(row.visitor_id || '')}</td>
      </tr>`,
    )
    .join('');
  panel(`
    <h2>Dönüşümler</h2>
    ${renderTable(['Tarih', 'Tür', 'Yerleşim', 'Kaynak', 'Visitor'], body)}`);
}

async function renderBlocked() {
  const { rows } = await api('blocked');
  const body = (rows || [])
    .map(
      (row) => `<tr>
        <td>${escapeHtml(row.occurred_at || '')}</td>
        <td>${escapeHtml(row.ip_hash_prefix || '')}…</td>
        <td>${escapeHtml(row.score)}</td>
        <td>${escapeHtml(formatList(row.signals))}</td>
        <td>${escapeHtml(formatList(row.reasons))}</td>
        <td>${row.panel_quarantine ? 'Evet' : 'Hayır'}</td>
      </tr>`,
    )
    .join('');
  panel(`
    <h2>Engellenenler</h2>
    <p class="muted">Ads/panel karantina kuyruğu. Site erişimi kapatılmaz.</p>
    ${renderTable(['Tarih', 'IP', 'Skor', 'Sinyaller', 'Nedenler', 'Panel'], body)}`);
}

async function renderBots() {
  const { rows } = await api('bots');
  const body = (rows || [])
    .map(
      (row) => `<tr>
        <td>${escapeHtml(row.occurred_at || '')}</td>
        <td>${escapeHtml(row.path || '')}</td>
        <td>${escapeHtml([row.city, row.region, row.country].filter(Boolean).join(', '))}</td>
        <td>${row.is_ads ? 'Ads' : 'Organik'}</td>
        <td>${escapeHtml(row.ip_hash_prefix || '')}…</td>
      </tr>`,
    )
    .join('');
  panel(`
    <h2>Google botlar</h2>
    <p class="muted">Reverse+forward DNS ile doğrulanmış botlar otomatik karantinaya alınmaz.</p>
    ${renderTable(['Tarih', 'Sayfa', 'Konum', 'Kaynak', 'IP'], body)}`);
}

async function renderAllowlist() {
  const { rows } = await api('rules', { query: 'type=allow' });
  const body = (rows || [])
    .map(
      (row) => `<tr>
        <td>${escapeHtml(row.created_at || '')}</td>
        <td>${escapeHtml(row.ip_hash_prefix || '')}…</td>
        <td>${escapeHtml(row.note || '')}</td>
        <td><button type="button" data-delete-hash="${escapeHtml(row.ip_hash)}" data-delete-type="allow">Sil</button></td>
      </tr>`,
    )
    .join('');
  panel(`
    <h2>Beyaz liste</h2>
    <p class="muted">Bu listedeki IP’lere risk/karantina uygulanmaz.</p>
    <form id="allowForm" class="actions" style="align-items:end">
      <label>IP adresi<input id="allowIp" required placeholder="1.2.3.4"></label>
      <label>Not<input id="allowNote" placeholder="Ofis / bayi"></label>
      <button type="submit">Ekle</button>
    </form>
    ${renderTable(['Tarih', 'IP hash', 'Not', ''], body)}`);

  document.getElementById('allowForm').onsubmit = async (event) => {
    event.preventDefault();
    await api('rule', {
      method: 'POST',
      body: {
        ip: document.getElementById('allowIp').value,
        note: document.getElementById('allowNote').value,
        ruleType: 'allow',
      },
    });
    await renderAllowlist();
  };

  document.querySelectorAll('[data-delete-hash]').forEach((button) => {
    button.onclick = async () => {
      await api('delete-rule', {
        method: 'POST',
        body: {
          ipHash: button.dataset.deleteHash,
          ruleType: button.dataset.deleteType,
        },
      });
      await renderAllowlist();
    };
  });
}

async function renderSecurity() {
  const { rows } = await api('audit');
  const body = (rows || [])
    .map(
      (row) => `<tr>
        <td>${escapeHtml(row.occurred_at || '')}</td>
        <td>${escapeHtml(row.action || '')}</td>
        <td><code>${escapeHtml(JSON.stringify(row.meta || {}))}</code></td>
      </tr>`,
    )
    .join('');
  panel(`
    <h2>Güvenlik</h2>
    ${renderTable(['Tarih', 'İşlem', 'Meta'], body)}`);
}

async function renderAds() {
  panel(`
    <h2>Google Ads</h2>
    <p class="muted">Kampanya başına en fazla 500 IP. Öncelik: gclid çoğaltma, Relay+Ads+bölge dışı, yüksek risk.</p>
    <div class="actions">
      <button type="button" id="exportCsv">CSV indir</button>
      <button type="button" id="exportTxt">TXT indir</button>
    </div>
    <p class="muted">Varsayılan dışa aktarım maskelidir. Ham IP için yetkili reveal gerekir.</p>`);
  document.getElementById('exportCsv').onclick = () => {
    window.location.href = '/api/admin?action=export-ads&format=csv';
  };
  document.getElementById('exportTxt').onclick = () => {
    window.location.href = '/api/admin?action=export-ads&format=txt';
  };
}

async function renderTab(tab) {
  state.tab = tab;
  document.querySelectorAll('.tabs button').forEach((button) => {
    button.classList.toggle('active', button.dataset.tab === tab);
  });
  const renderers = {
    summary: renderSummary,
    visits: renderVisits,
    actors: renderActors,
    gclid: renderGclid,
    relay: renderRelay,
    conversions: renderConversions,
    blocked: renderBlocked,
    bots: renderBots,
    allowlist: renderAllowlist,
    security: renderSecurity,
    ads: renderAds,
  };
  const renderer = renderers[tab] || renderSummary;
  await renderer();
}

document.getElementById('loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  showLoginError('');
  try {
    const secret = document.getElementById('secret').value;
    const data = await api('login', { method: 'POST', body: { secret } });
    state.csrf = data.csrf;
    setAuthed(true);
    await renderTab('summary');
  } catch (error) {
    showLoginError(error.message || 'Giriş başarısız');
  }
});

document.getElementById('logoutBtn').addEventListener('click', async () => {
  await api('logout', { method: 'POST', body: {} });
  state.csrf = '';
  setAuthed(false);
});

document.getElementById('tabs').addEventListener('click', (event) => {
  const tab = event.target?.dataset?.tab;
  if (!tab) return;
  renderTab(tab).catch((error) => {
    document.getElementById('panel').innerHTML = `<p class="error">${escapeHtml(error.message)}</p>`;
  });
});
