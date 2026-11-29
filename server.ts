import 'dotenv/config';
import { exec } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import express, { type Request, type Response } from 'express';

const execPromise = promisify(exec);
import { createServer as createViteServer } from 'vite';
import {
  ITEM_CATEGORIES,
  computePortalStats,
  filterAndSortItems,
  findPotentialDuplicates,
  maskEmailAddress,
  maskPhoneNumber,
  validateClaimInput,
  validateItemInput,
  validatePasscodeChangeInput,
  validatePasscodeResetInput,
  validateRecoveryEmailInput,
  validateRecoveryIdentifierInput,
  validateRecoveryResetInput,
  validateRegisterInput,
  validateStudentChangePasswordInput,
  validateStudentOtpResetInput,
  type AdminRecoveryTokenSummary,
  type ItemStatus,
  type PortalClaim,
  type PortalItem,
  type PortalMatch,
  type PortalNotification,
  type RecoveryStatus,
  type VerificationStatus,
} from './src/shared/portalLogic';
import {
  hashPassword,
  requireAdmin,
  requireAuth,
  signToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './src/server/auth';
import { db, initDatabase, UPLOADS_DIR } from './src/server/db';

initDatabase();

const app = express();
app.use(express.json({ limit: '30mb' }));
app.use(express.urlencoded({ extended: true, limit: '30mb' }));

function mapItemRow(row: Record<string, unknown>): PortalItem {
  return {
    id: Number(row.id),
    title: String(row.title),
    type: row.type === 'found' ? 'found' : 'lost',
    category: String(row.category),
    description: String(row.description),
    color: row.color ? String(row.color) : null,
    contactInfo: row.contact_info ? String(row.contact_info) : null,
    eventDate: String(row.event_date),
    eventTime: row.event_time ? String(row.event_time) : null,
    imageUrl: row.image_url ? String(row.image_url) : null,
    status: String(row.status) as ItemStatus,
    verificationStatus: String(row.verification_status ?? 'verified') as VerificationStatus,
    recoveryStatus: String(row.recovery_status ?? 'open') as RecoveryStatus,
    reporterId: Number(row.reporter_id),
    reporterName: String(row.reporter_name ?? 'Campus Member'),
    reporterDepartment: String(row.reporter_department ?? 'Sai University'),
    createdAt: String(row.created_at),
    pendingClaimCount: row.pending_claim_count !== undefined ? Number(row.pending_claim_count) : 0,
  };
}

function mapMatchRow(row: Record<string, unknown>): PortalMatch {
  return {
    id: Number(row.id),
    lostItemId: Number(row.lost_item_id),
    foundItemId: Number(row.found_item_id),
    lostItemTitle: String(row.lost_item_title ?? ''),
    foundItemTitle: String(row.found_item_title ?? ''),
    foundItemImageUrl: row.found_item_image_url ? String(row.found_item_image_url) : null,
    lostReporterId: Number(row.lost_reporter_id),
    foundReporterId: Number(row.found_reporter_id),
    matchScore: Number(row.match_score),
    matchReason: String(row.match_reason),
    status: String(row.status) as PortalMatch['status'],
    createdAt: String(row.created_at),
  };
}

function mapClaimRow(row: Record<string, unknown>): PortalClaim {
  return {
    id: Number(row.id),
    itemId: Number(row.item_id),
    itemTitle: String(row.item_title ?? ''),
    itemType: row.item_type === 'found' ? 'found' : 'lost',
    itemStatus: String(row.item_status ?? 'active') as ItemStatus,
    claimantId: Number(row.claimant_id),
    claimantName: String(row.claimant_name ?? ''),
    claimantEmail: String(row.claimant_email ?? ''),
    claimantStudentId: String(row.claimant_student_id ?? ''),
    proofDetails: String(row.proof_details),
    contactNote: String(row.contact_note),
    status: String(row.status) as PortalClaim['status'],
    reviewerNote: row.reviewer_note ? String(row.reviewer_note) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapNotificationRow(row: Record<string, unknown>): PortalNotification {
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    title: String(row.title),
    message: String(row.message),
    relatedItemId: row.related_item_id !== null ? Number(row.related_item_id) : null,
    isRead: Number(row.is_read) === 1,
    createdAt: String(row.created_at),
  };
}

function fetchAllItems(): PortalItem[] {
  const rows = db
    .prepare(
      `SELECT items.*, users.name AS reporter_name, users.department AS reporter_department,
        (SELECT COUNT(*) FROM claims WHERE claims.item_id = items.id AND claims.status = 'pending') AS pending_claim_count
       FROM items
       JOIN users ON users.id = items.reporter_id
       ORDER BY items.event_date DESC, items.id DESC`,
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapItemRow);
}

function fetchAllMatches(): PortalMatch[] {
  const rows = db
    .prepare(
      `SELECT matches.*,
              li.title AS lost_item_title, li.reporter_id AS lost_reporter_id,
              fi.title AS found_item_title, fi.image_url AS found_item_image_url,
              fi.reporter_id AS found_reporter_id
       FROM matches
       JOIN items li ON li.id = matches.lost_item_id
       JOIN items fi ON fi.id = matches.found_item_id
       ORDER BY matches.created_at DESC`,
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map(mapMatchRow);
}

function saveBase64Image(dataUrl: string): string | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;

  const mime = match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
    return null;
  }

  let ext = '';
  if (
    mime === 'image/png' &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    ext = 'png';
  } else if (mime === 'image/jpeg' && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    ext = 'jpg';
  } else if (
    mime === 'image/webp' &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    ext = 'webp';
  } else {
    return null;
  }

  const filename = `${crypto.randomUUID()}.${ext}`;
  const destination = path.resolve(UPLOADS_DIR, filename);
  if (!destination.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  fs.writeFileSync(destination, buffer);
  return `/uploads/${filename}`;
}

app.get('/uploads/:filename', (req: Request, res: Response) => {
  const filename = String(req.params.filename || '');
  if (!/^[0-9a-f-]{36}\.(png|jpg|webp)$/i.test(filename)) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  res.sendFile(resolved);
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'sai-university-lost-found' });
});

app.get('/api/meta', (_req: Request, res: Response) => {
  res.json({
    categories: ITEM_CATEGORIES,
  });
});

// --- Student Authentication ---

// --- Student Security Gateway (Email & SMS OTP Dispatch) ---

interface DispatchOtpOptions {
  studentName: string;
  email: string;
  phone?: string | null;
  otp: string;
  purpose: 'forgot_password' | 'change_password';
}

async function dispatchStudentSecurityOtp({
  studentName,
  email,
  phone,
  otp,
  purpose,
}: DispatchOtpOptions): Promise<{
  emailDispatchedVia: 'email' | 'server_log';
  smsDispatchedVia: 'sms' | 'server_log';
  maskedEmail: string;
  maskedPhone: string;
  devOtpPreview?: string;
}> {
  const maskedEmail = maskEmailAddress(email);
  const maskedPhone = maskPhoneNumber(phone);
  let emailDispatchedVia: 'email' | 'server_log' = 'server_log';
  let smsDispatchedVia: 'sms' | 'server_log' = 'server_log';

  const purposeText =
    purpose === 'change_password'
      ? 'account password update'
      : 'account password recovery';

  // 1. Dispatch Email OTP
  const resendApiKey = process.env.RESEND_API_KEY?.trim() ?? '';
  if (resendApiKey.length > 0) {
    const fromEmail =
      process.env.ADMIN_RECOVERY_FROM?.trim() || 'Sai University Portal <onboarding@resend.dev>';
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [email],
          subject: `Sai University Portal — Security OTP for ${purposeText}`,
          text: [
            `Hello ${studentName},`,
            '',
            `A single-use security OTP code was requested for your Sai University Lost & Found student account (${purposeText}).`,
            '',
            `Your 6-digit OTP verification code is: ${otp}`,
            'This code expires in 15 minutes and can only be used once.',
            '',
            `This code has also been dispatched via SMS to your registered mobile phone (${maskedPhone}).`,
            '',
            'If you did not initiate this request, please contact university student security immediately.',
          ].join('\n'),
        }),
      });
      if (response.ok) {
        emailDispatchedVia = 'email';
      }
    } catch {
      // Fall back to server log
    }
  }

  if (emailDispatchedVia === 'server_log') {
    console.info(
      `[Student Security Gateway - Email] OTP ${otp} dispatched to ${maskedEmail} (${email}) for ${purposeText}. (Expires in 15m)`,
    );
  }

  // 2. Dispatch SMS OTP
  const twilioSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twilioAuth = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twilioFrom = process.env.TWILIO_PHONE_NUMBER?.trim();

  if (twilioSid && twilioAuth && twilioFrom && phone) {
    try {
      const cleanPhone = phone.replace(/[\s\-()]/g, '');
      const bodyParams = new URLSearchParams();
      bodyParams.set('To', cleanPhone);
      bodyParams.set('From', twilioFrom);
      bodyParams.set(
        'Body',
        `Sai University Lost & Found: Your verification OTP is ${otp} for ${purposeText}. Valid for 15 minutes.`,
      );

      const response = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${Buffer.from(`${twilioSid}:${twilioAuth}`).toString('base64')}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: bodyParams.toString(),
        },
      );
      if (response.ok) {
        smsDispatchedVia = 'sms';
      }
    } catch {
      // Fall back to server log
    }
  }

  if (smsDispatchedVia === 'server_log') {
    console.info(
      `[Student Security Gateway - SMS] OTP ${otp} dispatched via SMS to ${maskedPhone} (${phone || 'No phone'}) for ${purposeText}. (Expires in 15m)`,
    );
  }

  // Provide dev helper when neither 3P gateway is active so developer/user in preview can complete flow
  const devOtpPreview =
    emailDispatchedVia === 'server_log' && smsDispatchedVia === 'server_log' ? otp : undefined;

  return {
    emailDispatchedVia,
    smsDispatchedVia,
    maskedEmail,
    maskedPhone,
    devOtpPreview,
  };
}

