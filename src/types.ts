export type TierType = 'tier_1' | 'tier_2' | 'tier_3';
export type UseCaseCategory = 'AI' | 'Workstation' | 'Gaming' | 'Awan';
export type UserRole = 'user' | 'admin';
export type ListingStatus = 'pending' | 'approved' | 'rejected';
export type TransactionType = 'topup' | 'session_charge' | 'host_earning' | 'payout';
export type TransactionStatus = 'pending' | 'approved' | 'rejected' | 'completed';
export type SessionStatus = 'waiting_host' | 'active' | 'completed' | 'cancelled';

export type AppRoute = 'marketplace' | 'wallet' | 'host' | 'sessions' | 'session-detail' | 'admin';

export interface Profile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  walletBalance: number;
  bankName: string | null;
  bankAccountNo: string | null;
}

export interface Listing {
  id: number;
  hostId: number;
  hostName?: string;
  hostEmail?: string;
  title: string;
  cpu: string;
  gpu: string;
  ram: string;
  internetSpeed: string;
  tier: TierType;
  hourlyRate: number;
  maxSessionHours: number;
  imageUrl: string | null;
  proofImageUrl: string;
  status: ListingStatus;
  isAvailable: boolean;
  createdAt: string;
}

export interface WalletTransaction {
  id: number;
  userId: number;
  userName?: string;
  userEmail?: string;
  bankName?: string | null;
  bankAccountNo?: string | null;
  type: TransactionType;
  amount: number;
  status: TransactionStatus;
  receiptUrl: string | null;
  referenceNote: string | null;
  createdAt: string;
}

export interface FlexibleSession {
  id: number;
  listingId: number;
  listingTitle: string;
  listingCpu?: string;
  listingGpu?: string;
  listingRam?: string;
  listingInternet?: string;
  listingTier?: TierType;
  listingImageUrl?: string | null;
  renterId: number;
  renterName?: string;
  renterEmail?: string;
  renterBalance?: number;
  hostId: number;
  hostName?: string;
  hourlyRate: number;
  maxSessionHours: number;
  status: SessionStatus;
  remoteSoftware: string | null;
  remoteCredentials: string | null;
  startedAt: string | null;
  endedAt: string | null;
  totalMinutes: number | null;
  totalCharged: number | null;
  platformCommission: number | null;
  hostPayout: number | null;
  createdAt: string;
}

export interface ToastMessage {
  id: number;
  tone: 'success' | 'error' | 'info';
  text: string;
}
