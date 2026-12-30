import express from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import * as dotenv from 'dotenv';
import { and, eq, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  flexibleSessions,
  listings,
  profiles,
  walletTransactions,
} from './src/db/schema.ts';
import {
  createMediaUpload,
  endFlexibleSessionAtomic,
  enforceExpiredSessions,
  getAdminOverview,
  getApprovedMarketplaceListings,
  getHostDashboardData,
  getListingAndActiveSessionForAgent,
  getMediaUploadById,
  getSessionDetail,
  getUserSessions,
  getWalletSummary,
} from './src/db/queries.ts';
import { requireAdmin, requireAuth, type AuthRequest } from './src/middleware/auth.ts';

dotenv.config();

const app = express();
app.use(express.json({ limit: '8mb' }));

// Ephemeral HMAC key fallback if MEDIA_SIGNING_SECRET not supplied
const MEDIA_SECRET =
  process.env['MEDIA_SIGNING_SECRET'] ?? crypto.randomBytes(32).toString('hex');

function signMediaUrl(mediaId: number): string {
  const exp = Date.now() + 1000 * 60 * 60; // 1 hour
  const payload = `${mediaId}.${exp}`;
  const sig = crypto.createHmac('sha256', MEDIA_SECRET).update(payload).digest('hex');
  return `/api/media/${mediaId}?exp=${exp}&sig=${sig}`;
}

function verifyMediaSignature(mediaId: number, expStr: string, sig: string): boolean {
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const payload = `${mediaId}.${exp}`;
  const expected = crypto.createHmac('sha256', MEDIA_SECRET).update(payload).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function generateAgentToken(listingId: number, hostId: number): string {
  const payload = `agent:${listingId}:${hostId}`;
  return crypto.createHmac('sha256', MEDIA_SECRET).update(payload).digest('hex');
}

function verifyAgentToken(listingId: number, hostId: number, provided: string): boolean {
  if (!provided) return false;
  const expected = generateAgentToken(listingId, hostId);
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function resolveDisplayMediaUrl(rawUrl: string | null): string | null {
  if (!rawUrl) return null;
  const match = rawUrl.match(/^\/api\/media\/(\d+)$/);
  if (match) {
    return signMediaUrl(Number(match[1]));
  }
  return rawUrl;
}

const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

// Validation schemas
const createUploadSchema = z.object({
  purpose: z.enum(['proof', 'receipt']),
  dataUrl: z.string().min(30).max(7_000_000),
});

const createListingSchema = z.object({
  title: z.string().trim().min(4).max(100),
  cpu: z.string().trim().min(2).max(80),
  gpu: z.string().trim().min(2).max(80),
  ram: z.string().trim().min(2).max(60),
  internetSpeed: z.string().trim().min(2).max(60),
  tier: z.enum(['tier_1', 'tier_2', 'tier_3']),
  hourlyRate: z.coerce.number().positive().max(500),
  maxSessionHours: z.coerce.number().int().min(1).max(24),
  proofImageUrl: z.string().trim().min(1).max(500),
});

const topupSchema = z.object({
  amount: z.coerce.number().min(5).max(5000),
  receiptUrl: z.string().trim().min(1).max(500),
  referenceNote: z.string().trim().max(160).optional(),
});

const payoutSchema = z.object({
  amount: z.coerce.number().min(10).max(10000),
  bankName: z.string().trim().min(2).max(80),
  bankAccountNo: z.string().trim().min(6).max(32),
});

const createSessionSchema = z.object({
  listingId: z.coerce.number().int().positive(),
});

const startSessionSchema = z.object({
  remoteSoftware: z.enum([
    'RustDesk',
    'Sunshine + Moonlight',
    'SSH / JupyterLab',
    'Moonlight',
    'Parsec',
    'AnyDesk',
    'Lain-lain',
  ]),
  remoteCredentials: z.string().trim().min(4).max(300),
});

const reviewSchema = z.object({
  action: z.enum(['approve', 'reject']),
});

// ======================== PUBLIC ROUTES ========================

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/config/public', (_req, res) => {
  res.json({
    rustdeskServerHost: (process.env['RUSTDESK_SERVER_HOST'] ?? '').trim(),
    rustdeskPublicKey: (process.env['RUSTDESK_PUBLIC_KEY'] ?? '').trim(),
  });
});