// --- Student Authentication ---

app.post('/api/auth/register', (req: Request, res: Response) => {
  const body = req.body ?? {};
  const errors = validateRegisterInput(body);
  if (Object.keys(errors).length > 0) {
    res.status(400).json({ error: 'Validation failed', fieldErrors: errors });
    return;
  }

  const name = String(body.name).trim();
  const email = String(body.email).trim().toLowerCase();
  const phone = String(body.phone ?? '').trim();
  const studentId = String(body.studentId).trim().toUpperCase();
  const department = String(body.department || 'School of Computing & Data Science').trim();
  const password = String(body.password);

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined;
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const now = new Date().toISOString();
  const passwordHash = hashPassword(password);
  const result = db
    .prepare(
      `INSERT INTO users (name, email, phone, student_id, department, role, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?, 'student', ?, ?)`,
    )
    .run(name, email, phone, studentId, department, passwordHash, now);

  const userId = Number(result.lastInsertRowid);
  const userPayload = {
    userId,
    name,
    email,
    phone,
    studentId,
    department,
    role: 'student' as const,
  };
  const token = signToken(userPayload);

  db.prepare(
    `INSERT INTO notifications (user_id, title, message, related_item_id, is_read, created_at)
     VALUES (?, ?, ?, NULL, 0, ?)`,
  ).run(
    userId,
    'Welcome to Sai University Lost & Found',
    'Your student portal account is active. You can report lost or found items, track smart match notifications, and submit claims.',
    now,
  );

  res.status(201).json({ token, user: userPayload });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const userRow = db
    .prepare('SELECT id, name, email, phone, student_id, department, role, password_hash FROM users WHERE email = ?')
    .get(email) as Record<string, unknown> | undefined;

  if (!userRow || !verifyPassword(password, String(userRow.password_hash))) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const userPayload = {
    userId: Number(userRow.id),
    name: String(userRow.name),
    email: String(userRow.email),
    phone: userRow.phone ? String(userRow.phone) : null,
    studentId: String(userRow.student_id),
    department: String(userRow.department),
    role: (userRow.role === 'admin' ? 'admin' : 'student') as 'student' | 'admin',
  };
  const token = signToken(userPayload);
  res.json({ token, user: userPayload });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (req.user && req.user.role === 'student') {
    const fresh = db
      .prepare('SELECT id, name, email, phone, student_id, department, role FROM users WHERE id = ?')
      .get(req.user.userId) as Record<string, unknown> | undefined;
    if (fresh) {
      res.json({
        user: {
          userId: Number(fresh.id),
          name: String(fresh.name),
          email: String(fresh.email),
          phone: fresh.phone ? String(fresh.phone) : null,
          studentId: String(fresh.student_id),
          department: String(fresh.department),
          role: 'student' as const,
        },
      });
      return;
    }
  }
  res.json({ user: req.user });
});

const studentResetBuckets = new Map<string, { count: number; resetAt: number }>();

app.post('/api/auth/forgot', async (req: Request, res: Response) => {
  const clientKey = req.ip || 'unknown';
  if (getBucketCount(studentResetBuckets, clientKey) >= MAX_RECOVERY_ATTEMPTS) {
    res.status(429).json({
      error: 'Too many password reset requests. Please wait 15 minutes before trying again.',
    });
    return;
  }

  const body = req.body ?? {};
  const rawIdentifier =
    typeof body.identifier === 'string'
      ? body.identifier
      : typeof body.email === 'string'
        ? body.email
        : '';

  const errors = validateRecoveryIdentifierInput({ identifier: rawIdentifier });
  if (Object.keys(errors).length > 0) {
    res.status(400).json({ error: 'Validation failed', fieldErrors: errors });
    return;
  }

  incrementBucket(studentResetBuckets, clientKey);

  const identifier = rawIdentifier.trim();
  const cleanDigits = identifier.replace(/[\s\-\(\)\.]/g, '');

  const userRow = db
    .prepare(
      `SELECT id, name, email, phone FROM users
       WHERE (LOWER(email) = LOWER(?) OR phone = ? OR REPLACE(REPLACE(phone, ' ', ''), '-', '') = ?)
       AND role != 'admin'`,
    )
    .get(identifier, identifier, cleanDigits) as
    | { id: number; name: string; email: string; phone: string | null }
    | undefined;

  let maskedEmail = maskEmailAddress(identifier.includes('@') ? identifier : 'student@saiuniversity.edu.in');
  let maskedPhone = maskPhoneNumber(identifier.includes('@') ? null : identifier);
  let devOtpPreview: string | undefined;

  if (userRow) {
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = hashPassword(otp);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    db.prepare(
      'UPDATE users SET reset_token_hash = ?, reset_token_expires_at = ? WHERE id = ?',
    ).run(otpHash, expiresAt, userRow.id);

    const dispatch = await dispatchStudentSecurityOtp({
      studentName: userRow.name,
      email: userRow.email,
      phone: userRow.phone,
      otp,
      purpose: 'forgot_password',
    });

    maskedEmail = dispatch.maskedEmail;
    maskedPhone = dispatch.maskedPhone;
    devOtpPreview = dispatch.devOtpPreview;
  }

  res.json({
    ok: true,
    destinations: {
      email: maskedEmail,
      phone: maskedPhone,
    },
    message: `A 6-digit security OTP has been sent to your registered student email (${maskedEmail}) and mobile phone (${maskedPhone}).`,
    devOtpPreview,
  });
});

app.post('/api/auth/reset', (req: Request, res: Response) => {
  const clientKey = req.ip || 'unknown';
  if (getBucketCount(studentResetBuckets, clientKey) >= MAX_RECOVERY_ATTEMPTS * 2) {
    res.status(429).json({
      error: 'Too many failed password reset attempts. Please wait 15 minutes before retrying.',
    });
    return;
  }

  const body = req.body ?? {};
  const rawIdentifier =
    typeof body.identifier === 'string'
      ? body.identifier
      : typeof body.email === 'string'
        ? body.email
        : '';
  const otp = typeof body.otp === 'string' ? body.otp.trim() : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

  const errors = validateStudentOtpResetInput({
    identifier: rawIdentifier,
    otp,
    newPassword,
    confirmPassword,
  });
  if (Object.keys(errors).length > 0) {
    res.status(400).json({ error: 'Validation failed', fieldErrors: errors });
    return;
  }

  const identifier = rawIdentifier.trim();
  const cleanDigits = identifier.replace(/[\s\-\(\)\.]/g, '');

  const userRow = db
    .prepare(
      `SELECT id, name, email, phone, student_id, department, role, reset_token_hash, reset_token_expires_at
       FROM users
       WHERE (LOWER(email) = LOWER(?) OR phone = ? OR REPLACE(REPLACE(phone, ' ', ''), '-', '') = ?)
       AND role != 'admin'`,
    )
    .get(identifier, identifier, cleanDigits) as
    | {
        id: number;
        name: string;
        email: string;
        phone: string | null;
        student_id: string;
        department: string;
        role: string;
        reset_token_hash: string | null;
        reset_token_expires_at: string | null;
      }
    | undefined;

  const nowIso = new Date().toISOString();
  const isValidToken =
    userRow &&
    userRow.reset_token_hash &&
    userRow.reset_token_expires_at &&
    userRow.reset_token_expires_at > nowIso &&
    verifyPassword(otp, userRow.reset_token_hash);

  if (!isValidToken || !userRow) {
    incrementBucket(studentResetBuckets, clientKey);
    res.status(401).json({
      error: 'Invalid or expired OTP verification code.',
    });
    return;
  }

  const newHash = hashPassword(newPassword.trim());
  db.prepare(
    `UPDATE users
     SET password_hash = ?, reset_token_hash = NULL, reset_token_expires_at = NULL
     WHERE id = ?`,
  ).run(newHash, userRow.id);

  const userPayload = {
    userId: userRow.id,
    name: userRow.name,
    email: userRow.email,
    phone: userRow.phone,
    studentId: userRow.student_id,
    department: userRow.department,
    role: 'student' as const,
  };
  const token = signToken(userPayload);

  res.json({
    token,
    user: userPayload,
    message: 'Password successfully reset. You are now signed in.',
  });
});

