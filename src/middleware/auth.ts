import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateProfile } from '../db/queries.ts';

export interface AuthProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: string;
  walletBalance: string;
  bankName: string | null;
  bankAccountNo: string | null;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  profile?: AuthProfile;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sila log masuk untuk meneruskan.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token pengesahan tiada.' });
    return;
  }

  if (!adminAuth) {
    res.status(503).json({ error: 'Pengesahan Firebase belum dikonfigurasi pada pelayan.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    const displayName =
      typeof decoded.name === 'string' && decoded.name.trim()
        ? decoded.name.trim()
        : (decoded.email ?? 'Pengguna').split('@')[0];
    const profile = await getOrCreateProfile(
      decoded.uid,
      decoded.email ?? '',
      displayName,
      Boolean(decoded.email_verified),
    );
    req.profile = profile;
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    res.status(401).json({ error: 'Sesi tidak sah atau tamat tempoh.' });
  }
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await requireAuth(req, res, () => {
    if (!req.profile || req.profile.role !== 'admin') {
      res.status(403).json({ error: 'Akses terhad kepada Pentadbir sahaja.' });
      return;
    }
    next();
  });
};