app.get('/api/marketplace/listings', async (_req, res) => {
  try {
    await enforceExpiredSessions();
    const rows = await getApprovedMarketplaceListings();
    const mapped = rows.map((row) => ({
      ...row,
      hourlyRate: Number(row.hourlyRate),
      imageUrl: resolveDisplayMediaUrl(row.imageUrl),
      proofImageUrl: resolveDisplayMediaUrl(row.proofImageUrl),
    }));
    res.json({ listings: mapped });
  } catch (error: unknown) {
    console.error('Marketplace fetch error:', error);
    res.status(500).json({ error: 'Gagal memuatkan senarai perkakasan.' });
  }
});

// ======================== MEDIA UPLOAD & SERVING ========================

app.post('/api/uploads', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Fail gambar tidak sah atau terlalu besar (maks 4MB).' });
      return;
    }

    const match = parsed.data.dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
    if (!match) {
      res.status(400).json({ error: 'Hanya format PNG, JPEG atau WebP dibenarkan.' });
      return;
    }

    const mimeType = match[1];
    const base64Data = match[2];
    if (!ALLOWED_IMAGE_MIME.has(mimeType)) {
      res.status(400).json({ error: 'Format gambar tidak disokong.' });
      return;
    }

    const byteLength = Buffer.byteLength(base64Data, 'base64');
    if (byteLength > 4 * 1024 * 1024) {
      res.status(400).json({ error: 'Saiz imej melebihi had maksimum 4MB.' });
      return;
    }

    const created = await createMediaUpload(
      req.profile!.id,
      parsed.data.purpose,
      mimeType,
      base64Data,
    );

    const storagePath = `/api/media/${created.id}`;
    res.status(201).json({
      id: created.id,
      url: storagePath,
      signedUrl: signMediaUrl(created.id),
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Gagal memuat naik gambar.' });
  }
});

app.get('/api/media/:id', async (req, res) => {
  try {
    const mediaId = Number(req.params['id']);
    if (!Number.isInteger(mediaId) || mediaId <= 0) {
      res.status(400).json({ error: 'ID media tidak sah.' });
      return;
    }

    const expStr = String(req.query['exp'] ?? '');
    const sig = String(req.query['sig'] ?? '');
    if (!verifyMediaSignature(mediaId, expStr, sig)) {
      res.status(403).json({ error: 'Pautan imej telah tamat tempoh atau tidak sah.' });
      return;
    }

    const media = await getMediaUploadById(mediaId);
    if (!media) {
      res.status(404).json({ error: 'Imej tidak ditemui.' });
      return;
    }

    const buffer = Buffer.from(media.dataBase64, 'base64');
    res.setHeader('Content-Type', media.mimeType);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buffer);
  } catch (error) {
    console.error('Media serve error:', error);
    res.status(500).json({ error: 'Gagal memaparkan imej.' });
  }
});

// ======================== AUTH / PROFILE ========================

app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  const p = req.profile!;
  res.json({
    profile: {
      id: p.id,
      uid: p.uid,
      email: p.email,
      fullName: p.fullName,
      role: p.role,
      walletBalance: Number(p.walletBalance),
      bankName: p.bankName,
      bankAccountNo: p.bankAccountNo,
    },
  });
});

// ======================== WALLET & TRANSACTIONS ========================

app.get('/api/wallet/summary', requireAuth, async (req: AuthRequest, res) => {
  try {
    const summary = await getWalletSummary(req.profile!.id);
    res.json({
      profile: {
        ...summary.profile,
        walletBalance: Number(summary.profile?.walletBalance ?? 0),
      },
      totalEarnings: summary.totalEarnings,
      pendingPayouts: summary.pendingPayouts,
      transactions: summary.transactions.map((t) => ({
        ...t,
        amount: Number(t.amount),
        receiptUrl: resolveDisplayMediaUrl(t.receiptUrl),
      })),
    });
  } catch (error) {
    console.error('Wallet summary error:', error);
    res.status(500).json({ error: 'Gagal memuatkan data dompet.' });
  }
});

