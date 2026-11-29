import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePortalStats,
  filterAndSortItems,
  findPotentialDuplicates,
  formatDisplayDate,
  maskEmailAddress,
  validateClaimInput,
  validateItemInput,
  validatePasscodeChangeInput,
  validatePasscodeResetInput,
  validateRecoveryEmailInput,
  validateRecoveryResetInput,
  validateRegisterInput,
  validatePhone,
  maskPhoneNumber,
  validateRecoveryIdentifierInput,
  validateStudentOtpResetInput,
  validateStudentChangePasswordInput,
  type PortalClaim,
  type PortalItem,
} from './portalLogic';

const SAMPLE_ITEMS: PortalItem[] = [
  {
    id: 1,
    title: 'Matte Black Wireless Headphones',
    type: 'found',
    category: 'Electronics',
    description: 'Sony over-ear headphones in a charcoal travel case found with braided audio cable.',
    color: 'Black',
    contactInfo: 'aarav.nair@saiuniversity.edu.in',
    eventDate: '2026-11-24',
    eventTime: '14:15',
    imageUrl: null,
    status: 'active',
    verificationStatus: 'verified',
    recoveryStatus: 'open',
    reporterId: 2,
    reporterName: 'Aarav Nair',
    reporterDepartment: 'B.Tech Computer Science',
    createdAt: '2026-11-24T10:00:00Z',
  },
  {
    id: 2,
    title: 'Silver MacBook Sleeve & Charger',
    type: 'lost',
    category: 'Electronics',
    description: 'Charcoal wool sleeve with 65W USB-C adapter misplaced after algorithms lecture.',
    color: 'Silver',
    contactInfo: 'Ext 2041',
    eventDate: '2026-11-26',
    eventTime: '11:30',
    imageUrl: null,
    status: 'active',
    verificationStatus: 'verified',
    recoveryStatus: 'open',
    reporterId: 3,
    reporterName: 'Diya Menon',
    reporterDepartment: 'B.Tech Data Science',
    createdAt: '2026-11-26T14:00:00Z',
  },
  {
    id: 3,
    title: 'Casio Graphing Calculator',
    type: 'found',
    category: 'Books & Stationery',
    description: 'Black graphing calculator with initials R.K. engraved on back cover.',
    color: 'Black',
    contactInfo: 'Ext 1094',
    eventDate: '2026-11-20',
    eventTime: '16:00',
    imageUrl: null,
    status: 'returned',
    verificationStatus: 'verified',
    recoveryStatus: 'recovered',
    reporterId: 2,
    reporterName: 'Aarav Nair',
    reporterDepartment: 'B.Tech Computer Science',
    createdAt: '2026-11-20T09:00:00Z',
  },
];

const SAMPLE_CLAIMS: PortalClaim[] = [
  {
    id: 10,
    itemId: 1,
    itemTitle: 'Matte Black Wireless Headphones',
    itemType: 'found',
    itemStatus: 'active',
    claimantId: 3,
    claimantName: 'Diya Menon',
    claimantEmail: 'diya@saiuniversity.edu.in',
    claimantStudentId: 'SU2026DS022',
    proofDetails: 'Small scratch near right earcup hinge and blue braided cable inside pouch.',
    contactNote: 'Available after 4 PM · Ext 2041',
    status: 'pending',
    reviewerNote: null,
    createdAt: '2026-11-25T11:00:00Z',
    updatedAt: '2026-11-25T11:00:00Z',
  },
  {
    id: 11,
    itemId: 3,
    itemTitle: 'Casio Graphing Calculator',
    itemType: 'found',
    itemStatus: 'returned',
    claimantId: 4,
    claimantName: 'Rohan Kulkarni',
    claimantEmail: 'rohan@saiuniversity.edu.in',
    claimantStudentId: 'SU2026CS041',
    proofDetails: 'Engraved initials R.K. on battery cover.',
    contactNote: 'Collected from student support desk',
    status: 'approved',
    reviewerNote: 'Verified student ID and initials',
    createdAt: '2026-11-21T09:00:00Z',
    updatedAt: '2026-11-21T13:00:00Z',
  },
];

