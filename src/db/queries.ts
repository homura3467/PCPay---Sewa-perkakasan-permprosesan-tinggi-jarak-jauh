import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db, isDatabaseConfigured } from './index.ts';
import {
  flexibleSessions,
  listings,
  mediaUploads,
  profiles,
  walletTransactions,
} from './schema.ts';

const ADMIN_EMAIL = (process.env['ADMIN_EMAIL'] ?? 'azfarhaziq53@gmail.com').toLowerCase();

export async function getOrCreateProfile(
  uid: string,
  email: string,
  fullName: string,
  emailVerified: boolean,
) {
  try {
    const normalizedEmail = email.toLowerCase();
    const isAdminCandidate = emailVerified && normalizedEmail === ADMIN_EMAIL;

    const existing = await db
      .select()
      .from(profiles)
      .where(eq(profiles.uid, uid))
      .limit(1);

    if (existing[0]) {
      if (isAdminCandidate && existing[0].role !== 'admin') {
        const [updated] = await db
          .update(profiles)
          .set({ role: 'admin', email: normalizedEmail })
          .where(eq(profiles.id, existing[0].id))
          .returning();
        return updated;
      }
      return existing[0];
    }

    const [created] = await db
      .insert(profiles)
      .values({
        uid,
        email: normalizedEmail,
        fullName: fullName || normalizedEmail.split('@')[0] || 'Pengguna',
        role: isAdminCandidate ? 'admin' : 'user',
        walletBalance: '0.00',
      })
      .onConflictDoUpdate({
        target: profiles.uid,
        set: { email: normalizedEmail },
      })
      .returning();

    return created;
  } catch (error) {
    console.error('Database profile upsert failed:', error);
    throw new Error('Gagal menyegerakkan profil pengguna.', { cause: error });
  }
}

export async function getApprovedMarketplaceListings() {
  if (!isDatabaseConfigured) return [];
  try {
    return await db
      .select({
        id: listings.id,
        hostId: listings.hostId,
        title: listings.title,
        cpu: listings.cpu,
        gpu: listings.gpu,
        ram: listings.ram,
        internetSpeed: listings.internetSpeed,
        tier: listings.tier,
        hourlyRate: listings.hourlyRate,
        maxSessionHours: listings.maxSessionHours,
        imageUrl: listings.imageUrl,
        proofImageUrl: listings.proofImageUrl,
        status: listings.status,
        isAvailable: listings.isAvailable,
        createdAt: listings.createdAt,
        hostName: profiles.fullName,
      })
      .from(listings)
      .innerJoin(profiles, eq(listings.hostId, profiles.id))
      .where(and(eq(listings.status, 'approved'), eq(listings.isAvailable, true)))
      .orderBy(desc(listings.createdAt));
  } catch (error) {
    console.error('Database listings query failed:', error);
    throw new Error('Gagal memuatkan senarai perkakasan.', { cause: error });
  }
}

export async function getWalletSummary(userId: number) {
  if (!isDatabaseConfigured) {
    return { profile: null, transactions: [], totalEarnings: 0, pendingPayouts: 0 };
  }
  try {
    const [profile] = await db
      .select({
        id: profiles.id,
        uid: profiles.uid,
        email: profiles.email,
        fullName: profiles.fullName,
        role: profiles.role,
        walletBalance: profiles.walletBalance,
        bankName: profiles.bankName,
        bankAccountNo: profiles.bankAccountNo,
      })
      .from(profiles)
      .where(eq(profiles.id, userId))
      .limit(1);

    const transactions = await db
      .select()
      .from(walletTransactions)
      .where(eq(walletTransactions.userId, userId))
      .orderBy(desc(walletTransactions.createdAt))
      .limit(50);

    const earningsRow = await db
      .select({
        totalEarned: sql<string>`COALESCE(SUM(${walletTransactions.amount}), 0.00)`,
      })
      .from(walletTransactions)
      .where(
        and(
          eq(walletTransactions.userId, userId),
          eq(walletTransactions.type, 'host_earning'),
          eq(walletTransactions.status, 'completed'),
        ),
      );

    const pendingPayoutRow = await db
      .select({
        totalPending: sql<string>`COALESCE(SUM(${walletTransactions.amount}), 0.00)`,
      })
      .from(walletTransactions)
      .where(
        and(
          eq(walletTransactions.userId, userId),
          eq(walletTransactions.type, 'payout'),
          eq(walletTransactions.status, 'pending'),
        ),
      );

    return {
      profile,
      transactions,
      totalEarnings: Number(earningsRow[0]?.totalEarned ?? 0),
      pendingPayouts: Number(pendingPayoutRow[0]?.totalPending ?? 0),
    };
  } catch (error) {
    console.error('Database wallet summary failed:', error);
    throw new Error('Gagal memuatkan maklumat dompet.', { cause: error });
  }
}