// --- Student Authenticated Password Change Endpoints ---

app.post('/api/auth/change-password/request-otp', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.user || req.user.role !== 'student') {
    res.status(403).json({ error: 'Only student accounts can request change-password OTPs here.' });
    return;
  }

  const userRow = db
    .prepare('SELECT id, name, email, phone FROM users WHERE id = ?')
    .get(req.user.userId) as { id: number; name: string; email: string; phone: string | null } | undefined;

  if (!userRow) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }

  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const otpHash = hashPassword(otp);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  db.prepare(
    'UPDATE users SET reset_token_hash = ?, reset_token_expires_at = ? WHERE id = ?',
  ).run(otpHash, expiresAt, userRow.id);

  const dispatch = await dispatchStudentSecurityOtp({
    studentName: userRow.name,
    email: userRow.email,
    phone: userRow.phone,
    otp,
    purpose: 'change_password',
  });

  res.json({
    ok: true,
    destinations: {
      email: dispatch.maskedEmail,
      phone: dispatch.maskedPhone,
    },
    message: `A 6-digit verification OTP has been sent to your registered email (${dispatch.maskedEmail}) and mobile phone (${dispatch.maskedPhone}).`,
    devOtpPreview: dispatch.devOtpPreview,
  });
});

app.post('/api/auth/change-password/verify', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user || req.user.role !== 'student') {
    res.status(403).json({ error: 'Only student accounts can change password here.' });
    return;
  }

  const body = req.body ?? {};
  const errors = validateStudentChangePasswordInput(body);
  if (Object.keys(errors).length > 0) {
    res.status(400).json({ error: 'Validation failed', fieldErrors: errors });
    return;
  }

  const currentPassword = String(body.currentPassword ?? '');
  const otp = String(body.otp ?? '').trim();
  const newPassword = String(body.newPassword ?? '').trim();

  const userRow = db
    .prepare(
      `SELECT id, name, password_hash, reset_token_hash, reset_token_expires_at
       FROM users WHERE id = ?`,
    )
    .get(req.user.userId) as
    | {
        id: number;
        name: string;
        password_hash: string;
        reset_token_hash: string | null;
        reset_token_expires_at: string | null;
      }
    | undefined;

  if (!userRow) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }

  if (!verifyPassword(currentPassword, userRow.password_hash)) {
    res.status(400).json({
      error: 'Current password is incorrect.',
      fieldErrors: { currentPassword: 'The current password you entered is incorrect.' },
    });
    return;
  }

  const nowIso = new Date().toISOString();
  const isValidOtp =
    userRow.reset_token_hash &&
    userRow.reset_token_expires_at &&
    userRow.reset_token_expires_at > nowIso &&
    verifyPassword(otp, userRow.reset_token_hash);

  if (!isValidOtp) {
    res.status(401).json({
      error: 'Invalid or expired OTP code. Please request a new OTP.',
      fieldErrors: { otp: 'The OTP entered is either incorrect or has expired.' },
    });
    return;
  }

  const newHash = hashPassword(newPassword);
  db.prepare(
    `UPDATE users
     SET password_hash = ?, reset_token_hash = NULL, reset_token_expires_at = NULL
     WHERE id = ?`,
  ).run(newHash, userRow.id);

  db.prepare(
    `INSERT INTO notifications (user_id, title, message, related_item_id, is_read, created_at)
     VALUES (?, ?, ?, NULL, 0, ?)`,
  ).run(
    userRow.id,
    'Security Notice: Password Changed',
    'Your student portal account password was successfully updated via OTP verification.',
    nowIso,
  );

  res.json({
    ok: true,
    message: 'Your password has been changed successfully.',
  });
});

// --- Admin Setup / Authentication ---

