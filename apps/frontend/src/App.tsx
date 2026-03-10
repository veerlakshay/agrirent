import { useEffect, useMemo, useState } from "react";

type AppRoute = "/" | "/equipment" | "/book" | "/admin";
type EquipmentCategory = "TRACTOR" | "ROTAVATOR" | "HARVESTER" | "THRESHER" | "SPRAYER" | "TROLLEY" | "OTHER";

interface EquipmentListing {
  id: string;
  category: EquipmentCategory;
  title: string;
  description: string;
  locationText: string;
  deliveryMode: "PICKUP_ONLY" | "OWNER_DELIVERS";
  deliveryFee: string | null;
  minBookingHours: number;
  requiresOperator: boolean;
  baseRateCentsPerHour: number;
  owner: {
    id: string;
    fullName: string;
  };
  photo: {
    id: string;
    url: string;
  } | null;
}

interface PublicBookingResponse {
  id: string;
  status: string;
  totalCents: number;
  depositCents: number;
}

interface AdminBooking {
  id: string;
  status: "REQUESTED" | "CONFIRMED" | "CANCELLED" | "IN_PROGRESS" | "COMPLETED";
  startAt: string;
  endAt: string;
  startedAt: string | null;
  completedAt: string | null;
  priceUnit: "HOURLY" | "HALF_DAY" | "FULL_DAY";
  baseRateCentsPerHour: number;
  minBookingHours: number;
  deliveryRequested: boolean;
  deliveryFeeCents: number;
  requiresOperator: boolean;
  operatorFeeCents: number;
  subtotalCents: number;
  depositCents: number;
  depositStatus: string;
  depositWithheldCents: number;
  totalCents: number;
  paymentStatus: string;
  cancellationReason: string | null;
  extensionStatus: string;
  extensionRequestedUntil: string | null;
  extensionDecisionNote: string | null;
  lastPricedAt: string | null;
  startChecklistJson: unknown;
  endChecklistJson: unknown;
  createdAt: string;
  updatedAt: string;
  equipment: {
    id: string;
    title: string;
    category: EquipmentCategory;
    locationText: string;
    brand: string | null;
    model: string | null;
    year: number | null;
    deliveryMode: "PICKUP_ONLY" | "OWNER_DELIVERS";
    deliveryFee: string | null;
    requiresOperator: boolean;
    minBookingHours: number;
    baseRateCentsPerHour: number;
  };
  renter: {
    id: string;
    fullName: string;
    phone: string;
  };
  owner: {
    id: string;
    fullName: string;
    phone: string;
  };
  events: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    note: string | null;
    createdAt: string;
  }>;
}

interface BookingFormState {
  firstName: string;
  lastName: string;
  phone: string;
  pickupLocation: string;
  dropoffLocation: string;
  pickupAt: string;
  durationHours: string;
  deliveryRequested: boolean;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4000";
const EQUIPMENT_CATEGORIES: EquipmentCategory[] = [
  "TRACTOR",
  "ROTAVATOR",
  "HARVESTER",
  "THRESHER",
  "SPRAYER",
  "TROLLEY",
  "OTHER"
];

function normalizePath(pathname: string): AppRoute {
  if (!pathname || pathname === "/") {
    return "/";
  }

  const sanitized = pathname.replace(/\/+$/, "");
  if (sanitized === "/equipment") {
    return "/equipment";
  }

  if (sanitized === "/book") {
    return "/book";
  }

  if (sanitized === "/admin") {
    return "/admin";
  }

  return "/";
}

function formatCurrency(cents: number): string {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: 0
  }).format(cents / 100);
}

function formatDecimalDollars(amount: string | null): string {
  const value = amount ? Number(amount) : 0;
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: 0
  }).format(Number.isFinite(value) ? value : 0);
}

function categoryToLabel(category: EquipmentCategory): string {
  return category.replace(/_/g, " ");
}

