-- =====================================================================
-- KiraKuasa — Skema PostgreSQL untuk Supabase (Free Tier $0)
-- Jalankan keseluruhan skrip ini di: Supabase Dashboard -> SQL Editor
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  wallet_balance NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (wallet_balance >= 0),
  bank_name TEXT,
  bank_account_no TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.listings (
  id SERIAL PRIMARY KEY,
  host_id INTEGER NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  cpu TEXT NOT NULL,
  gpu TEXT NOT NULL,
  ram TEXT NOT NULL,
  internet_speed TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('tier_1', 'tier_2', 'tier_3')),
  hourly_rate NUMERIC(10, 2) NOT NULL CHECK (hourly_rate > 0),
  max_session_hours INTEGER NOT NULL DEFAULT 4 CHECK (max_session_hours BETWEEN 1 AND 24),
  image_url TEXT,
  proof_image_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('topup', 'session_charge', 'host_earning', 'payout')),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'completed')),
  receipt_url TEXT,
  reference_note TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.flexible_sessions (
  id SERIAL PRIMARY KEY,
  listing_id INTEGER NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  renter_id INTEGER NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  host_id INTEGER NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  hourly_rate NUMERIC(10, 2) NOT NULL CHECK (hourly_rate > 0),
  max_session_hours INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting_host' CHECK (status IN ('waiting_host', 'active', 'completed', 'cancelled')),
  remote_software TEXT,
  remote_credentials TEXT,
  started_at TIMESTAMP,
  ended_at TIMESTAMP,
  total_minutes INTEGER,
  total_charged NUMERIC(12, 2),
  platform_commission NUMERIC(12, 2),
  host_payout NUMERIC(12, 2),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.media_uploads (
  id SERIAL PRIMARY KEY,
  uploader_id INTEGER NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('proof', 'receipt')),
  mime_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Indeks untuk carian & penapisan laju
CREATE INDEX IF NOT EXISTS idx_listings_status_available ON public.listings(status, is_available);
CREATE INDEX IF NOT EXISTS idx_listings_host_id ON public.listings(host_id);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_user_id ON public.wallet_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_renter_id ON public.flexible_sessions(renter_id);
CREATE INDEX IF NOT EXISTS idx_sessions_host_id ON public.flexible_sessions(host_id);

-- Nota keselamatan:
-- Aplikasi KiraKuasa menyambung ke PostgreSQL melalui pelayan Express (`server.ts`),
-- bukan terus daripada pelayar. Aktifkan RLS tanpa polisi awam supaya jadual
-- tidak boleh dibaca melalui PostgREST / anon key Supabase secara tidak sengaja.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flexible_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_uploads ENABLE ROW LEVEL SECURITY;
