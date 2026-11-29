export type ListingType = 'lost' | 'found';
export type ItemStatus = 'active' | 'claimed' | 'returned' | 'archived';
export type VerificationStatus = 'pending' | 'verified' | 'rejected';
export type RecoveryStatus = 'open' | 'matched' | 'recovered';
export type ClaimStatus = 'pending' | 'approved' | 'rejected';
export type MatchStatus = 'suggested' | 'verified' | 'dismissed';
export type UserRole = 'student' | 'admin';

export const ITEM_CATEGORIES = [
  'Electronics',
  'ID Cards & Documents',
  'Keys & Wallets',
  'Books & Stationery',
  'Accessories & Apparel',
  'Bottles & Gear',
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export interface PortalItem {
  id: number;
  title: string;
  type: ListingType;
  category: string;
  description: string;
  color: string | null;
  contactInfo: string | null;
  eventDate: string;
  eventTime: string | null;
  imageUrl: string | null;
  status: ItemStatus;
  verificationStatus: VerificationStatus;
  recoveryStatus: RecoveryStatus;
  reporterId: number;
  reporterName: string;
  reporterDepartment: string;
  createdAt: string;
  pendingClaimCount?: number;
}

export interface PortalMatch {
  id: number;
  lostItemId: number;
  foundItemId: number;
  lostItemTitle: string;
  foundItemTitle: string;
  foundItemImageUrl: string | null;
  lostReporterId: number;
  foundReporterId: number;
  matchScore: number;
  matchReason: string;
  status: MatchStatus;
  createdAt: string;
}

export interface PortalClaim {
  id: number;
  itemId: number;
  itemTitle: string;
  itemType: ListingType;
  itemStatus: ItemStatus;
  claimantId: number;
  claimantName: string;
  claimantEmail: string;
  claimantStudentId: string;
  proofDetails: string;
  contactNote: string;
  status: ClaimStatus;
  reviewerNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PortalNotification {
  id: number;
  userId: number;
  title: string;
  message: string;
  relatedItemId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface ItemFilterOptions {
  keyword?: string;
  type?: 'all' | ListingType;
  category?: string;
  status?: 'all' | ItemStatus;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: 'newest' | 'oldest';
}

export interface DuplicateCandidate {
  item: PortalItem;
  matchKind: 'potential_match' | 'possible_duplicate';
  score: number;
  reason: string;
}

export interface PortalStatistics {
  totalItems: number;
  lostCount: number;
  foundCount: number;
  activeCount: number;
  claimedOrReturnedCount: number;
  recoveryRatePercent: number;
  totalClaims: number;
  pendingClaims: number;
  approvedClaims: number;
  rejectedClaims: number;
  byCategory: Array<{ category: string; lost: number; found: number; total: number }>;
  byStatus: Array<{ status: string; count: number }>;
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'near',
  'from',
  'left',
  'found',
  'lost',
  'item',
  'campus',
  'sai',
  'university',
  'color',
  'small',
  'large',
  'desk',
  'table',
  'chair',
  'bench',
  'room',
  'floor',
  'hall',
  'bag',
]);

export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
}

export function filterAndSortItems(
  items: PortalItem[],
  filters: ItemFilterOptions,
): PortalItem[] {
  const kw = (filters.keyword ?? '').trim().toLowerCase();
  const type = filters.type ?? 'all';
  const category = filters.category ?? 'all';
  const status = filters.status ?? 'all';
  const dateFrom = (filters.dateFrom ?? '').trim();
  const dateTo = (filters.dateTo ?? '').trim();
  const sortBy = filters.sortBy ?? 'newest';

  const filtered = items.filter((item) => {
    if (type !== 'all' && item.type !== type) return false;
    if (category !== 'all' && category !== '' && item.category !== category) return false;
    if (status !== 'all' && item.status !== status) return false;
    if (dateFrom && item.eventDate < dateFrom) return false;
    if (dateTo && item.eventDate > dateTo) return false;

    if (kw.length > 0) {
      const haystack = [
        item.title,
        item.description,
        item.category,
        item.color ?? '',
        item.reporterName,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(kw)) return false;
    }

    return true;
  });

  return filtered.sort((a, b) => {
    const dateA = Date.parse(a.eventDate) || Date.parse(a.createdAt) || 0;
    const dateB = Date.parse(b.eventDate) || Date.parse(b.createdAt) || 0;
    if (dateA !== dateB) {
      return sortBy === 'oldest' ? dateA - dateB : dateB - dateA;
    }
    return sortBy === 'oldest' ? a.id - b.id : b.id - a.id;
  });
}

export function findPotentialDuplicates(
  draft: {
    title: string;
    type: ListingType;
    category: string;
    description?: string;
    color?: string | null;
  },
  existingItems: PortalItem[],
): DuplicateCandidate[] {
  const draftTokens = new Set(
    tokenizeText(`${draft.title} ${draft.description ?? ''} ${draft.color ?? ''}`),
  );
  if (draftTokens.size === 0 && !draft.category) {
    return [];
  }

  const draftColorTokens = new Set(tokenizeText(draft.color ?? ''));
  const candidates: DuplicateCandidate[] = [];

  for (const item of existingItems) {
    if (item.status === 'archived' || item.status === 'returned' || item.recoveryStatus === 'recovered') {
      continue;
    }

    const itemTokens = tokenizeText(
      `${item.title} ${item.description} ${item.color ?? ''}`,
    );
    const uniqueOverlaps = Array.from(
      new Set(itemTokens.filter((t) => draftTokens.has(t))),
    );

    const itemColorTokens = tokenizeText(`${item.color ?? ''} ${item.title} ${item.description}`);
    const colorMatches = itemColorTokens.filter((t) => draftColorTokens.has(t));

    let score = uniqueOverlaps.length * 3;
    if (item.category === draft.category) score += 2;
    if (colorMatches.length > 0) score += 2;

    const isOppositeType = item.type !== draft.type;
    if (uniqueOverlaps.length >= 2 || (uniqueOverlaps.length === 1 && score >= 7)) {
      const reasons: string[] = [];
      if (uniqueOverlaps.length > 0) {
        reasons.push(`Keywords: ${uniqueOverlaps.slice(0, 3).join(', ')}`);
      }
      if (colorMatches.length > 0) {
        reasons.push(`Color match (${colorMatches[0]})`);
      }
      if (item.category === draft.category) {
        reasons.push(`Category: ${item.category}`);
      }
      candidates.push({
        item,
        matchKind: isOppositeType ? 'potential_match' : 'possible_duplicate',
        score,
        reason: reasons.join(' · '),
      });
    }
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, 4);
}

export function computePortalStats(
  items: PortalItem[],
  claims: PortalClaim[],
): PortalStatistics {
  const totalItems = items.length;
  const lostCount = items.filter((i) => i.type === 'lost').length;
  const foundCount = items.filter((i) => i.type === 'found').length;
  const activeCount = items.filter((i) => i.status === 'active').length;
  const claimedCount = items.filter((i) => i.status === 'claimed').length;
  const returnedCount = items.filter((i) => i.status === 'returned').length;
  const archivedCount = items.filter((i) => i.status === 'archived').length;
  const claimedOrReturnedCount = items.filter(
    (i) =>
      i.status === 'claimed' ||
      i.status === 'returned' ||
      i.recoveryStatus === 'recovered',
  ).length;
  const recoveryRatePercent =
    totalItems > 0 ? Math.round((claimedOrReturnedCount / totalItems) * 100) : 0;

  const totalClaims = claims.length;
  const pendingClaims = claims.filter((c) => c.status === 'pending').length;
  const approvedClaims = claims.filter((c) => c.status === 'approved').length;
  const rejectedClaims = claims.filter((c) => c.status === 'rejected').length;

  const categoryMap = new Map<string, { lost: number; found: number; total: number }>();
  for (const cat of ITEM_CATEGORIES) {
    categoryMap.set(cat, { lost: 0, found: 0, total: 0 });
  }
  for (const item of items) {
    const entry = categoryMap.get(item.category) ?? { lost: 0, found: 0, total: 0 };
    if (item.type === 'lost') entry.lost += 1;
    else entry.found += 1;
    entry.total += 1;
    categoryMap.set(item.category, entry);
  }

  return {
    totalItems,
    lostCount,
    foundCount,
    activeCount,
    claimedOrReturnedCount,
    recoveryRatePercent,
    totalClaims,
    pendingClaims,
    approvedClaims,
    rejectedClaims,
    byCategory: Array.from(categoryMap.entries()).map(([category, counts]) => ({
      category,
      ...counts,
    })),
    byStatus: [
      { status: 'Active', count: activeCount },
      { status: 'Claimed', count: claimedCount },
      { status: 'Returned / Recovered', count: returnedCount },
      { status: 'Archived', count: archivedCount },
    ],
  };
}

export function validateItemInput(input: {
  title?: string;
  type?: string;
  category?: string;
  eventDate?: string;
  eventTime?: string;
  description?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = (input.title ?? '').trim();
  const description = (input.description ?? '').trim();

  if (title.length < 3 || title.length > 100) {
    errors.title = 'Item name must be between 3 and 100 characters.';
  }
  if (input.type !== 'lost' && input.type !== 'found') {
    errors.type = 'Listing type must be either Lost or Found.';
  }
  if (!input.category || !ITEM_CATEGORIES.includes(input.category as ItemCategory)) {
    errors.category = 'Select a valid item category.';
  }
  if (!input.eventDate || !/^\d{4}-\d{2}-\d{2}$/.test(input.eventDate)) {
    errors.eventDate = 'Enter a valid date (YYYY-MM-DD).';
  }
  if (input.eventTime && !/^\d{2}:\d{2}$/.test(input.eventTime)) {
    errors.eventTime = 'Enter a valid time (HH:MM).';
  }
  if (description.length < 10 || description.length > 1000) {
    errors.description = 'Description must be between 10 and 1,000 characters.';
  }
  return errors;
}

export function validateClaimInput(input: {
  proofDetails?: string;
  contactNote?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const proof = (input.proofDetails ?? '').trim();
  const contact = (input.contactNote ?? '').trim();

  if (proof.length < 10 || proof.length > 800) {
    errors.proofDetails = 'Provide at least 10 characters describing identifying marks or ownership proof.';
  }
  if (contact.length < 4 || contact.length > 200) {
    errors.contactNote = 'Provide a campus contact note or pickup availability.';
  }
  return errors;
}

export function validatePhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-\(\)\.]/g, '');
  return /^\+?[0-9]{10,15}$/.test(cleaned);
}

