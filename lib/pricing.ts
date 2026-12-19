export interface PeriodBreakdown {
  days: number;
  billedMonths: number;
  extraWeeks: number;
  ratePercent: number; // 10 for <= 30 days, 10 + 5 * extraWeeks for > 30 days
}

export interface PricedLineItem {
  id: string;
  name: string;
  quantity: number;
  salePrice: number;
  baseRentPrice: number; // 10% of salePrice (1 month base)
  monthlyPrice: number;
  unitPriceForPeriod: number;
  totalPrice: number;
  maxAvailable?: number;
}

export interface RentalQuote {
  period: PeriodBreakdown;
  items: PricedLineItem[];
  subtotal: number;
  isRobocekMember: boolean;
  discountRate: number;
  discountAmount: number;
  grandTotal: number;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Parse YYYY-MM-DD or ISO timestamp into UTC midnight ms for consistent day diffs.
 */
export function toUtcDayMs(dateInput: string | Date): number {
  if (dateInput instanceof Date) {
    return Date.UTC(
      dateInput.getUTCFullYear(),
      dateInput.getUTCMonth(),
      dateInput.getUTCDate()
    );
  }
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateInput.trim());
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]) - 1;
    const day = Number(dateOnlyMatch[3]);
    return Date.UTC(year, month, day);
  }
  const parsed = new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) {
    const now = new Date();
    return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  }
  return Date.UTC(
    parsed.getUTCFullYear(),
    parsed.getUTCMonth(),
    parsed.getUTCDate()
  );
}

/**
 * Format an ISO string or Date to YYYY-MM-DD for HTML <input type="date">.
 */
export function toDateInputValue(dateInput?: string | Date): string {
  if (!dateInput) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof dateInput === "string") {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(dateInput.trim());
    if (match) return match[1];
  }
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return toDateInputValue();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDaysToDateInput(dateInput: string, daysToAdd: number): string {
  const startMs = toUtcDayMs(dateInput);
  const target = new Date(startMs + daysToAdd * MS_PER_DAY);
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, "0");
  const d = String(target.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function roundCurrency(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export function formatCurrency(amount: number): string {
  const rounded = roundCurrency(amount);
  return `₹${rounded.toLocaleString("en-IN", {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPdfCurrency(amount: number): string {
  const rounded = roundCurrency(amount);
  return `Rs. ${rounded.toLocaleString("en-IN", {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDisplayDate(dateInput?: string): string {
  if (!dateInput) return "—";
  const ms = toUtcDayMs(dateInput);
  return new Date(ms).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Rental period pricing rules:
 * - Minimum charge (<= 30 days): 1 month = 10% of component sale_price
 * - > 30 days: 10% base + 5% for each extra week (rounded up: ceil((days - 30) / 7))
 */
export function calculatePeriodBreakdown(
  rentDate: string,
  endDate: string
): PeriodBreakdown {
  const startMs = toUtcDayMs(rentDate);
  const endMs = toUtcDayMs(endDate);
  const rawDays = Math.round((endMs - startMs) / MS_PER_DAY);
  const days = Math.max(1, rawDays);

  if (days <= 30) {
    return {
      days,
      billedMonths: 1,
      extraWeeks: 0,
      ratePercent: 10,
    };
  }

  const extraWeeks = Math.ceil((days - 30) / 7);
  const ratePercent = 10 + extraWeeks * 5;
  return {
    days,
    billedMonths: 1,
    extraWeeks,
    ratePercent,
  };
}

export function calculateRentalQuote(params: {
  rentDate: string;
  endDate: string;
  isRobocekMember: boolean;
  items: Array<{
    id: string;
    name: string;
    quantity: number;
    salePrice?: number;
    baseRentPrice?: number;
    monthlyPrice?: number;
    maxAvailable?: number;
  }>;
}): RentalQuote {
  const period = calculatePeriodBreakdown(params.rentDate, params.endDate);
  const rateMultiplier = period.ratePercent / 100;

  const pricedItems: PricedLineItem[] = params.items.map((item) => {
    const inferredSalePrice =
      typeof item.salePrice === "number" && item.salePrice > 0
        ? item.salePrice
        : (item.monthlyPrice || item.baseRentPrice || 0) * 10;

    const baseRentPrice = roundCurrency(inferredSalePrice * 0.1);
    const unitPriceForPeriod = roundCurrency(inferredSalePrice * rateMultiplier);
    const totalPrice = roundCurrency(unitPriceForPeriod * item.quantity);

    return {
      id: item.id,
      name: item.name,
      quantity: item.quantity,
      salePrice: roundCurrency(inferredSalePrice),
      baseRentPrice,
      monthlyPrice: baseRentPrice,
      unitPriceForPeriod,
      totalPrice,
      ...(item.maxAvailable !== undefined
        ? { maxAvailable: item.maxAvailable }
        : {}),
    };
  });

  const subtotal = roundCurrency(
    pricedItems.reduce((sum, item) => sum + item.totalPrice, 0)
  );
  const discountRate = params.isRobocekMember ? 0.5 : 0;
  const discountAmount = roundCurrency(subtotal * discountRate);
  const grandTotal = roundCurrency(subtotal - discountAmount);

  return {
    period,
    items: pricedItems,
    subtotal,
    isRobocekMember: params.isRobocekMember,
    discountRate,
    discountAmount,
    grandTotal,
  };
}