app.post('/api/wallet/topup', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = topupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Sila lengkapkan jumlah (min RM5) dan muat naik resit.' });
      return;
    }

    const { amount, receiptUrl, referenceNote } = parsed.data;
    const isValidRef = /^(\/api\/media\/\d+|\/src\/assets\/images\/)/.test(receiptUrl);
    if (!isValidRef) {
      res.status(400).json({ error: 'Pautan resit tidak sah.' });
      return;
    }

    const [tx] = await db
      .insert(walletTransactions)
      .values({
        userId: req.profile!.id,
        type: 'topup',
        amount: amount.toFixed(2),
        status: 'pending',
        receiptUrl,
        referenceNote: referenceNote || 'Permintaan tambah nilai DuitNow QR',
      })
      .returning();

    res.status(201).json({
      transaction: {
        ...tx,
        amount: Number(tx.amount),
        receiptUrl: resolveDisplayMediaUrl(tx.receiptUrl),
      },
    });
  } catch (error) {
    console.error('Topup error:', error);
    res.status(500).json({ error: 'Gagal menghantar permintaan tambah nilai.' });
  }
});

app.post('/api/wallet/payout', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = payoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Sila masukkan jumlah minimum RM10 serta maklumat bank yang sah.',
      });
      return;
    }

    const { amount, bankName, bankAccountNo } = parsed.data;
    const amountStr = amount.toFixed(2);

    const outcome = await db.transaction(async (tx) => {
      const [debited] = await tx
        .update(profiles)
        .set({
          walletBalance: sql`(${profiles.walletBalance}::numeric - ${amountStr}::numeric)`,
          bankName,
          bankAccountNo,
        })
        .where(
          and(
            eq(profiles.id, req.profile!.id),
            gte(profiles.walletBalance, amountStr),
          ),
        )
        .returning();

      if (!debited) {
        return { error: 'Baki dompet tidak mencukupi untuk pengeluaran ini.', status: 400 as const };
      }

      const [record] = await tx
        .insert(walletTransactions)
        .values({
          userId: req.profile!.id,
          type: 'payout',
          amount: amountStr,
          status: 'pending',
          referenceNote: `Pengeluaran ke ${bankName} (${bankAccountNo})`,
        })
        .returning();

      return {
        status: 201 as const,
        walletBalance: Number(debited.walletBalance),
        transaction: { ...record, amount: Number(record.amount) },
      };
    });

    if ('error' in outcome) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    res.status(201).json({
      walletBalance: outcome.walletBalance,
      transaction: outcome.transaction,
    });
  } catch (error) {
    console.error('Payout error:', error);
    res.status(500).json({ error: 'Gagal memproses permintaan pengeluaran.' });
  }
});

// ======================== HOST DASHBOARD ========================

app.get('/api/host/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    await enforceExpiredSessions();
    const data = await getHostDashboardData(req.profile!.id);
    res.json({
      listings: data.listings.map((l) => ({
        ...l,
        hourlyRate: Number(l.hourlyRate),
        imageUrl: resolveDisplayMediaUrl(l.imageUrl),
        proofImageUrl: resolveDisplayMediaUrl(l.proofImageUrl),
      })),
      sessions: data.sessions.map((s) => ({
        ...s,
        hourlyRate: Number(s.hourlyRate),
        totalCharged: s.totalCharged ? Number(s.totalCharged) : null,
        platformCommission: s.platformCommission ? Number(s.platformCommission) : null,
        hostPayout: s.hostPayout ? Number(s.hostPayout) : null,
      })),
    });
  } catch (error) {
    console.error('Host dashboard error:', error);
    res.status(500).json({ error: 'Gagal memuatkan papan pemuka penjual.' });
  }
});

const TIER_DEFAULT_IMAGES: Record<string, string> = {
  tier_1: '/src/assets/images/pc_tier1_office_1798299996199.jpg',
  tier_2: '/src/assets/images/pc_tier2_creator_1798299996098.jpg',
  tier_3: '/src/assets/images/gpu_tier3_workstation_1798299995000.jpg',
};

