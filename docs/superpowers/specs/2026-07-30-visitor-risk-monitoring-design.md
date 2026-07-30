# Ziyaretçi Risk İzleme Sistemi Tasarımı

Onaylanan tasarımın uygulama özeti.

## Hedefler
- Statik siteyi bozmadan ziyaretçi ölçümü ve risk analizi
- Apple Private Relay tespiti (build-time yerel liste)
- ADMIN_SECRET korumalı panel
- Google Ads için öncelikli CSV/TXT dışa aktarım (500 IP limiti)
- Site erişimini kapatmadan Ads karantinasi

## Yapılandırma
SITE_ID, SITE_DOMAIN=doganjantlastik.com, TARGET_CITY=Aksaray, ADMIN_PANEL_PATH, Google Ads etiketleri ve secret'lar environment variable.

## Mimari
3 Vercel Function: collect, admin, maintenance. Yardımcılar `lib/` altında. Supabase service-role yalnızca sunucuda.

## Güvenlik
AES-GCM IP şifreleme, HMAC hash, Consent Mode, timing-safe secret, CSRF, rate limit, RLS deny-all public.