function fallbackImageForEquipment(item: Pick<EquipmentListing, "category" | "title" | "locationText">): string {
  const category = categoryToLabel(item.category);
  const safeTitle = item.title.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const safeLocation = item.locationText.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#2e5b3b" />
      <stop offset="100%" stop-color="#5da271" />
    </linearGradient>
  </defs>
  <rect width="1200" height="800" fill="url(#g)" />
  <rect x="70" y="590" width="1060" height="120" rx="24" fill="#00000022" />
  <text x="90" y="150" font-size="42" font-family="Arial, sans-serif" fill="#f3e29c" font-weight="700">${category}</text>
  <text x="90" y="250" font-size="52" font-family="Arial, sans-serif" fill="#ffffff" font-weight="700">${safeTitle}</text>
  <text x="90" y="690" font-size="30" font-family="Arial, sans-serif" fill="#ffffff">${safeLocation}</text>
</svg>
`.trim();

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function buildApiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(buildApiUrl(path), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    }
  });

  const payload = (await response.json().catch(() => null)) as { message?: string } | null;

  if (!response.ok) {
    throw new Error(payload?.message ?? `Request failed with status ${response.status}`);
  }

  return payload as T;
}

function createInitialBookingForm(equipment: EquipmentListing): BookingFormState {
  return {
    firstName: "",
    lastName: "",
    phone: "",
    pickupLocation: equipment.locationText,
    dropoffLocation: equipment.locationText,
    pickupAt: "",
    durationHours: String(equipment.minBookingHours),
    deliveryRequested: false
  };
}

function extractPickupDropoff(events: AdminBooking["events"]): { pickup: string | null; dropoff: string | null } {
  const sourceNote = events.find((event) => typeof event.note === "string" && event.note.startsWith("Pickup:"))?.note;
  if (!sourceNote) {
    return { pickup: null, dropoff: null };
  }

  const match = sourceNote.match(/^Pickup:\s*(.*?)\.\s*Dropoff:\s*(.*)$/);
  if (!match) {
    return { pickup: sourceNote, dropoff: null };
  }

  return {
    pickup: match[1]?.trim() ?? null,
    dropoff: match[2]?.trim() ?? null
  };
}

function formatDateTime(value: string | null): string {
  if (!value) {
    return "-";
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString();
}

function HomePage({ onBrowse }: { onBrowse: () => void }) {
  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8">
      <section className="hero-shell min-h-[80vh] w-full rounded-3xl border border-[var(--line)] bg-[var(--card)] p-7 shadow-[0_22px_40px_-26px_rgba(24,35,15,0.55)] sm:p-12">
        <div className="grid items-center gap-8 md:grid-cols-[1.25fr_0.75fr]">
          <div className="fade-up">
            <p className="inline-block rounded-full border border-[var(--line)] bg-white/70 px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[var(--ink-soft)]">
              Farm Equipment Rental
            </p>
            <h1
              className="mt-4 text-5xl font-extrabold leading-[0.95] text-[var(--ink)] sm:text-6xl"
              style={{ fontFamily: "\"Space Grotesk\", \"Outfit\", sans-serif" }}
            >
              AgriRent
            </h1>
            <p className="mt-4 max-w-xl text-base text-[var(--ink-soft)] sm:text-lg">
              Real equipment listings from your Ontario database. Book in minutes, and manage approvals from the admin
              panel.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onBrowse}
                className="rounded-xl bg-[var(--accent)] px-6 py-3 text-sm font-bold tracking-wide text-white transition hover:-translate-y-0.5 hover:bg-[var(--accent-deep)]"
              >
                Browse Equipment
              </button>
            </div>
          </div>
          <div className="fade-up-delay grid gap-3">
            <article className="rounded-2xl border border-[var(--line)] bg-white/90 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink-soft)]">Live Listings</p>
              <p className="mt-1 text-2xl font-bold text-[var(--ink)]">DB Powered</p>
            </article>
            <article className="rounded-2xl border border-[var(--line)] bg-white/90 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink-soft)]">Booking Flow</p>
              <p className="mt-1 text-2xl font-bold text-[var(--ink)]">Request then Confirm</p>
            </article>
            <article className="rounded-2xl border border-[var(--line)] bg-white/90 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink-soft)]">Availability</p>
              <p className="mt-1 text-2xl font-bold text-[var(--ink)]">Auto Updated</p>
            </article>
          </div>
        </div>
      </section>
    </main>
  );
}

function EquipmentPage({
  onHome,
  onBook,
  bookingSuccess
}: {
  onHome: () => void;
  onBook: (equipment: EquipmentListing) => void;
  bookingSuccess: string | null;
}) {
  const [equipment, setEquipment] = useState<EquipmentListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [locationFilter, setLocationFilter] = useState("");

  const filtersLabel = useMemo(() => {
    if (!categoryFilter && !locationFilter) {
      return "Showing all available equipment across Ontario";
    }

    const parts = [];
    if (categoryFilter) {
      parts.push(`category: ${categoryFilter}`);
    }
    if (locationFilter) {
      parts.push(`location: ${locationFilter}`);
    }
    return `Filtered by ${parts.join(", ")}`;
  }, [categoryFilter, locationFilter]);

  async function loadEquipment(nextCategory?: string, nextLocation?: string) {
    setLoading(true);
    setError(null);

    try {
      const activeCategory = nextCategory ?? categoryFilter;
      const activeLocation = nextLocation ?? locationFilter;
      const query = new URLSearchParams();
      if (activeCategory) {
        query.set("category", activeCategory);
      }
      if (activeLocation.trim()) {
        query.set("location", activeLocation.trim());
      }

      const suffix = query.toString() ? `?${query.toString()}` : "";
      const items = await requestJson<EquipmentListing[]>(`/api/public/equipment${suffix}`);
      setEquipment(items);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to load equipment");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadEquipment();
  }, []);

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8">
      <section className="hero-shell w-full rounded-3xl border border-[var(--line)] bg-[var(--card)] p-7 shadow-[0_22px_40px_-26px_rgba(24,35,15,0.55)] sm:p-12">
        <div className="fade-up">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onHome}
                className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-soft)] transition hover:bg-white/80"
                aria-label="Go to home"
                title="Home"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5"
                  aria-hidden="true"
                >
                  <path d="M3 10.5L12 3l9 7.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M6 9.5V21h12V9.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                void loadEquipment();
              }}
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-white transition hover:bg-[var(--accent-deep)]"
            >
              Refresh Availability
            </button>
          </div>

          <h2
            className="mt-6 text-4xl font-extrabold text-[var(--ink)] sm:text-5xl"
            style={{ fontFamily: "\"Space Grotesk\", \"Outfit\", sans-serif" }}
          >
            Equipment Marketplace
          </h2>
          <p className="mt-3 max-w-3xl text-[var(--ink-soft)]">{filtersLabel}</p>
        </div>

        <div className="fade-up-delay mt-7 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <label className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-soft)]">
            Category
            <select
              value={categoryFilter}
              onChange={(event) => {
                const nextCategory = event.target.value;
                setCategoryFilter(nextCategory);
                void loadEquipment(nextCategory, locationFilter);
              }}
              className="mt-2 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            >
              <option value="">All categories</option>
              {EQUIPMENT_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-soft)]">
            Location
            <input
              value={locationFilter}
              onChange={(event) => setLocationFilter(event.target.value)}
              placeholder="City or region in Ontario"
              className="mt-2 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              void loadEquipment();
            }}
            className="mt-[1.35rem] rounded-lg bg-[var(--ink)] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#0f170a]"
          >
            Apply
          </button>
        </div>

        {bookingSuccess ? (
          <p className="mt-5 rounded-xl bg-[#1f7a4f1a] px-4 py-3 text-sm font-semibold text-[#1f7a4f]">{bookingSuccess}</p>
        ) : null}
        {error ? <p className="mt-5 rounded-xl bg-[#b23d2a1a] px-4 py-3 text-sm font-semibold text-[#b23d2a]">{error}</p> : null}

        {loading ? (
          <p className="mt-8 text-sm font-semibold text-[var(--ink-soft)]">Loading equipment...</p>
        ) : equipment.length === 0 ? (
          <p className="mt-8 rounded-2xl border border-[var(--line)] bg-white/80 p-5 text-sm font-semibold text-[var(--ink-soft)]">
            No equipment is available right now for the selected filters.
          </p>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {equipment.map((item) => (
              <article
                key={item.id}
                className="group rounded-2xl border border-[var(--line)] bg-white/92 p-5 transition hover:-translate-y-0.5 hover:shadow-[0_16px_28px_-20px_rgba(24,35,15,0.7)]"
              >
                <img
                  src={item.photo?.url ?? fallbackImageForEquipment(item)}
                  alt={item.title}
                  className="h-36 w-full rounded-xl object-cover"
                  onError={(event) => {
                    event.currentTarget.onerror = null;
                    event.currentTarget.src = fallbackImageForEquipment(item);
                  }}
                />
                <div className="mt-4 flex items-start justify-between gap-3">
                  <span className="rounded-full bg-[#21351a0f] px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-soft)]">
                    {categoryToLabel(item.category)}
                  </span>
                  <span className="text-xs font-semibold uppercase tracking-[0.11em] text-[var(--accent)]">{item.locationText}</span>
                </div>
                <h3 className="mt-3 text-xl font-bold text-[var(--ink)]">{item.title}</h3>
                <p className="mt-2 line-clamp-2 text-sm text-[var(--ink-soft)]">{item.description}</p>
                <div className="mt-4 border-t border-[var(--line)] pt-4 text-sm">
                  <p className="font-semibold text-[var(--ink)]">Owner: {item.owner.fullName}</p>
                  <p className="text-[var(--ink-soft)]">
                    Rate: <span className="font-bold text-[var(--ink)]">{formatCurrency(item.baseRateCentsPerHour)}/hr</span>
                  </p>
                  <p className="text-[var(--ink-soft)]">
                    Delivery:{" "}
                    {item.deliveryMode === "OWNER_DELIVERS"
                      ? `${formatDecimalDollars(item.deliveryFee)} optional`
                      : "Pickup only"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onBook(item)}
                  className="mt-4 w-full rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[var(--accent-deep)]"
                >
                  Book This Equipment
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

    </main>
  );
}

function BookingPage({
  equipment,
  form,
  onFormChange,
  onSubmit,
  submitting,
  error,
  onHome,
  onBackToEquipment
}: {
  equipment: EquipmentListing | null;
  form: BookingFormState;
  onFormChange: (patch: Partial<BookingFormState>) => void;
  onSubmit: () => void;
  submitting: boolean;
  error: string | null;
  onHome: () => void;
  onBackToEquipment: () => void;
}) {
  if (!equipment) {
    return (
      <main className="mx-auto w-full max-w-4xl px-5 py-12 sm:px-8">
        <section className="hero-shell w-full rounded-3xl border border-[var(--line)] bg-[var(--card)] p-7 sm:p-10">
          <h2 className="text-3xl font-extrabold text-[var(--ink)]">No equipment selected</h2>
          <p className="mt-3 text-[var(--ink-soft)]">Choose an equipment first, then continue booking.</p>
          <div className="mt-6 flex gap-3">
            <button
              type="button"
              onClick={onHome}
              className="rounded-xl border border-[var(--line)] bg-white px-4 py-2 text-sm font-bold text-[var(--ink)]"
            >
              Home
            </button>
            <button
              type="button"
              onClick={onBackToEquipment}
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white"
            >
              Browse Equipment
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-12 sm:px-8">
      <section className="hero-shell w-full rounded-3xl border border-[var(--line)] bg-[var(--card)] p-7 shadow-[0_22px_40px_-26px_rgba(24,35,15,0.55)] sm:p-10">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onHome}
            className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-soft)] transition hover:bg-white/80"
            aria-label="Go to home"
            title="Home"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path d="M3 10.5L12 3l9 7.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M6 9.5V21h12V9.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            onClick={onBackToEquipment}
            className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-soft)] transition hover:bg-white/80"
          >
            Back to Equipment
          </button>
        </div>

        <h2
          className="mt-6 text-4xl font-extrabold text-[var(--ink)] sm:text-5xl"
          style={{ fontFamily: "\"Space Grotesk\", \"Outfit\", sans-serif" }}
        >
          Book {equipment.title}
        </h2>
        <p className="mt-2 text-[var(--ink-soft)]">
          {categoryToLabel(equipment.category)} • {equipment.locationText} • {formatCurrency(equipment.baseRateCentsPerHour)}/hr
        </p>

        <div className="mt-7 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-[var(--ink-soft)]">
            First Name
            <input
              value={form.firstName}
              onChange={(event) => onFormChange({ firstName: event.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 font-medium text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </label>
          <label className="text-sm font-semibold text-[var(--ink-soft)]">
            Last Name
            <input
              value={form.lastName}
              onChange={(event) => onFormChange({ lastName: event.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 font-medium text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </label>
          <label className="text-sm font-semibold text-[var(--ink-soft)]">
            Phone
            <input
              value={form.phone}
              onChange={(event) => onFormChange({ phone: event.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 font-medium text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </label>
          <label className="text-sm font-semibold text-[var(--ink-soft)]">
            Pickup Date & Time
            <input
              type="datetime-local"
              value={form.pickupAt}
              onChange={(event) => onFormChange({ pickupAt: event.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 font-medium text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </label>
          <label className="text-sm font-semibold text-[var(--ink-soft)]">
            Hours for Rent
            <input
              type="number"
              min={equipment.minBookingHours}
              value={form.durationHours}
              onChange={(event) => onFormChange({ durationHours: event.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 font-medium text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </label>
          <label className="text-sm font-semibold text-[var(--ink-soft)]">
            Pickup Location
            <input
              value={form.pickupLocation}
              onChange={(event) => onFormChange({ pickupLocation: event.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 font-medium text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </label>
          <label className="text-sm font-semibold text-[var(--ink-soft)] sm:col-span-2">
            Dropoff Location
            <input
              value={form.dropoffLocation}
              onChange={(event) => onFormChange({ dropoffLocation: event.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 font-medium text-[var(--ink)] outline-none focus:border-[var(--accent)]"
            />
          </label>
        </div>

        <div className="mt-4">
          {equipment.deliveryMode === "OWNER_DELIVERS" ? (
            <label className="flex items-center gap-2 text-sm font-semibold text-[var(--ink-soft)]">
              <input
                type="checkbox"
                checked={form.deliveryRequested}
                onChange={(event) => onFormChange({ deliveryRequested: event.target.checked })}
              />
              Home delivery required
            </label>
          ) : (
            <p className="text-sm font-semibold text-[var(--ink-soft)]">Home delivery not available for this equipment.</p>
          )}
        </div>

        {error ? <p className="mt-5 rounded-xl bg-[#b23d2a1a] px-4 py-3 text-sm font-semibold text-[#b23d2a]">{error}</p> : null}

        <div className="mt-6 border-t border-[var(--line)] pt-5">
          <button
            type="button"
            onClick={onSubmit}
            disabled={submitting}
            className="rounded-xl bg-[var(--accent)] px-6 py-3 text-sm font-bold tracking-wide text-white transition hover:bg-[var(--accent-deep)] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {submitting ? "Booking..." : "Confirm Booking Request"}
          </button>
        </div>
      </section>
    </main>
  );
}

function AdminPage() {
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"REQUESTED" | "ALL">("REQUESTED");
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  async function loadBookings() {
    setLoading(true);
    setError(null);
    try {
      const suffix = statusFilter === "REQUESTED" ? "?status=REQUESTED" : "";
      const items = await requestJson<AdminBooking[]>(`/api/admin/bookings${suffix}`);
      setBookings(items);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to load bookings");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadBookings();
  }, [statusFilter]);

  async function confirmBooking(bookingId: string) {
    setConfirmingId(bookingId);
    setError(null);
    try {
      await requestJson(`/api/admin/bookings/${bookingId}/confirm`, {
        method: "POST"
      });
      await loadBookings();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to confirm booking");
    } finally {
      setConfirmingId(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8">
      <section className="hero-shell w-full rounded-3xl border border-[var(--line)] bg-[var(--card)] p-7 shadow-[0_22px_40px_-26px_rgba(24,35,15,0.55)] sm:p-12">
        <div className="fade-up">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2" />
            <button
              type="button"
              onClick={() => {
                setStatusFilter((prev) => (prev === "REQUESTED" ? "ALL" : "REQUESTED"));
              }}
              className="rounded-lg bg-[var(--ink)] px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-white transition hover:bg-[#0f170a]"
            >
              {statusFilter === "REQUESTED" ? "Show All Statuses" : "Show Requested Only"}
            </button>
          </div>

          <h2
            className="mt-6 text-4xl font-extrabold text-[var(--ink)] sm:text-5xl"
            style={{ fontFamily: "\"Space Grotesk\", \"Outfit\", sans-serif" }}
          >
            Admin Booking Queue
          </h2>
          <p className="mt-3 text-[var(--ink-soft)]">
            Confirm booking requests here. Once confirmed, equipment is removed from the public available list.
          </p>
        </div>

        {error ? <p className="mt-5 rounded-xl bg-[#b23d2a1a] px-4 py-3 text-sm font-semibold text-[#b23d2a]">{error}</p> : null}

        {loading ? (
          <p className="mt-8 text-sm font-semibold text-[var(--ink-soft)]">Loading bookings...</p>
        ) : bookings.length === 0 ? (
          <p className="mt-8 rounded-2xl border border-[var(--line)] bg-white/80 p-5 text-sm font-semibold text-[var(--ink-soft)]">
            No bookings for this filter.
          </p>
        ) : (
          <div className="mt-8 grid gap-4">
            {bookings.map((booking) => (
              <article key={booking.id} className="rounded-2xl border border-[var(--line)] bg-white/92 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-soft)]">{booking.status}</p>
                    <h3 className="mt-1 text-xl font-bold text-[var(--ink)]">{booking.equipment.title}</h3>
                    <p className="mt-1 text-sm text-[var(--ink-soft)]">
                      {categoryToLabel(booking.equipment.category)} • {booking.equipment.locationText}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-soft)]">Total</p>
                    <p className="mt-1 text-xl font-extrabold text-[var(--ink)]">{formatCurrency(booking.totalCents)}</p>
                  </div>
                </div>

                <div className="mt-4 grid gap-2 text-sm text-[var(--ink-soft)] sm:grid-cols-2">
                  <p>Booking ID: {booking.id}</p>
                  <p>Status: {booking.status}</p>
                  <p>Renter: {booking.renter.fullName} ({booking.renter.phone})</p>
                  <p>Owner: {booking.owner.fullName} ({booking.owner.phone})</p>
                  <p>Start: {formatDateTime(booking.startAt)}</p>
                  <p>End: {formatDateTime(booking.endAt)}</p>
                  <p>Started At: {formatDateTime(booking.startedAt)}</p>
                  <p>Completed At: {formatDateTime(booking.completedAt)}</p>
                  <p>Created At: {formatDateTime(booking.createdAt)}</p>
                  <p>Updated At: {formatDateTime(booking.updatedAt)}</p>
                  <p>Price Unit: {booking.priceUnit}</p>
                  <p>Payment Status: {booking.paymentStatus}</p>
                  <p>Base Rate: {formatCurrency(booking.baseRateCentsPerHour)}/hr</p>
                  <p>Min Booking Hours: {booking.minBookingHours}</p>
                  <p>Subtotal: {formatCurrency(booking.subtotalCents)}</p>
                  <p>Total: {formatCurrency(booking.totalCents)}</p>
                  <p>Deposit: {formatCurrency(booking.depositCents)} ({booking.depositStatus})</p>
                  <p>Deposit Withheld: {formatCurrency(booking.depositWithheldCents)}</p>
                  <p>Delivery Requested: {booking.deliveryRequested ? "Yes" : "No"}</p>
                  <p>Delivery Fee: {formatCurrency(booking.deliveryFeeCents)}</p>
                  <p>Requires Operator: {booking.requiresOperator ? "Yes" : "No"}</p>
                  <p>Operator Fee: {formatCurrency(booking.operatorFeeCents)}</p>
                  <p>Cancellation Reason: {booking.cancellationReason ?? "-"}</p>
                  <p>Extension Status: {booking.extensionStatus}</p>
                  <p>Extension Until: {formatDateTime(booking.extensionRequestedUntil)}</p>
                  <p>Extension Note: {booking.extensionDecisionNote ?? "-"}</p>
                  <p>Last Priced At: {formatDateTime(booking.lastPricedAt)}</p>
                  <p>
                    Pickup: {extractPickupDropoff(booking.events).pickup ?? "-"}
                  </p>
                  <p>
                    Dropoff: {extractPickupDropoff(booking.events).dropoff ?? "-"}
                  </p>
                </div>

                <div className="mt-4 rounded-xl border border-[var(--line)] bg-white/80 p-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-soft)]">Event Timeline</p>
                  <div className="mt-2 grid gap-2 text-sm text-[var(--ink-soft)]">
                    {booking.events.length === 0 ? <p>No events recorded.</p> : null}
                    {booking.events.map((event) => (
                      <p key={event.id}>
                        {formatDateTime(event.createdAt)}: {event.fromStatus ?? "NONE"} -&gt; {event.toStatus}
                        {event.note ? ` (${event.note})` : ""}
                      </p>
                    ))}
                  </div>
                </div>

                {booking.status === "REQUESTED" ? (
                  <button
                    type="button"
                    onClick={() => {
                      void confirmBooking(booking.id);
                    }}
                    disabled={confirmingId === booking.id}
                    className="mt-4 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[var(--accent-deep)] disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {confirmingId === booking.id ? "Confirming..." : "Confirm Booking"}
                  </button>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function App() {
  const [route, setRoute] = useState<AppRoute>("/");
  const [selectedEquipment, setSelectedEquipment] = useState<EquipmentListing | null>(null);
  const [bookingForm, setBookingForm] = useState<BookingFormState>({
    firstName: "",
    lastName: "",
    phone: "",
    pickupLocation: "",
    dropoffLocation: "",
    pickupAt: "",
    durationHours: "2",
    deliveryRequested: false
  });
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState<string | null>(null);

  useEffect(() => {
    const initialPath = normalizePath(window.location.pathname);
    if (initialPath === "/admin") {
      setRoute("/admin");
    } else {
      window.history.replaceState({}, "", "/");
      setRoute("/");
    }

    const onPopState = () => setRoute(normalizePath(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function navigate(to: AppRoute) {
    window.history.pushState({}, "", to);
    setRoute(to);
    if (to !== "/equipment") {
      setBookingSuccess(null);
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function startBookingFlow(equipment: EquipmentListing) {
    setSelectedEquipment(equipment);
    setBookingForm(createInitialBookingForm(equipment));
    setBookingError(null);
    navigate("/book");
  }

  async function submitBooking() {
    if (!selectedEquipment) {
      setBookingError("Please select equipment before booking.");
      return;
    }

    setBookingError(null);

    if (!bookingForm.firstName.trim()) {
      setBookingError("First name is required.");
      return;
    }

    if (!bookingForm.lastName.trim()) {
      setBookingError("Last name is required.");
      return;
    }

    if (!bookingForm.phone.trim()) {
      setBookingError("Phone is required.");
      return;
    }

    if (!bookingForm.pickupAt) {
      setBookingError("Pickup date and time are required.");
      return;
    }

    if (!bookingForm.pickupLocation.trim() || !bookingForm.dropoffLocation.trim()) {
      setBookingError("Pickup and dropoff locations are required.");
      return;
    }

    const durationHours = Number(bookingForm.durationHours);
    if (!Number.isFinite(durationHours) || durationHours < selectedEquipment.minBookingHours) {
      setBookingError(`Duration must be at least ${selectedEquipment.minBookingHours} hours.`);
      return;
    }

    const pickupDate = new Date(bookingForm.pickupAt);
    if (Number.isNaN(pickupDate.getTime())) {
      setBookingError("Pickup date and time are invalid.");
      return;
    }

    setBookingSubmitting(true);

    try {
      const result = await requestJson<PublicBookingResponse>("/api/public/bookings", {
        method: "POST",
        body: JSON.stringify({
          equipmentId: selectedEquipment.id,
          fullName: `${bookingForm.firstName.trim()} ${bookingForm.lastName.trim()}`.trim(),
          phone: bookingForm.phone.trim(),
          pickupLocation: bookingForm.pickupLocation.trim(),
          dropoffLocation: bookingForm.dropoffLocation.trim(),
          pickupAt: pickupDate.toISOString(),
          durationHours,
          deliveryRequested:
            selectedEquipment.deliveryMode === "OWNER_DELIVERS" ? bookingForm.deliveryRequested : false,
          requiresOperator: selectedEquipment.requiresOperator
        })
      });

      setBookingSuccess(
        `Booking ${result.id.slice(0, 8)} submitted as ${result.status}. Total: ${formatCurrency(result.totalCents)}.`
      );
      setSelectedEquipment(null);
      setBookingError(null);
      navigate("/equipment");
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : "Unable to create booking";
      if (message.toLowerCase().includes("overlaps")) {
        setBookingError("This equipment is already booked for the selected date/time. Please choose another slot.");
      } else {
        setBookingError(message);
      }
    } finally {
      setBookingSubmitting(false);
    }
  }

  if (route === "/equipment") {
    return <EquipmentPage onHome={() => navigate("/")} onBook={startBookingFlow} bookingSuccess={bookingSuccess} />;
  }

  if (route === "/book") {
    return (
      <BookingPage
        equipment={selectedEquipment}
        form={bookingForm}
        onFormChange={(patch) => setBookingForm((prev) => ({ ...prev, ...patch }))}
        onSubmit={() => {
          void submitBooking();
        }}
        submitting={bookingSubmitting}
        error={bookingError}
        onHome={() => navigate("/")}
        onBackToEquipment={() => navigate("/equipment")}
      />
    );
  }

  if (route === "/admin") {
    return <AdminPage />;
  }

  return <HomePage onBrowse={() => navigate("/equipment")} />;
}

export default App;