app.post('/api/host/listings', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createListingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Sila lengkapkan semua medan perkakasan dengan betul.' });
      return;
    }

    const d = parsed.data;
    const isValidProof = /^(\/api\/media\/\d+|\/src\/assets\/images\/)/.test(d.proofImageUrl);
    if (!isValidProof) {
      res.status(400).json({ error: 'Pautan gambar bukti tidak sah.' });
      return;
    }

    const [created] = await db
      .insert(listings)
      .values({
        hostId: req.profile!.id,
        title: d.title,
        cpu: d.cpu,
        gpu: d.gpu,
        ram: d.ram,
        internetSpeed: d.internetSpeed,
        tier: d.tier,
        hourlyRate: d.hourlyRate.toFixed(2),
        maxSessionHours: d.maxSessionHours,
        imageUrl: TIER_DEFAULT_IMAGES[d.tier],
        proofImageUrl: d.proofImageUrl,
        status: 'pending',
        isAvailable: true,
      })
      .returning();

    res.status(201).json({
      listing: {
        ...created,
        hourlyRate: Number(created.hourlyRate),
        imageUrl: resolveDisplayMediaUrl(created.imageUrl),
        proofImageUrl: resolveDisplayMediaUrl(created.proofImageUrl),
      },
    });
  } catch (error) {
    console.error('Create listing error:', error);
    res.status(500).json({ error: 'Gagal menghantar senarai perkakasan.' });
  }
});

app.patch('/api/host/listings/:id/availability', requireAuth, async (req: AuthRequest, res) => {
  try {
    const listingId = Number(req.params['id']);
    const isAvailable = Boolean(req.body?.isAvailable);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      res.status(400).json({ error: 'ID perkakasan tidak sah.' });
      return;
    }

    const [updated] = await db
      .update(listings)
      .set({ isAvailable })
      .where(and(eq(listings.id, listingId), eq(listings.hostId, req.profile!.id)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Perkakasan tidak ditemui.' });
      return;
    }

    res.json({ listing: { ...updated, hourlyRate: Number(updated.hourlyRate) } });
  } catch (error) {
    console.error('Toggle availability error:', error);
    res.status(500).json({ error: 'Gagal mengemas kini status ketersediaan.' });
  }
});

app.get('/api/host/listings/:id/agent-token', requireAuth, async (req: AuthRequest, res) => {
  try {
    const listingId = Number(req.params['id']);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      res.status(400).json({ error: 'ID perkakasan tidak sah.' });
      return;
    }

    const [listing] = await db
      .select({ id: listings.id, hostId: listings.hostId })
      .from(listings)
      .where(and(eq(listings.id, listingId), eq(listings.hostId, req.profile!.id)))
      .limit(1);

    if (!listing) {
      res.status(404).json({ error: 'Perkakasan tidak ditemui.' });
      return;
    }

    const token = generateAgentToken(listing.id, listing.hostId);
    res.json({
      listingId: listing.id,
      token,
      statusPath: `/api/agent/listings/${listing.id}/status`,
    });
  } catch (error) {
    console.error('Agent token fetch error:', error);
    res.status(500).json({ error: 'Gagal menjana token ejen.' });
  }
});

app.get('/api/agent/listings/:id/status', async (req, res) => {
  try {
    const listingId = Number(req.params['id']);
    if (!Number.isInteger(listingId) || listingId <= 0) {
      res.status(400).json({ error: 'ID perkakasan tidak sah.' });
      return;
    }

    const authHeader = req.headers.authorization;
    const headerToken = req.headers['x-agent-token'];
    const token =
      typeof headerToken === 'string' && headerToken.trim()
        ? headerToken.trim()
        : authHeader && authHeader.startsWith('Bearer ')
          ? authHeader.slice('Bearer '.length).trim()
          : '';

    if (!token) {
      res.status(401).json({ error: 'Token ejen diperlukan.' });
      return;
    }

    await enforceExpiredSessions();
    const record = await getListingAndActiveSessionForAgent(listingId);
    if (!record) {
      res.status(404).json({ error: 'Perkakasan tidak ditemui.' });
      return;
    }

    if (!verifyAgentToken(record.listing.id, record.listing.hostId, token)) {
      res.status(403).json({ error: 'Token ejen tidak sah.' });
      return;
    }

    const active = record.activeSession;
    if (!active || !active.startedAt) {
      res.json({
        listingId: record.listing.id,
        active: false,
        sessionId: null,
        command: 'CUTOFF',
        secondsRemaining: 0,
        remoteSoftware: null,
        suggestedNewPassword: crypto.randomBytes(9).toString('base64url'),
      });
      return;
    }

    const elapsedSeconds = Math.max(
      0,
      (Date.now() - new Date(active.startedAt).getTime()) / 1000,
    );
    const maxDurationSeconds = active.maxSessionHours * 3600;
    const hourlyRate = Number(active.hourlyRate);
    const walletSeconds =
      hourlyRate > 0 ? Math.floor((Number(active.renterBalance) / hourlyRate) * 3600) : 0;
    const limitSeconds = Math.max(0, Math.min(maxDurationSeconds, walletSeconds));
    const secondsRemaining = Math.max(0, Math.floor(limitSeconds - elapsedSeconds));

    res.json({
      listingId: record.listing.id,
      active: true,
      sessionId: active.id,
      command: secondsRemaining > 0 ? 'KEEP_ALIVE' : 'CUTOFF',
      secondsRemaining,
      remoteSoftware: active.remoteSoftware,
      suggestedNewPassword:
        secondsRemaining > 0 ? null : crypto.randomBytes(9).toString('base64url'),
    });
  } catch (error) {
    console.error('Agent status error:', error);
    res.status(500).json({ error: 'Gagal menyemak status sesi ejen.' });
  }
});