export function validateRegisterInput(input: {
  name?: string;
  email?: string;
  phone?: string;
  studentId?: string;
  department?: string;
  password?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const name = (input.name ?? '').trim();
  const email = (input.email ?? '').trim().toLowerCase();
  const phone = (input.phone ?? '').trim();
  const studentId = (input.studentId ?? '').trim();
  const password = input.password ?? '';

  if (name.length < 2 || name.length > 80) {
    errors.name = 'Full name must be between 2 and 80 characters.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid student email address.';
  }
  if (!phone || !validatePhone(phone)) {
    errors.phone = 'Enter a valid mobile phone number (10-15 digits) to receive OTPs.';
  }
  if (studentId.length < 4 || studentId.length > 24) {
    errors.studentId = 'Enter your Sai University ID (e.g., SU2026CS014).';
  }
  if (password.length < 6 || password.length > 100) {
    errors.password = 'Password must be at least 6 characters.';
  }
  return errors;
}

export function validatePasscodeChangeInput(input: {
  currentPasscode?: string;
  newPasscode?: string;
  confirmPasscode?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const current = input.currentPasscode ?? '';
  const next = (input.newPasscode ?? '').trim();
  const confirm = (input.confirmPasscode ?? '').trim();

  if (current.length === 0) {
    errors.currentPasscode = 'Enter your current administrator passcode.';
  }
  if (next.length < 6 || next.length > 100) {
    errors.newPasscode = 'New passcode must be between 6 and 100 characters.';
  } else if (next === current.trim()) {
    errors.newPasscode = 'New passcode must be different from your current passcode.';
  }
  if (confirm !== next) {
    errors.confirmPasscode = 'Confirmation passcode does not match.';
  }
  return errors;
}

export interface AdminRecoveryTokenSummary {
  id: number;
  purpose: 'email_code' | 'backup_token';
  tokenPrefix: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

export function validatePasscodeResetInput(input: {
  currentPasscode?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.currentPasscode || input.currentPasscode.length === 0) {
    errors.currentPasscode = 'Enter your current administrator passcode to confirm reset.';
  }
  return errors;
}

export function validateRecoveryEmailInput(input: {
  recoveryEmail?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const email = (input.recoveryEmail ?? '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    errors.recoveryEmail = 'Enter a valid administrator recovery email address.';
  }
  return errors;
}

export function validateRecoveryResetInput(input: {
  recoveryEmail?: string;
  securityToken?: string;
  newPasscode?: string;
  confirmPasscode?: string;
  requireEmail?: boolean;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const email = (input.recoveryEmail ?? '').trim().toLowerCase();
  const token = (input.securityToken ?? '').trim();
  const next = (input.newPasscode ?? '').trim();
  const confirm = (input.confirmPasscode ?? '').trim();

  if (input.requireEmail !== false) {
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
      errors.recoveryEmail = 'Enter the registered administrator recovery email address.';
    }
  }
  if (token.length < 8 || token.length > 120) {
    errors.securityToken = 'Enter a valid temporary security token or verification code.';
  }
  if (next.length < 6 || next.length > 100) {
    errors.newPasscode = 'New passcode must be between 6 and 100 characters.';
  }
  if (confirm !== next) {
    errors.confirmPasscode = 'Confirmation passcode does not match.';
  }
  return errors;
}

export function maskEmailAddress(email: string): string {
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return trimmed;
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function maskPhoneNumber(phone?: string | null): string {
  if (!phone) return 'Not registered';
  const trimmed = phone.trim();
  if (trimmed.length < 6) return trimmed;
  // Preserve prefix/country code if present, show last 2 digits
  const headLength = trimmed.startsWith('+') ? 5 : 2;
  const head = trimmed.slice(0, Math.min(headLength, trimmed.length - 2));
  const tail = trimmed.slice(-2);
  const middleStars = '*'.repeat(Math.max(4, trimmed.length - head.length - tail.length));
  return `${head}${middleStars}${tail}`;
}

export function validateRecoveryIdentifierInput(input: {
  identifier?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const val = (input.identifier ?? '').trim();
  if (!val) {
    errors.identifier = 'Enter your registered email address or mobile phone number.';
    return errors;
  }
  if (val.includes('@')) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val) || val.length > 160) {
      errors.identifier = 'Enter a valid student email address.';
    }
  } else {
    if (!validatePhone(val)) {
      errors.identifier = 'Enter a valid 10-15 digit mobile phone number or email address.';
    }
  }
  return errors;
}

export function validateStudentOtpResetInput(input: {
  identifier?: string;
  otp?: string;
  newPassword?: string;
  confirmPassword?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const idErrors = validateRecoveryIdentifierInput({ identifier: input.identifier });
  if (idErrors.identifier) {
    errors.identifier = idErrors.identifier;
  }
  const otp = (input.otp ?? '').trim();
  const next = (input.newPassword ?? '').trim();
  const confirm = (input.confirmPassword ?? '').trim();

  if (!/^\d{6}$/.test(otp)) {
    errors.otp = 'Enter the 6-digit verification OTP code.';
  }
  if (next.length < 6 || next.length > 100) {
    errors.newPassword = 'New password must be between 6 and 100 characters.';
  }
  if (confirm !== next) {
    errors.confirmPassword = 'Confirmation password does not match.';
  }
  return errors;
}

export function validateStudentChangePasswordInput(input: {
  currentPassword?: string;
  otp?: string;
  newPassword?: string;
  confirmPassword?: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const current = input.currentPassword ?? '';
  const otp = (input.otp ?? '').trim();
  const next = (input.newPassword ?? '').trim();
  const confirm = (input.confirmPassword ?? '').trim();

  if (!current) {
    errors.currentPassword = 'Enter your current account password.';
  }
  if (!/^\d{6}$/.test(otp)) {
    errors.otp = 'Enter the 6-digit verification OTP sent to your email and phone.';
  }
  if (next.length < 6 || next.length > 100) {
    errors.newPassword = 'New password must be between 6 and 100 characters.';
  } else if (current && next === current.trim()) {
    errors.newPassword = 'New password must be different from your current password.';
  }
  if (confirm !== next) {
    errors.confirmPassword = 'Confirmation password does not match.';
  }
  return errors;
}

export function formatDisplayDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    const fallback = new Date(dateStr);
    if (Number.isNaN(fallback.getTime())) return dateStr;
    return fallback.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