function getAppConfig(key: string): string | null {
  const row = db
    .prepare('SELECT value FROM app_config WHERE key = ?')
    .get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

function getStoredAdminHash(): string | null {
  return getAppConfig('admin_passcode_hash');
}

function hashEnvFingerprint(passcode: string): string {
  return crypto.createHash('sha256').update(passcode).digest('hex');
}

function constantTimeEqualText(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getRecoveryEmailConfig(): {
  email: string | null;
  source: 'environment' | 'database' | 'none';
} {
  const envEmail = process.env.ADMIN_RECOVERY_EMAIL?.trim().toLowerCase() ?? '';
  if (envEmail.length > 0) {
    return { email: envEmail, source: 'environment' };
  }
  const dbEmail = getAppConfig('admin_recovery_email')?.trim().toLowerCase() ?? '';
  if (dbEmail.length > 0) {
    return { email: dbEmail, source: 'database' };
  }
  return { email: null, source: 'none' };
}

function getActiveRecoveryTokenCount(): number {
  const now = new Date().toISOString();
  const row = db
    .prepare(
      'SELECT COUNT(*) AS count FROM admin_recovery_tokens WHERE used_at IS NULL AND expires_at > ?',
    )
    .get(now) as { count: number } | undefined;
  return Number(row?.count ?? 0);
}

function mapRecoveryTokenRow(row: Record<string, unknown>): AdminRecoveryTokenSummary {
  return {
    id: Number(row.id),
    purpose: row.purpose === 'email_code' ? 'email_code' : 'backup_token',
    tokenPrefix: String(row.token_prefix),
    expiresAt: String(row.expires_at),
    usedAt: row.used_at ? String(row.used_at) : null,
    createdAt: String(row.created_at),
  };
}

function generateFormattedSecurityToken(
  prefix: 'SU-EML' | 'SU-SEC' | 'SU-OTP',
  byteLength: number,
): string {
  const hex = crypto.randomBytes(byteLength).toString('hex').toUpperCase();
  const groups = hex.match(/.{1,4}/g) ?? [hex];
  return `${prefix}-${groups.join('-')}`;
}

const recoveryFailureBuckets = new Map<string, { count: number; resetAt: number }>();
const recoveryDispatchBuckets = new Map<string, { count: number; resetAt: number }>();
const RECOVERY_WINDOW_MS = 15 * 60 * 1000;
const MAX_RECOVERY_ATTEMPTS = 5;

function getBucketCount(
  map: Map<string, { count: number; resetAt: number }>,
  key: string,
): number {
  const now = Date.now();
  const existing = map.get(key);
  if (!existing || existing.resetAt <= now) {
    if (existing) map.delete(key);
    return 0;
  }
  return existing.count;
}

function incrementBucket(
  map: Map<string, { count: number; resetAt: number }>,
  key: string,
): void {
  const now = Date.now();
  const existing = map.get(key);
  if (!existing || existing.resetAt <= now) {
    map.set(key, { count: 1, resetAt: now + RECOVERY_WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

async function dispatchRecoveryVerificationCode(
  toEmail: string,
  code: string,
  expiresAtIso: string,
): Promise<'email' | 'server_log'> {
  const resendApiKey = process.env.RESEND_API_KEY?.trim() ?? '';
  if (resendApiKey.length > 0) {
    const fromEmail =
      process.env.ADMIN_RECOVERY_FROM?.trim() || 'Sai University Portal <onboarding@resend.dev>';
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          subject: 'Sai University Admin Console — Passcode Recovery Code',
          text: [
            'A passcode reset was requested for the Sai University Lost & Found Admin Console.',
            '',
            `Single-use security code: ${code}`,
            `Expires at: ${expiresAtIso}`,
            '',
            'If you did not request this reset, you can safely ignore this message.',
          ].join('\n'),
        }),
      });
      if (response.ok) {
        return 'email';
      }
    } catch {
      // Fall back to server log without exposing sensitive token details in HTTP responses
    }
  }

  console.info(
    `[Admin Recovery] Single-use verification code issued for ${maskEmailAddress(toEmail)} (expires ${expiresAtIso}): ${code}`,
  );
  return 'server_log';
}

function getAdminConfigState(): {
  configuredViaEnv: boolean;
  needsBootstrap: boolean;
  hasCustomPasscode: boolean;
  activeSource: 'environment' | 'database' | 'unconfigured';
  hasRecoveryEmail: boolean;
  maskedRecoveryEmail: string | null;
  recoveryEmailSource: 'environment' | 'database' | 'none';
  emailDeliveryConfigured: boolean;
  activeRecoveryTokenCount: number;
} {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim() ?? '';
  const configuredViaEnv = envPasscode.length > 0;
  const storedHash = getStoredAdminHash();
  const storedEnvFp = getAppConfig('admin_passcode_env_fingerprint');
  const envRotated =
    configuredViaEnv && Boolean(storedEnvFp) && hashEnvFingerprint(envPasscode) !== storedEnvFp;
  const hasCustomPasscode = Boolean(storedHash) && !envRotated;

  const recovery = getRecoveryEmailConfig();
  const recoveryMeta = {
    hasRecoveryEmail: Boolean(recovery.email),
    maskedRecoveryEmail: recovery.email ? maskEmailAddress(recovery.email) : null,
    recoveryEmailSource: recovery.source,
    emailDeliveryConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
    activeRecoveryTokenCount: getActiveRecoveryTokenCount(),
  };

  if (hasCustomPasscode) {
    return {
      configuredViaEnv,
      needsBootstrap: false,
      hasCustomPasscode: true,
      activeSource: 'database',
      ...recoveryMeta,
    };
  }
  if (configuredViaEnv) {
    return {
      configuredViaEnv: true,
      needsBootstrap: false,
      hasCustomPasscode: false,
      activeSource: 'environment',
      ...recoveryMeta,
    };
  }
  return {
    configuredViaEnv: false,
    needsBootstrap: !storedHash,
    hasCustomPasscode: Boolean(storedHash),
    activeSource: storedHash ? 'database' : 'unconfigured',
    ...recoveryMeta,
  };
}

function ensureAdminUserRecord(): number {
  const existing = db
    .prepare("SELECT id FROM users WHERE email = 'admin@saiuniversity.edu.in'")
    .get() as { id: number } | undefined;
  if (existing) return existing.id;

  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO users (name, email, student_id, department, role, password_hash, created_at)
       VALUES (?, ?, ?, ?, 'admin', ?, ?)`,
    )
    .run(
      'Campus Security Admin',
      'admin@saiuniversity.edu.in',
      'ADMIN-CELL',
      'Campus Operations & Security',
      hashPassword(crypto.randomBytes(24).toString('hex')),
      now,
    );
  return Number(result.lastInsertRowid);
}

function verifyActiveAdminPasscode(passcode: string): { valid: boolean; initialized: boolean } {
  const state = getAdminConfigState();
  if (state.activeSource === 'database') {
    const storedHash = getStoredAdminHash();
    if (!storedHash) return { valid: false, initialized: false };
    return { valid: verifyPassword(passcode, storedHash), initialized: true };
  }
  if (state.activeSource === 'environment') {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim() ?? '';
    const a = crypto.createHash('sha256').update(passcode).digest();
    const b = crypto.createHash('sha256').update(envPasscode).digest();
    return { valid: crypto.timingSafeEqual(a, b), initialized: true };
  }
  return { valid: false, initialized: false };
}

app.get('/api/admin/status', (_req: Request, res: Response) => {
  res.json(getAdminConfigState());
});

app.post('/api/admin/bootstrap', (req: Request, res: Response) => {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim() ?? '';
  if (envPasscode.length > 0) {
    res.status(403).json({ error: 'Admin passcode is already configured via environment settings.' });
    return;
  }

  const passcode = String(req.body?.passcode ?? '').trim();
  if (passcode.length < 6 || passcode.length > 100) {
    res.status(400).json({ error: 'Choose an admin passcode of at least 6 characters.' });
    return;
  }

  const hash = hashPassword(passcode);
  const insertResult = db
    .prepare("INSERT OR IGNORE INTO app_config (key, value) VALUES ('admin_passcode_hash', ?)")
    .run(hash);

  if (insertResult.changes === 0) {
    res.status(403).json({ error: 'Admin account has already been claimed. Please sign in.' });
    return;
  }

  const adminId = ensureAdminUserRecord();
  const adminPayload = {
    userId: adminId,
    name: 'Campus Security Admin',
    email: 'admin@saiuniversity.edu.in',
    studentId: 'ADMIN-CELL',
    department: 'Campus Operations & Security',
    role: 'admin' as const,
  };
  const token = signToken(adminPayload);
  res.status(201).json({ token, user: adminPayload });
});

app.post('/api/admin/login', (req: Request, res: Response) => {
  const passcode = String(req.body?.passcode ?? '');
  if (!passcode) {
    res.status(400).json({ error: 'Admin passcode is required.' });
    return;
  }

  const check = verifyActiveAdminPasscode(passcode);
  if (!check.initialized) {
    res.status(400).json({ error: 'Admin access has not been initialized yet.' });
    return;
  }
  if (!check.valid) {
    res.status(401).json({ error: 'Invalid administrator passcode.' });
    return;
  }

  // Clean up any stale DB override if the environment secret rotated cleanly
  const state = getAdminConfigState();
  if (state.activeSource === 'environment' && getStoredAdminHash()) {
    db.prepare(
      "DELETE FROM app_config WHERE key IN ('admin_passcode_hash', 'admin_passcode_env_fingerprint')",
    ).run();
  }

  const adminId = ensureAdminUserRecord();
  const adminPayload = {
    userId: adminId,
    name: 'Campus Security Admin',
    email: 'admin@saiuniversity.edu.in',
    studentId: 'ADMIN-CELL',
    department: 'Campus Operations & Security',
    role: 'admin' as const,
  };
  const token = signToken(adminPayload);
  res.json({ token, user: adminPayload });
});

app.post('/api/admin/passcode', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const body = req.body ?? {};
  const errors = validatePasscodeChangeInput({
    currentPasscode: typeof body.currentPasscode === 'string' ? body.currentPasscode : '',
    newPasscode: typeof body.newPasscode === 'string' ? body.newPasscode : '',
    confirmPasscode: typeof body.confirmPasscode === 'string' ? body.confirmPasscode : '',
  });
  if (Object.keys(errors).length > 0) {
    res.status(400).json({ error: 'Validation failed', fieldErrors: errors });
    return;
  }

  const currentPasscode = String(body.currentPasscode);
  const newPasscode = String(body.newPasscode).trim();

  const check = verifyActiveAdminPasscode(currentPasscode);
  if (check.initialized && !check.valid) {
    res.status(401).json({
      error: 'Current administrator passcode is incorrect.',
      fieldErrors: { currentPasscode: 'Current administrator passcode is incorrect.' },
    });
    return;
  }

  const nextHash = hashPassword(newPasscode);
  db.prepare(
    `INSERT INTO app_config (key, value) VALUES ('admin_passcode_hash', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(nextHash);

  const envPasscode = process.env.ADMIN_PASSCODE?.trim() ?? '';
  if (envPasscode.length > 0) {
    db.prepare(
      `INSERT INTO app_config (key, value) VALUES ('admin_passcode_env_fingerprint', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    ).run(hashEnvFingerprint(envPasscode));
  } else {
    db.prepare("DELETE FROM app_config WHERE key = 'admin_passcode_env_fingerprint'").run();
  }

  res.json({ ok: true, hasCustomPasscode: true, activeSource: 'database' });
});

app.delete('/api/admin/passcode', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim() ?? '';
  if (envPasscode.length === 0) {
    res.status(400).json({
      error: 'No ADMIN_PASSCODE environment variable is configured to reset to.',
    });
    return;
  }

  const currentPasscode = typeof req.body?.currentPasscode === 'string' ? req.body.currentPasscode : '';
  const errors = validatePasscodeResetInput({ currentPasscode });
  if (Object.keys(errors).length > 0) {
    res.status(400).json({ error: 'Validation failed', fieldErrors: errors });
    return;
  }

  const check = verifyActiveAdminPasscode(currentPasscode);
  if (check.initialized && !check.valid) {
    res.status(401).json({
      error: 'Current administrator passcode is incorrect.',
      fieldErrors: { currentPasscode: 'Current administrator passcode is incorrect.' },
    });
    return;
  }

  db.prepare(
    "DELETE FROM app_config WHERE key IN ('admin_passcode_hash', 'admin_passcode_env_fingerprint')",
  ).run();

  res.json({ ok: true, hasCustomPasscode: false, activeSource: 'environment' });
});

// --- Admin Recovery Email & Temporary Security Token Management ---

app.get('/api/admin/recovery/config', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const recovery = getRecoveryEmailConfig();
  const rows = db
    .prepare(
      `SELECT id, purpose, token_prefix, expires_at, used_at, created_at
       FROM admin_recovery_tokens
       ORDER BY id DESC
       LIMIT 12`,
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    recoveryEmail: recovery.email,
    recoveryEmailSource: recovery.source,
    emailDeliveryConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
    tokens: rows.map(mapRecoveryTokenRow),
  });
});

app.put('/api/admin/recovery/config', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const envEmail = process.env.ADMIN_RECOVERY_EMAIL?.trim().toLowerCase() ?? '';
  if (envEmail.length > 0) {
    res.status(400).json({
      error:
        'ADMIN_RECOVERY_EMAIL is managed via environment settings. Update it in Settings -> Secrets.',
    });
    return;
  }

  const rawEmail = typeof req.body?.recoveryEmail === 'string' ? req.body.recoveryEmail : '';
  const errors = validateRecoveryEmailInput({ recoveryEmail: rawEmail });
  if (Object.keys(errors).length > 0) {
    res.status(400).json({ error: 'Validation failed', fieldErrors: errors });
    return;
  }

  const normalizedEmail = rawEmail.trim().toLowerCase();
  db.prepare(
    `INSERT INTO app_config (key, value) VALUES ('admin_recovery_email', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(normalizedEmail);

  res.json({
    ok: true,
    recoveryEmail: normalizedEmail,
    maskedRecoveryEmail: maskEmailAddress(normalizedEmail),
    recoveryEmailSource: 'database',
  });
});

app.post('/api/admin/recovery/tokens', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const requestedTtl = Number(req.body?.ttlMinutes ?? 1440);
  const allowedTtls = new Set([60, 1440, 10080]);
  const ttlMinutes = allowedTtls.has(requestedTtl) ? requestedTtl : 1440;

  const rawToken = generateFormattedSecurityToken('SU-SEC', 8);
  const tokenPrefix = `${rawToken.slice(0, 11)}••••`;
  const tokenHash = hashPassword(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000).toISOString();
  const recovery = getRecoveryEmailConfig();

  const insert = db
    .prepare(
      `INSERT INTO admin_recovery_tokens (
         purpose, token_prefix, token_hash, recovery_email, expires_at, used_at, created_at
       )
       VALUES ('backup_token', ?, ?, ?, ?, NULL, ?)`,
    )
    .run(tokenPrefix, tokenHash, recovery.email, expiresAt, now.toISOString());

  const recordRow = db
    .prepare(
      `SELECT id, purpose, token_prefix, expires_at, used_at, created_at
       FROM admin_recovery_tokens
       WHERE id = ?`,
    )
    .get(Number(insert.lastInsertRowid)) as Record<string, unknown>;

  res.status(201).json({
    token: rawToken,
    record: mapRecoveryTokenRow(recordRow),
  });
});

app.delete(
  '/api/admin/recovery/tokens/:id',
  requireAdmin,
  (req: AuthenticatedRequest, res: Response) => {
    const tokenId = Number(req.params.id);
    if (!Number.isInteger(tokenId) || tokenId <= 0) {
      res.status(400).json({ error: 'Invalid token ID.' });
      return;
    }

    const now = new Date().toISOString();
    const result = db
      .prepare('UPDATE admin_recovery_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL')
      .run(now, tokenId);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Active recovery token not found.' });
      return;
    }
    res.json({ ok: true });
  },
);

app.post('/api/admin/recovery/request', async (req: Request, res: Response) => {
  const clientKey = req.ip || 'unknown';
  if (getBucketCount(recoveryDispatchBuckets, clientKey) >= MAX_RECOVERY_ATTEMPTS) {
    res.status(429).json({
      error: 'Too many recovery code requests. Please wait 15 minutes before trying again.',
    });
    return;
  }

  const rawEmail = typeof req.body?.recoveryEmail === 'string' ? req.body.recoveryEmail : '';
  const errors = validateRecoveryEmailInput({ recoveryEmail: rawEmail });
  if (Object.keys(errors).length > 0) {
    res.status(400).json({ error: 'Validation failed', fieldErrors: errors });
    return;
  }

  incrementBucket(recoveryDispatchBuckets, clientKey);

  const normalizedEmail = rawEmail.trim().toLowerCase();
  const configured = getRecoveryEmailConfig();
  let dispatchedVia: 'email' | 'server_log' = process.env.RESEND_API_KEY?.trim()
    ? 'email'
    : 'server_log';

  if (configured.email && constantTimeEqualText(normalizedEmail, configured.email)) {
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAtIso = new Date(now.getTime() + 15 * 60 * 1000).toISOString();

    db.prepare(
      "UPDATE admin_recovery_tokens SET used_at = ? WHERE purpose = 'email_code' AND used_at IS NULL",
    ).run(nowIso);

    const code = generateFormattedSecurityToken('SU-EML', 6);
    const tokenPrefix = `${code.slice(0, 11)}••••`;
    const tokenHash = hashPassword(code);

    db.prepare(
      `INSERT INTO admin_recovery_tokens (
         purpose, token_prefix, token_hash, recovery_email, expires_at, used_at, created_at
       )
       VALUES ('email_code', ?, ?, ?, ?, NULL, ?)`,
    ).run(tokenPrefix, tokenHash, configured.email, expiresAtIso, nowIso);

    dispatchedVia = await dispatchRecoveryVerificationCode(configured.email, code, expiresAtIso);
  }

  res.json({
    ok: true,
    dispatchedVia,
    message:
      dispatchedVia === 'email'
        ? 'If that email matches the registered recovery address, a 15-minute single-use verification code has been emailed.'
        : 'If that email matches the registered recovery address, a 15-minute single-use verification code has been issued to the server security log.',
  });
});

app.post('/api/admin/recovery/reset', (req: Request, res: Response) => {
  const clientKey = req.ip || 'unknown';
  if (
    getBucketCount(recoveryFailureBuckets, clientKey) >= MAX_RECOVERY_ATTEMPTS ||
    getBucketCount(recoveryFailureBuckets, '__recovery_global__') >= MAX_RECOVERY_ATTEMPTS * 2
  ) {
    res.status(429).json({
      error: 'Too many failed recovery attempts. Please wait 15 minutes before retrying.',
    });
    return;
  }

  const body = req.body ?? {};
  const configured = getRecoveryEmailConfig();
  const requireEmail = Boolean(configured.email);

  const recoveryEmail =
    typeof body.recoveryEmail === 'string' ? body.recoveryEmail.trim().toLowerCase() : '';
  const securityToken =
    typeof body.securityToken === 'string' ? body.securityToken.trim().toUpperCase() : '';
  const newPasscode = typeof body.newPasscode === 'string' ? body.newPasscode : '';
  const confirmPasscode = typeof body.confirmPasscode === 'string' ? body.confirmPasscode : '';

  const errors = validateRecoveryResetInput({
    recoveryEmail,
    securityToken,
    newPasscode,
    confirmPasscode,
    requireEmail,
  });
  if (Object.keys(errors).length > 0) {
    res.status(400).json({ error: 'Validation failed', fieldErrors: errors });
    return;
  }

  const nowIso = new Date().toISOString();
  const activeTokens = db
    .prepare(
      `SELECT id, purpose, token_hash, recovery_email
       FROM admin_recovery_tokens
       WHERE used_at IS NULL AND expires_at > ?
       ORDER BY id DESC`,
    )
    .all(nowIso) as Array<{
    id: number;
    purpose: string;
    token_hash: string;
    recovery_email: string | null;
  }>;

  const emailMatches = configured.email
    ? constantTimeEqualText(recoveryEmail, configured.email)
    : activeTokens.some((row) => row.purpose === 'backup_token');

  const matchedToken = emailMatches
    ? activeTokens.find((row) => verifyPassword(securityToken, row.token_hash))
    : undefined;

  if (!emailMatches || !matchedToken) {
    incrementBucket(recoveryFailureBuckets, clientKey);
    incrementBucket(recoveryFailureBuckets, '__recovery_global__');
    res.status(401).json({
      error: 'Invalid or expired recovery email or security token.',
    });
    return;
  }

  const consumeResult = db
    .prepare('UPDATE admin_recovery_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL')
    .run(nowIso, matchedToken.id);

  if (consumeResult.changes !== 1) {
    res.status(409).json({
      error: 'This security token has already been used. Request or generate a new one.',
    });
    return;
  }

  // Invalidate any remaining single-use email codes after successful recovery
  db.prepare(
    "UPDATE admin_recovery_tokens SET used_at = ? WHERE purpose = 'email_code' AND used_at IS NULL",
  ).run(nowIso);

  const nextHash = hashPassword(newPasscode.trim());
  db.prepare(
    `INSERT INTO app_config (key, value) VALUES ('admin_passcode_hash', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
  ).run(nextHash);

  const envPasscode = process.env.ADMIN_PASSCODE?.trim() ?? '';
  if (envPasscode.length > 0) {
    db.prepare(
      `INSERT INTO app_config (key, value) VALUES ('admin_passcode_env_fingerprint', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    ).run(hashEnvFingerprint(envPasscode));
  } else {
    db.prepare("DELETE FROM app_config WHERE key = 'admin_passcode_env_fingerprint'").run();
  }

  recoveryFailureBuckets.delete(clientKey);
  recoveryFailureBuckets.delete('__recovery_global__');

  const adminId = ensureAdminUserRecord();
  const adminPayload = {
    userId: adminId,
    name: 'Campus Security Admin',
    email: 'admin@saiuniversity.edu.in',
    studentId: 'ADMIN-CELL',
    department: 'Campus Operations & Security',
    role: 'admin' as const,
  };
  const sessionToken = signToken(adminPayload);

  res.json({
    token: sessionToken,
    user: adminPayload,
    message:
      'Recovery token verified. Your new administrator passcode is active and you are now signed in.',
  });
});

// --- Items CRUD & Search ---

app.get('/api/items', (req: Request, res: Response) => {
  const allItems = fetchAllItems();
  const filtered = filterAndSortItems(allItems, {
    keyword: typeof req.query.keyword === 'string' ? req.query.keyword : undefined,
    type:
      req.query.type === 'lost' || req.query.type === 'found' ? req.query.type : 'all',
    category: typeof req.query.category === 'string' ? req.query.category : undefined,
    status:
      req.query.status === 'active' ||
      req.query.status === 'claimed' ||
      req.query.status === 'returned' ||
      req.query.status === 'archived'
        ? req.query.status
        : 'all',
    dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
    dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
    sortBy: req.query.sortBy === 'oldest' ? 'oldest' : 'newest',
  });
  res.json({ items: filtered });
});

app.get('/api/items/:id', (req: Request, res: Response) => {
  const itemId = Number(req.params.id);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    res.status(400).json({ error: 'Invalid item ID.' });
    return;
  }
  const row = db
    .prepare(
      `SELECT items.*, users.name AS reporter_name, users.department AS reporter_department,
        (SELECT COUNT(*) FROM claims WHERE claims.item_id = items.id AND claims.status = 'pending') AS pending_claim_count
       FROM items
       JOIN users ON users.id = items.reporter_id
       WHERE items.id = ?`,
    )
    .get(itemId) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Item not found.' });
    return;
  }

  const item = mapItemRow(row);
  const allItems = fetchAllItems().filter((i) => i.id !== item.id);
  const potentialMatches = findPotentialDuplicates(
    {
      title: item.title,
      type: item.type,
      category: item.category,
      description: item.description,
      color: item.color,
    },
    allItems,
  );

  res.json({ item, potentialMatches });
});