// ======================== FLEXIBLE SESSIONS ========================

app.get('/api/sessions/mine', requireAuth, async (req: AuthRequest, res) => {
  try {
    await enforceExpiredSessions();
    const rows = await getUserSessions(req.profile!.id);
    res.json({
      sessions: rows.map((s) => ({
        ...s,
        hourlyRate: Number(s.hourlyRate),
        totalCharged: s.totalCharged ? Number(s.totalCharged) : null,
        platformCommission: s.platformCommission ? Number(s.platformCommission) : null,
        hostPayout: s.hostPayout ? Number(s.hostPayout) : null,
      })),
    });
  } catch (error) {
    console.error('User sessions fetch error:', error);
    res.status(500).json({ error: 'Gagal memuatkan senarai sesi.' });
  }
});

app.post('/api/sessions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = createSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'ID perkakasan tidak sah.' });
      return;
    }

    const [listing] = await db
      .select()
      .from(listings)
      .where(eq(listings.id, parsed.data.listingId))
      .limit(1);

    if (!listing || listing.status !== 'approved' || !listing.isAvailable) {
      res.status(404).json({ error: 'Perkakasan ini tidak tersedia buat masa ini.' });
      return;
    }

    if (listing.hostId === req.profile!.id) {
      res.status(400).json({ error: 'Anda tidak boleh menyewa perkakasan milik sendiri.' });
      return;
    }

    const [freshRenter] = await db
      .select({ walletBalance: profiles.walletBalance })
      .from(profiles)
      .where(eq(profiles.id, req.profile!.id))
      .limit(1);

    const balance = Number(freshRenter?.walletBalance ?? 0);
    const rate = Number(listing.hourlyRate);
    if (balance < rate) {
      res.status(400).json({
        error: `Baki dompet minimum 1 jam (RM${rate.toFixed(2)}) diperlukan.`,
        code: 'INSUFFICIENT_BALANCE',
        requiredAmount: rate,
        currentBalance: balance,
      });
      return;
    }

    const [created] = await db
      .insert(flexibleSessions)
      .values({
        listingId: listing.id,
        renterId: req.profile!.id,
        hostId: listing.hostId,
        hourlyRate: listing.hourlyRate,
        maxSessionHours: listing.maxSessionHours,
        status: 'waiting_host',
      })
      .returning();

    res.status(201).json({
      session: { ...created, hourlyRate: Number(created.hourlyRate) },
    });
  } catch (error) {
    console.error('Create session error:', error);
    res.status(500).json({ error: 'Gagal memulakan permintaan sesi.' });
  }
});

app.get('/api/sessions/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sessionId = Number(req.params['id']);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ error: 'ID sesi tidak sah.' });
      return;
    }

    await enforceExpiredSessions();
    const detail = await getSessionDetail(
      sessionId,
      req.profile!.id,
      req.profile!.role === 'admin',
    );
    if (detail === null) {
      res.status(404).json({ error: 'Sesi tidak ditemui.' });
      return;
    }
    if (detail === 'FORBIDDEN') {
      res.status(403).json({ error: 'Akses sesi tidak dibenarkan.' });
      return;
    }

    res.json({
      session: {
        ...detail,
        hourlyRate: Number(detail.hourlyRate),
        listingImageUrl: resolveDisplayMediaUrl(detail.listingImageUrl),
        totalCharged: detail.totalCharged ? Number(detail.totalCharged) : null,
        platformCommission: detail.platformCommission
          ? Number(detail.platformCommission)
          : null,
        hostPayout: detail.hostPayout ? Number(detail.hostPayout) : null,
      },
    });
  } catch (error) {
    console.error('Get session detail error:', error);
    res.status(500).json({ error: 'Gagal memuatkan bilik sesi.' });
  }
});