export async function getHostDashboardData(hostId: number) {
  if (!isDatabaseConfigured) return { listings: [], sessions: [] };
  try {
    const hostListings = await db
      .select()
      .from(listings)
      .where(eq(listings.hostId, hostId))
      .orderBy(desc(listings.createdAt));

    const incomingSessions = await db
      .select({
        id: flexibleSessions.id,
        listingId: flexibleSessions.listingId,
        listingTitle: listings.title,
        renterId: flexibleSessions.renterId,
        renterName: profiles.fullName,
        renterEmail: profiles.email,
        hourlyRate: flexibleSessions.hourlyRate,
        maxSessionHours: flexibleSessions.maxSessionHours,
        status: flexibleSessions.status,
        remoteSoftware: flexibleSessions.remoteSoftware,
        remoteCredentials: flexibleSessions.remoteCredentials,
        startedAt: flexibleSessions.startedAt,
        endedAt: flexibleSessions.endedAt,
        totalMinutes: flexibleSessions.totalMinutes,
        totalCharged: flexibleSessions.totalCharged,
        platformCommission: flexibleSessions.platformCommission,
        hostPayout: flexibleSessions.hostPayout,
        createdAt: flexibleSessions.createdAt,
      })
      .from(flexibleSessions)
      .innerJoin(listings, eq(flexibleSessions.listingId, listings.id))
      .innerJoin(profiles, eq(flexibleSessions.renterId, profiles.id))
      .where(eq(flexibleSessions.hostId, hostId))
      .orderBy(desc(flexibleSessions.createdAt))
      .limit(50);

    return { listings: hostListings, sessions: incomingSessions };
  } catch (error) {
    console.error('Database host dashboard query failed:', error);
    throw new Error('Gagal memuatkan data penjual.', { cause: error });
  }
}

export async function getUserSessions(userId: number) {
  if (!isDatabaseConfigured) return [];
  try {
    return await db
      .select({
        id: flexibleSessions.id,
        listingId: flexibleSessions.listingId,
        listingTitle: listings.title,
        listingCpu: listings.cpu,
        listingGpu: listings.gpu,
        renterId: flexibleSessions.renterId,
        hostId: flexibleSessions.hostId,
        hostName: profiles.fullName,
        hourlyRate: flexibleSessions.hourlyRate,
        maxSessionHours: flexibleSessions.maxSessionHours,
        status: flexibleSessions.status,
        remoteSoftware: flexibleSessions.remoteSoftware,
        remoteCredentials: flexibleSessions.remoteCredentials,
        startedAt: flexibleSessions.startedAt,
        endedAt: flexibleSessions.endedAt,
        totalMinutes: flexibleSessions.totalMinutes,
        totalCharged: flexibleSessions.totalCharged,
        platformCommission: flexibleSessions.platformCommission,
        hostPayout: flexibleSessions.hostPayout,
        createdAt: flexibleSessions.createdAt,
      })
      .from(flexibleSessions)
      .innerJoin(listings, eq(flexibleSessions.listingId, listings.id))
      .innerJoin(profiles, eq(flexibleSessions.hostId, profiles.id))
      .where(eq(flexibleSessions.renterId, userId))
      .orderBy(desc(flexibleSessions.createdAt))
      .limit(50);
  } catch (error) {
    console.error('Database user sessions query failed:', error);
    throw new Error('Gagal memuatkan senarai sesi anda.', { cause: error });
  }
}