app.post('/api/items', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const body = req.body ?? {};

  const errors = validateItemInput({
    title: body.title,
    type: body.type,
    category: body.category,
    eventDate: body.eventDate,
    eventTime: body.eventTime,
    description: body.description,
  });

  if (Object.keys(errors).length > 0) {
    res.status(400).json({ error: 'Validation failed', fieldErrors: errors });
    return;
  }

  let savedImageUrl: string | null = null;
  if (typeof body.imageDataUrl === 'string' && body.imageDataUrl.trim().length > 0) {
    savedImageUrl = saveBase64Image(body.imageDataUrl);
    if (!savedImageUrl) {
      res.status(400).json({
        error: 'Invalid image file. Upload a PNG, JPEG, or WebP image under 2 MB.',
      });
      return;
    }
  }

  const now = new Date().toISOString();
  const title = String(body.title).trim();
  const type = body.type === 'found' ? 'found' : 'lost';
  const category = String(body.category).trim();
  const eventDate = String(body.eventDate).trim();
  const eventTime = typeof body.eventTime === 'string' && body.eventTime.trim() ? body.eventTime.trim() : null;
  const color = typeof body.color === 'string' && body.color.trim() ? body.color.trim() : null;
  const contactInfo =
    typeof body.contactInfo === 'string' && body.contactInfo.trim()
      ? body.contactInfo.trim()
      : req.user!.email;
  const description = String(body.description).trim();

  const allExisting = fetchAllItems();
  const matches = findPotentialDuplicates(
    { title, type, category, description, color },
    allExisting,
  );

  const initialVerification: VerificationStatus = 'pending';
  const initialRecovery: RecoveryStatus = matches.some((m) => m.matchKind === 'potential_match')
    ? 'matched'
    : 'open';

  const insertRes = db
    .prepare(
      `INSERT INTO items (
        title, type, category, description, color, contact_info,
        location, latitude, longitude, google_maps_url,
        event_date, event_time, image_url, status, verification_status, recovery_status,
        reporter_id, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, '', NULL, NULL, NULL, ?, ?, ?, 'active', ?, ?, ?, ?)`,
    )
    .run(
      title,
      type,
      category,
      description,
      color,
      contactInfo,
      eventDate,
      eventTime,
      savedImageUrl,
      initialVerification,
      initialRecovery,
      req.user!.userId,
      now,
    );

  const newId = Number(insertRes.lastInsertRowid);

  const insertMatch = db.prepare(`
    INSERT INTO matches (lost_item_id, found_item_id, match_score, match_reason, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'suggested', ?, ?)
  `);
  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, title, message, related_item_id, is_read, created_at)
    VALUES (?, ?, ?, ?, 0, ?)
  `);

  for (const match of matches) {
    if (match.matchKind === 'potential_match') {
      const lostId = type === 'lost' ? newId : match.item.id;
      const foundId = type === 'found' ? newId : match.item.id;
      insertMatch.run(lostId, foundId, match.score, match.reason, now, now);

      if (match.item.reporterId !== req.user!.userId) {
        insertNotif.run(
          match.item.reporterId,
          'Possible Campus Match Found',
          `A ${type} report "${title}" matches your ${match.item.type} item "${match.item.title}" (${match.reason}).`,
          newId,
          now,
        );
      }
      insertNotif.run(
        req.user!.userId,
        'Matching Report Detected',
        `Your ${type} report "${title}" closely matches "${match.item.title}" (${match.reason}).`,
        match.item.id,
        now,
      );
    }
  }

  const createdRow = db
    .prepare(
      `SELECT items.*, users.name AS reporter_name, users.department AS reporter_department
       FROM items JOIN users ON users.id = items.reporter_id WHERE items.id = ?`,
    )
    .get(newId) as Record<string, unknown>;

  res.status(201).json({
    item: mapItemRow(createdRow),
    matches,
  });
});

app.patch('/api/items/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const itemId = Number(req.params.id);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    res.status(400).json({ error: 'Invalid item ID.' });
    return;
  }

  const existing = db
    .prepare('SELECT * FROM items WHERE id = ?')
    .get(itemId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Item not found.' });
    return;
  }

  const isOwner = Number(existing.reporter_id) === req.user!.userId;
  const isAdmin = req.user!.role === 'admin';
  if (!isOwner && !isAdmin) {
    res.status(403).json({ error: 'You do not have permission to modify this listing.' });
    return;
  }

  const allowedStatuses: ItemStatus[] = ['active', 'claimed', 'returned', 'archived'];
  let nextStatus = req.body?.status
    ? String(req.body.status)
    : String(existing.status);
  if (!allowedStatuses.includes(nextStatus as ItemStatus)) {
    res.status(400).json({ error: 'Invalid status value.' });
    return;
  }

  const allowedVerification: VerificationStatus[] = ['pending', 'verified', 'rejected'];
  let nextVerification = String(existing.verification_status ?? 'verified');
  if (req.body?.verificationStatus !== undefined) {
    if (!isAdmin) {
      res.status(403).json({ error: 'Only administrators can verify or reject reports.' });
      return;
    }
    const candidate = String(req.body.verificationStatus);
    if (!allowedVerification.includes(candidate as VerificationStatus)) {
      res.status(400).json({ error: 'Invalid verification status.' });
      return;
    }
    nextVerification = candidate;
    if (nextVerification === 'rejected') {
      nextStatus = 'archived';
    }
  }

  const allowedRecovery: RecoveryStatus[] = ['open', 'matched', 'recovered'];
  let nextRecovery = req.body?.recoveryStatus
    ? String(req.body.recoveryStatus)
    : String(existing.recovery_status ?? 'open');
  if (!allowedRecovery.includes(nextRecovery as RecoveryStatus)) {
    res.status(400).json({ error: 'Invalid recovery status.' });
    return;
  }

  if (nextStatus === 'returned') {
    nextRecovery = 'recovered';
  } else if (nextRecovery === 'recovered') {
    nextStatus = 'returned';
  }

  const nextTitle = req.body?.title !== undefined ? String(req.body.title).trim() : String(existing.title);
  const nextDescription =
    req.body?.description !== undefined
      ? String(req.body.description).trim()
      : String(existing.description);

  if (nextTitle.length < 3 || nextDescription.length < 10) {
    res.status(400).json({ error: 'Title and description do not meet minimum length.' });
    return;
  }

  db.prepare(
    `UPDATE items
     SET title = ?, description = ?, status = ?, verification_status = ?, recovery_status = ?
     WHERE id = ?`,
  ).run(nextTitle, nextDescription, nextStatus, nextVerification, nextRecovery, itemId);

  if (req.body?.verificationStatus !== undefined || req.body?.recoveryStatus === 'recovered') {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO notifications (user_id, title, message, related_item_id, is_read, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`,
    ).run(
      Number(existing.reporter_id),
      nextRecovery === 'recovered'
        ? 'Item Marked as Recovered'
        : `Report ${nextVerification === 'verified' ? 'Verified' : 'Updated'}`,
      `Your listing "${nextTitle}" is now marked ${nextVerification} (${nextRecovery}).`,
      itemId,
      now,
    );
  }

  const updatedRow = db
    .prepare(
      `SELECT items.*, users.name AS reporter_name, users.department AS reporter_department
       FROM items JOIN users ON users.id = items.reporter_id WHERE items.id = ?`,
    )
    .get(itemId) as Record<string, unknown>;

  res.json({ item: mapItemRow(updatedRow) });
});

