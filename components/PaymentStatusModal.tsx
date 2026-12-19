"use client";

import { useState } from "react";
import { AlertCircle, Check, X } from "lucide-react";
import { updateRentalPayment } from "@/lib/firestore-service";
import { formatCurrency, toDateInputValue } from "@/lib/pricing";
import type { AdminUserProfile, PaymentStatus, RentalDoc } from "@/lib/types";

interface PaymentStatusModalProps {
  rental: RentalDoc;
  adminProfile: AdminUserProfile;
  onClose: () => void;
  onUpdated: (message: string) => void;
}

export default function PaymentStatusModal({
  rental,
  adminProfile,
  onClose,
  onUpdated,
}: PaymentStatusModalProps) {
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(
    rental.paymentStatus === "paid" ? "paid" : "unpaid"
  );
  const [paymentMethod, setPaymentMethod] = useState(
    rental.paymentMethod || "Cash"
  );
  const [paymentDate, setPaymentDate] = useState(() =>
    rental.paymentDate ? toDateInputValue(rental.paymentDate) : toDateInputValue()
  );
  const [paymentNote, setPaymentNote] = useState(rental.paymentNote || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await updateRentalPayment({
        rental,
        paymentStatus,
        paymentMethod,
        paymentDate,
        paymentNote,
        updatedBy: adminProfile.name || adminProfile.email || "Admin",
      });
      onUpdated(
        paymentStatus === "paid"
          ? `Marked ${rental.rentalId} as PAID (${paymentMethod}, ${formatCurrency(rental.grandTotal)}).`
          : `Marked ${rental.rentalId} as UNPAID / Pending.`
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update payment status."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4">
      <div className="w-full max-w-md rounded-lg border border-zinc-300 bg-white text-zinc-950 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950">
              Update Payment Status
            </h2>
            <p className="text-xs text-zinc-500 font-mono mt-0.5">
              INV-{rental.rentalId} · {rental.customerName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {error && (
            <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-rose-800">
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3.5 flex items-center justify-between">
            <span className="text-zinc-600">Total Bill Amount</span>
            <span className="text-base font-mono font-semibold text-zinc-950">
              {formatCurrency(rental.grandTotal)}
            </span>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1.5">
              Payment Status
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPaymentStatus("paid")}
                className={`rounded-md border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                  paymentStatus === "paid"
                    ? "border-zinc-950 bg-zinc-950 text-white"
                    : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                Paid / Settled
              </button>
              <button
                type="button"
                onClick={() => setPaymentStatus("unpaid")}
                className={`rounded-md border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                  paymentStatus === "unpaid"
                    ? "border-zinc-950 bg-zinc-950 text-white"
                    : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                }`}
              >
                Unpaid / Pending
              </button>
            </div>
          </div>

          {paymentStatus === "paid" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-950 focus:outline-none focus:border-zinc-950"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-950 focus:outline-none focus:border-zinc-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Reference / Receipt Note (optional)
                </label>
                <input
                  type="text"
                  value={paymentNote}
                  onChange={(e) => setPaymentNote(e.target.value)}
                  placeholder="e.g. UPI Ref #123456 or cash received by admin"
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
                />
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-zinc-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-md bg-zinc-950 hover:bg-zinc-800 disabled:opacity-50 px-4 py-2 text-xs font-medium text-white cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              {saving ? "Saving..." : "Save Payment Status"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