export async function getSessionDetail(sessionId: number, viewerId: number, isAdmin: boolean) {
  if (!isDatabaseConfigured) return null;
  try {
    const [row] = await db
      .select({
        id: flexibleSessions.id,
        listingId: flexibleSessions.listingId,
        listingTitle: listings.title,
        listingCpu: listings.cpu,
        listingGpu: listings.gpu,
        listingRam: listings.ram,
        listingInternet: listings.internetSpeed,
        listingTier: listings.tier,
        listingImageUrl: listings.imageUrl,
        renterId: flexibleSessions.renterId,
        hostId: flexibleSessions.hostId,
        hourlyRate: flexibleSessions.hourlyRate,
        maxSessionHours: flexibleSessions.maxSessionHours,
        status: flexibleSessions.status,
        remoteSoftware: flexibleSessions.remoteSoftware,
        remoteCredentials: flexibleSessions.remoteCredentials,
        startedAt: flexibleSessions.startedAt,
        endedAt: flexibleSessions.endedAt,
        totalMinutes: flexibleSessions.totalMinutes,
        totalCharged: flexibleSessions.totalCharged,
        platformCommission: flexibleSessions.platformCommission,
        hostPayout: flexibleSessions.hostPayout,
        createdAt: flexibleSessions.createdAt,
      })
      .from(flexibleSessions)
      .innerJoin(listings, eq(flexibleSessions.listingId, listings.id))
      .where(eq(flexibleSessions.id, sessionId))
      .limit(1);

    if (!row) return null;
    if (!isAdmin && row.renterId !== viewerId && row.hostId !== viewerId) {
      return 'FORBIDDEN' as const;
    }

    const [renter] = await db
      .select({ fullName: profiles.fullName, walletBalance: profiles.walletBalance })
      .from(profiles)
      .where(eq(profiles.id, row.renterId))
      .limit(1);

    const [host] = await db
      .select({ fullName: profiles.fullName })
      .from(profiles)
      .where(eq(profiles.id, row.hostId))
      .limit(1);

    return {
      ...row,
      renterName: renter?.fullName ?? 'Penyewa',
      renterBalance: Number(renter?.walletBalance ?? 0),
      hostName: host?.fullName ?? 'Penjual',
    };
  } catch (error) {
    console.error('Database session detail query failed:', error);
    throw new Error('Gagal memuatkan butiran sesi.', { cause: error });
  }
}

export async function createMediaUpload(
  ownerId: number,
  purpose: 'proof' | 'receipt',
  mimeType: string,
  dataBase64: string,
) {
  try {
    const [row] = await db
      .insert(mediaUploads)
      .values({ ownerId, purpose, mimeType, dataBase64 })
      .returning({ id: mediaUploads.id });
    return row;
  } catch (error) {
    console.error('Database media upload failed:', error);
    throw new Error('Gagal menyimpan fail imej.', { cause: error });
  }
}

export async function getMediaUploadById(id: number) {
  try {
    const [row] = await db
      .select()
      .from(mediaUploads)
      .where(eq(mediaUploads.id, id))
      .limit(1);
    return row ?? null;
  } catch (error) {
    console.error('Database media fetch failed:', error);
    throw new Error('Gagal mendapatkan imej.', { cause: error });
  }
}

