import fs from 'fs';
import path from 'path';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

function resolveProjectId(): string | undefined {
  if (process.env['FIREBASE_PROJECT_ID']?.trim()) {
    return process.env['FIREBASE_PROJECT_ID'].trim();
  }
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as { projectId?: string };
      if (parsed.projectId?.trim()) return parsed.projectId.trim();
    } catch (err) {
      console.warn('[AI Studio] Failed to parse firebase-applet-config.json:', err);
    }
  }
  return undefined;
}

let adminAuthInstance: Auth | null = null;
const projectId = resolveProjectId();

if (projectId) {
  const adminApp = getApps().length
    ? getApp()
    : initializeApp({ projectId });
  adminAuthInstance = getAuth(adminApp);
} else {
  console.warn('[AI Studio] Firebase Admin projectId not configured — auth verification disabled.');
}

export const adminAuth: Auth | null = adminAuthInstance;