app.delete('/api/items/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const itemId = Number(req.params.id);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    res.status(400).json({ error: 'Invalid item ID.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, reporter_id FROM items WHERE id = ?')
    .get(itemId) as { id: number; reporter_id: number } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Item not found.' });
    return;
  }

  if (existing.reporter_id !== req.user!.userId && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to delete this listing.' });
    return;
  }

  db.prepare('DELETE FROM items WHERE id = ?').run(itemId);
  res.json({ deletedId: itemId });
});

// --- Smart Matches Verification ---

app.get('/api/matches', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const allMatches = fetchAllMatches();
  if (req.user!.role === 'admin') {
    res.json({ matches: allMatches });
    return;
  }
  const mine = allMatches.filter(
    (m) => m.lostReporterId === req.user!.userId || m.foundReporterId === req.user!.userId,
  );
  res.json({ matches: mine });
});

app.post('/api/matches/:id/verify', requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const matchId = Number(req.params.id);
  if (!Number.isInteger(matchId) || matchId <= 0) {
    res.status(400).json({ error: 'Invalid match ID.' });
    return;
  }

  const action = req.body?.action === 'dismiss' ? 'dismissed' : 'verified';
  const markRecovered = Boolean(req.body?.markRecovered ?? true);

  const matchRow = db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId) as
    | { id: number; lost_item_id: number; found_item_id: number }
    | undefined;
  if (!matchRow) {
    res.status(404).json({ error: 'Match record not found.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    'UPDATE matches SET status = ?, verified_by = ?, updated_at = ? WHERE id = ?',
  ).run(action, req.user!.userId, now, matchId);

  if (action === 'verified') {
    const nextItemStatus = markRecovered ? 'returned' : 'claimed';
    const nextRecovery = markRecovered ? 'recovered' : 'matched';
    db.prepare(
      `UPDATE items
       SET verification_status = 'verified', recovery_status = ?, status = ?
       WHERE id IN (?, ?)`,
    ).run(nextRecovery, nextItemStatus, matchRow.lost_item_id, matchRow.found_item_id);

    const items = db
      .prepare('SELECT id, title, reporter_id FROM items WHERE id IN (?, ?)')
      .all(matchRow.lost_item_id, matchRow.found_item_id) as Array<{
      id: number;
      title: string;
      reporter_id: number;
    }>;

    const notifStmt = db.prepare(`
      INSERT INTO notifications (user_id, title, message, related_item_id, is_read, created_at)
      VALUES (?, ?, ?, ?, 0, ?)
    `);
    for (const item of items) {
      notifStmt.run(
        item.reporter_id,
        markRecovered ? 'Match Verified & Item Recovered' : 'Match Verified by Admin',
        `Administrator verified the Lost & Found match for "${item.title}". Status: ${nextRecovery}.`,
        item.id,
        now,
      );
    }
  }

  const updated = fetchAllMatches().find((m) => m.id === matchId);
  res.json({ match: updated });
});