app.post('/api/sessions/:id/start', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sessionId = Number(req.params['id']);
    const parsed = startSessionSchema.safeParse(req.body);
    if (!Number.isInteger(sessionId) || sessionId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Sila lengkapkan maklumat perisian dan akses sambungan.' });
      return;
    }

    const outcome = await db.transaction(async (tx) => {
      const [session] = await tx
        .select()
        .from(flexibleSessions)
        .where(eq(flexibleSessions.id, sessionId))
        .limit(1);

      if (!session) return { error: 'Sesi tidak ditemui.', status: 404 as const };
      if (session.hostId !== req.profile!.id) {
        return { error: 'Hanya pemilik perkakasan boleh memulakan sesi ini.', status: 403 as const };
      }
      if (session.status !== 'waiting_host') {
        return { error: 'Sesi ini bukan lagi dalam status menunggu hos.', status: 400 as const };
      }

      const [updated] = await tx
        .update(flexibleSessions)
        .set({
          status: 'active',
          remoteSoftware: parsed.data.remoteSoftware,
          remoteCredentials: parsed.data.remoteCredentials,
          startedAt: new Date(),
        })
        .where(and(eq(flexibleSessions.id, sessionId), eq(flexibleSessions.status, 'waiting_host')))
        .returning();

      if (!updated) {
        return { error: 'Status sesi telah berubah.', status: 409 as const };
      }

      await tx
        .update(listings)
        .set({ isAvailable: false })
        .where(eq(listings.id, session.listingId));

      return { status: 200 as const, session: updated };
    });

    if ('error' in outcome) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    res.json({
      session: { ...outcome.session, hourlyRate: Number(outcome.session.hourlyRate) },
    });
  } catch (error) {
    console.error('Start session error:', error);
    res.status(500).json({ error: 'Gagal memulakan sesi jarak jauh.' });
  }
});

app.post('/api/sessions/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sessionId = Number(req.params['id']);
    const [session] = await db
      .select()
      .from(flexibleSessions)
      .where(eq(flexibleSessions.id, sessionId))
      .limit(1);

    if (!session) {
      res.status(404).json({ error: 'Sesi tidak ditemui.' });
      return;
    }
    if (session.renterId !== req.profile!.id && session.hostId !== req.profile!.id) {
      res.status(403).json({ error: 'Akses tidak dibenarkan.' });
      return;
    }
    if (session.status !== 'waiting_host') {
      res.status(400).json({ error: 'Hanya sesi menunggu hos boleh dibatalkan.' });
      return;
    }

    const [updated] = await db
      .update(flexibleSessions)
      .set({ status: 'cancelled', endedAt: new Date() })
      .where(and(eq(flexibleSessions.id, sessionId), eq(flexibleSessions.status, 'waiting_host')))
      .returning();

    res.json({ session: updated });
  } catch (error) {
    console.error('Cancel session error:', error);
    res.status(500).json({ error: 'Gagal membatalkan sesi.' });
  }
});

app.post('/api/sessions/:id/end', requireAuth, async (req: AuthRequest, res) => {
  try {
    const sessionId = Number(req.params['id']);
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      res.status(400).json({ error: 'ID sesi tidak sah.' });
      return;
    }

    const result = await endFlexibleSessionAtomic(
      sessionId,
      req.profile!.id,
      req.profile!.role === 'admin',
    );
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.json({
      session: {
        ...result.session,
        hourlyRate: Number(result.session.hourlyRate),
        totalCharged: Number(result.session.totalCharged ?? 0),
        platformCommission: Number(result.session.platformCommission ?? 0),
        hostPayout: Number(result.session.hostPayout ?? 0),
      },
    });
  } catch (error) {
    console.error('End session error:', error);
    res.status(500).json({ error: 'Gagal menamatkan sesi dan menyelesaikan bil.' });
  }
});

// ======================== ADMIN PANEL ========================

