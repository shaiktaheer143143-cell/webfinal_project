import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  KeyRound,
  MailCheck,
  RotateCcw,
  ServerCog,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  ApiError,
  bootstrapAdmin,
  changeAdminPasscode,
  createAdminRecoveryToken,
  deleteItem,
  fetchAdminOverview,
  fetchAdminRecoveryConfig,
  fetchAdminStatus,
  loginAdmin,
  requestAdminRecoveryCode,
  resetAdminPasscodeToEnv,
  resetAdminPasscodeWithToken,
  reviewClaim,
  revokeAdminRecoveryToken,
  updateAdminRecoveryEmail,
  updateItemStatus,
  verifyMatch,
  type AdminStatusInfo,
  type AuthResponse,
  type AuthUser,
} from '../api/client';
import {
  formatDisplayDate,
  validatePasscodeChangeInput,
  validatePasscodeResetInput,
  validateRecoveryEmailInput,
  validateRecoveryResetInput,
  type AdminRecoveryTokenSummary,
  type ItemStatus,
  type PortalClaim,
  type PortalItem,
  type PortalMatch,
  type PortalStatistics,
  type VerificationStatus,
} from '../shared/portalLogic';

interface AdminDashboardProps {
  token: string | null;
  user: AuthUser | null;
  onAdminAuthenticated: (auth: AuthResponse) => void;
  onCatalogMutated: () => void;
  onSelectItem: (item: PortalItem) => void;
}

type AdminTab = 'overview' | 'matches' | 'claims' | 'reports' | 'security';

