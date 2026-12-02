import type { Request, Response, NextFunction } from 'express';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { verifySessionToken } from '../lib/passwordCrypto.ts';
import type { ConnectedClient, UserRole } from '../types/accounting.ts';

export interface AuthenticatedUser {
  id: number;
  uid: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

const activeClientsMap = new Map<string, ConnectedClient>();

export function trackClientSession(
  user: AuthenticatedUser,
  ipAddress: string,
  hostname = 'LAN-WORKSTATION',
  activeCompany = 'Active Workspace'
) {
  const key = `${user.username}@${ipAddress}`;
  const existing = activeClientsMap.get(key);
  const now = new Date().toISOString();
  activeClientsMap.set(key, {
    id: existing?.id || `cli-${user.id}-${Date.now().toString(36)}`,
    hostname,
    ipAddress,
    username: user.username,
    role: user.role,
    connectedAt: existing?.connectedAt || now,
    lastSeenAt: now,
    activeCompany,
  });
}

export function removeClientSession(username: string, ipAddress: string) {
  activeClientsMap.delete(`${username}@${ipAddress}`);
}

export function listConnectedClients(): ConnectedClient[] {
  const cutoff = Date.now() - 30 * 60 * 1000;
  for (const [k, v] of activeClientsMap.entries()) {
    if (new Date(v.lastSeenAt).getTime() < cutoff) {
      activeClientsMap.delete(k);
    }
  }
  return Array.from(activeClientsMap.values());
}

async function getOrCreateFirebaseUser(uid: string, email: string, name?: string): Promise<AuthenticatedUser> {
  const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (existing.length > 0) {
    const u = existing[0];
    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, u.id));
    return {
      id: u.id,
      uid: u.uid,
      username: u.username,
      email: u.email,
      fullName: u.fullName,
      role: (u.role as UserRole) || 'Data Entry',
      isActive: u.isActive,
    };
  }

  const countRes = await db.select({ count: sql<number>`count(*)::int` }).from(users);
  const totalUsers = countRes[0]?.count ?? 0;
  const assignedRole: UserRole = totalUsers === 0 ? 'Admin' : 'Accountant';
  const baseUsername = (email.split('@')[0] || `user_${uid.slice(0, 6)}`).replace(/[^a-zA-Z0-9._-]/g, '');
  const uniqueUsername = totalUsers === 0 ? baseUsername : `${baseUsername}_${uid.slice(0, 4)}`;

  const inserted = await db
    .insert(users)
    .values({
      uid,
      username: uniqueUsername,
      email,
      fullName: name || baseUsername,
      role: assignedRole,
      isActive: true,
      lastLoginAt: new Date(),
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email,
        lastLoginAt: new Date(),
      },
    })
    .returning();

  const u = inserted[0];
  return {
    id: u.id,
    uid: u.uid,
    username: u.username,
    email: u.email,
    fullName: u.fullName,
    role: (u.role as UserRole) || assignedRole,
    isActive: u.isActive,
  };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || '127.0.0.1';
  const clientHost = (req.headers['x-client-host'] as string) || 'Desktop Client';

  // 1. Check server-signed LAN Bearer token
  if (token.startsWith('dap.')) {
    const payload = verifySessionToken(token);
    if (!payload) {
      return res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
    }
    try {
      const rows = await db.select().from(users).where(eq(users.id, payload.userId)).limit(1);
      if (rows.length === 0 || !rows[0].isActive) {
        return res.status(401).json({ error: 'User account is inactive or no longer exists.' });
      }
      const u = rows[0];
      req.authUser = {
        id: u.id,
        uid: u.uid,
        username: u.username,
        email: u.email,
        fullName: u.fullName,
        role: (u.role as UserRole) || 'Data Entry',
        isActive: u.isActive,
      };
      trackClientSession(req.authUser, clientIp, clientHost);
      return next();
    } catch (error) {
      console.error('Error loading user session:', error);
      return res.status(500).json({ error: 'Unable to verify user session.' });
    }
  }

  // 2. Check Firebase ID Token
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const dbUser = await getOrCreateFirebaseUser(
      decoded.uid,
      decoded.email || `${decoded.uid}@firebase.local`,
      decoded.name
    );
    if (!dbUser.isActive) {
      return res.status(403).json({ error: 'Your account has been deactivated by an administrator.' });
    }
    req.authUser = dbUser;
    trackClientSession(dbUser, clientIp, clientHost);
    return next();
  } catch (error) {
    console.error('Token verification failed:', error);
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
};

export const requireRole = (allowedRoles: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}. Your role: ${req.authUser.role}.`,
      });
    }
    return next();
  };
};