app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
  try {
    const data = await getAdminOverview();
    res.json({
      stats: data.stats,
      listings: data.listings.map((l) => ({
        ...l,
        hourlyRate: Number(l.hourlyRate),
        imageUrl: resolveDisplayMediaUrl(l.imageUrl),
        proofImageUrl: resolveDisplayMediaUrl(l.proofImageUrl),
      })),
      transactions: data.transactions.map((t) => ({
        ...t,
        amount: Number(t.amount),
        receiptUrl: resolveDisplayMediaUrl(t.receiptUrl),
      })),
    });
  } catch (error) {
    console.error('Admin overview error:', error);
    res.status(500).json({ error: 'Gagal memuatkan data admin.' });
  }
});

app.post('/api/admin/listings/:id/review', requireAdmin, async (req, res) => {
  try {
    const listingId = Number(req.params['id']);
    const parsed = reviewSchema.safeParse(req.body);
    if (!Number.isInteger(listingId) || listingId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Permintaan semakan tidak sah.' });
      return;
    }

    const nextStatus = parsed.data.action === 'approve' ? 'approved' : 'rejected';
    const [updated] = await db
      .update(listings)
      .set({ status: nextStatus })
      .where(eq(listings.id, listingId))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Perkakasan tidak ditemui.' });
      return;
    }

    res.json({ listing: { ...updated, hourlyRate: Number(updated.hourlyRate) } });
  } catch (error) {
    console.error('Admin review listing error:', error);
    res.status(500).json({ error: 'Gagal mengemas kini status perkakasan.' });
  }
});

app.post('/api/admin/transactions/:id/review', requireAdmin, async (req, res) => {
  try {
    const txId = Number(req.params['id']);
    const parsed = reviewSchema.safeParse(req.body);
    if (!Number.isInteger(txId) || txId <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Permintaan semakan tidak sah.' });
      return;
    }

    const outcome = await db.transaction(async (tx) => {
      const [record] = await tx
        .select()
        .from(walletTransactions)
        .where(eq(walletTransactions.id, txId))
        .limit(1);

      if (!record) return { error: 'Rekod transaksi tidak ditemui.', status: 404 as const };
      if (record.status !== 'pending') {
        return { error: 'Transaksi ini telah diproses sebelum ini.', status: 409 as const };
      }

      if (record.type === 'topup') {
        const nextStatus = parsed.data.action === 'approve' ? 'approved' : 'rejected';
        const [updated] = await tx
          .update(walletTransactions)
          .set({ status: nextStatus })
          .where(and(eq(walletTransactions.id, txId), eq(walletTransactions.status, 'pending')))
          .returning();

        if (!updated) {
          return { error: 'Transaksi telah diproses.', status: 409 as const };
        }

        if (nextStatus === 'approved') {
          await tx
            .update(profiles)
            .set({
              walletBalance: sql`(${profiles.walletBalance}::numeric + ${record.amount}::numeric)`,
            })
            .where(eq(profiles.id, record.userId));
        }
        return { status: 200 as const, transaction: updated };
      }

      if (record.type === 'payout') {
        const nextStatus = parsed.data.action === 'approve' ? 'completed' : 'rejected';
        const [updated] = await tx
          .update(walletTransactions)
          .set({ status: nextStatus })
          .where(and(eq(walletTransactions.id, txId), eq(walletTransactions.status, 'pending')))
          .returning();

        if (!updated) {
          return { error: 'Transaksi telah diproses.', status: 409 as const };
        }

        // Refund reserved payout amount if rejected
        if (nextStatus === 'rejected') {
          await tx
            .update(profiles)
            .set({
              walletBalance: sql`(${profiles.walletBalance}::numeric + ${record.amount}::numeric)`,
            })
            .where(eq(profiles.id, record.userId));
        }
        return { status: 200 as const, transaction: updated };
      }

      return { error: 'Jenis transaksi tidak boleh disemak.', status: 400 as const };
    });

    if ('error' in outcome) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    res.json({
      transaction: { ...outcome.transaction, amount: Number(outcome.transaction.amount) },
    });
  } catch (error) {
    console.error('Admin review transaction error:', error);
    res.status(500).json({ error: 'Gagal memproses semakan transaksi.' });
  }
});

// ======================== VITE / STATIC SERVING ========================

async function startServer() {
  const port = Number(process.env['PORT'] ?? 3000);
  const isProd = process.env['NODE_ENV'] === 'production';

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use('/src/assets', express.static(path.resolve(distDir, 'src/assets')));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint tidak ditemui.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.use('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint tidak ditemui.' });
        return;
      }
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        next(e);
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`KiraKuasa server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});