export function AdminDashboard({
  token,
  user,
  onAdminAuthenticated,
  onCatalogMutated,
  onSelectItem,
}: AdminDashboardProps) {
  const [adminStatus, setAdminStatus] = useState<AdminStatusInfo | null>(null);
  const [authMode, setAuthMode] = useState<'signin' | 'forgot'>('signin');
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotRequestStatus, setForgotRequestStatus] = useState<string | null>(null);
  const [forgotRequestError, setForgotRequestError] = useState<string | null>(null);
  const [forgotRequesting, setForgotRequesting] = useState(false);

  const [forgotToken, setForgotToken] = useState('');
  const [forgotNewPasscode, setForgotNewPasscode] = useState('');
  const [forgotConfirmPasscode, setForgotConfirmPasscode] = useState('');
  const [forgotFieldErrors, setForgotFieldErrors] = useState<Record<string, string>>({});
  const [forgotResetError, setForgotResetError] = useState<string | null>(null);
  const [forgotResetting, setForgotResetting] = useState(false);

  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [passcodeFieldErrors, setPasscodeFieldErrors] = useState<Record<string, string>>({});
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [passcodeSuccess, setPasscodeSuccess] = useState<string | null>(null);
  const [passcodeSaving, setPasscodeSaving] = useState(false);

  const [resetCurrentPasscode, setResetCurrentPasscode] = useState('');
  const [resetPasscodeFieldError, setResetPasscodeFieldError] = useState<string | null>(null);
  const [resetPasscodeError, setResetPasscodeError] = useState<string | null>(null);
  const [resetPasscodeSuccess, setResetPasscodeSuccess] = useState<string | null>(null);
  const [resetPasscodeSaving, setResetPasscodeSaving] = useState(false);

  const [recoveryEmailInput, setRecoveryEmailInput] = useState('');
  const [recoveryEmailSource, setRecoveryEmailSource] = useState<'environment' | 'database' | 'none'>('none');
  const [emailDeliveryConfigured, setEmailDeliveryConfigured] = useState(false);
  const [recoveryEmailError, setRecoveryEmailError] = useState<string | null>(null);
  const [recoveryEmailSuccess, setRecoveryEmailSuccess] = useState<string | null>(null);
  const [recoveryEmailSaving, setRecoveryEmailSaving] = useState(false);

  const [recoveryTokens, setRecoveryTokens] = useState<AdminRecoveryTokenSummary[]>([]);
  const [recoveryTokenTtl, setRecoveryTokenTtl] = useState<number>(1440);
  const [generatedTokenOnce, setGeneratedTokenOnce] = useState<string | null>(null);
  const [copiedGeneratedToken, setCopiedGeneratedToken] = useState(false);
  const [recoveryTokenError, setRecoveryTokenError] = useState<string | null>(null);
  const [recoveryTokenCreating, setRecoveryTokenCreating] = useState(false);

  const [adminTab, setAdminTab] = useState<AdminTab>('overview');
  const [items, setItems] = useState<PortalItem[]>([]);
  const [claims, setClaims] = useState<PortalClaim[]>([]);
  const [matches, setMatches] = useState<PortalMatch[]>([]);
  const [stats, setStats] = useState<PortalStatistics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [claimFilter, setClaimFilter] = useState<'pending' | 'all'>('pending');
  const [listingSearch, setListingSearch] = useState('');
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});

  const isAdmin = Boolean(user && user.role === 'admin' && token);

  const refreshAdminStatus = useCallback(() => {
    fetchAdminStatus()
      .then(setAdminStatus)
      .catch(() =>
        setAdminStatus({
          configuredViaEnv: false,
          needsBootstrap: false,
          hasCustomPasscode: false,
          activeSource: 'unconfigured',
          hasRecoveryEmail: false,
          maskedRecoveryEmail: null,
          recoveryEmailSource: 'none',
          emailDeliveryConfigured: false,
          activeRecoveryTokenCount: 0,
        }),
      );
  }, []);

  useEffect(() => {
    refreshAdminStatus();
    if (!isAdmin) {
      setGeneratedTokenOnce(null);
      setCopiedGeneratedToken(false);
      setPasscodeSuccess(null);
      setResetPasscodeSuccess(null);
      setRecoveryEmailSuccess(null);
    }
  }, [isAdmin, refreshAdminStatus]);

  const loadRecoveryConfig = useCallback(async () => {
    if (!token || !user || user.role !== 'admin') return;
    try {
      const cfg = await fetchAdminRecoveryConfig(token);
      setRecoveryEmailInput(cfg.recoveryEmail ?? '');
      setRecoveryEmailSource(cfg.recoveryEmailSource);
      setEmailDeliveryConfigured(cfg.emailDeliveryConfigured);
      setRecoveryTokens(cfg.tokens);
    } catch {
      // Non-fatal if overview fails separately
    }
  }, [token, user]);

  useEffect(() => {
    loadRecoveryConfig();
  }, [loadRecoveryConfig]);

  const loadOverview = useCallback(async () => {
    if (!token || !user || user.role !== 'admin') return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminOverview(token);
      setItems(res.items);
      setClaims(res.claims);
      setMatches(res.matches ?? []);
      setStats(res.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin overview.');
    } finally {
      setLoading(false);
    }
  }, [token, user]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleAdminAuth = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passcode.trim().length < 6) {
      setAuthError('Administrator passcode must be at least 6 characters.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = adminStatus?.needsBootstrap
        ? await bootstrapAdmin(passcode.trim())
        : await loginAdmin(passcode.trim());
      setPasscode('');
      onAdminAuthenticated(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setAuthError(err.message);
      } else {
        setAuthError('Unable to verify administrator credentials.');
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleRequestRecoveryCode = async (e: FormEvent) => {
    e.preventDefault();
    setForgotRequestError(null);
    setForgotRequestStatus(null);
    const errors = validateRecoveryEmailInput({ recoveryEmail: forgotEmail });
    if (errors.recoveryEmail) {
      setForgotRequestError(errors.recoveryEmail);
      return;
    }

    setForgotRequesting(true);
    try {
      const res = await requestAdminRecoveryCode(forgotEmail.trim().toLowerCase());
      setForgotRequestStatus(res.message);
    } catch (err) {
      setForgotRequestError(
        err instanceof Error ? err.message : 'Unable to process recovery code request.',
      );
    } finally {
      setForgotRequesting(false);
    }
  };

  const handleResetWithRecoveryToken = async (e: FormEvent) => {
    e.preventDefault();
    setForgotResetError(null);
    const requireEmail = Boolean(adminStatus?.hasRecoveryEmail);
    const errors = validateRecoveryResetInput({
      recoveryEmail: forgotEmail,
      securityToken: forgotToken,
      newPasscode: forgotNewPasscode,
      confirmPasscode: forgotConfirmPasscode,
      requireEmail,
    });
    if (Object.keys(errors).length > 0) {
      setForgotFieldErrors(errors);
      return;
    }

    setForgotFieldErrors({});
    setForgotResetting(true);
    try {
      const res = await resetAdminPasscodeWithToken({
        recoveryEmail: forgotEmail.trim().toLowerCase(),
        securityToken: forgotToken.trim().toUpperCase(),
        newPasscode: forgotNewPasscode.trim(),
        confirmPasscode: forgotConfirmPasscode.trim(),
      });
      setForgotEmail('');
      setForgotToken('');
      setForgotNewPasscode('');
      setForgotConfirmPasscode('');
      setForgotRequestStatus(null);
      setAuthMode('signin');
      onAdminAuthenticated(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setForgotResetError(err.message);
        if (err.fieldErrors) setForgotFieldErrors(err.fieldErrors);
      } else {
        setForgotResetError('Unable to verify recovery credentials.');
      }
    } finally {
      setForgotResetting(false);
    }
  };

  if (!isAdmin) {
    const isBootstrap = adminStatus?.needsBootstrap ?? false;

    if (!isBootstrap && authMode === 'forgot') {
      const hasRecoveryEmail = Boolean(adminStatus?.hasRecoveryEmail);
      const hasActiveTokens = (adminStatus?.activeRecoveryTokenCount ?? 0) > 0;
      const recoveryAvailable = hasRecoveryEmail || hasActiveTokens;

      return (
        <section className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-7 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setAuthMode('signin');
                setForgotRequestError(null);
                setForgotResetError(null);
                setForgotFieldErrors({});
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Admin Sign In
            </button>
          </div>

          <div>
            <div className="flex items-center gap-2.5 text-slate-900">
              <MailCheck className="h-5 w-5 text-blue-700" aria-hidden="true" />
              <h1 className="font-display text-xl font-bold">Recover Administrator Passcode</h1>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Verify your registered administrator recovery email or redeem a time-limited security
              token to set a new passcode and unlock the Admin Console.
            </p>
          </div>

          <dl className="divide-y divide-slate-200/70 rounded-xl border border-slate-200 bg-slate-50 px-4 text-xs">
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-slate-500">Registered Recovery Email</dt>
              <dd className="font-semibold text-slate-900">
                {adminStatus?.maskedRecoveryEmail ?? 'Not configured'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-slate-500">Active Temporary Tokens</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {adminStatus?.activeRecoveryTokenCount ?? 0}
              </dd>
            </div>
          </dl>

          {!recoveryAvailable ? (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
                <span>Self-Service Recovery Not Configured Yet</span>
              </div>
              <p>
                No recovery email or active temporary security token is stored on the server yet.
                Update <code className="font-mono">ADMIN_PASSCODE</code> (and optionally{' '}
                <code className="font-mono">ADMIN_RECOVERY_EMAIL</code>) in{' '}
                <strong>Settings → Secrets</strong> and restart the server to regain access, then
                configure recovery tokens inside <strong>Passcode &amp; Security</strong>.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {hasRecoveryEmail && (
                <form
                  onSubmit={handleRequestRecoveryCode}
                  noValidate
                  className="space-y-3 border-t border-slate-100 pt-4"
                >
                  <h2 className="text-xs font-semibold text-slate-900">
                    1. Request Single-Use Verification Code
                  </h2>
                  <p className="text-xs text-slate-600">
                    Enter your registered recovery email ({adminStatus?.maskedRecoveryEmail}) to
                    issue a 15-minute verification code.
                  </p>

                  {forgotRequestStatus && (
                    <div
                      role="status"
                      className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <span>{forgotRequestStatus}</span>
                    </div>
                  )}

                  {forgotRequestError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
                    >
                      {forgotRequestError}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="flex-1">
                      <label htmlFor="forgot-request-email" className="sr-only">
                        Recovery Email
                      </label>
                      <input
                        id="forgot-request-email"
                        type="email"
                        required
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="admin@saiuniversity.edu.in"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={forgotRequesting}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap"
                    >
                      {forgotRequesting ? 'Sending...' : 'Send Verification Code'}
                    </button>
                  </div>
                </form>
              )}

              <form
                onSubmit={handleResetWithRecoveryToken}
                noValidate
                className="space-y-3.5 border-t border-slate-100 pt-4"
              >
                <h2 className="text-xs font-semibold text-slate-900">
                  {hasRecoveryEmail
                    ? '2. Verify Token & Reset Passcode'
                    : 'Verify Temporary Security Token & Reset Passcode'}
                </h2>

                {forgotResetError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
                  >
                    {forgotResetError}
                  </div>
                )}

                {hasRecoveryEmail && (
                  <div>
                    <label
                      htmlFor="forgot-verify-email"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Recovery Email Address
                    </label>
                    <input
                      id="forgot-verify-email"
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="Enter registered recovery email"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                    {forgotFieldErrors.recoveryEmail && (
                      <p className="mt-1 text-xs text-red-700">{forgotFieldErrors.recoveryEmail}</p>
                    )}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="forgot-security-token"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Temporary Security Token or Verification Code
                  </label>
                  <input
                    id="forgot-security-token"
                    type="text"
                    required
                    value={forgotToken}
                    onChange={(e) => setForgotToken(e.target.value)}
                    placeholder="SU-SEC-XXXX-XXXX-XXXX-XXXX or SU-EML-..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                  {forgotFieldErrors.securityToken && (
                    <p className="mt-1 text-xs text-red-700">{forgotFieldErrors.securityToken}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="forgot-new-passcode"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      New Passcode
                    </label>
                    <input
                      id="forgot-new-passcode"
                      type="password"
                      required
                      value={forgotNewPasscode}
                      onChange={(e) => setForgotNewPasscode(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                    {forgotFieldErrors.newPasscode && (
                      <p className="mt-1 text-xs text-red-700">{forgotFieldErrors.newPasscode}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="forgot-confirm-passcode"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Confirm New Passcode
                    </label>
                    <input
                      id="forgot-confirm-passcode"
                      type="password"
                      required
                      value={forgotConfirmPasscode}
                      onChange={(e) => setForgotConfirmPasscode(e.target.value)}
                      placeholder="Re-enter passcode"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                    {forgotFieldErrors.confirmPasscode && (
                      <p className="mt-1 text-xs text-red-700">
                        {forgotFieldErrors.confirmPasscode}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={forgotResetting}
                  className="w-full rounded-lg bg-blue-700 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
                >
                  {forgotResetting ? 'Verifying Token...' : 'Verify Token & Reset Passcode'}
                </button>
              </form>
            </div>
          )}
        </section>
      );
    }

    return (
      <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-7">
        <div className="flex items-center gap-2.5 text-slate-900">
          <ShieldCheck className="h-5 w-5 text-blue-700" aria-hidden="true" />
          <h1 className="font-display text-xl font-bold">
            {isBootstrap ? 'First-Run Admin Setup' : 'Administrator Sign In'}
          </h1>
        </div>

        <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
          {isBootstrap
            ? 'No administrator passcode is set yet. Create a campus recovery administrator passcode below to lock and access moderation controls.'
            : 'Enter the campus recovery administrator passcode to moderate listings, verify smart matches, and review claims.'}
        </p>

        <form onSubmit={handleAdminAuth} noValidate className="mt-5 space-y-4">
          {authError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
            >
              {authError}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="admin-passcode"
                className="block text-xs font-medium text-slate-700"
              >
                {isBootstrap ? 'Choose Admin Passcode' : 'Administrator Passcode'}
              </label>
              {!isBootstrap && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setAuthMode('forgot');
                    refreshAdminStatus();
                  }}
                  className="text-xs font-semibold text-blue-700 hover:text-blue-800"
                >
                  Forgot passcode?
                </button>
              )}
            </div>
            <input
              id="admin-passcode"
              type="password"
              required
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={authSubmitting}
            className="w-full rounded-lg bg-blue-700 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
          >
            {authSubmitting
              ? 'Verifying...'
              : isBootstrap
                ? 'Claim Admin Access'
                : 'Sign In to Admin Console'}
          </button>

          {!isBootstrap && adminStatus && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
              {adminStatus.activeSource === 'environment' ? (
                <p>
                  Authenticated against the{' '}
                  <code className="font-mono text-slate-900">ADMIN_PASSCODE</code> environment
                  variable. Update or reset it anytime via{' '}
                  <strong className="font-semibold text-slate-900">Settings → Secrets</strong>, or
                  customize it under{' '}
                  <strong className="font-semibold text-slate-900">Passcode &amp; Security</strong>{' '}
                  after signing in.
                </p>
              ) : adminStatus.activeSource === 'database' ? (
                <p>
                  A custom backend passcode is active. To reset it externally, update{' '}
                  <code className="font-mono text-slate-900">ADMIN_PASSCODE</code> in{' '}
                  <strong className="font-semibold text-slate-900">Settings → Secrets</strong>, or
                  use{' '}
                  <strong className="font-semibold text-slate-900">Forgot passcode?</strong> above.
                </p>
              ) : (
                <p>
                  Set <code className="font-mono text-slate-900">ADMIN_PASSCODE</code> in{' '}
                  <strong className="font-semibold text-slate-900">Settings → Secrets</strong> or
                  complete first-run setup to secure Admin Console access.
                </p>
              )}
            </div>
          )}
        </form>
      </section>
    );
  }

  const handlePasscodeChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setPasscodeError(null);
    setPasscodeSuccess(null);
    setResetPasscodeError(null);
    setResetPasscodeSuccess(null);

    const validationErrors = validatePasscodeChangeInput({
      currentPasscode,
      newPasscode,
      confirmPasscode,
    });
    if (Object.keys(validationErrors).length > 0) {
      setPasscodeFieldErrors(validationErrors);
      return;
    }

    setPasscodeFieldErrors({});
    setPasscodeSaving(true);
    try {
      await changeAdminPasscode(token, {
        currentPasscode,
        newPasscode: newPasscode.trim(),
        confirmPasscode: confirmPasscode.trim(),
      });
      setCurrentPasscode('');
      setNewPasscode('');
      setConfirmPasscode('');
      setAdminStatus((prev) =>
        prev ? { ...prev, hasCustomPasscode: true, activeSource: 'database' } : prev,
      );
      setPasscodeSuccess(
        'Administrator passcode updated securely. Use the new passcode on your next Admin Console sign-in.',
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setPasscodeError(err.message);
        if (err.fieldErrors) setPasscodeFieldErrors(err.fieldErrors);
      } else {
        setPasscodeError('Unable to update administrator passcode.');
      }
    } finally {
      setPasscodeSaving(false);
    }
  };

  const handlePasscodeResetToEnv = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setResetPasscodeError(null);
    setResetPasscodeSuccess(null);
    setPasscodeError(null);
    setPasscodeSuccess(null);

    const validationErrors = validatePasscodeResetInput({
      currentPasscode: resetCurrentPasscode,
    });
    if (validationErrors.currentPasscode) {
      setResetPasscodeFieldError(validationErrors.currentPasscode);
      return;
    }

    setResetPasscodeFieldError(null);
    setResetPasscodeSaving(true);
    try {
      await resetAdminPasscodeToEnv(token, resetCurrentPasscode);
      setResetCurrentPasscode('');
      setAdminStatus((prev) =>
        prev ? { ...prev, hasCustomPasscode: false, activeSource: 'environment' } : prev,
      );
      setResetPasscodeSuccess(
        'Custom backend passcode cleared. The Admin Console now uses the ADMIN_PASSCODE environment variable.',
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setResetPasscodeError(err.message);
        if (err.fieldErrors?.currentPasscode) {
          setResetPasscodeFieldError(err.fieldErrors.currentPasscode);
        }
      } else {
        setResetPasscodeError('Unable to reset administrator passcode.');
      }
    } finally {
      setResetPasscodeSaving(false);
    }
  };

  const handleSaveRecoveryEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setRecoveryEmailError(null);
    setRecoveryEmailSuccess(null);

    const validationErrors = validateRecoveryEmailInput({ recoveryEmail: recoveryEmailInput });
    if (validationErrors.recoveryEmail) {
      setRecoveryEmailError(validationErrors.recoveryEmail);
      return;
    }

    setRecoveryEmailSaving(true);
    try {
      const res = await updateAdminRecoveryEmail(token, recoveryEmailInput.trim().toLowerCase());
      setRecoveryEmailInput(res.recoveryEmail);
      setRecoveryEmailSource(res.recoveryEmailSource);
      setRecoveryEmailSuccess(
        `Recovery email saved (${res.maskedRecoveryEmail}). You can now verify via email in Forgot Passcode.`,
      );
      refreshAdminStatus();
    } catch (err) {
      setRecoveryEmailError(
        err instanceof Error ? err.message : 'Unable to save recovery email address.',
      );
    } finally {
      setRecoveryEmailSaving(false);
    }
  };

  const handleCreateRecoveryToken = async () => {
    if (!token) return;
    setRecoveryTokenError(null);
    setGeneratedTokenOnce(null);
    setCopiedGeneratedToken(false);
    setRecoveryTokenCreating(true);
    try {
      const res = await createAdminRecoveryToken(token, recoveryTokenTtl);
      setGeneratedTokenOnce(res.token);
      await loadRecoveryConfig();
      refreshAdminStatus();
    } catch (err) {
      setRecoveryTokenError(
        err instanceof Error ? err.message : 'Unable to generate temporary security token.',
      );
    } finally {
      setRecoveryTokenCreating(false);
    }
  };

  const handleRevokeRecoveryToken = async (tokenId: number) => {
    if (!token) return;
    setRecoveryTokenError(null);
    try {
      await revokeAdminRecoveryToken(token, tokenId);
      await loadRecoveryConfig();
      refreshAdminStatus();
    } catch (err) {
      setRecoveryTokenError(
        err instanceof Error ? err.message : 'Unable to revoke recovery token.',
      );
    }
  };

  const handleCopyGeneratedToken = async () => {
    if (!generatedTokenOnce) return;
    try {
      await navigator.clipboard.writeText(generatedTokenOnce);
      setCopiedGeneratedToken(true);
    } catch {
      setCopiedGeneratedToken(false);
    }
  };

  const handleItemUpdate = async (
    itemId: number,
    updates: {
      status?: ItemStatus;
      verificationStatus?: VerificationStatus;
      recoveryStatus?: 'open' | 'matched' | 'recovered';
    },
  ) => {
    if (!token) return;
    try {
      await updateItemStatus(token, itemId, updates);
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update item.');
    }
  };

  const handleDeleteItem = async (itemId: number) => {
    if (!token) return;
    try {
      await deleteItem(token, itemId);
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete item.');
    }
  };

  const handleReviewClaim = async (claimId: number, status: 'approved' | 'rejected') => {
    if (!token) return;
    try {
      await reviewClaim(token, claimId, status, reviewNotes[claimId]);
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update claim.');
    }
  };

  const handleVerifyMatch = async (
    matchId: number,
    action: 'verify' | 'dismiss',
    markRecovered = true,
  ) => {
    if (!token) return;
    try {
      await verifyMatch(token, matchId, action, markRecovered);
      await loadOverview();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update match status.');
    }
  };

  const visibleClaims = claims.filter((c) =>
    claimFilter === 'pending' ? c.status === 'pending' : true,
  );

  const filteredItems = items.filter((item) => {
    const q = listingSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.reporterName.toLowerCase().includes(q)
    );
  });

  const suggestedMatchesCount = matches.filter((m) => m.status === 'suggested').length;
  const maxCategoryTotal = stats
    ? Math.max(1, ...stats.byCategory.map((c) => c.total))
    : 1;
  const maxStatusCount = stats
    ? Math.max(1, ...stats.byStatus.map((s) => s.count))
    : 1;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Campus Operations &amp; Security
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Recovery Administration Console
          </h1>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {loading && !stats && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Loading campus statistics...
        </div>
      )}

      {stats && (
        <>
          {/* 4-Column KPI Strip */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Total Campus Reports</p>
              <p className="mt-2 font-mono text-3xl font-medium text-slate-900 tabular-nums">
                {stats.totalItems}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {stats.lostCount} Lost · {stats.foundCount} Found
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Active Open Cases</p>
              <p className="mt-2 font-mono text-3xl font-medium text-slate-900 tabular-nums">
                {stats.activeCount}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {suggestedMatchesCount} pending smart matches
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Pending Claim Reviews</p>
              <p className="mt-2 font-mono text-3xl font-medium text-amber-700 tabular-nums">
                {stats.pendingClaims}
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {stats.totalClaims} total claims submitted
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Recovery Rate</p>
              <p className="mt-2 font-mono text-3xl font-medium text-emerald-700 tabular-nums">
                {stats.recoveryRatePercent}%
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {stats.claimedOrReturnedCount} claimed or recovered
              </p>
            </div>
          </section>

          {/* Admin Console Tabs */}
          <div className="overflow-x-auto pb-1">
            <div
              role="tablist"
              aria-label="Admin console sections"
              className="inline-flex rounded-lg bg-slate-200/70 p-1 min-w-max"
            >
              {(
                [
                  { id: 'overview', label: 'Analytics Overview' },
                  { id: 'matches', label: `Smart Matches (${matches.length})` },
                  { id: 'claims', label: `Claims Queue (${stats.pendingClaims} pending)` },
                  { id: 'reports', label: `All Reports (${items.length})` },
                  { id: 'security', label: 'Passcode & Security' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={adminTab === t.id}
                  onClick={() => setAdminTab(t.id)}
                  className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    adminTab === t.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {adminTab === 'overview' && (
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      Reports by Item Category
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Lost vs Found distribution across campus categories
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-medium text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-xs bg-red-500" aria-hidden="true" />
                      Lost
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-xs bg-emerald-600" aria-hidden="true" />
                      Found
                    </span>
                  </div>
                </div>
                <div className="mt-5 space-y-3.5">
                  {stats.byCategory.map((cat) => {
                    const lostWidth = Math.round((cat.lost / maxCategoryTotal) * 100);
                    const foundWidth = Math.round((cat.found / maxCategoryTotal) * 100);
                    return (
                      <div key={cat.category} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800">{cat.category}</span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {cat.lost}L / {cat.found}F
                          </span>
                        </div>
                        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            style={{ width: `${lostWidth}%` }}
                            className="bg-red-500"
                            title={`Lost: ${cat.lost}`}
                          />
                          <div
                            style={{ width: `${foundWidth}%` }}
                            className="bg-emerald-600"
                            title={`Found: ${cat.found}`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Recovery &amp; Claim Breakdown
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Distribution of report statuses and claim review outcomes
                </p>
                <div className="mt-5 space-y-3.5">
                  {stats.byStatus.map((row) => {
                    const pct = Math.round((row.count / maxStatusCount) * 100);
                    return (
                      <div key={row.status} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800">{row.status}</span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {row.count}
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full bg-blue-700"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-6 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4 text-center">
                  <div>
                    <p className="font-mono text-lg font-medium text-amber-700 tabular-nums">
                      {stats.pendingClaims}
                    </p>
                    <p className="text-xs text-slate-500">Pending Claims</p>
                  </div>
                  <div>
                    <p className="font-mono text-lg font-medium text-emerald-700 tabular-nums">
                      {stats.approvedClaims}
                    </p>
                    <p className="text-xs text-slate-500">Approved</p>
                  </div>
                  <div>
                    <p className="font-mono text-lg font-medium text-slate-600 tabular-nums">
                      {stats.rejectedClaims}
                    </p>
                    <p className="text-xs text-slate-500">Rejected</p>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Smart Match Verification Queue */}
          {adminTab === 'matches' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="border-b border-slate-100 pb-4">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Smart Match Verification Queue
                </h2>
                <p className="text-xs text-slate-500">
                  Verify automatic Lost &amp; Found pairs and mark matched belongings as Recovered.
                </p>
              </div>

              {matches.length === 0 ? (
                <p className="pt-5 text-sm text-slate-500">
                  No smart matches have been generated yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {matches.map((m) => (
                    <div key={m.id} className="py-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            Lost: {m.lostItemTitle} ↔ Found: {m.foundItemTitle}
                          </p>
                          <p className="mt-1 text-xs text-slate-700">
                            {m.matchReason} · Score: {m.matchScore}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-semibold capitalize ${
                            m.status === 'verified'
                              ? 'text-emerald-700'
                              : m.status === 'dismissed'
                                ? 'text-slate-500'
                                : 'text-blue-700'
                          }`}
                        >
                          Status: {m.status}
                        </span>
                      </div>

                      {m.status === 'suggested' && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleVerifyMatch(m.id, 'verify', true)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Verify Match &amp; Mark Recovered
                          </button>
                          <button
                            type="button"
                            onClick={() => handleVerifyMatch(m.id, 'dismiss', false)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Dismiss Match
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Claims Review Queue */}
          {adminTab === 'claims' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    Claim Verification Queue
                  </h2>
                  <p className="text-xs text-slate-500">
                    Approve verified claims or reject unverified submissions.
                  </p>
                </div>
                <div className="inline-flex rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setClaimFilter('pending')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                      claimFilter === 'pending'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    Pending ({stats.pendingClaims})
                  </button>
                  <button
                    type="button"
                    onClick={() => setClaimFilter('all')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                      claimFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    All Claims ({stats.totalClaims})
                  </button>
                </div>
              </div>

              {visibleClaims.length === 0 ? (
                <p className="pt-5 text-sm text-slate-500">
                  No {claimFilter === 'pending' ? 'pending ' : ''}claims found.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {visibleClaims.map((claim) => (
                    <div key={claim.id} className="py-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {claim.itemTitle}
                          </p>
                          <p className="text-xs text-slate-500">
                            Claimant: {claim.claimantName} ({claim.claimantStudentId}) ·{' '}
                            {claim.claimantEmail}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-semibold ${
                            claim.status === 'approved'
                              ? 'text-emerald-700'
                              : claim.status === 'rejected'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }`}
                        >
                          Status: {claim.status.charAt(0).toUpperCase() + claim.status.slice(1)}
                        </span>
                      </div>

                      <p className="rounded-lg border border-slate-200/70 bg-slate-50 p-3 text-sm text-slate-700">
                        {claim.proofDetails}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-slate-600">
                          Contact: {claim.contactNote}
                        </span>

                        {claim.status === 'pending' && (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={reviewNotes[claim.id] ?? ''}
                              onChange={(e) =>
                                setReviewNotes((prev) => ({
                                  ...prev,
                                  [claim.id]: e.target.value,
                                }))
                              }
                              placeholder="Review note..."
                              aria-label={`Admin note for claim ${claim.id}`}
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-blue-700 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleReviewClaim(claim.id, 'approved')}
                              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                            >
                              Approve Claim
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewClaim(claim.id, 'rejected')}
                              className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                            >
                              Reject Claim
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* All Listings Verification & Moderation Table */}
          {adminTab === 'reports' && (
            <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-slate-900">
                    All Campus Listings &amp; Verification
                  </h2>
                  <p className="text-xs text-slate-500">
                    Verify found reports, update status, mark items recovered, or remove duplicate/fake entries.
                  </p>
                </div>
                <input
                  type="search"
                  value={listingSearch}
                  onChange={(e) => setListingSearch(e.target.value)}
                  aria-label="Filter admin listings table"
                  placeholder="Filter by title, category, or reporter..."
                  className="w-64 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-6 py-3">Item</th>
                      <th className="px-4 py-3">Type &amp; Reporter</th>
                      <th className="px-4 py-3">Reported Date</th>
                      <th className="px-4 py-3">Verification</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-6 py-3 text-right">Moderation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredItems.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="px-6 py-3">
                          <button
                            type="button"
                            onClick={() => onSelectItem(item)}
                            className="font-semibold text-slate-900 hover:text-blue-700 text-left"
                          >
                            {item.title}
                          </button>
                          <p className="text-xs text-slate-500">{item.category}</p>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span
                            className={
                              item.type === 'found'
                                ? 'font-semibold text-emerald-700'
                                : 'font-semibold text-red-700'
                            }
                          >
                            {item.type === 'found' ? 'Found' : 'Lost'}
                          </span>
                          <p className="text-slate-500">{item.reporterName}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          <p className="font-mono text-slate-700 tabular-nums">
                            {formatDisplayDate(item.eventDate)}
                          </p>
                          {item.eventTime && (
                            <p className="font-mono text-slate-500 tabular-nums">
                              {item.eventTime}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="font-medium capitalize text-slate-800">
                            {item.verificationStatus} · {item.recoveryStatus}
                          </p>
                          <div className="mt-1 flex items-center gap-1.5">
                            {item.verificationStatus !== 'verified' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleItemUpdate(item.id, { verificationStatus: 'verified' })
                                }
                                className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                Verify
                              </button>
                            )}
                            {item.verificationStatus !== 'rejected' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleItemUpdate(item.id, { verificationStatus: 'rejected' })
                                }
                                className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Moderate status for ${item.title}`}
                            value={item.status}
                            onChange={(e) =>
                              handleItemUpdate(item.id, {
                                status: e.target.value as ItemStatus,
                              })
                            }
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-700 focus:outline-none"
                          >
                            <option value="active">Active</option>
                            <option value="claimed">Claimed</option>
                            <option value="returned">Returned / Recovered</option>
                            <option value="archived">Archived</option>
                          </select>
                        </td>
                        <td className="px-6 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {item.status !== 'returned' && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleItemUpdate(item.id, {
                                    status: 'returned',
                                    recoveryStatus: 'recovered',
                                    verificationStatus: 'verified',
                                  })
                                }
                                className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100 whitespace-nowrap"
                              >
                                Mark Recovered
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item.id)}
                              aria-label={`Remove ${item.title}`}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Admin Passcode & Security Settings */}
          {adminTab === 'security' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 sm:p-7">
                <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
                  <KeyRound className="h-5 w-5 text-blue-700" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900">
                      Update Administrator Passcode
                    </h2>
                    <p className="text-xs text-slate-500">
                      Set or rotate a salted passcode hash stored securely in the backend database.
                    </p>
                  </div>
                </div>

                <form onSubmit={handlePasscodeChange} noValidate className="mt-5 space-y-4">
                  {passcodeSuccess && (
                    <div
                      role="status"
                      className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <span>{passcodeSuccess}</span>
                    </div>
                  )}

                  {passcodeError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
                    >
                      {passcodeError}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="admin-current-passcode"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Current Administrator Passcode
                    </label>
                    <input
                      id="admin-current-passcode"
                      type="password"
                      required
                      value={currentPasscode}
                      onChange={(e) => setCurrentPasscode(e.target.value)}
                      placeholder="Enter current passcode"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                    {passcodeFieldErrors.currentPasscode && (
                      <p className="mt-1 text-xs text-red-700">
                        {passcodeFieldErrors.currentPasscode}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="admin-new-passcode"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      New Administrator Passcode
                    </label>
                    <input
                      id="admin-new-passcode"
                      type="password"
                      required
                      value={newPasscode}
                      onChange={(e) => setNewPasscode(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                    {passcodeFieldErrors.newPasscode && (
                      <p className="mt-1 text-xs text-red-700">
                        {passcodeFieldErrors.newPasscode}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="admin-confirm-passcode"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Confirm New Passcode
                    </label>
                    <input
                      id="admin-confirm-passcode"
                      type="password"
                      required
                      value={confirmPasscode}
                      onChange={(e) => setConfirmPasscode(e.target.value)}
                      placeholder="Re-enter new passcode"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                    {passcodeFieldErrors.confirmPasscode && (
                      <p className="mt-1 text-xs text-red-700">
                        {passcodeFieldErrors.confirmPasscode}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-end pt-2">
                    <button
                      type="submit"
                      disabled={passcodeSaving}
                      className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
                    >
                      {passcodeSaving ? 'Updating...' : 'Update Admin Passcode'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 space-y-5">
                <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
                  <ServerCog className="h-5 w-5 text-slate-700" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900">
                      Environment Variable &amp; Passcode Reset
                    </h2>
                    <p className="text-xs text-slate-500">
                      Manage <code className="font-mono text-slate-700">ADMIN_PASSCODE</code> or
                      revert custom overrides.
                    </p>
                  </div>
                </div>

                <dl className="divide-y divide-slate-100 text-xs">
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-slate-500">Active Authentication Source</dt>
                    <dd className="font-semibold text-slate-900 text-right">
                      {adminStatus?.activeSource === 'database'
                        ? 'Custom Backend Passcode'
                        : adminStatus?.activeSource === 'environment'
                          ? 'Environment Variable (ADMIN_PASSCODE)'
                          : 'First-Run Setup'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-slate-500">Environment Secret Status</dt>
                    <dd
                      className={`font-semibold text-right ${
                        adminStatus?.configuredViaEnv ? 'text-emerald-700' : 'text-slate-600'
                      }`}
                    >
                      {adminStatus?.configuredViaEnv
                        ? 'Configured (ADMIN_PASSCODE)'
                        : 'Not Configured'}
                    </dd>
                  </div>
                </dl>

                <div className="space-y-2 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-600">
                  <p className="font-semibold text-slate-900">
                    Environment Variable Management UI
                  </p>
                  <p>
                    To rotate or emergency-reset the passcode without signing in first, update{' '}
                    <code className="font-mono text-slate-900">ADMIN_PASSCODE</code> in{' '}
                    <strong className="font-semibold text-slate-900">Settings → Secrets</strong>{' '}
                    and restart the server. Any change to{' '}
                    <code className="font-mono text-slate-900">ADMIN_PASSCODE</code> automatically
                    supersedes older custom passcodes.
                  </p>
                </div>

                {resetPasscodeSuccess && (
                  <div
                    role="status"
                    className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                    <span>{resetPasscodeSuccess}</span>
                  </div>
                )}

                {adminStatus?.configuredViaEnv && adminStatus?.hasCustomPasscode ? (
                  <form
                    onSubmit={handlePasscodeResetToEnv}
                    noValidate
                    className="space-y-3 border-t border-slate-100 pt-4"
                  >
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                      <RotateCcw className="h-4 w-4 text-slate-700" aria-hidden="true" />
                      <span>Reset to Environment Passcode</span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600">
                      Clear the custom backend passcode override and restore authentication via{' '}
                      <code className="font-mono text-slate-900">ADMIN_PASSCODE</code>.
                    </p>

                    {resetPasscodeError && (
                      <div
                        role="alert"
                        className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
                      >
                        {resetPasscodeError}
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="admin-reset-current-passcode"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Confirm Current Passcode
                      </label>
                      <input
                        id="admin-reset-current-passcode"
                        type="password"
                        required
                        value={resetCurrentPasscode}
                        onChange={(e) => setResetCurrentPasscode(e.target.value)}
                        placeholder="Enter current passcode to reset"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                      />
                      {resetPasscodeFieldError && (
                        <p className="mt-1 text-xs text-red-700">{resetPasscodeFieldError}</p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={resetPasscodeSaving}
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60 transition-colors"
                    >
                      {resetPasscodeSaving ? 'Resetting...' : 'Reset to ADMIN_PASSCODE'}
                    </button>
                  </form>
                ) : adminStatus?.configuredViaEnv ? (
                  <p className="border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-600">
                    The Admin Console is currently synchronized directly with{' '}
                    <code className="font-mono text-slate-900">ADMIN_PASSCODE</code>.
                  </p>
                ) : (
                  <p className="border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-600">
                    Add <code className="font-mono text-slate-900">ADMIN_PASSCODE</code> in{' '}
                    <strong className="font-semibold text-slate-900">Settings → Secrets</strong> to
                    enable environment-managed resets.
                  </p>
                )}
              </section>
            </div>
          )}

          {adminTab === 'security' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2.5">
                  <MailCheck className="h-5 w-5 text-blue-700" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-lg font-semibold text-slate-900">
                      Recovery Email &amp; Temporary Security Tokens
                    </h2>
                    <p className="text-xs text-slate-500">
                      Configure self-service recovery options so an administrator can regain access
                      via Forgot Passcode if credentials are lost.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-medium text-slate-500">
                  Email Delivery:{' '}
                  <strong className="text-slate-800">
                    {emailDeliveryConfigured ? 'Outbound Email Active' : 'Server Security Log Mode'}
                  </strong>
                </span>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
                <form
                  onSubmit={handleSaveRecoveryEmail}
                  noValidate
                  className="lg:col-span-5 space-y-3.5"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Verified Recovery Email
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Used to verify administrator identity when requesting or redeeming a temporary
                      reset code.
                    </p>
                  </div>

                  {recoveryEmailSuccess && (
                    <div
                      role="status"
                      className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <span>{recoveryEmailSuccess}</span>
                    </div>
                  )}

                  {recoveryEmailError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
                    >
                      {recoveryEmailError}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="admin-recovery-email"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Administrator Recovery Email
                    </label>
                    <input
                      id="admin-recovery-email"
                      type="email"
                      required
                      disabled={recoveryEmailSource === 'environment'}
                      value={recoveryEmailInput}
                      onChange={(e) => setRecoveryEmailInput(e.target.value)}
                      placeholder="security@saiuniversity.edu.in"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none disabled:bg-slate-50 disabled:text-slate-600"
                    />
                  </div>

                  {recoveryEmailSource === 'environment' ? (
                    <p className="text-xs leading-relaxed text-slate-600">
                      Managed via <code className="font-mono text-slate-900">ADMIN_RECOVERY_EMAIL</code>{' '}
                      in <strong>Settings → Secrets</strong>.
                    </p>
                  ) : (
                    <button
                      type="submit"
                      disabled={recoveryEmailSaving}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 disabled:opacity-60 transition-colors"
                    >
                      {recoveryEmailSaving ? 'Saving...' : 'Save Recovery Email'}
                    </button>
                  )}
                </form>

                <div className="lg:col-span-7 space-y-4 lg:border-l lg:border-slate-100 lg:pl-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Temporary Single-Use Security Tokens
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Issue a time-limited token stored as a salted hash. Shown once upon creation.
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Temporary token validity window"
                        value={recoveryTokenTtl}
                        onChange={(e) => setRecoveryTokenTtl(Number(e.target.value))}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-700 focus:outline-none"
                      >
                        <option value={60}>Valid 1 hour</option>
                        <option value={1440}>Valid 24 hours</option>
                        <option value={10080}>Valid 7 days</option>
                      </select>
                      <button
                        type="button"
                        onClick={handleCreateRecoveryToken}
                        disabled={recoveryTokenCreating}
                        className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
                      >
                        {recoveryTokenCreating ? 'Generating...' : 'Generate Security Token'}
                      </button>
                    </div>
                  </div>

                  {recoveryTokenError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
                    >
                      {recoveryTokenError}
                    </div>
                  )}

                  {generatedTokenOnce && (
                    <div
                      role="status"
                      className="space-y-2 rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs text-slate-900"
                    >
                      <p className="font-semibold text-blue-950">
                        Temporary Security Token Issued (Shown Once)
                      </p>
                      <p className="text-slate-700">
                        Copy and store this single-use token safely. It cannot be viewed again once
                        you leave this screen.
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2">
                        <code
                          data-testid="generated-recovery-token"
                          className="font-mono text-sm font-semibold text-slate-900 select-all"
                        >
                          {generatedTokenOnce}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopyGeneratedToken}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          {copiedGeneratedToken ? 'Copied' : 'Copy Token'}
                        </button>
                      </div>
                    </div>
                  )}

                  {recoveryTokens.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No temporary recovery tokens have been issued yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                          <tr>
                            <th className="px-3.5 py-2.5 font-semibold">Token</th>
                            <th className="px-3.5 py-2.5 font-semibold">Type</th>
                            <th className="px-3.5 py-2.5 font-semibold">Expires</th>
                            <th className="px-3.5 py-2.5 font-semibold">State</th>
                            <th className="px-3.5 py-2.5 text-right font-semibold">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {recoveryTokens.map((tok) => {
                            const isExpired = Date.parse(tok.expiresAt) <= Date.now();
                            const stateLabel = tok.usedAt
                              ? 'Used / Revoked'
                              : isExpired
                                ? 'Expired'
                                : 'Active';
                            return (
                              <tr key={tok.id}>
                                <td className="px-3.5 py-2.5 font-mono text-slate-800">
                                  {tok.tokenPrefix}
                                </td>
                                <td className="px-3.5 py-2.5 text-slate-600">
                                  {tok.purpose === 'email_code' ? 'Email Code' : 'Security Token'}
                                </td>
                                <td className="px-3.5 py-2.5 font-mono text-slate-600 tabular-nums">
                                  {formatDisplayDate(tok.expiresAt)}
                                </td>
                                <td
                                  className={`px-3.5 py-2.5 font-semibold ${
                                    stateLabel === 'Active'
                                      ? 'text-emerald-700'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {stateLabel}
                                </td>
                                <td className="px-3.5 py-2.5 text-right">
                                  {stateLabel === 'Active' ? (
                                    <button
                                      type="button"
                                      onClick={() => handleRevokeRecoveryToken(tok.id)}
                                      className="text-xs font-semibold text-red-700 hover:text-red-800"
                                    >
                                      Revoke
                                    </button>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