// --- Claims Management & User Dashboard ---

app.post('/api/claims', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const itemId = Number(req.body?.itemId);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    res.status(400).json({ error: 'Valid itemId is required.' });
    return;
  }

  const fieldErrors = validateClaimInput(req.body ?? {});
  if (Object.keys(fieldErrors).length > 0) {
    res.status(400).json({ error: 'Validation failed', fieldErrors });
    return;
  }

  const item = db
    .prepare('SELECT id, title, type, status, reporter_id FROM items WHERE id = ?')
    .get(itemId) as
    | { id: number; title: string; type: string; status: string; reporter_id: number }
    | undefined;

  if (!item) {
    res.status(404).json({ error: 'Item not found.' });
    return;
  }
  if (item.status === 'returned' || item.status === 'archived') {
    res.status(400).json({ error: 'Claims cannot be submitted for closed or returned items.' });
    return;
  }
  if (item.reporter_id === req.user!.userId && req.user!.role !== 'admin') {
    res.status(400).json({ error: 'You cannot submit a claim on your own listing.' });
    return;
  }

  const existingPending = db
    .prepare(
      "SELECT id FROM claims WHERE item_id = ? AND claimant_id = ? AND status = 'pending'",
    )
    .get(itemId, req.user!.userId) as { id: number } | undefined;
  if (existingPending) {
    res.status(409).json({ error: 'You already have a pending claim for this item.' });
    return;
  }

  const now = new Date().toISOString();
  const proofDetails = String(req.body.proofDetails).trim();
  const contactNote = String(req.body.contactNote).trim();

  const insertRes = db
    .prepare(
      `INSERT INTO claims (item_id, claimant_id, proof_details, contact_note, status, reviewer_note, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'pending', NULL, ?, ?)`,
    )
    .run(itemId, req.user!.userId, proofDetails, contactNote, now, now);

  const claimId = Number(insertRes.lastInsertRowid);

  db.prepare(
    `INSERT INTO notifications (user_id, title, message, related_item_id, is_read, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`,
  ).run(
    item.reporter_id,
    'New Claim Submitted',
    `${req.user!.name} (${req.user!.studentId}) submitted a claim for "${item.title}".`,
    item.id,
    now,
  );

  const createdRow = db
    .prepare(
      `SELECT claims.*, items.title AS item_title, items.type AS item_type, items.status AS item_status,
              users.name AS claimant_name, users.email AS claimant_email, users.student_id AS claimant_student_id
       FROM claims
       JOIN items ON items.id = claims.item_id
       JOIN users ON users.id = claims.claimant_id
       WHERE claims.id = ?`,
    )
    .get(claimId) as Record<string, unknown>;

  res.status(201).json({ claim: mapClaimRow(createdRow) });
});

app.get('/api/claims/mine', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.userId;

  const submittedRows = db
    .prepare(
      `SELECT claims.*, items.title AS item_title, items.type AS item_type, items.status AS item_status,
              users.name AS claimant_name, users.email AS claimant_email, users.student_id AS claimant_student_id
       FROM claims
       JOIN items ON items.id = claims.item_id
       JOIN users ON users.id = claims.claimant_id
       WHERE claims.claimant_id = ?
       ORDER BY claims.created_at DESC`,
    )
    .all(userId) as Array<Record<string, unknown>>;

  const incomingRows = db
    .prepare(
      `SELECT claims.*, items.title AS item_title, items.type AS item_type, items.status AS item_status,
              users.name AS claimant_name, users.email AS claimant_email, users.student_id AS claimant_student_id
       FROM claims
       JOIN items ON items.id = claims.item_id
       JOIN users ON users.id = claims.claimant_id
       WHERE items.reporter_id = ?
       ORDER BY claims.created_at DESC`,
    )
    .all(userId) as Array<Record<string, unknown>>;

  const myItemRows = db
    .prepare(
      `SELECT items.*, users.name AS reporter_name, users.department AS reporter_department,
        (SELECT COUNT(*) FROM claims WHERE claims.item_id = items.id AND claims.status = 'pending') AS pending_claim_count
       FROM items
       JOIN users ON users.id = items.reporter_id
       WHERE items.reporter_id = ?
       ORDER BY items.created_at DESC`,
    )
    .all(userId) as Array<Record<string, unknown>>;

  const myItems = myItemRows.map(mapItemRow);
  const possibleMatches = fetchAllMatches().filter(
    (m) => m.lostReporterId === userId || m.foundReporterId === userId,
  );

  res.json({
    myItems,
    possibleMatches,
    submittedClaims: submittedRows.map(mapClaimRow),
    incomingClaims: incomingRows.map(mapClaimRow),
  });
});

app.patch('/api/claims/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const claimId = Number(req.params.id);
  if (!Number.isInteger(claimId) || claimId <= 0) {
    res.status(400).json({ error: 'Invalid claim ID.' });
    return;
  }

  const nextStatus = String(req.body?.status ?? '');
  if (nextStatus !== 'approved' && nextStatus !== 'rejected' && nextStatus !== 'pending') {
    res.status(400).json({ error: 'Claim status must be approved, rejected, or pending.' });
    return;
  }

  const claimRow = db
    .prepare(
      `SELECT claims.*, items.reporter_id AS item_reporter_id, items.title AS item_title
       FROM claims
       JOIN items ON items.id = claims.item_id
       WHERE claims.id = ?`,
    )
    .get(claimId) as Record<string, unknown> | undefined;

  if (!claimRow) {
    res.status(404).json({ error: 'Claim not found.' });
    return;
  }

  const isItemOwner = Number(claimRow.item_reporter_id) === req.user!.userId;
  const isAdmin = req.user!.role === 'admin';
  if (!isItemOwner && !isAdmin) {
    res.status(403).json({ error: 'Only the item reporter or an administrator can review this claim.' });
    return;
  }

  const now = new Date().toISOString();
  const reviewerNote = req.body?.reviewerNote ? String(req.body.reviewerNote).trim() : null;

  db.prepare(
    `UPDATE claims SET status = ?, reviewer_note = ?, updated_at = ? WHERE id = ?`,
  ).run(nextStatus, reviewerNote, now, claimId);

  if (nextStatus === 'approved') {
    db.prepare(`UPDATE items SET status = 'claimed', recovery_status = 'matched' WHERE id = ?`).run(
      Number(claimRow.item_id),
    );
  }

  db.prepare(
    `INSERT INTO notifications (user_id, title, message, related_item_id, is_read, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`,
  ).run(
    Number(claimRow.claimant_id),
    `Claim ${nextStatus === 'approved' ? 'Approved' : nextStatus === 'rejected' ? 'Rejected' : 'Updated'}`,
    `Your claim for "${String(claimRow.item_title)}" was marked as ${nextStatus}.${reviewerNote ? ` Note: ${reviewerNote}` : ''}`,
    Number(claimRow.item_id),
    now,
  );

  const updatedRow = db
    .prepare(
      `SELECT claims.*, items.title AS item_title, items.type AS item_type, items.status AS item_status,
              users.name AS claimant_name, users.email AS claimant_email, users.student_id AS claimant_student_id
       FROM claims
       JOIN items ON items.id = claims.item_id
       JOIN users ON users.id = claims.claimant_id
       WHERE claims.id = ?`,
    )
    .get(claimId) as Record<string, unknown>;

  res.json({ claim: mapClaimRow(updatedRow) });
});

