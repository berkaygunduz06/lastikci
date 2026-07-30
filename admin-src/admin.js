const state = {
  csrf: '',
  tab: 'summary',
};

async function api(action, { method = 'GET', body } = {}) {
  const options = {
    method,
    credentials: 'same-origin',
    headers: {},
  };
  if (body) {
    options.headers['content-type'] = 'application/json';
    options.body = JSON.stringify({ ...body, csrf: state.csrf });
  }
  const response = await fetch(`/api/admin?action=${encodeURIComponent(action)}`, options);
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

async function renderSummary() {
  const { summary } = await api('summary');
  document.getElementById('panel').innerHTML = `
    <h2>Özet</h2>
    <div class="grid">
      <div class="stat"><span class="muted">Ziyaret 24s</span><strong>${summary.visits24h || 0}</strong></div>
      <div class="stat"><span class="muted">Ads 24s</span><strong>${summary.ads24h || 0}</strong></div>
      <div class="stat"><span class="muted">Dönüşüm 24s</span><strong>${summary.conversions24h || 0}</strong></div>
      <div class="stat"><span class="muted">Karantina 24s</span><strong>${summary.quarantines24h || 0}</strong></div>
    </div>`;
}

async function renderVisits() {
  const { visits } = await api('visits');
  const rows = (visits || [])
    .map(
      (visit) => `<tr>
        <td>${visit.occurred_at || ''}</td>
        <td>${visit.path || ''}</td>
        <td>${[visit.city, visit.region, visit.country].filter(Boolean).join(', ')}</td>
        <td>${visit.is_ads ? 'Ads' : 'Organik'}</td>
        <td>${visit.is_private_relay ? 'Relay' : '-'}</td>
        <td>${visit.ip_hash_prefix || ''}…</td>
      </tr>`,
    )
    .join('');
  document.getElementById('panel').innerHTML = `
    <h2>Ziyaretler</h2>
    <table>
      <thead><tr><th>Tarih</th><th>Sayfa</th><th>Konum</th><th>Kaynak</th><th>Relay</th><th>IP</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="6">Kayıt yok</td></tr>'}</tbody>
    </table>`;
}

function renderPlaceholder(title, text) {
  document.getElementById('panel').innerHTML = `
    <h2>${title}</h2>
    <p class="muted">${text}</p>
    <div class="actions">
      <button type="button" id="refreshTab">Yenile</button>
    </div>`;
  document.getElementById('refreshTab')?.addEventListener('click', () => renderTab(state.tab));
}

async function renderAds() {
  document.getElementById('panel').innerHTML = `
    <h2>Google Ads</h2>
    <p class="muted">Kampanya başına en fazla 500 IP. Öncelik: gclid çoğaltma, Relay+Ads+bölge dışı, yüksek risk.</p>
    <div class="actions">
      <button type="button" id="exportCsv">CSV indir</button>
      <button type="button" id="exportTxt">TXT indir</button>
    </div>
    <p class="muted">Ham IP çözümü ayrı yetkili işlem gerektirir; varsayılan dışa aktarım maskelidir.</p>`;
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
  if (tab === 'summary') return renderSummary();
  if (tab === 'visits') return renderVisits();
  if (tab === 'ads') return renderAds();
  const labels = {
    actors: ['Şüpheli aktörler', 'Fingerprint/aktör bazlı riskli IP grupları burada listelenir.'],
    gclid: ['gclid çoğaltma', 'Aynı gclid’nin farklı IP’lerde görüldüğü kayıtlar.'],
    relay: ['Private Relay', 'Apple egress eşleşmeleri, yöntem ve Apple konumu.'],
    conversions: ['Dönüşümler', 'Telefon ve WhatsApp tıklamaları, yerleşim bilgisiyle.'],
    blocked: ['Engellenenler', 'Karantina ve Ads dışa aktarım kuyruğu.'],
    bots: ['Google botlar', 'Reverse+forward DNS ile doğrulanmış botlar.'],
    allowlist: ['Beyaz liste', 'Bu listedeki IP’lere risk/engel uygulanmaz.'],
    security: ['Güvenlik', 'Audit log, oturum ve rate-limit olayları.'],
  };
  const [title, text] = labels[tab] || ['Panel', 'Sekme hazırlanıyor.'];
  return renderPlaceholder(title, text);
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
    document.getElementById('panel').innerHTML = `<p class="error">${error.message}</p>`;
  });
});