test('filterAndSortItems filters by keyword, category, date range, and sorts by date', () => {
  const electronics = filterAndSortItems(SAMPLE_ITEMS, {
    category: 'Electronics',
    sortBy: 'newest',
  });
  assert.equal(electronics.length, 2);
  assert.equal(electronics[0].id, 2);

  const dateWindow = filterAndSortItems(SAMPLE_ITEMS, {
    dateFrom: '2026-11-23',
    dateTo: '2026-11-25',
  });
  assert.equal(dateWindow.length, 1);
  assert.equal(dateWindow[0].id, 1);

  const byKeyword = filterAndSortItems(SAMPLE_ITEMS, {
    keyword: 'MacBook',
  });
  assert.equal(byKeyword.length, 1);
  assert.equal(byKeyword[0].id, 2);
});

test('findPotentialDuplicates matches on title, category, color, and description and skips recovered items', () => {
  const matches = findPotentialDuplicates(
    {
      title: 'Sony Wireless Headphones',
      type: 'lost',
      category: 'Electronics',
      color: 'Black',
      description: 'Lost matte black headphones with charcoal case',
    },
    SAMPLE_ITEMS,
  );
  assert.equal(matches.length, 1);
  assert.equal(matches[0].item.id, 1);
  assert.equal(matches[0].matchKind, 'potential_match');
  assert.ok(matches[0].reason.includes('Color match'));

  const returnedCheck = findPotentialDuplicates(
    {
      title: 'Casio Graphing Calculator',
      type: 'lost',
      category: 'Books & Stationery',
      description: 'Calculator with initials',
    },
    SAMPLE_ITEMS,
  );
  assert.equal(returnedCheck.length, 0);
});

test('computePortalStats calculates recovery rate, category counts, and status breakdown accurately', () => {
  const stats = computePortalStats(SAMPLE_ITEMS, SAMPLE_CLAIMS);
  assert.equal(stats.totalItems, 3);
  assert.equal(stats.recoveryRatePercent, 33);
  assert.equal(stats.pendingClaims, 1);
  assert.equal(stats.byStatus.find((s) => s.status === 'Active')?.count, 2);
});

test('validators reject invalid inputs and accept valid location-free item reports', () => {
  const badItem = validateItemInput({
    title: 'ab',
    type: 'unknown',
    category: 'Invalid',
    eventDate: '2026/11/26',
    eventTime: '25:999',
    description: 'short',
  });
  assert.ok(badItem.title);
  assert.ok(badItem.type);
  assert.ok(badItem.category);
  assert.ok(badItem.eventDate);
  assert.ok(badItem.eventTime);
  assert.ok(badItem.description);

  const goodItem = validateItemInput({
    title: 'Navy University Lanyard',
    type: 'found',
    category: 'ID Cards & Documents',
    eventDate: '2026-11-27',
    eventTime: '09:45',
    description: 'Found smart ID lanyard with a small silver locker key attached.',
  });
  assert.equal(Object.keys(goodItem).length, 0);

  const badClaim = validateClaimInput({ proofDetails: 'mine', contactNote: 'hi' });
  assert.ok(badClaim.proofDetails);

  const badUser = validateRegisterInput({
    name: 'A',
    email: 'not-an-email',
    studentId: '12',
    password: '123',
    phone: '123',
  });
  assert.equal(Object.keys(badUser).length, 5);

  const goodUser = validateRegisterInput({
    name: 'Ananya Sharma',
    email: 'ananya.sharma@saiuniversity.edu.in',
    phone: '+91 98765 43210',
    studentId: 'SU2026CS088',
    password: 'valid-secure-pass',
  });
  assert.equal(Object.keys(goodUser).length, 0);
});

test('formatDisplayDate formats YYYY-MM-DD consistently', () => {
  assert.equal(formatDisplayDate('2026-11-26'), '26 Nov 2026');
});

test('validatePasscodeChangeInput enforces length, difference, and confirmation match', () => {
  const bad = validatePasscodeChangeInput({
    currentPasscode: '',
    newPasscode: '123',
    confirmPasscode: '456',
  });
  assert.ok(bad.currentPasscode);
  assert.ok(bad.newPasscode);
  assert.ok(bad.confirmPasscode);

  const same = validatePasscodeChangeInput({
    currentPasscode: 'campus-admin-1',
    newPasscode: 'campus-admin-1',
    confirmPasscode: 'campus-admin-1',
  });
  assert.ok(same.newPasscode);

  const valid = validatePasscodeChangeInput({
    currentPasscode: 'campus-admin-1',
    newPasscode: 'new-admin-pass-2',
    confirmPasscode: 'new-admin-pass-2',
  });
  assert.equal(Object.keys(valid).length, 0);

  const badReset = validatePasscodeResetInput({ currentPasscode: '' });
  assert.ok(badReset.currentPasscode);
  const goodReset = validatePasscodeResetInput({ currentPasscode: 'new-admin-pass-2' });
  assert.equal(Object.keys(goodReset).length, 0);
});

