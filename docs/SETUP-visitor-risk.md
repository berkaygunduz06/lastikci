# Kurulum (ziyaretçi risk izleme)

Bu özellik `feature/visitor-risk-monitoring` dalında. **Production deploy yok** — sen onaylamadan canlıya alınmaz.

## 1) Supabase

1. Yeni bir Supabase project oluştur.
2. SQL Editor’da sırayla çalıştır:
   - `supabase/migrations/001_extensions_and_schema.sql`
   - `supabase/migrations/002_indexes_and_rls.sql`
   - `supabase/migrations/003_rpc_and_admin_views.sql`
   - `supabase/migrations/004_retention_and_audit.sql`
   - `supabase/migrations/005_admin_list_rpcs.sql`
3. Site kaydı ekle:

```sql
insert into sites (id, domain, target_country, target_region, target_city)
values ('dogan-jant-lastik', 'doganjantlastik.com', 'TR', 'Aksaray', 'Aksaray')
on conflict (id) do nothing;
```

## 2) Ortam değişkenleri

`.env.example` içindeki anahtarları doldur. Önerilen üretim değerleri:

```bash
SITE_ID=dogan-jant-lastik
SITE_DOMAIN=doganjantlastik.com
TARGET_COUNTRY=TR
TARGET_REGION=Aksaray
TARGET_CITY=Aksaray
ADMIN_PANEL_PATH=<openssl rand -hex 8>   # örn. ops-a1b2c3d4
ADMIN_SECRET=<uzun rastgele>
SESSION_SECRET=<uzun rastgele>
IP_ENCRYPTION_KEY=<openssl rand -base64 32>
IP_HMAC_SECRET=<uzun rastgele>
SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
CRON_SECRET=<uzun rastgele>
MAINTENANCE_URL=https://doganjantlastik.com/api/maintenance
```

Google Ads conversion label’larını kendi hesabından ekle.

## 3) Yerel doğrulama

```bash
npm install
npm test
npm run lint
# Apple CSV indirip:
npm run build:icloud
ADMIN_PANEL_PATH=ops-localtest npm run build
```

## 4) Deploy (yalnızca onay sonrası)

Vercel env’leri set et → Preview veya Production. Admin paneli `https://DOMAIN/<ADMIN_PANEL_PATH>/` altında açılır.
