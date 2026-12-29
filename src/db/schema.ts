import {
  boolean,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('user'), // 'user' | 'admin'
  walletBalance: numeric('wallet_balance', { precision: 12, scale: 2 })
    .notNull()
    .default('0.00'),
  bankName: text('bank_name'),
  bankAccountNo: text('bank_account_no'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const listings = pgTable('listings', {
  id: serial('id').primaryKey(),
  hostId: integer('host_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  cpu: text('cpu').notNull(),
  gpu: text('gpu').notNull(),
  ram: text('ram').notNull(),
  internetSpeed: text('internet_speed').notNull(),
  tier: text('tier').notNull(), // 'tier_1' | 'tier_2' | 'tier_3'
  hourlyRate: numeric('hourly_rate', { precision: 10, scale: 2 }).notNull(),
  maxSessionHours: integer('max_session_hours').notNull().default(4),
  imageUrl: text('image_url'),
  proofImageUrl: text('proof_image_url').notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected'
  isAvailable: boolean('is_available').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const walletTransactions = pgTable('wallet_transactions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull(), // 'topup' | 'session_charge' | 'host_earning' | 'payout'
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected' | 'completed'
  receiptUrl: text('receipt_url'),
  referenceNote: text('reference_note'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const flexibleSessions = pgTable('flexible_sessions', {
  id: serial('id').primaryKey(),
  listingId: integer('listing_id')
    .references(() => listings.id, { onDelete: 'cascade' })
    .notNull(),
  renterId: integer('renter_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  hostId: integer('host_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  hourlyRate: numeric('hourly_rate', { precision: 10, scale: 2 }).notNull(),
  maxSessionHours: integer('max_session_hours').notNull(),
  status: text('status').notNull().default('waiting_host'), // 'waiting_host' | 'active' | 'completed' | 'cancelled'
  remoteSoftware: text('remote_software'),
  remoteCredentials: text('remote_credentials'),
  startedAt: timestamp('started_at'),
  endedAt: timestamp('ended_at'),
  totalMinutes: integer('total_minutes'),
  totalCharged: numeric('total_charged', { precision: 12, scale: 2 }),
  platformCommission: numeric('platform_commission', { precision: 12, scale: 2 }),
  hostPayout: numeric('host_payout', { precision: 12, scale: 2 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const mediaUploads = pgTable('media_uploads', {
  id: serial('id').primaryKey(),
  ownerId: integer('uploader_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  purpose: text('purpose').notNull(), // 'proof' | 'receipt'
  mimeType: text('mime_type').notNull(),
  dataBase64: text('data_base64').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