test('recovery validators and email masking enforce valid inputs and protect privacy', () => {
  assert.equal(maskEmailAddress('security@saiuniversity.edu.in'), 'se***@saiuniversity.edu.in');
  assert.equal(maskEmailAddress('a@b.com'), 'a***@b.com');

  const badEmail = validateRecoveryEmailInput({ recoveryEmail: 'not-valid' });
  assert.ok(badEmail.recoveryEmail);
  assert.equal(
    Object.keys(validateRecoveryEmailInput({ recoveryEmail: 'security@saiuniversity.edu.in' })).length,
    0,
  );

  const badRecovery = validateRecoveryResetInput({
    recoveryEmail: 'bad',
    securityToken: '123',
    newPasscode: 'abc',
    confirmPasscode: 'xyz',
  });
  assert.ok(badRecovery.recoveryEmail);
  assert.ok(badRecovery.securityToken);
  assert.ok(badRecovery.newPasscode);
  assert.ok(badRecovery.confirmPasscode);

  const validRecovery = validateRecoveryResetInput({
    recoveryEmail: 'security@saiuniversity.edu.in',
    securityToken: 'SU-SEC-ABCD-1234',
    newPasscode: 'recovered-admin-2026',
    confirmPasscode: 'recovered-admin-2026',
  });
  assert.equal(Object.keys(validRecovery).length, 0);
});

test('phone validation and masking protect phone numbers and accept standard formats', () => {
  assert.equal(validatePhone('+91 98765 43210'), true);
  assert.equal(validatePhone('9876543210'), true);
  assert.equal(validatePhone('+1 (555) 234-5678'), true);
  assert.equal(validatePhone('12345'), false);
  assert.equal(validatePhone('abcdefghijk'), false);

  assert.equal(maskPhoneNumber('+91 98765 01014'), '+91 9********14');
  assert.equal(maskPhoneNumber('9876543210'), '98******10');
  assert.equal(maskPhoneNumber(null), 'Not registered');
});

test('validateRecoveryIdentifierInput accepts either email or phone number', () => {
  const empty = validateRecoveryIdentifierInput({});
  assert.ok(empty.identifier);

  const badEmail = validateRecoveryIdentifierInput({ identifier: 'not-an-email@' });
  assert.ok(badEmail.identifier);

  const goodEmail = validateRecoveryIdentifierInput({ identifier: 'student@saiuniversity.edu.in' });
  assert.equal(Object.keys(goodEmail).length, 0);

  const badPhone = validateRecoveryIdentifierInput({ identifier: '12345' });
  assert.ok(badPhone.identifier);

  const goodPhone = validateRecoveryIdentifierInput({ identifier: '+91 98765 43210' });
  assert.equal(Object.keys(goodPhone).length, 0);
});

test('validateStudentOtpResetInput validates 6-digit OTP and new password matching', () => {
  const badOtp = validateStudentOtpResetInput({
    identifier: 'student@saiuniversity.edu.in',
    otp: '123',
    newPassword: 'short',
    confirmPassword: 'mismatch',
  });
  assert.ok(badOtp.otp);
  assert.ok(badOtp.newPassword);
  assert.ok(badOtp.confirmPassword);

  const good = validateStudentOtpResetInput({
    identifier: '+91 98765 43210',
    otp: '654321',
    newPassword: 'brand-new-secure-password',
    confirmPassword: 'brand-new-secure-password',
  });
  assert.equal(Object.keys(good).length, 0);
});

test('validateStudentChangePasswordInput enforces current password, 6-digit OTP, and password rules', () => {
  const bad = validateStudentChangePasswordInput({
    currentPassword: '',
    otp: 'abc',
    newPassword: '123',
    confirmPassword: '456',
  });
  assert.ok(bad.currentPassword);
  assert.ok(bad.otp);
  assert.ok(bad.newPassword);
  assert.ok(bad.confirmPassword);

  const same = validateStudentChangePasswordInput({
    currentPassword: 'current-secure-password',
    otp: '123456',
    newPassword: 'current-secure-password',
    confirmPassword: 'current-secure-password',
  });
  assert.ok(same.newPassword);

  const valid = validateStudentChangePasswordInput({
    currentPassword: 'current-secure-password',
    otp: '987123',
    newPassword: 'new-updated-student-pass-2026',
    confirmPassword: 'new-updated-student-pass-2026',
  });
  assert.equal(Object.keys(valid).length, 0);
});