export async function endFlexibleSessionAtomic(
  sessionId: number,
  actorId: number,
  isAdmin: boolean,
) {
  try {
    return await db.transaction(async (tx) => {
      const [session] = await tx
        .select()
        .from(flexibleSessions)
        .where(eq(flexibleSessions.id, sessionId))
        .limit(1);

      if (!session) {
        return { error: 'Sesi tidak ditemui.', status: 404 as const };
      }
      if (!isAdmin && session.renterId !== actorId && session.hostId !== actorId) {
        return { error: 'Anda tiada akses untuk menamatkan sesi ini.', status: 403 as const };
      }
      if (session.status !== 'active' || !session.startedAt) {
        return { error: 'Hanya sesi aktif sahaja boleh ditamatkan.', status: 400 as const };
      }

      const [renter] = await tx
        .select()
        .from(profiles)
        .where(eq(profiles.id, session.renterId))
        .limit(1);

      if (!renter) {
        return { error: 'Profil penyewa tidak ditemui.', status: 404 as const };
      }

      const now = new Date();
      const elapsedMs = Math.max(0, now.getTime() - new Date(session.startedAt).getTime());
      const maxMinutes = session.maxSessionHours * 60;
      const totalMinutes = Math.min(maxMinutes, Math.max(1, Math.ceil(elapsedMs / 60000)));
      const hourlyRate = Number(session.hourlyRate);
      const rawCharge = Math.round(((totalMinutes / 60) * hourlyRate) * 100) / 100;
      const renterBalance = Number(renter.walletBalance);
      const totalCharged = Math.min(rawCharge, renterBalance);
      const platformCommission = Math.round(totalCharged * 0.12 * 100) / 100;
      const hostPayout = Math.round((totalCharged - platformCommission) * 100) / 100;

      // Conditional deduction prevents negative balance under concurrent clicks
      const [updatedSession] = await tx
        .update(flexibleSessions)
        .set({
          status: 'completed',
          endedAt: now,
          totalMinutes,
          totalCharged: totalCharged.toFixed(2),
          platformCommission: platformCommission.toFixed(2),
          hostPayout: hostPayout.toFixed(2),
        })
        .where(and(eq(flexibleSessions.id, sessionId), eq(flexibleSessions.status, 'active')))
        .returning();

      if (!updatedSession) {
        return { error: 'Sesi ini sudah ditamatkan.', status: 409 as const };
      }

      if (totalCharged > 0) {
        const [debited] = await tx
          .update(profiles)
          .set({
            walletBalance: sql`(${profiles.walletBalance}::numeric - ${totalCharged.toFixed(2)}::numeric)`,
          })
          .where(
            and(
              eq(profiles.id, session.renterId),
              gte(profiles.walletBalance, totalCharged.toFixed(2)),
            ),
          )
          .returning();

        if (!debited) {
          throw new Error('Baki penyewa tidak mencukupi untuk penyelesaian.');
        }

        await tx.insert(walletTransactions).values({
          userId: session.renterId,
          type: 'session_charge',
          amount: totalCharged.toFixed(2),
          status: 'completed',
          referenceNote: `Caj sesi #${sessionId} (${totalMinutes} minit)`,
        });
      }

      if (hostPayout > 0) {
        await tx
          .update(profiles)
          .set({
            walletBalance: sql`(${profiles.walletBalance}::numeric + ${hostPayout.toFixed(2)}::numeric)`,
          })
          .where(eq(profiles.id, session.hostId));

        await tx.insert(walletTransactions).values({
          userId: session.hostId,
          type: 'host_earning',
          amount: hostPayout.toFixed(2),
          status: 'completed',
          referenceNote: `Pendapatan sesi #${sessionId} (88% bersih selepas komisen 12%)`,
        });
      }

      // Restore listing availability
      await tx
        .update(listings)
        .set({ isAvailable: true })
        .where(eq(listings.id, session.listingId));

      return { session: updatedSession, status: 200 as const };
    });
  } catch (error) {
    console.error('Atomic end session failed:', error);
    throw new Error('Gagal menamatkan sesi dan mengira caj.', { cause: error });
  }
}

/**
 * Automatically terminates active sessions that have exceeded maxSessionHours
 * or exhausted the renter's prepaid wallet balance. Safe to invoke on reads
 * because endFlexibleSessionAtomic uses conditional status='active' updates.
 */
export async function enforceExpiredSessions(): Promise<number> {
  if (!isDatabaseConfigured) return 0;
  try {
    const activeRows = await db
      .select({
        id: flexibleSessions.id,
        hostId: flexibleSessions.hostId,
        hourlyRate: flexibleSessions.hourlyRate,
        maxSessionHours: flexibleSessions.maxSessionHours,
        startedAt: flexibleSessions.startedAt,
        renterBalance: profiles.walletBalance,
      })
      .from(flexibleSessions)
      .innerJoin(profiles, eq(flexibleSessions.renterId, profiles.id))
      .where(eq(flexibleSessions.status, 'active'))
      .limit(50);

    const nowMs = Date.now();
    let endedCount = 0;

    for (const row of activeRows) {
      if (!row.startedAt) continue;
      const elapsedMs = Math.max(0, nowMs - new Date(row.startedAt).getTime());
      const maxMs = row.maxSessionHours * 60 * 60 * 1000;
      const totalMinutes = Math.max(1, Math.ceil(elapsedMs / 60000));
      const estimatedCharge = (totalMinutes / 60) * Number(row.hourlyRate);
      const balance = Number(row.renterBalance);

      if (elapsedMs >= maxMs || estimatedCharge >= balance) {
        try {
          const result = await endFlexibleSessionAtomic(row.id, row.hostId, true);
          if (!('error' in result)) endedCount += 1;
        } catch (err) {
          console.error(`Auto-cutoff failed for session #${row.id}:`, err);
        }
      }
    }

    return endedCount;
  } catch (error) {
    console.error('enforceExpiredSessions error:', error);
    return 0;
  }
}

