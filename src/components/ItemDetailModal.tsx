import { useEffect, useState, type FormEvent } from 'react';
import { X, Trash2, CheckCircle2 } from 'lucide-react';
import {
  ApiError,
  deleteItem,
  fetchItemDetail,
  submitClaim,
  updateItemStatus,
  type AuthUser,
} from '../api/client';
import {
  formatDisplayDate,
  validateClaimInput,
  type DuplicateCandidate,
  type ItemStatus,
  type PortalItem,
} from '../shared/portalLogic';
import { ItemVisual } from './ItemVisual';

interface ItemDetailModalProps {
  item: PortalItem | null;
  token: string | null;
  user: AuthUser | null;
  onClose: () => void;
  onOpenAuth: () => void;
  onItemUpdated: (item: PortalItem) => void;
  onItemDeleted: (id: number) => void;
  onClaimSubmitted: () => void;
}

export function ItemDetailModal({
  item,
  token,
  user,
  onClose,
  onOpenAuth,
  onItemUpdated,
  onItemDeleted,
  onClaimSubmitted,
}: ItemDetailModalProps) {
  const [matches, setMatches] = useState<DuplicateCandidate[]>([]);
  const [proofDetails, setProofDetails] = useState('');
  const [contactNote, setContactNote] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimSuccess, setClaimSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  useEffect(() => {
    setProofDetails('');
    setContactNote('');
    setFieldErrors({});
    setClaimError(null);
    setClaimSuccess(null);
    setMatches([]);

    if (!item) return;
    let active = true;
    fetchItemDetail(item.id)
      .then((res) => {
        if (active) setMatches(res.potentialMatches);
      })
      .catch(() => {
        // Non-blocking enrichment
      });
    return () => {
      active = false;
    };
  }, [item?.id]);

  if (!item) return null;

  const isOwner = Boolean(user && user.userId === item.reporterId);
  const isAdmin = Boolean(user && user.role === 'admin');
  const canModerate = isOwner || isAdmin;
  const canClaim =
    item.status !== 'returned' &&
    item.status !== 'archived' &&
    (!user || user.userId !== item.reporterId);

  const handleClaimSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    setClaimSuccess(null);

    if (!token || !user) {
      onOpenAuth();
      return;
    }

    const errors = validateClaimInput({ proofDetails, contactNote });
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await submitClaim(token, {
        itemId: item.id,
        proofDetails: proofDetails.trim(),
        contactNote: contactNote.trim(),
      });
      setClaimSuccess(
        'Claim submitted successfully. You can track approval status in My Dashboard.',
      );
      setProofDetails('');
      setContactNote('');
      onClaimSubmitted();
    } catch (err) {
      if (err instanceof ApiError) {
        setClaimError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setClaimError('Unable to submit claim. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (nextStatus: ItemStatus) => {
    if (!token) return;
    setUpdatingStatus(true);
    setClaimError(null);
    try {
      const res = await updateItemStatus(token, item.id, { status: nextStatus });
      onItemUpdated(res.item);
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Unable to update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleDelete = async () => {
    if (!token) return;
    setUpdatingStatus(true);
    try {
      await deleteItem(token, item.id);
      onItemDeleted(item.id);
      onClose();
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Unable to delete listing.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const statusLabel = item.status.charAt(0).toUpperCase() + item.status.slice(1);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-detail-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto"
    >
      <div className="relative w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl my-8">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span
              className={
                item.type === 'found' ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'
              }
            >
              {item.type === 'found' ? 'Found Item' : 'Lost Item'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{item.category}</span>
            <span aria-hidden="true">·</span>
            <span>Status: {statusLabel}</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close item details"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 p-6 md:grid-cols-12 max-h-[80vh] overflow-y-auto">
          <div className="space-y-4 md:col-span-5">
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <ItemVisual
                imageUrl={item.imageUrl}
                title={item.title}
                category={item.category}
                type={item.type}
              />
            </div>

            <dl className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Date &amp; Time</dt>
                <dd className="font-mono text-slate-900 tabular-nums text-right">
                  {formatDisplayDate(item.eventDate)}
                  {item.eventTime ? ` · ${item.eventTime}` : ''}
                </dd>
              </div>
              {item.color && (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Primary Color</dt>
                  <dd className="font-medium text-slate-900 text-right">{item.color}</dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Verification</dt>
                <dd className="font-medium text-slate-800 capitalize text-right">
                  {item.verificationStatus} · {item.recoveryStatus}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Reported By</dt>
                <dd className="font-medium text-slate-900 text-right">{item.reporterName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Department</dt>
                <dd className="text-slate-700 text-right">{item.reporterDepartment}</dd>
              </div>
              {item.contactInfo && (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Contact</dt>
                  <dd className="text-slate-800 text-right break-all">{item.contactInfo}</dd>
                </div>
              )}
            </dl>

            {canModerate && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                <label
                  htmlFor="detail-status-select"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Update Listing Status
                </label>
                <select
                  id="detail-status-select"
                  disabled={updatingStatus}
                  value={item.status}
                  onChange={(e) => handleStatusChange(e.target.value as ItemStatus)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                >
                  <option value="active">Active</option>
                  <option value="claimed">Claimed</option>
                  <option value="returned">Returned</option>
                  <option value="archived">Archived</option>
                </select>
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={handleDelete}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Listing
                </button>
              </div>
            )}
          </div>

          <div className="space-y-6 md:col-span-7">
            <div>
              <h2
                id="item-detail-heading"
                className="font-display text-xl font-bold text-slate-900"
              >
                {item.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                {item.description}
              </p>
            </div>

            {matches.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold text-slate-800">
                  Related Campus Matches
                </p>
                <ul className="mt-2 space-y-2">
                  {matches.map((m) => (
                    <li key={m.item.id} className="text-xs text-slate-600">
                      <span className="font-medium text-slate-900">{m.item.title}</span>{' '}
                      ({m.item.type === 'found' ? 'Found' : 'Lost'} · {formatDisplayDate(m.item.eventDate)})
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Claim Section */}
            <div className="border-t border-slate-100 pt-5">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {item.type === 'found'
                  ? 'Submit Ownership Claim'
                  : 'Report That You Found This Item'}
              </h3>

              {claimSuccess && (
                <div
                  role="status"
                  className="mt-3 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <span>{claimSuccess}</span>
                </div>
              )}

              {claimError && (
                <div
                  role="alert"
                  className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
                >
                  {claimError}
                </div>
              )}

              {!canClaim ? (
                <p className="mt-2 text-sm text-slate-500">
                  {isOwner
                    ? 'You posted this listing. Review incoming claims from your Dashboard.'
                    : 'This listing has already been resolved or closed.'}
                </p>
              ) : !user ? (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-sm text-slate-600">
                    Sign in with your university account to submit verification details and
                    track claim approval.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="mt-3 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    Sign In to Submit Claim
                  </button>
                </div>
              ) : (
                <form onSubmit={handleClaimSubmit} noValidate className="mt-3 space-y-4">
                  <div>
                    <label
                      htmlFor="claim-proof"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Verification Proof / Identifying Details
                    </label>
                    <textarea
                      id="claim-proof"
                      rows={3}
                      required
                      value={proofDetails}
                      onChange={(e) => setProofDetails(e.target.value)}
                      placeholder="Describe serial numbers, stickers, engraved initials, or exact contents to verify ownership."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                    {fieldErrors.proofDetails && (
                      <p className="mt-1 text-xs text-red-700">{fieldErrors.proofDetails}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="claim-contact"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Campus Contact &amp; Pickup Availability
                    </label>
                    <input
                      id="claim-contact"
                      type="text"
                      required
                      value={contactNote}
                      onChange={(e) => setContactNote(e.target.value)}
                      placeholder="e.g., Available after 3 PM · Ext 2041"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                    {fieldErrors.contactNote && (
                      <p className="mt-1 text-xs text-red-700">{fieldErrors.contactNote}</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
                  >
                    {submitting ? 'Submitting Claim...' : 'Submit Claim'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
