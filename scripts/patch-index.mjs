import { readFileSync, writeFileSync } from 'node:fs';

const path = 'index.html';
let html = readFileSync(path, 'utf8');

if (!html.includes('js/consent.js')) {
  html = html.replace(
    '  <!-- Google tag (gtag.js) -->',
    '  <script src="js/consent.js"></script>\n  <!-- Google tag (gtag.js) -->',
  );
}

const replacements = [
  [
    '<a href="tel:+905389837942" class="top-bar__link">',
    '<a href="tel:+905389837942" class="top-bar__link" data-conversion="phone" data-placement="top-bar">',
  ],
  [
    'class="header__wa" aria-label="WhatsApp"',
    'class="header__wa" aria-label="WhatsApp" data-conversion="whatsapp" data-placement="header"',
  ],
  [
    '<a href="tel:+905389837942" class="btn btn--call">',
    '<a href="tel:+905389837942" class="btn btn--call" data-conversion="phone" data-placement="hero">',
  ],
  [
    '<a href="https://wa.me/905389837942?text=Merhaba%2C%20lastik%20hizmeti%20almak%20istiyorum." class="btn btn--wa">',
    '<a href="https://wa.me/905389837942?text=Merhaba%2C%20lastik%20hizmeti%20almak%20istiyorum." class="btn btn--wa" data-conversion="whatsapp" data-placement="hero">',
  ],
  [
    '<a href="tel:+905389837942" class="btn btn--call btn--sm">Hemen Ara</a>',
    '<a href="tel:+905389837942" class="btn btn--call btn--sm" data-conversion="phone" data-placement="mobil-section">Hemen Ara</a>',
  ],
  [
    '<a href="https://wa.me/905389837942?text=Merhaba%2C%20mobil%20lastik%20hizmeti%20istiyorum." class="btn btn--wa btn--sm">WhatsApp Yaz</a>',
    '<a href="https://wa.me/905389837942?text=Merhaba%2C%20mobil%20lastik%20hizmeti%20istiyorum." class="btn btn--wa btn--sm" data-conversion="whatsapp" data-placement="mobil-section">WhatsApp Yaz</a>',
  ],
  [
    '<a href="tel:+905389837942" class="btn btn--call btn--lg">',
    '<a href="tel:+905389837942" class="btn btn--call btn--lg" data-conversion="phone" data-placement="contact">',
  ],
  [
    '<a href="https://wa.me/905389837942?text=Merhaba%2C%20lastik%20hizmeti%20almak%20istiyorum." class="btn btn--wa btn--lg">',
    '<a href="https://wa.me/905389837942?text=Merhaba%2C%20lastik%20hizmeti%20almak%20istiyorum." class="btn btn--wa btn--lg" data-conversion="whatsapp" data-placement="contact">',
  ],
  [
    'class="sticky-bar__item sticky-bar__item--wa" aria-label="WhatsApp"',
    'class="sticky-bar__item sticky-bar__item--wa" aria-label="WhatsApp" data-conversion="whatsapp" data-placement="sticky"',
  ],
  [
    'class="sticky-bar__item sticky-bar__item--call" aria-label="Telefon"',
    'class="sticky-bar__item sticky-bar__item--call" aria-label="Telefon" data-conversion="phone" data-placement="sticky"',
  ],
];

for (const [from, to] of replacements) {
  html = html.replace(from, to);
}

if (!html.includes('js/tracking.js')) {
  html = html.replace(
    '<script src="js/main.js"></script>',
    '<script src="js/main.js"></script>\n  <script src="js/tracking.js"></script>\n  <script src="js/ads.js"></script>',
  );
}

writeFileSync(path, html);
console.log('updated index.html');
