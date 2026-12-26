# Panduan Pemasangan KiraKuasa Menggunakan Supabase ($0 Free Tier)

Panduan ini membolehkan anda menjalankan aplikasi **KiraKuasa** menggunakan **Supabase PostgreSQL (Pelan Percuma $0)** sebagai pengganti Cloud SQL — sesuai jika anda ingin *self-host* di **Render**, **Railway**, **Fly.io**, **VPS**, atau menjalankan secara tempatan (*localhost*).

> **Nota Penting:** Dalam persekitaran preview AI Studio ini, `src/db/index.ts` dikekalkan pada **Cloud SQL** supaya aplikasi terus berfungsi tanpa ralat. Apabila anda sudah eksport / pindah projek (atau sudah membetulkan `DATABASE_URL` Supabase yang sah), ikut langkah di bawah untuk menukar sambungan ke Supabase.

---

## Langkah 1: Cipta Projek Supabase Percuma ($0)

1. Layari [supabase.com](https://supabase.com) dan log masuk.
2. Klik **New Project** (Pelan **Free**).
3. Tetapkan:
   - **Name**: `kirakuasa`
   - **Database Password**: Jana kata laluan kuat (**simpan dengan selamat** — elak simbol khas seperti `@`, `#`, `$`, `/`, `?` atau wajib *URL-encode* kemudian).
   - **Region**: Pilih **Southeast Asia (Singapore)** (`ap-southeast-1`) untuk latensi paling rendah dari Malaysia.
4. Tunggu ~1–2 minit sehingga projek selesai disediakan.

---

## Langkah 2: Bina Jadual Pangkalan Data

1. Dalam Supabase Dashboard, buka **SQL Editor** → **New query**.
2. Salin keseluruhan kandungan fail `supabase/schema.sql` dan tampal ke dalam editor.
3. Klik **Run**.
4. Pastikan kesemua 5 jadual wujud di **Table Editor**:
   - `profiles`
   - `listings`
   - `wallet_transactions`
   - `flexible_sessions`
   - `media_uploads`

> **Tiada data contoh (seed data)** dimasukkan — Marketplace bermula kosong dengan bersih. Skrip ini turut mengaktifkan **RLS tanpa polisi awam** supaya jadual tidak terdedah kepada *anon key* Supabase.

---

## Langkah 3: Dapatkan Connection String (`DATABASE_URL`) Yang Betul

Inilah punca utama ralat `password authentication failed for user "postgres"`:

1. Di Supabase Dashboard, klik butang **Connect** (bahagian atas).
2. Pilih tab **Connection string** → **URI**.
3. Pilih **Session pooler** (port `5432`) atau **Transaction pooler** (port `6543`) — **JANGAN** guna *Direct connection* jika pelayan anda hanya menyokong IPv4.
4. Format URL yang betul kelihatan seperti ini:
   ```env
   DATABASE_URL="postgresql://postgres.<PROJECT_REF>:<PASSWORD_ANDA>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"
   ```
   Semak 3 perkara ini:
   - **Nama pengguna** untuk *pooler* ialah **`postgres.<PROJECT_REF>`** (bukan `postgres` sahaja).
   - **Kata laluan** ialah **Database Password** (bukan kata laluan akaun emel Supabase).
   - Jika kata laluan mengandungi aksara khas (contoh `@`, `#`, `%`, `&`), **URL-encode** dahulu (contoh `@` → `%40`). Paling mudah: pergi ke **Project Settings → Database → Reset database password** dan guna huruf serta nombor sahaja.

---

## Langkah 4: Kemas Kini Kod Sambungan (`src/db/index.ts`)

Gantikan kandungan **`src/db/index.ts`** dengan kod di bawah (menyokong kedua-dua `DATABASE_URL` Supabase dan Cloud SQL):

```ts
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const databaseUrl = process.env['DATABASE_URL']?.trim();

    if (databaseUrl) {
      global._postgresPool = new Pool({
        connectionString: databaseUrl,
        ssl: { rejectUnauthorized: false },
        max: 5, // Jimat sambungan pada Supabase Free Tier
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 15000,
      });
    } else {
      global._postgresPool = new Pool({
        host: process.env['SQL_HOST'],
        user: process.env['SQL_USER'],
        password: process.env['SQL_PASSWORD'],
        database: process.env['SQL_DB_NAME'],
        max: 10,
        connectionTimeoutMillis: 15000,
      });
    }

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
```

> **Penting tentang `dotenv`**: Dalam `server.ts`, pastikan `dotenv.config()` dipanggil **sebelum** `src/db/index.ts` diimport (atau jalankan dengan `node --env-file=.env` / `import 'dotenv/config'` di baris pertama `server.ts`) jika anda menggunakan fail `.env` secara tempatan.

---

## Langkah 5: Kemas Kini `src/db/drizzle.config.ts` (Pilihan — Jika Guna `drizzle-kit`)

Jika anda mahu mengurus skema terus menggunakan `npx drizzle-kit push --config=src/db/drizzle.config.ts`:

```ts
import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const databaseUrl = process.env['DATABASE_URL']?.trim();

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: databaseUrl
    ? { url: databaseUrl }
    : {
        host: process.env['SQL_HOST']!,
        user: process.env['SQL_ADMIN_USER']!,
        password: process.env['SQL_ADMIN_PASSWORD']!,
        database: process.env['SQL_DB_NAME']!,
        ssl: false,
      },
  verbose: true,
});
```

---

## Langkah 6: Pemboleh Ubah Persekitaran (`.env` / Secrets)

Tetapkan pemboleh ubah berikut di `.env` (lokal) atau panel **Secrets / Environment Variables** hosting anda:

```env
DATABASE_URL="postgresql://postgres.<PROJECT_REF>:<PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres"
ADMIN_EMAIL="azfarhaziq53@gmail.com"
MEDIA_SIGNING_SECRET="<jana dengan: openssl rand -hex 32>"
PORT=3000
NODE_ENV=production
```

*(Anda **tidak** memerlukan `GEMINI_API_KEY` atau `SUPABASE_SERVICE_ROLE_KEY` untuk fungsi semasa KiraKuasa.)*

---

## Langkah 7: Pengesahan & Ujian Pantas

1. Jalankan ujian sambungan dari terminal projek:
   ```bash
   node -e "import('dotenv/config').then(() => import('pg')).then(async ({Pool}) => { const p = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } }); const r = await p.query('SELECT NOW()'); console.log('Berjaya:', r.rows); await p.end(); })"
   ```
2. Jika berjaya, bina & jalankan aplikasi:
   ```bash
   npm run build
   npm start
   ```
3. Buka aplikasi → Log masuk menggunakan Google (`azfarhaziq53@gmail.com`). Akaun anda akan didaftarkan secara automatik dalam jadual `profiles` Supabase dengan peranan **`admin`**.

---

## Tip Kekalkan Kos $0 pada Supabase Free Tier

- **Had storan pangkalan data**: 500 MB (cukup besar untuk ribuan iklan dan transaksi). Untuk imej *Task Manager* & resit yang banyak dalam jangka panjang, pertimbangkan berpindah daripada jadual `media_uploads` kepada **Supabase Storage** (had percuma 1 GB).
- **Projek *Pause***: Supabase Free Tier akan menjeda (*pause*) projek selepas 7 hari tanpa aktiviti. Buka Dashboard dan klik **Restore project** jika ia dijeda.
- **Jangan komit `.env`** ke GitHub supaya `DATABASE_URL` dan `MEDIA_SIGNING_SECRET` sentiasa rahsia.
