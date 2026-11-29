import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Bell, Check, KeyRound, Lock, Mail, Phone, ShieldCheck, Trash2 } from 'lucide-react';
import {
  ApiError,
  deleteItem,
  fetchMyDashboard,
  fetchNotifications,
  markNotificationRead,
  requestStudentChangePasswordOtp,
  reviewClaim,
  updateItemStatus,
  verifyStudentChangePassword,
  type AuthUser,
} from '../api/client';
import {
  formatDisplayDate,
  maskEmailAddress,
  maskPhoneNumber,
  validateStudentChangePasswordInput,
  type ItemStatus,
  type PortalClaim,
  type PortalItem,
  type PortalMatch,
  type PortalNotification,
} from '../shared/portalLogic';

interface UserDashboardProps {
  token: string | null;
  user: AuthUser | null;
  onOpenAuth: () => void;
  onSelectItem: (item: PortalItem) => void;
  onGoToReport: () => void;
  onCatalogMutated: () => void;
  onNotificationsChange: (unreadCount: number) => void;
}

type DashboardTab =
  | 'lost'
  | 'found'
  | 'matches'
  | 'recovered'
  | 'claims'
  | 'notifications'
  | 'security';

export function UserDashboard({
  token,
  user,
  onOpenAuth,
  onSelectItem,
  onGoToReport,
  onCatalogMutated,
  onNotificationsChange,
}: UserDashboardProps) {
  const [tab, setTab] = useState<DashboardTab>('lost');
  const [myItems, setMyItems] = useState<PortalItem[]>([]);
  const [possibleMatches, setPossibleMatches] = useState<PortalMatch[]>([]);
  const [submittedClaims, setSubmittedClaims] = useState<PortalClaim[]>([]);
  const [incomingClaims, setIncomingClaims] = useState<PortalClaim[]>([]);
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});

  // Change Password with Dual OTP state
  const [currentPassword, setCurrentPassword] = useState('');
  const [changeOtp, setChangeOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changeOtpStatus, setChangeOtpStatus] = useState<string | null>(null);
  const [changeDevOtpPreview, setChangeDevOtpPreview] = useState<string | null>(null);
  const [requestingChangeOtp, setRequestingChangeOtp] = useState(false);
  const [submittingChangePassword, setSubmittingChangePassword] = useState(false);
  const [changePasswordSuccess, setChangePasswordSuccess] = useState<string | null>(null);
  const [changePasswordError, setChangePasswordError] = useState<string | null>(null);
  const [changeFieldErrors, setChangeFieldErrors] = useState<Record<string, string>>({});

  const handleRequestChangeOtp = async () => {
    if (!token) return;
    setChangePasswordError(null);
    setChangePasswordSuccess(null);
    setChangeFieldErrors({});
    setRequestingChangeOtp(true);
    try {
      const res = await requestStudentChangePasswordOtp(token);
      setChangeOtpStatus(res.message);
      if (res.devOtpPreview) {
        setChangeDevOtpPreview(res.devOtpPreview);
      }
    } catch (err) {
      setChangePasswordError(err instanceof Error ? err.message : 'Unable to dispatch verification OTP.');
    } finally {
      setRequestingChangeOtp(false);
    }
  };

  const handleSubmitChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setChangePasswordError(null);
    setChangePasswordSuccess(null);
    setChangeFieldErrors({});

    const errors = validateStudentChangePasswordInput({
      currentPassword,
      otp: changeOtp,
      newPassword,
      confirmPassword: confirmNewPassword,
    });
    if (Object.keys(errors).length > 0) {
      setChangeFieldErrors(errors);
      return;
    }

    setSubmittingChangePassword(true);
    try {
      const res = await verifyStudentChangePassword(token, {
        currentPassword,
        otp: changeOtp.trim(),
        newPassword: newPassword.trim(),
        confirmPassword: confirmNewPassword.trim(),
      });
      setChangePasswordSuccess(res.message);
      setCurrentPassword('');
      setChangeOtp('');
      setNewPassword('');
      setConfirmNewPassword('');
      setChangeOtpStatus(null);
      setChangeDevOtpPreview(null);
      await loadData();
    } catch (err) {
      if (err instanceof ApiError) {
        setChangePasswordError(err.message);
        if (err.fieldErrors) setChangeFieldErrors(err.fieldErrors);
      } else {
        setChangePasswordError(err instanceof Error ? err.message : 'Failed to update password.');
      }
    } finally {
      setSubmittingChangePassword(false);
    }
  };

  const loadData = useCallback(async () => {
    if (!token || !user) return;
    setLoading(true);
    setError(null);
    try {
      const [dashRes, notifRes] = await Promise.all([
        fetchMyDashboard(token),
        fetchNotifications(token),
      ]);
      setMyItems(dashRes.myItems);
      setPossibleMatches(dashRes.possibleMatches ?? []);
      setSubmittedClaims(dashRes.submittedClaims);
      setIncomingClaims(dashRes.incomingClaims);
      setNotifications(notifRes.notifications);
      onNotificationsChange(notifRes.notifications.filter((n) => !n.isRead).length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [token, user, onNotificationsChange]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const myLostItems = useMemo(() => myItems.filter((i) => i.type === 'lost'), [myItems]);
  const myFoundItems = useMemo(() => myItems.filter((i) => i.type === 'found'), [myItems]);
  const recoveredItems = useMemo(
    () => myItems.filter((i) => i.status === 'returned' || i.recoveryStatus === 'recovered'),
    [myItems],
  );

  if (!user || !token) {
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Student Recovery Dashboard
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Sign in to view your lost and found items, possible smart matches, recovered items, and
          claim status.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-6 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors"
        >
          Sign In or Register
        </button>
      </section>
    );
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleStatusChange = async (itemId: number, status: ItemStatus) => {
    try {
      await updateItemStatus(token, itemId, { status });
      await loadData();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update listing status.');
    }
  };

  const handleDelete = async (itemId: number) => {
    try {
      await deleteItem(token, itemId);
      await loadData();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete listing.');
    }
  };

  const handleReviewClaim = async (claimId: number, status: 'approved' | 'rejected') => {
    try {
      await reviewClaim(token, claimId, status, reviewNotes[claimId]);
      await loadData();
      onCatalogMutated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to review claim.');
    }
  };

  const handleMarkRead = async (notifId: number) => {
    try {
      await markNotificationRead(token, notifId);
      setNotifications((prev) => {
        const next = prev.map((n) => (n.id === notifId ? { ...n, isRead: true } : n));
        onNotificationsChange(next.filter((n) => !n.isRead).length);
        return next;
      });
    } catch {
      // ignore
    }
  };

  const renderItemTable = (list: PortalItem[], emptyTitle: string, emptyHint: string) => {
    if (list.length === 0) {
      return (
        <div className="p-10 text-center">
          <p className="font-display text-base font-semibold text-slate-900">{emptyTitle}</p>
          <p className="mt-1.5 text-sm text-slate-600">{emptyHint}</p>
          <button
            type="button"
            onClick={onGoToReport}
            className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            Submit New Report
          </button>
        </div>
      );
    }

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-5 py-3.5">Item</th>
              <th className="px-4 py-3.5">Category &amp; Color</th>
              <th className="px-4 py-3.5">Date &amp; Time</th>
              <th className="px-4 py-3.5">Complaint Status</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50/70">
                <td className="px-5 py-3.5">
                  <button
                    type="button"
                    onClick={() => onSelectItem(item)}
                    className="font-semibold text-slate-900 hover:text-blue-700 text-left"
                  >
                    {item.title}
                  </button>
                  <p className="line-clamp-1 text-xs text-slate-500 max-w-xs">
                    {item.description}
                  </p>
                </td>
                <td className="px-4 py-3.5 text-xs text-slate-700">
                  <p className="font-medium text-slate-800">{item.category}</p>
                  {item.color && <p className="text-slate-500">{item.color}</p>}
                </td>
                <td className="px-4 py-3.5 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                  {formatDisplayDate(item.eventDate)}
                  {item.eventTime ? ` · ${item.eventTime}` : ''}
                </td>
                <td className="px-4 py-3.5">
                  <div className="space-y-1">
                    <select
                      aria-label={`Status for ${item.title}`}
                      value={item.status}
                      onChange={(e) =>
                        handleStatusChange(item.id, e.target.value as ItemStatus)
                      }
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-700 focus:outline-none"
                    >
                      <option value="active">Active</option>
                      <option value="claimed">Claimed</option>
                      <option value="returned">Recovered / Returned</option>
                      <option value="archived">Archived</option>
                    </select>
                    <p className="text-[11px] text-slate-500 capitalize">
                      Verification: {item.verificationStatus} · {item.recoveryStatus}
                    </p>
                  </div>
                </td>
                <td className="px-5 py-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    aria-label={`Delete listing ${item.title}`}
                    className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const tabs: Array<{ id: DashboardTab; label: string }> = [
    { id: 'lost', label: `My Lost Items (${myLostItems.length})` },
    { id: 'found', label: `My Found Items (${myFoundItems.length})` },
    { id: 'matches', label: `Possible Matches (${possibleMatches.length})` },
    { id: 'recovered', label: `Recovered Items (${recoveredItems.length})` },
    {
      id: 'claims',
      label: `Complaint Status (${submittedClaims.length + incomingClaims.length})`,
    },
    { id: 'notifications', label: `Notifications (${unreadCount} unread)` },
    { id: 'security', label: 'Security & Password' },
  ];

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {user.studentId} · {user.department}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
            {user.name}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-slate-400" />
              {user.email}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-slate-400" />
              {user.phone || 'Phone not registered'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onGoToReport}
            className="rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            Report New Item
          </button>
        </div>
      </section>

      <div className="overflow-x-auto pb-1">
        <div
          role="tablist"
          aria-label="User dashboard sections"
          className="inline-flex rounded-lg bg-slate-200/70 p-1 min-w-max"
        >
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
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

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Loading your campus recovery records...
        </div>
      )}

      {!loading && tab === 'lost' && (
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          {renderItemTable(
            myLostItems,
            'No lost item complaints submitted yet',
            'Report a lost item with identifying details so campus finders can match and return it.',
          )}
        </section>
      )}

      {!loading && tab === 'found' && (
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          {renderItemTable(
            myFoundItems,
            'No found item reports submitted yet',
            'Found something on campus? Report it with a photograph and description.',
          )}
        </section>
      )}

      {!loading && tab === 'matches' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Possible Smart Matches ({possibleMatches.length})
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Automatic matches paired by item name, category, color, and description.
          </p>

          {possibleMatches.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No automatic matches detected for your reports yet.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {possibleMatches.map((m) => (
                <div key={m.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {m.lostItemTitle} ↔ {m.foundItemTitle}
                      </p>
                      <p className="mt-1 text-xs text-slate-700">
                        {m.matchReason} · Match Score: {m.matchScore}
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
                      Match: {m.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {!loading && tab === 'recovered' && (
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          {renderItemTable(
            recoveredItems,
            'No recovered items recorded yet',
            'Once an item handover or smart match is verified, it will appear here as recovered.',
          )}
        </section>
      )}

      {!loading && tab === 'claims' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Complaint Verification &amp; Recovery Tracker
            </h2>
            {myItems.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No active complaints submitted yet.</p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {myItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => onSelectItem(item)}
                        className="font-semibold text-slate-900 hover:text-blue-700"
                      >
                        {item.title}
                      </button>
                      <span className="text-slate-500">
                        {' '}
                        · {item.type === 'lost' ? 'Lost' : 'Found'} ·{' '}
                        {formatDisplayDate(item.eventDate)}
                      </span>
                    </div>
                    <span className="font-medium text-slate-700 capitalize">
                      Admin Verification: {item.verificationStatus} · Recovery: {item.recoveryStatus}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Incoming Claims on Your Items
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Verify ownership descriptions before approving a handover.
            </p>

            {incomingClaims.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No incoming claims on your listings yet.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {incomingClaims.map((claim) => (
                  <div key={claim.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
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

                    <p className="text-sm text-slate-700 bg-slate-50 rounded-lg p-3 border border-slate-200/70">
                      {claim.proofDetails}
                    </p>
                    <p className="text-xs text-slate-600">
                      Contact Note: {claim.contactNote}
                    </p>

                    {claim.status === 'pending' && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={reviewNotes[claim.id] ?? ''}
                          onChange={(e) =>
                            setReviewNotes((prev) => ({
                              ...prev,
                              [claim.id]: e.target.value,
                            }))
                          }
                          placeholder="Optional verification note..."
                          aria-label={`Reviewer note for claim ${claim.id}`}
                          className="flex-1 min-w-[200px] rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-blue-700 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleReviewClaim(claim.id, 'approved')}
                          className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewClaim(claim.id, 'rejected')}
                          className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              My Submitted Claims
            </h2>
            {submittedClaims.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                You have not submitted any ownership claims yet.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {submittedClaims.map((claim) => (
                  <div key={claim.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">
                        {claim.itemTitle}
                      </p>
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
                    <p className="text-xs text-slate-600">
                      Submitted Proof: {claim.proofDetails}
                    </p>
                    {claim.reviewerNote && (
                      <p className="text-xs font-medium text-slate-800">
                        Reviewer Note: {claim.reviewerNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {!loading && tab === 'notifications' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-center gap-2 mb-4">
            <Bell className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Match &amp; Claim Notifications
            </h2>
          </div>

          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500">No notifications yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <li
                  key={n.id}
                  className={`flex flex-wrap items-start justify-between gap-3 py-3.5 ${
                    n.isRead ? 'opacity-70' : ''
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                    <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => handleMarkRead(n.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Mark Read
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {!loading && tab === 'security' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 mb-2">
              <ShieldCheck className="h-5 w-5 text-blue-700" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Security &amp; OTP Channels
              </h2>
            </div>
            <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
              Sai University Lost &amp; Found requires dual-channel verification for student account security.
              Whenever you request password recovery or update your account passcode, a synchronized 6-digit OTP is
              dispatched to both your registered university email and verified mobile phone number.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <Mail className="h-4 w-4 text-blue-700" />
                  <span>Registered Email Channel</span>
                </div>
                <p className="mt-2 font-mono text-sm font-semibold text-slate-900">
                  {maskEmailAddress(user.email)}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Full address: {user.email}
                </p>
                <span className="mt-2 inline-block rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                  Active for OTP
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <Phone className="h-4 w-4 text-emerald-700" />
                  <span>Registered Mobile Channel</span>
                </div>
                <p className="mt-2 font-mono text-sm font-semibold text-slate-900">
                  {user.phone ? maskPhoneNumber(user.phone) : 'No phone registered'}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {user.phone ? `Registered: ${user.phone}` : 'Register a phone to receive SMS OTPs'}
                </p>
                <span className="mt-2 inline-block rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                  Active for SMS OTP
                </span>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2 mb-2">
              <KeyRound className="h-5 w-5 text-blue-700" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Change Password with Dual-Channel OTP
              </h2>
            </div>
            <p className="text-xs text-slate-600 mb-5">
              To change your password, request a security OTP. A 6-digit code will be generated and dispatched
              to both your registered email ({maskEmailAddress(user.email)}) and phone ({maskPhoneNumber(user.phone)}).
            </p>

            {changePasswordSuccess && (
              <div
                role="status"
                className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-medium text-emerald-900 flex items-center gap-2"
              >
                <Check className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>{changePasswordSuccess}</span>
              </div>
            )}

            {changePasswordError && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800"
              >
                {changePasswordError}
              </div>
            )}

            {changeOtpStatus && (
              <div
                role="status"
                className="mb-5 rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs text-blue-900 space-y-1"
              >
                <div className="flex items-center gap-1.5 font-semibold text-blue-800">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>Security OTP Code Dispatched</span>
                </div>
                <p>{changeOtpStatus}</p>
              </div>
            )}

            {changeDevOtpPreview && (
              <div className="mb-5 flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900">
                <div>
                  <span className="font-medium text-slate-600">Simulated Gateway OTP: </span>
                  <strong className="font-mono text-sm tracking-widest text-blue-800">
                    {changeDevOtpPreview}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={() => setChangeOtp(changeDevOtpPreview)}
                  className="rounded bg-blue-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Auto-fill OTP
                </button>
              </div>
            )}

            <form onSubmit={handleSubmitChangePassword} noValidate className="max-w-xl space-y-4">
              <div>
                <label
                  htmlFor="change-current-password"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Current Password
                </label>
                <input
                  id="change-current-password"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter your current password"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
                {changeFieldErrors.currentPassword && (
                  <p className="mt-1 text-xs text-red-700">{changeFieldErrors.currentPassword}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="change-otp" className="block text-xs font-medium text-slate-700">
                    6-Digit Security OTP (Email &amp; SMS)
                  </label>
                  <button
                    type="button"
                    onClick={handleRequestChangeOtp}
                    disabled={requestingChangeOtp}
                    className="text-xs font-semibold text-blue-700 hover:text-blue-800 disabled:opacity-60"
                  >
                    {requestingChangeOtp
                      ? 'Dispatching OTP...'
                      : changeOtpStatus
                        ? 'Resend OTP Code'
                        : 'Request Security OTP'}
                  </button>
                </div>
                <input
                  id="change-otp"
                  type="text"
                  required
                  maxLength={6}
                  value={changeOtp}
                  onChange={(e) => setChangeOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit OTP code"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm tracking-widest text-slate-900 focus:border-blue-700 focus:outline-none"
                />
                {changeFieldErrors.otp && (
                  <p className="mt-1 text-xs text-red-700">{changeFieldErrors.otp}</p>
                )}
                <p className="mt-1 text-[11px] text-slate-500">
                  Dispatched to both {maskEmailAddress(user.email)} and {maskPhoneNumber(user.phone)}. Valid for 15 minutes.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="change-new-password"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    New Password
                  </label>
                  <input
                    id="change-new-password"
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                  {changeFieldErrors.newPassword && (
                    <p className="mt-1 text-xs text-red-700">{changeFieldErrors.newPassword}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="change-confirm-password"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Confirm New Password
                  </label>
                  <input
                    id="change-confirm-password"
                    type="password"
                    required
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                  {changeFieldErrors.confirmPassword && (
                    <p className="mt-1 text-xs text-red-700">
                      {changeFieldErrors.confirmPassword}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingChangePassword}
                className="rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
              >
                {submittingChangePassword ? 'Updating Password...' : 'Verify OTP & Update Password'}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
