import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { companies, users, vendors } from '../db/schema.ts';
import { verifySessionToken } from '../server/crypto.ts';

export interface AuthenticatedContext {
  userId: number;
  email: string;
  role: 'COMPANY' | 'VENDOR';
  displayName: string;
  companyId?: number;
  vendorId?: number;
}

export interface AuthRequest extends Request {
  auth?: AuthenticatedContext;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token missing' });
    return;
  }

  try {
    const session = verifySessionToken(token);
    if (!session) {
      res.status(401).json({ error: 'Invalid or expired session token' });
      return;
    }

    const [user] = await db.select().from(users).where(eq(users.id, session.userId)).limit(1);
    if (!user) {
      res.status(401).json({ error: 'Account not found' });
      return;
    }

    if (user.role === 'COMPANY') {
      const [company] = await db
        .select()
        .from(companies)
        .where(eq(companies.userId, user.id))
        .limit(1);
      req.auth = {
        userId: user.id,
        email: user.email,
        role: 'COMPANY',
        displayName: user.displayName,
        companyId: company?.id,
      };
    } else {
      const [vendor] = await db
        .select()
        .from(vendors)
        .where(eq(vendors.userId, user.id))
        .limit(1);
      req.auth = {
        userId: user.id,
        email: user.email,
        role: 'VENDOR',
        displayName: user.displayName,
        vendorId: vendor?.id,
      };
    }
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
};

export const requireCompany = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (!req.auth || req.auth.role !== 'COMPANY' || !req.auth.companyId) {
    res.status(403).json({ error: 'Company portal access required' });
    return;
  }
  next();
};

export const requireVendor = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (!req.auth || req.auth.role !== 'VENDOR' || !req.auth.vendorId) {
    res.status(403).json({ error: 'Vendor portal access required' });
    return;
  }
  next();
};
