import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertTriangle, Upload, X } from 'lucide-react';
import { ApiError, createItem, type AuthUser } from '../api/client';
import {
  ITEM_CATEGORIES,
  findPotentialDuplicates,
  formatDisplayDate,
  validateItemInput,
  type DuplicateCandidate,
  type ListingType,
  type PortalItem,
} from '../shared/portalLogic';

interface ReportItemFormProps {
  token: string | null;
  user: AuthUser | null;
  existingItems: PortalItem[];
  onOpenAuth: () => void;
  onItemCreated: (item: PortalItem, matches: DuplicateCandidate[]) => void;
  onInspectExistingItem: (item: PortalItem) => void;
}

export function ReportItemForm({
  token,
  user,
  existingItems,
  onOpenAuth,
  onItemCreated,
  onInspectExistingItem,
}: ReportItemFormProps) {
  const [type, setType] = useState<ListingType>('lost');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(ITEM_CATEGORIES[0]);
  const [color, setColor] = useState('');
  const [contactInfo, setContactInfo] = useState(user?.email ?? '');
  const [eventDate, setEventDate] = useState('2026-11-28');
  const [eventTime, setEventTime] = useState('12:00');
  const [description, setDescription] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string>('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user?.email && !contactInfo) {
      setContactInfo(user.email);
    }
  }, [user?.email, contactInfo]);

  const duplicateAlerts = useMemo(() => {
    if (title.trim().length < 3 && description.trim().length < 5) {
      return [];
    }
    return findPotentialDuplicates(
      {
        title,
        type,
        category,
        description,
        color,
      },
      existingItems,
    );
  }, [title, type, category, description, color, existingItems]);

  const handleImageChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setFieldErrors((prev) => ({
        ...prev,
        image: 'Please choose a PNG, JPEG, or WebP image file.',
      }));
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setFieldErrors((prev) => ({
        ...prev,
        image: 'Image file must be under 2 MB.',
      }));
      return;
    }

    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.image;
      return next;
    });

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
        setImageName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!token || !user) {
      onOpenAuth();
      return;
    }

    const errors = validateItemInput({
      title,
      type,
      category,
      eventDate,
      eventTime,
      description,
    });
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const result = await createItem(token, {
        title: title.trim(),
        type,
        category,
        color: color.trim() || undefined,
        contactInfo: contactInfo.trim() || user.email,
        eventDate,
        eventTime,
        description: description.trim(),
        imageDataUrl,
      });
      setTitle('');
      setColor('');
      setDescription('');
      setImageDataUrl(null);
      setImageName('');
      onItemCreated(result.item, result.matches);
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
      } else {
        setSubmitError('Unable to submit report right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!user || !token) {
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Report a Lost or Found Campus Item
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Sign in with your Sai University student account or register a new campus profile to
          submit lost and found listings, receive automated match alerts, and manage claims.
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

  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="border-b border-slate-100 pb-5">
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {type === 'lost' ? 'Report Lost Item' : 'Report Found Item'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            {type === 'lost'
              ? 'Provide item details, category, color, date, and contact information so finders can match and return it.'
              : 'Upload a photo and enter item details so potential owners can verify and claim their belongings.'}
          </p>
        </div>

        {/* Live Duplicate-Item / Potential Match Alert */}
        {duplicateAlerts.length > 0 && (
          <div
            role="status"
            data-testid="duplicate-alert-banner"
            className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
                aria-hidden="true"
              />
              <div className="flex-1 space-y-2">
                <p className="text-sm font-semibold text-amber-950">
                  Possible Match Found in Campus Records
                </p>
                <p className="text-xs text-amber-900">
                  Smart matching compared item name, category, color, and description:
                </p>
                <ul className="divide-y divide-amber-200/80 pt-1">
                  {duplicateAlerts.map((match) => (
                    <li
                      key={match.item.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-0 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-900">
                          {match.item.title}
                        </span>
                        <span className="text-amber-900/80">
                          {' '}
                          · {match.item.type === 'found' ? 'Found' : 'Lost'} ·{' '}
                          {formatDisplayDate(match.item.eventDate)}
                        </span>
                        <p className="text-amber-900/90 mt-0.5">{match.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onInspectExistingItem(match.item)}
                        className="rounded-md border border-amber-300 bg-white px-2.5 py-1.5 font-semibold text-slate-800 hover:bg-blue-700 hover:border-blue-700 hover:text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        Inspect Item
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          {submitError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {submitError}
            </div>
          )}

          {/* Listing Type */}
          <div>
            <span className="block text-sm font-medium text-slate-800 mb-2">
              Report Section
            </span>
            <div
              role="group"
              aria-label="Report Section"
              className="inline-flex rounded-lg bg-slate-100 p-1"
            >
              <button
                type="button"
                onClick={() => setType('lost')}
                className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
                  type === 'lost'
                    ? 'bg-white text-red-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Report Lost Item
              </button>
              <button
                type="button"
                onClick={() => setType('found')}
                className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
                  type === 'found'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Report Found Item
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="report-title"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Item Name
              </label>
              <input
                id="report-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., iPhone 15 Pro or Matte Black Wireless Headphones"
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
              {fieldErrors.title && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.title}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="report-category"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Item Category
              </label>
              <select
                id="report-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              >
                {ITEM_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              {fieldErrors.category && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.category}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="report-color"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Primary Color (for Smart Matching)
              </label>
              <input
                id="report-color"
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="e.g., Black, Navy Blue, Silver"
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="report-date"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Date {type === 'lost' ? 'Lost' : 'Found'}
              </label>
              <input
                id="report-date"
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
              {fieldErrors.eventDate && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.eventDate}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="report-time"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Approximate Time {type === 'lost' ? 'Lost' : 'Found'}
              </label>
              <input
                id="report-time"
                type="time"
                value={eventTime}
                onChange={(e) => setEventTime(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
              {fieldErrors.eventTime && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.eventTime}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="report-contact"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Contact Details
              </label>
              <input
                id="report-contact"
                type="text"
                value={contactInfo}
                onChange={(e) => setContactInfo(e.target.value)}
                placeholder="University email, phone number, or campus extension"
                className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="report-image"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                {type === 'found'
                  ? 'Found Item Photograph (PNG, JPEG, WebP)'
                  : 'Item Photo (Optional PNG, JPEG, WebP)'}
              </label>
              <div className="flex items-center gap-3">
                <label
                  htmlFor="report-image"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <Upload className="h-4 w-4" />
                  <span>{imageName ? 'Change Image' : 'Upload Image'}</span>
                </label>
                <input
                  id="report-image"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageChange}
                  className="sr-only"
                />
                {imageDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageDataUrl(null);
                      setImageName('');
                    }}
                    aria-label="Remove uploaded image"
                    className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:text-red-800"
                  >
                    <X className="h-3.5 w-3.5" />
                    Remove
                  </button>
                )}
              </div>
              {fieldErrors.image && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.image}</p>
              )}
            </div>
          </div>

          {imageDataUrl && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 max-w-xs">
              <img
                src={imageDataUrl}
                alt="Preview of uploaded item"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="report-description"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              Description &amp; Identifying Details
            </label>
            <textarea
              id="report-description"
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include brand, case details, stickers, or specific marks to assist verification."
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
            />
            {fieldErrors.description && (
              <p className="mt-1 text-xs text-red-700">{fieldErrors.description}</p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-5">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
            >
              {submitting
                ? 'Submitting Report...'
                : type === 'found'
                  ? 'Submit Found Report'
                  : 'Submit Lost Report'}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
