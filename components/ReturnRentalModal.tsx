"use client";

import { useMemo, useState } from "react";
import { AlertCircle, FileDown, X } from "lucide-react";
import { completeRentalReturn } from "@/lib/firestore-service";
import { generateRentalInvoicePdf } from "@/lib/invoice-pdf";
import {
  calculateRentalQuote,
  formatCurrency,
  toDateInputValue,
} from "@/lib/pricing";
import type { InventoryItem, PaymentStatus, RentalDoc } from "@/lib/types";

interface ReturnRentalModalProps {
  rental: RentalDoc;
  inventoryLookup: Map<string, InventoryItem>;
  adminName?: string;
  onClose: () => void;
  onReturned: (updated: RentalDoc) => void;
}

export default function ReturnRentalModal({
  rental,
  inventoryLookup,
  adminName = "Admin",
  onClose,
  onReturned,
}: ReturnRentalModalProps) {
  const [rentDate, setRentDate] = useState(() =>
    toDateInputValue(rental.rentDate)
  );
  const [actualReturnDate, setActualReturnDate] = useState(() =>
    toDateInputValue()
  );
  const [isRobocekMember, setIsRobocekMember] = useState(
    Boolean(rental.isRobocekMember)
  );
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(
    rental.paymentStatus === "paid" ? "paid" : "paid"
  );
  const [paymentMethod, setPaymentMethod] = useState(
    rental.paymentMethod || "Cash"
  );
  const [paymentNote, setPaymentNote] = useState(rental.paymentNote || "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const quote = useMemo(
    () =>
      calculateRentalQuote({
        rentDate,
        endDate: actualReturnDate,
        isRobocekMember,
        items: rental.items.map((item) => {
          const inv = inventoryLookup.get(item.id);
          return {
            id: item.id,
            name: item.name,
            quantity: item.quantity,
            salePrice: item.salePrice ?? inv?.sale_price,
            baseRentPrice: item.baseRentPrice,
            monthlyPrice: item.monthlyPrice,
          };
        }),
      }),
    [rentDate, actualReturnDate, isRobocekMember, rental.items, inventoryLookup]
  );

  const handleConfirmReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (actualReturnDate < rentDate) {
      setError("Return date cannot be earlier than the issue date.");
      return;
    }

    setSubmitting(true);
    try {
      const updated = await completeRentalReturn({
        rental,
        rentDate,
        actualReturnDate,
        isRobocekMember,
        paymentStatus,
        paymentMethod,
        paymentDate: actualReturnDate,
        paymentNote,
        updatedBy: adminName,
        inventoryLookup,
      });
      generateRentalInvoicePdf(updated, inventoryLookup);
      onReturned(updated);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to complete return."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4">
      <div className="w-full max-w-2xl rounded-lg border border-zinc-300 bg-white text-zinc-950 shadow-xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-6 py-4">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950">
              Process Return &amp; Final Cash Bill
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5 font-mono">
              {rental.rentalId} · {rental.customerName} ({rental.customerContact})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1.5 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleConfirmReturn}
          className="p-6 space-y-5 overflow-y-auto"
        >
          {error && (
            <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Intact Date Pickers for Both Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Issue / Rent Date *
              </label>
              <input
                type="date"
                required
                value={rentDate}
                onChange={(e) => setRentDate(e.target.value)}
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Actual Return Date *
              </label>
              <input
                type="date"
                required
                min={rentDate}
                value={actualReturnDate}
                onChange={(e) => setActualReturnDate(e.target.value)}
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
              />
            </div>
          </div>

          {/* RoboceK Member 50% Discount */}
          <label className="flex items-center justify-between rounded-md border border-zinc-200 bg-zinc-50 px-4 py-3 cursor-pointer">
            <div>
              <span className="text-xs font-semibold text-zinc-950 block">
                ROBOCEK Member Discount (50% Off Total)
              </span>
              <span className="text-[11px] text-zinc-500">
                Halves the total payable amount on the final cash bill
              </span>
            </div>
            <input
              type="checkbox"
              checked={isRobocekMember}
              onChange={(e) => setIsRobocekMember(e.target.checked)}
              className="h-4 w-4 accent-zinc-950 rounded cursor-pointer"
            />
          </label>

          {/* Payment Settlement */}
          <div className="rounded-md border border-zinc-200 bg-zinc-50 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-semibold text-zinc-950 block">
                  Payment Status
                </span>
                <span className="text-[11px] text-zinc-500">
                  Record whether the rental fee has been collected
                </span>
              </div>
              <div className="inline-flex rounded-md border border-zinc-300 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setPaymentStatus("paid")}
                  className={`rounded px-3 py-1 text-xs font-medium cursor-pointer ${
                    paymentStatus === "paid"
                      ? "bg-zinc-950 text-white"
                      : "text-zinc-600 hover:text-zinc-950"
                  }`}
                >
                  Paid
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentStatus("unpaid")}
                  className={`rounded px-3 py-1 text-xs font-medium cursor-pointer ${
                    paymentStatus === "unpaid"
                      ? "bg-zinc-950 text-white"
                      : "text-zinc-600 hover:text-zinc-950"
                  }`}
                >
                  Unpaid
                </button>
              </div>
            </div>

            {paymentStatus === "paid" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-950 focus:outline-none focus:border-zinc-950"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                    Reference / Note (optional)
                  </label>
                  <input
                    type="text"
                    value={paymentNote}
                    onChange={(e) => setPaymentNote(e.target.value)}
                    placeholder="UPI ref or cash receipt"
                    className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Itemized Breakdown */}
          <div className="rounded-md border border-zinc-200 overflow-hidden">
            <div className="px-4 py-2.5 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-800">
                Component-Wise Billing ({quote.period.days} days)
              </span>
              <span className="font-mono text-zinc-700">
                {quote.period.extraWeeks === 0
                  ? "≤ 1 Month · 10% Base"
                  : `1 Mo + ${quote.period.extraWeeks} wk(s) · ${quote.period.ratePercent}%`}
              </span>
            </div>

            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-white text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  <th className="py-2 px-4">Component</th>
                  <th className="py-2 px-4 text-right">Qty</th>
                  <th className="py-2 px-4 text-right">Unit Value</th>
                  <th className="py-2 px-4 text-right">Rate</th>
                  <th className="py-2 px-4 text-right">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {quote.items.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2 px-4 font-medium text-zinc-900">
                      {item.name}
                    </td>
                    <td className="py-2 px-4 text-right font-mono text-zinc-700">
                      {item.quantity}
                    </td>
                    <td className="py-2 px-4 text-right font-mono text-zinc-600">
                      {formatCurrency(item.salePrice)}
                    </td>
                    <td className="py-2 px-4 text-right font-mono text-zinc-600">
                      {quote.period.ratePercent}%
                    </td>
                    <td className="py-2 px-4 text-right font-mono font-semibold text-zinc-950">
                      {formatCurrency(item.totalPrice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="rounded-md border border-zinc-200 bg-zinc-50 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between text-zinc-600">
              <span>Subtotal</span>
              <span className="font-mono text-zinc-900">
                {formatCurrency(quote.subtotal)}
              </span>
            </div>
            {quote.isRobocekMember && (
              <div className="flex items-center justify-between text-emerald-700">
                <span>ROBOCEK Member Discount (50%)</span>
                <span className="font-mono">
                  - {formatCurrency(quote.discountAmount)}
                </span>
              </div>
            )}
            <div className="border-t border-zinc-200 pt-2.5 flex items-center justify-between text-sm font-semibold text-zinc-950">
              <span>Final Cash Bill Payable</span>
              <span className="font-mono text-base">
                {formatCurrency(quote.grandTotal)}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 border-t border-zinc-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto rounded-md border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-md bg-zinc-950 hover:bg-zinc-800 disabled:opacity-50 px-4 py-2 text-xs font-medium text-white transition cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" />
              {submitting
                ? "Processing Return..."
                : "Confirm Return & Save PDF Invoice"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