// --- Notifications ---

app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const rows = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(req.user!.userId) as Array<Record<string, unknown>>;
  res.json({ notifications: rows.map(mapNotificationRow) });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const notifId = Number(req.params.id);
  if (!Number.isInteger(notifId) || notifId <= 0) {
    res.status(400).json({ error: 'Invalid notification ID.' });
    return;
  }
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
    notifId,
    req.user!.userId,
  );
  res.json({ ok: true });
});

// --- Admin Overview & Moderation ---

app.get('/api/admin/overview', requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const items = fetchAllItems();
  const claimRows = db
    .prepare(
      `SELECT claims.*, items.title AS item_title, items.type AS item_type, items.status AS item_status,
              users.name AS claimant_name, users.email AS claimant_email, users.student_id AS claimant_student_id
       FROM claims
       JOIN items ON items.id = claims.item_id
       JOIN users ON users.id = claims.claimant_id
       ORDER BY claims.created_at DESC`,
    )
    .all() as Array<Record<string, unknown>>;

  const claims = claimRows.map(mapClaimRow);
  const matches = fetchAllMatches();
  const stats = computePortalStats(items, claims);
  res.json({ items, claims, matches, stats });
});

// --- Academic Project Report & PDF Download Endpoints ---

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
const REPORT_HTML_PATH = path.resolve(PUBLIC_DIR, 'project_report.html');
const REPORT_PDF_PATH = path.resolve(
  PUBLIC_DIR,
  'BTech_3rd_Sem_Full_Stack_Project_Report_Shaik_Taheer.pdf',
);

app.get('/project_report.html', (_req: Request, res: Response) => {
  if (fs.existsSync(REPORT_HTML_PATH)) {
    res.sendFile(REPORT_HTML_PATH);
  } else {
    res.status(404).send('Project report not found');
  }
});

app.get('/project-report', (_req: Request, res: Response) => {
  if (fs.existsSync(REPORT_HTML_PATH)) {
    res.sendFile(REPORT_HTML_PATH);
  } else {
    res.status(404).send('Project report not found');
  }
});

app.get(['/api/report/download', '/download-report'], (_req: Request, res: Response) => {
  if (fs.existsSync(REPORT_PDF_PATH)) {
    res.download(REPORT_PDF_PATH, 'BTech_3rd_Sem_Full_Stack_Project_Report_Shaik_Taheer.pdf');
  } else if (fs.existsSync(REPORT_HTML_PATH)) {
    res.sendFile(REPORT_HTML_PATH);
  } else {
    res.status(404).json({ error: 'Report not available for download' });
  }
});

let isPdfRebuilding = false;

async function triggerPdfRebuild(): Promise<boolean> {
  if (isPdfRebuilding) return false;
  isPdfRebuilding = true;
  try {
    const cmd = `playwright-cli open http://localhost:3000/project_report.html && playwright-cli pdf --filename=public/BTech_3rd_Sem_Full_Stack_Project_Report_Shaik_Taheer.pdf && playwright-cli close`;
    await execPromise(cmd, { cwd: process.cwd(), timeout: 45000 });
    return true;
  } catch (err) {
    console.error('[PDF Generator] Error running playwright-cli:', err);
    return false;
  } finally {
    isPdfRebuilding = false;
  }
}

app.post('/api/report/save', async (req: Request, res: Response) => {
  try {
    const html = req.body?.html;
    if (!html || typeof html !== 'string' || html.length < 500) {
      res.status(400).json({ error: 'Valid HTML report content is required.' });
      return;
    }

    if (!html.includes('CAMPUS LOST &') && !html.includes('PROJECT REPORT')) {
      res.status(400).json({ error: 'Submitted content does not match report signature.' });
      return;
    }

    fs.writeFileSync(REPORT_HTML_PATH, html, 'utf-8');

    // Trigger PDF rebuild
    const rebuilt = await triggerPdfRebuild();

    res.json({
      ok: true,
      pdfRebuilt: rebuilt,
      message: rebuilt
        ? 'Report saved and PDF recompiled successfully!'
        : 'Report saved! PDF recompilation running in background.',
    });
  } catch (err) {
    console.error('Error in /api/report/save:', err);
    res.status(500).json({ error: 'Failed to save report updates.' });
  }
});

app.post('/api/report/reset', async (_req: Request, res: Response) => {
  try {
    const templatePath = path.resolve(PUBLIC_DIR, 'project_report_template.html');
    if (!fs.existsSync(templatePath)) {
      res.status(404).json({ error: 'Default template backup not found.' });
      return;
    }
    const templateContent = fs.readFileSync(templatePath, 'utf-8');
    fs.writeFileSync(REPORT_HTML_PATH, templateContent, 'utf-8');
    const rebuilt = await triggerPdfRebuild();
    res.json({
      ok: true,
      pdfRebuilt: rebuilt,
      message: 'Report reset to default template and PDF recompiled.',
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to reset report.' });
  }
});

app.get(['/api/report/word', '/download-word'], (_req: Request, res: Response) => {
  if (!fs.existsSync(REPORT_HTML_PATH)) {
    res.status(404).send('Report not found');
    return;
  }
  const rawHtml = fs.readFileSync(REPORT_HTML_PATH, 'utf-8');

  const wordHeader = `
<html xmlns:o='urn:schemas-microsoft-com:office:office'
      xmlns:w='urn:schemas-microsoft-com:office:word'
      xmlns='http://www.w3.org/TR/REC-html40'>
<head>
<meta charset="utf-8">
<!--[if gte mso 9]>
<xml>
 <w:WordDocument>
  <w:View>Print</w:View>
  <w:Zoom>100</w:Zoom>
  <w:DoNotOptimizeForBrowser/>
 </w:WordDocument>
</xml>
<![endif]-->
<style>
  @page Section1 {
    size: 210mm 297mm;
    margin: 25mm 25mm 25mm 25mm;
    mso-header-margin: 35.4pt;
    mso-footer-margin: 35.4pt;
    mso-paper-source: 0;
  }
  div.Section1 { page: Section1; }
  body { font-family: "Times New Roman", Times, Georgia, serif; font-size: 12pt; line-height: 1.5; text-align: justify; }
  table { border-collapse: collapse; width: 100%; margin: 12pt 0; }
  th, td { border: 1px solid #333333; padding: 6pt 8pt; text-align: left; }
  th { background-color: #f1f5f9; font-weight: bold; }
  .no-print { display: none !important; }
  .page-break { page-break-after: always; mso-break-type: section-break; }
  h1 { font-size: 16pt; font-weight: bold; color: #0f172a; }
  h2 { font-size: 14pt; font-weight: bold; color: #0f172a; }
  h3 { font-size: 12pt; font-weight: bold; color: #0f172a; }
  pre, code { font-family: "Courier New", monospace; font-size: 9.5pt; }
</style>
</head>
<body>
<div class="Section1">
`;
  const wordFooter = `
</div>
</body>
</html>`;

  const cleanBodyMatch = rawHtml.match(/<div class="page">([\s\S]*?)<\/div>\s*<\/body>/i);
  const content = cleanBodyMatch ? cleanBodyMatch[1] : rawHtml;
  const wordDoc = wordHeader + content + wordFooter;

  res.setHeader('Content-Type', 'application/msword; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="BTech_3rd_Sem_Full_Stack_Project_Report_Shaik_Taheer.doc"',
  );
  res.send(wordDoc);
});

app.get('/BTech_3rd_Sem_Full_Stack_Project_Report_Shaik_Taheer.pdf', (_req: Request, res: Response) => {
  if (fs.existsSync(REPORT_PDF_PATH)) {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      'inline; filename="BTech_3rd_Sem_Full_Stack_Project_Report_Shaik_Taheer.pdf"',
    );
    res.sendFile(REPORT_PDF_PATH);
  } else {
    res.status(404).json({ error: 'PDF file is currently being generated. Please retry in a few moments.' });
  }
});

async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sai University Campus Lost & Found Portal running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
