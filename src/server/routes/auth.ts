import crypto from 'crypto';
import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { companies, companySettings, emailOtps, users, vendors } from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import { hashPassword, signSessionToken, verifyPassword } from '../crypto.ts';
import { recalculateVendorRisk } from '../domain.ts';
import { EmailDeliveryError, sendRegistrationOtpEmail } from '../email.ts';

export const authRouter = Router();

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_OTP_ATTEMPTS = 5;

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function verifyAndConsumeOtp(params: {
  email: string;
  role: 'COMPANY' | 'VENDOR';
  otp: string;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const cleanOtp = String(params.otp || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    return { ok: false, status: 400, error: 'Please enter the 6-digit OTP sent to your email.' };
  }

  const [record] = await db
    .select()
    .from(emailOtps)
    .where(
      and(
        eq(emailOtps.email, params.email),
        eq(emailOtps.role, params.role),
        eq(emailOtps.consumed, false),
      ),
    )
    .orderBy(desc(emailOtps.id))
    .limit(1);

  if (!record) {
    return {
      ok: false,
      status: 400,
      error: 'No active OTP found for this email. Please request a new code.',
    };
  }

  if (Date.now() > record.expiresAt) {
    await db.update(emailOtps).set({ consumed: true }).where(eq(emailOtps.id, record.id));
    return { ok: false, status: 400, error: 'OTP has expired. Please request a new verification code.' };
  }

  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    await db.update(emailOtps).set({ consumed: true }).where(eq(emailOtps.id, record.id));
    return {
      ok: false,
      status: 429,
      error: 'Too many invalid OTP attempts. Please request a new verification code.',
    };
  }

  const valid = verifyPassword(cleanOtp, record.otpHash);
  if (!valid) {
    await db
      .update(emailOtps)
      .set({ attempts: record.attempts + 1 })
      .where(eq(emailOtps.id, record.id));
    const remaining = MAX_OTP_ATTEMPTS - (record.attempts + 1);
    return {
      ok: false,
      status: 400,
      error:
        remaining > 0
          ? `Invalid OTP code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
          : 'Invalid OTP code. Maximum attempts exceeded—please request a new code.',
    };
  }

  await db.update(emailOtps).set({ consumed: true }).where(eq(emailOtps.id, record.id));
  return { ok: true };
}

authRouter.get('/demo-accounts', (_req, res) => {
  res.json({
    companies: [
      {
        email: 'apex@company.demo',
        label: 'Apex Industrial Systems',
        industry: 'Industrial Manufacturing',
      },
      {
        email: 'meridian@company.demo',
        label: 'Meridian Logistics Corp',
        industry: 'Supply Chain & Warehousing',
      },
    ],
    vendors: [
      {
        email: 'volt@vendor.demo',
        label: 'VoltEdge Electrical & Controls',
        category: 'Electrical Services',
      },
      {
        email: 'stratos@vendor.demo',
        label: 'Stratos Cloud & Security',
        category: 'IT & Cybersecurity',
      },
      {
        email: 'ironclad@vendor.demo',
        label: 'Ironclad HVAC & Mechanical',
        category: 'HVAC & Mechanical',
      },
      {
        email: 'vanguard@vendor.demo',
        label: 'Vanguard Civil & Structural',
        category: 'Civil & Construction',
      },
      {
        email: 'precision@vendor.demo',
        label: 'Precision Fleet & Logistics',
        category: 'Logistics & Transport',
      },
    ],
    demoPasswordHint: 'Demo@1234',
  });
});

// Send 6-digit Email OTP before completing Company or Vendor registration
authRouter.post('/register/send-otp', async (req, res) => {
  try {
    const { email, portalRole, entityName } = req.body ?? {};
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (portalRole !== 'COMPANY' && portalRole !== 'VENDOR') {
      res.status(400).json({ error: 'Invalid portal role.' });
      return;
    }

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    // Invalidate previous unconsumed OTPs for this email & role
    await db
      .update(emailOtps)
      .set({ consumed: true })
      .where(and(eq(emailOtps.email, normalizedEmail), eq(emailOtps.role, portalRole)));

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = hashPassword(otp);

    const [insertedOtp] = await db
      .insert(emailOtps)
      .values({
        email: normalizedEmail,
        role: portalRole,
        otpHash,
        expiresAt: Date.now() + OTP_TTL_MS,
        attempts: 0,
        consumed: false,
      })
      .returning();

    let delivery;
    try {
      delivery = await sendRegistrationOtpEmail({
        to: normalizedEmail,
        otp,
        portalRole,
        entityName: String(entityName || normalizedEmail.split('@')[0]),
      });
    } catch (sendErr) {
      await db.update(emailOtps).set({ consumed: true }).where(eq(emailOtps.id, insertedOtp.id));
      if (sendErr instanceof EmailDeliveryError) {
        res.status(sendErr.statusCode).json({ error: sendErr.message });
        return;
      }
      throw sendErr;
    }

    res.json({
      sent: true,
      email: normalizedEmail,
      expiresInMinutes: 10,
      deliveredVia: delivery.deliveredVia,
      sandboxOtp: delivery.sandboxOtp,
      message: delivery.note,
    });
  } catch (error) {
    console.error('Send registration OTP error:', error);
    res.status(500).json({ error: 'Failed to send verification OTP email. Please check email settings.' });
  }
});

authRouter.post('/company/register', async (req, res) => {
  try {
    const {
      companyName,
      ownerName,
      email,
      phone,
      address,
      industry,
      password,
      confirmPassword,
      otp,
    } = req.body ?? {};

    if (!companyName || !ownerName || !email || !phone || !address || !industry || !password) {
      res.status(400).json({ error: 'All company registration fields are required.' });
      return;
    }
    if (String(password).length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const otpCheck = await verifyAndConsumeOtp({
      email: normalizedEmail,
      role: 'COMPANY',
      otp: String(otp || ''),
    });
    if (!otpCheck.ok) {
      res.status(otpCheck.status).json({ error: otpCheck.error });
      return;
    }

    const passwordHash = hashPassword(String(password));
    const [newUser] = await db
      .insert(users)
      .values({
        email: normalizedEmail,
        passwordHash,
        role: 'COMPANY',
        displayName: String(companyName).trim(),
        emailVerified: true,
      })
      .returning();

    const [newCompany] = await db
      .insert(companies)
      .values({
        userId: newUser.id,
        companyName: String(companyName).trim(),
        ownerName: String(ownerName).trim(),
        email: normalizedEmail,
        phone: String(phone).trim(),
        address: String(address).trim(),
        industry: String(industry).trim(),
      })
      .returning();

    await db.insert(companySettings).values({ companyId: newCompany.id });

    const token = signSessionToken({
      userId: newUser.id,
      role: 'COMPANY',
      email: newUser.email,
    });

    res.status(201).json({
      token,
      user: {
        userId: newUser.id,
        email: newUser.email,
        role: 'COMPANY',
        displayName: newCompany.companyName,
        companyId: newCompany.id,
        profile: newCompany,
      },
    });
  } catch (error) {
    console.error('Company register error:', error);
    res.status(500).json({ error: 'Failed to register company account.' });
  }
});

authRouter.post('/company/login', async (req, res) => {
  try {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const [user] = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);

    if (!user || user.role !== 'COMPANY' || !user.passwordHash) {
      res.status(401).json({ error: 'Invalid company credentials.' });
      return;
    }
    if (!verifyPassword(String(password), user.passwordHash)) {
      res.status(401).json({ error: 'Invalid company credentials.' });
      return;
    }

    const [company] = await db
      .select()
      .from(companies)
      .where(eq(companies.userId, user.id))
      .limit(1);

    if (!company) {
      res.status(404).json({ error: 'Company profile not found.' });
      return;
    }

    const token = signSessionToken({
      userId: user.id,
      role: 'COMPANY',
      email: user.email,
    });

    res.json({
      token,
      user: {
        userId: user.id,
        email: user.email,
        role: 'COMPANY',
        displayName: company.companyName,
        companyId: company.id,
        profile: company,
      },
    });
  } catch (error) {
    console.error('Company login error:', error);
    res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

authRouter.post('/vendor/register', async (req, res) => {
  try {
    const {
      vendorName,
      contactPerson,
      email,
      phone,
      address,
      serviceCategory,
      businessDescription,
      password,
      confirmPassword,
      otp,
    } = req.body ?? {};

    if (
      !vendorName ||
      !contactPerson ||
      !email ||
      !phone ||
      !address ||
      !serviceCategory ||
      !businessDescription ||
      !password
    ) {
      res.status(400).json({ error: 'All vendor registration fields are required.' });
      return;
    }
    if (String(password).length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const otpCheck = await verifyAndConsumeOtp({
      email: normalizedEmail,
      role: 'VENDOR',
      otp: String(otp || ''),
    });
    if (!otpCheck.ok) {
      res.status(otpCheck.status).json({ error: otpCheck.error });
      return;
    }

    const passwordHash = hashPassword(String(password));
    const [newUser] = await db
      .insert(users)
      .values({
        email: normalizedEmail,
        passwordHash,
        role: 'VENDOR',
        displayName: String(vendorName).trim(),
        emailVerified: true,
      })
      .returning();

    const vendorCode = `VND-${Math.floor(1000 + Math.random() * 9000)}`;
    const [newVendor] = await db
      .insert(vendors)
      .values({
        userId: newUser.id,
        vendorCode,
        vendorName: String(vendorName).trim(),
        contactPerson: String(contactPerson).trim(),
        email: normalizedEmail,
        phone: String(phone).trim(),
        address: String(address).trim(),
        serviceCategory: String(serviceCategory).trim(),
        businessDescription: String(businessDescription).trim(),
        status: 'Active',
      })
      .returning();

    await recalculateVendorRisk(newVendor.id);

    const token = signSessionToken({
      userId: newUser.id,
      role: 'VENDOR',
      email: newUser.email,
    });

    res.status(201).json({
      token,
      user: {
        userId: newUser.id,
        email: newUser.email,
        role: 'VENDOR',
        displayName: newVendor.vendorName,
        vendorId: newVendor.id,
        profile: newVendor,
      },
    });
  } catch (error) {
    console.error('Vendor register error:', error);
    res.status(500).json({ error: 'Failed to register vendor account.' });
  }
});

authRouter.post('/vendor/login', async (req, res) => {
  try {
    const { email, password } = req.body ?? {};
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const [user] = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);

    if (!user || user.role !== 'VENDOR' || !user.passwordHash) {
      res.status(401).json({ error: 'Invalid vendor credentials.' });
      return;
    }
    if (!verifyPassword(String(password), user.passwordHash)) {
      res.status(401).json({ error: 'Invalid vendor credentials.' });
      return;
    }

    const [vendor] = await db
      .select()
      .from(vendors)
      .where(eq(vendors.userId, user.id))
      .limit(1);

    if (!vendor) {
      res.status(404).json({ error: 'Vendor profile not found.' });
      return;
    }

    const token = signSessionToken({
      userId: user.id,
      role: 'VENDOR',
      email: user.email,
    });

    res.json({
      token,
      user: {
        userId: user.id,
        email: user.email,
        role: 'VENDOR',
        displayName: vendor.vendorName,
        vendorId: vendor.id,
        profile: vendor,
      },
    });
  } catch (error) {
    console.error('Vendor login error:', error);
    res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

authRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const auth = req.auth!;
    if (auth.role === 'COMPANY' && auth.companyId) {
      const [profile] = await db
        .select()
        .from(companies)
        .where(eq(companies.id, auth.companyId))
        .limit(1);
      res.json({ user: { ...auth, profile } });
    } else if (auth.role === 'VENDOR' && auth.vendorId) {
      const [profile] = await db
        .select()
        .from(vendors)
        .where(eq(vendors.id, auth.vendorId))
        .limit(1);
      res.json({ user: { ...auth, profile } });
    } else {
      res.status(404).json({ error: 'Profile not found' });
    }
  } catch (error) {
    console.error('Get me error:', error);
    res.status(500).json({ error: 'Failed to load profile' });
  }
});
