import { useState, type FormEvent } from 'react';
import { Mail, Phone, ShieldCheck, X } from 'lucide-react';
import {
  ApiError,
  loginUser,
  registerStudent,
  requestStudentOtp,
  resetStudentPassword,
  type AuthResponse,
} from '../api/client';
import {
  validateRecoveryIdentifierInput,
  validateRegisterInput,
  validateStudentOtpResetInput,
} from '../shared/portalLogic';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (auth: AuthResponse) => void;
  onSwitchToAdmin: () => void;
}

export function AuthModal({
  open,
  onClose,
  onAuthenticated,
  onSwitchToAdmin,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [studentId, setStudentId] = useState('');
  const [department, setDepartment] = useState('School of Computing & Data Science');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otpDispatchedStatus, setOtpDispatchedStatus] = useState<string | null>(null);
  const [devOtpPreview, setDevOtpPreview] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [requestingOtp, setRequestingOtp] = useState(false);

  if (!open) return null;

  const resetAllFormState = () => {
    setError(null);
    setFieldErrors({});
    setOtpDispatchedStatus(null);
    setDevOtpPreview(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    if (mode === 'register') {
      const errors = validateRegisterInput({
        name,
        email,
        phone,
        studentId,
        department,
        password,
      });
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        return;
      }
    } else if (mode === 'forgot') {
      const errors = validateStudentOtpResetInput({
        identifier: identifier.trim(),
        otp: otpCode.trim(),
        newPassword,
        confirmPassword,
      });
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        return;
      }
    } else if (!email.trim() || !password) {
      setError('Enter your registered email and password to sign in.');
      return;
    }

    setSubmitting(true);
    try {
      const auth =
        mode === 'register'
          ? await registerStudent({
              name: name.trim(),
              email: email.trim().toLowerCase(),
              phone: phone.trim(),
              studentId: studentId.trim(),
              department: department.trim(),
              password,
            })
          : mode === 'forgot'
            ? await resetStudentPassword({
                identifier: identifier.trim(),
                otp: otpCode.trim(),
                newPassword: newPassword.trim(),
                confirmPassword: confirmPassword.trim(),
              })
            : await loginUser({ email: email.trim().toLowerCase(), password });

      onAuthenticated(auth);
      setPassword('');
      setOtpCode('');
      setNewPassword('');
      setConfirmPassword('');
      setOtpDispatchedStatus(null);
      setDevOtpPreview(null);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setError('Authentication failed. Please verify your credentials.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestStudentOtp = async () => {
    setError(null);
    setOtpDispatchedStatus(null);
    setDevOtpPreview(null);
    const targetIdentifier = identifier.trim() || email.trim();
    const idErr = validateRecoveryIdentifierInput({ identifier: targetIdentifier });
    if (idErr.identifier) {
      setFieldErrors(idErr);
      return;
    }
    setFieldErrors({});
    setRequestingOtp(true);
    try {
      const res = await requestStudentOtp(targetIdentifier);
      setOtpDispatchedStatus(res.message);
      if (res.devOtpPreview) {
        setDevOtpPreview(res.devOtpPreview);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP verification code.');
    } finally {
      setRequestingOtp(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl my-6">
        <div className="flex items-center justify-between">
          <h2 id="auth-modal-heading" className="font-display text-xl font-bold text-slate-900">
            {mode === 'login'
              ? 'Student Sign In'
              : mode === 'register'
                ? 'Create Student Account'
                : 'Reset Student Password'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Authentication mode"
          className="mt-4 grid grid-cols-3 rounded-lg bg-slate-100 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => {
              setMode('login');
              resetAllFormState();
            }}
            className={`rounded-md py-2 text-xs font-semibold transition-colors ${
              mode === 'login'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            onClick={() => {
              setMode('register');
              resetAllFormState();
            }}
            className={`rounded-md py-2 text-xs font-semibold transition-colors ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Register
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'forgot'}
            onClick={() => {
              setMode('forgot');
              resetAllFormState();
              if (email && !identifier) {
                setIdentifier(email);
              }
            }}
            className={`rounded-md py-2 text-xs font-semibold transition-colors ${
              mode === 'forgot'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Forgot Password
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
            >
              {error}
            </div>
          )}

          {mode === 'register' && (
            <>
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Ananya Sharma"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
                {fieldErrors.name && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.name}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="auth-student-id"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Student ID
                  </label>
                  <input
                    id="auth-student-id"
                    type="text"
                    required
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    placeholder="SU2026CS088"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                  {fieldErrors.studentId && (
                    <p className="mt-1 text-xs text-red-700">{fieldErrors.studentId}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="auth-department"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    School / Dept
                  </label>
                  <select
                    id="auth-department"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                  >
                    <option value="School of Computing & Data Science">
                      Computing &amp; Data Science
                    </option>
                    <option value="School of Arts & Sciences">Arts &amp; Sciences</option>
                    <option value="School of Law">School of Law</option>
                    <option value="School of Business">School of Business</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-phone"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Mobile Phone Number (for SMS Security OTPs)
                </label>
                <div className="relative">
                  <input
                    id="auth-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                  <Phone className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                </div>
                {fieldErrors.phone && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.phone}</p>
                )}
                <p className="mt-1 text-[11px] text-slate-500">
                  Password changes and recovery OTPs will be delivered to this mobile number and your email.
                </p>
              </div>

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Student Email Address
                </label>
                <div className="relative">
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@gmail.com"
                    className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                  <Mail className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                </div>
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.email}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
                {fieldErrors.password && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.password}</p>
                )}
              </div>
            </>
          )}

          {mode === 'login' && (
            <>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700">
                    Account Email (Personal / University)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      resetAllFormState();
                      if (email) setIdentifier(email);
                    }}
                    className="text-xs font-semibold text-blue-700 hover:text-blue-800"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@gmail.com"
                    className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                  <Mail className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                </div>
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.email}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
                {fieldErrors.password && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.password}</p>
                )}
              </div>
            </>
          )}

          {mode === 'forgot' && (
            <>
              <div>
                <label htmlFor="auth-identifier" className="block text-xs font-medium text-slate-700 mb-1">
                  Registered Email or Mobile Phone Number
                </label>
                <input
                  id="auth-identifier"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="student@gmail.com or +91 9876543210"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
                {fieldErrors.identifier && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.identifier}</p>
                )}
                <p className="mt-1 text-[11px] text-slate-500">
                  Enter either your registered email address or your registered mobile phone number.
                </p>
              </div>

              {otpDispatchedStatus && (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 space-y-1"
                >
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>OTP Verification Dispatched</span>
                  </div>
                  <p>{otpDispatchedStatus}</p>
                </div>
              )}

              {devOtpPreview && (
                <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
                  <div>
                    <span className="font-medium text-slate-600">Simulated Gateway OTP: </span>
                    <strong className="font-mono text-sm tracking-widest text-blue-800">
                      {devOtpPreview}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOtpCode(devOtpPreview)}
                    className="rounded bg-blue-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-blue-800"
                  >
                    Auto-fill
                  </button>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="auth-otp" className="block text-xs font-medium text-slate-700">
                    6-Digit Security OTP
                  </label>
                  <button
                    type="button"
                    onClick={handleRequestStudentOtp}
                    disabled={requestingOtp}
                    className="text-xs font-semibold text-blue-700 hover:text-blue-800 disabled:opacity-60"
                  >
                    {requestingOtp
                      ? 'Dispatching...'
                      : otpDispatchedStatus
                        ? 'Resend OTP'
                        : 'Send OTP Code'}
                  </button>
                </div>
                <input
                  id="auth-otp"
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="e.g., 482910"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm tracking-widest text-slate-900 focus:border-blue-700 focus:outline-none"
                />
                {fieldErrors.otp && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.otp}</p>
                )}
                <p className="mt-1 text-[11px] text-slate-500">
                  Dispatched simultaneously to your registered student email and phone number.
                </p>
              </div>

              <div>
                <label
                  htmlFor="auth-new-password"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  New Password
                </label>
                <input
                  id="auth-new-password"
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
                {fieldErrors.newPassword && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.newPassword}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="auth-confirm-password"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Confirm New Password
                </label>
                <input
                  id="auth-confirm-password"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
                {fieldErrors.confirmPassword && (
                  <p className="mt-1 text-xs text-red-700">{fieldErrors.confirmPassword}</p>
                )}
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-blue-700 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                  ? 'Create Account'
                  : 'Verify OTP & Reset Password'}
          </button>
        </form>

        <div className="mt-5 border-t border-slate-100 pt-4 text-center">
          <button
            type="button"
            onClick={() => {
              onClose();
              onSwitchToAdmin();
            }}
            className="text-xs font-medium text-slate-600 hover:text-blue-700"
          >
            Campus Recovery Administrator? Open Admin Console
          </button>
        </div>
      </div>
    </div>
  );
}