export async function getListingAndActiveSessionForAgent(listingId: number) {
  if (!isDatabaseConfigured) return null;
  try {
    const [listing] = await db
      .select({
        id: listings.id,
        hostId: listings.hostId,
        isAvailable: listings.isAvailable,
        status: listings.status,
      })
      .from(listings)
      .where(eq(listings.id, listingId))
      .limit(1);

    if (!listing) return null;

    const [activeSession] = await db
      .select({
        id: flexibleSessions.id,
        hourlyRate: flexibleSessions.hourlyRate,
        maxSessionHours: flexibleSessions.maxSessionHours,
        remoteSoftware: flexibleSessions.remoteSoftware,
        startedAt: flexibleSessions.startedAt,
        renterBalance: profiles.walletBalance,
      })
      .from(flexibleSessions)
      .innerJoin(profiles, eq(flexibleSessions.renterId, profiles.id))
      .where(
        and(
          eq(flexibleSessions.listingId, listingId),
          eq(flexibleSessions.hostId, listing.hostId),
          eq(flexibleSessions.status, 'active'),
        ),
      )
      .limit(1);

    return { listing, activeSession: activeSession ?? null };
  } catch (error) {
    console.error('Agent status query failed:', error);
    throw new Error('Gagal menyemak status ejen.', { cause: error });
  }
}

export async function getAdminOverview() {
  if (!isDatabaseConfigured) {
    return {
      listings: [],
      transactions: [],
      stats: { totalCommission: 0, completedSessions: 0, activeSessions: 0 },
    };
  }
  try {
    const allListings = await db
      .select({
        id: listings.id,
        hostId: listings.hostId,
        hostName: profiles.fullName,
        hostEmail: profiles.email,
        title: listings.title,
        cpu: listings.cpu,
        gpu: listings.gpu,
        ram: listings.ram,
        internetSpeed: listings.internetSpeed,
        tier: listings.tier,
        hourlyRate: listings.hourlyRate,
        maxSessionHours: listings.maxSessionHours,
        imageUrl: listings.imageUrl,
        proofImageUrl: listings.proofImageUrl,
        status: listings.status,
        isAvailable: listings.isAvailable,
        createdAt: listings.createdAt,
      })
      .from(listings)
      .innerJoin(profiles, eq(listings.hostId, profiles.id))
      .orderBy(desc(listings.createdAt))
      .limit(100);

    const allTransactions = await db
      .select({
        id: walletTransactions.id,
        userId: walletTransactions.userId,
        userName: profiles.fullName,
        userEmail: profiles.email,
        bankName: profiles.bankName,
        bankAccountNo: profiles.bankAccountNo,
        type: walletTransactions.type,
        amount: walletTransactions.amount,
        status: walletTransactions.status,
        receiptUrl: walletTransactions.receiptUrl,
        referenceNote: walletTransactions.referenceNote,
        createdAt: walletTransactions.createdAt,
      })
      .from(walletTransactions)
      .innerJoin(profiles, eq(walletTransactions.userId, profiles.id))
      .orderBy(desc(walletTransactions.createdAt))
      .limit(100);

    const statsRow = await db
      .select({
        totalCommission: sql<string>`COALESCE(SUM(${flexibleSessions.platformCommission}), 0.00)`,
        completedSessions: sql<number>`COUNT(*) FILTER (WHERE ${flexibleSessions.status} = 'completed')`,
        activeSessions: sql<number>`COUNT(*) FILTER (WHERE ${flexibleSessions.status} = 'active')`,
      })
      .from(flexibleSessions);

    return {
      listings: allListings,
      transactions: allTransactions,
      stats: {
        totalCommission: Number(statsRow[0]?.totalCommission ?? 0),
        completedSessions: Number(statsRow[0]?.completedSessions ?? 0),
        activeSessions: Number(statsRow[0]?.activeSessions ?? 0),
      },
    };
  } catch (error) {
    console.error('Database admin overview failed:', error);
    throw new Error('Gagal memuatkan data panel admin.', { cause: error });
  }
}
