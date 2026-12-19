"use client";

import { useMemo, useState } from "react";
import { CheckCircle, Eye, FileDown, Search, X } from "lucide-react";
import { generateRentalInvoicePdf } from "@/lib/invoice-pdf";
import {
  calculateRentalQuote,
  formatCurrency,
  formatDisplayDate,
} from "@/lib/pricing";
import type { AdminUserProfile, InventoryItem, RentalDoc } from "@/lib/types";
import PaymentStatusModal from "./PaymentStatusModal";
import {
  PaginationBar,
  SectionHeader,
  SectionPanel,
  StatusBadge,
} from "./ui/Primitives";

interface BillingPanelProps {
  rentals: RentalDoc[];
  inventoryLookup: Map<string, InventoryItem>;
  adminProfile: AdminUserProfile;
  globalSearch?: string;
  onToast: (message: string) => void;
}

export function isRentalPaid(rental: RentalDoc): boolean {
  return rental.paymentStatus === "paid";
}

export default function BillingPanel({
  rentals,
  inventoryLookup,
  adminProfile,
  globalSearch = "",
  onToast,
}: BillingPanelProps) {
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<
    "ALL" | "PAID" | "UNPAID"
  >("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [inspectRental, setInspectRental] = useState<RentalDoc | null>(null);
  const [paymentModalRental, setPaymentModalRental] =
    useState<RentalDoc | null>(null);

  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const financialSummary = useMemo(() => {
    let totalBilled = 0;
    let amountCollected = 0;
    let outstandingBalance = 0;
    let totalDiscounts = 0;
    let paidCount = 0;
    let unpaidCount = 0;

    rentals.forEach((r) => {
      const payable = r.grandTotal || 0;
      const subtotal = r.subtotal ?? r.totalCost ?? payable;
      const discount = r.discountAmount ?? Math.max(0, subtotal - payable);
      totalBilled += payable;
      totalDiscounts += discount;
      if (isRentalPaid(r)) {
        amountCollected += r.paidAmount ?? payable;
        paidCount += 1;
      } else {
        outstandingBalance += payable;
        unpaidCount += 1;
      }
    });

    return {
      totalBilled,
      amountCollected,
      outstandingBalance,
      totalDiscounts,
      paidCount,
      unpaidCount,
    };
  }, [rentals]);

  const filtered = useMemo(() => {
    return rentals.filter((r) => {
      const paid = isRentalPaid(r);
      if (paymentFilter === "PAID" && !paid) return false;
      if (paymentFilter === "UNPAID" && paid) return false;

      if (!effectiveSearch) return true;
      return (
        r.rentalId.toLowerCase().includes(effectiveSearch) ||
        `inv-${r.rentalId}`.toLowerCase().includes(effectiveSearch) ||
        r.customerName.toLowerCase().includes(effectiveSearch) ||
        r.customerContact.toLowerCase().includes(effectiveSearch)
      );
    });
  }, [rentals, paymentFilter, effectiveSearch]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage, pageSize]);

  const inspectedQuote = useMemo(() => {
    if (!inspectRental) return null;
    const endDate =
      inspectRental.actualReturnDate ||
      inspectRental.expectedReturnDate ||
      inspectRental.rentDate;
    return calculateRentalQuote({
      rentDate: inspectRental.rentDate,
      endDate,
      isRobocekMember: Boolean(inspectRental.isRobocekMember),
      items: inspectRental.items.map((item) => {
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
    });
  }, [inspectRental, inventoryLookup]);

  return (
    <div className="space-y-5">
      {/* Financial KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Total Billed Value
          </p>
          <p className="mt-1 text-2xl font-semibold text-zinc-950 font-mono">
            {formatCurrency(financialSummary.totalBilled)}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Amount Collected ({financialSummary.paidCount})
          </p>
          <p className="mt-1 text-2xl font-semibold text-emerald-700 font-mono">
            {formatCurrency(financialSummary.amountCollected)}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Unpaid / Outstanding ({financialSummary.unpaidCount})
          </p>
          <p className="mt-1 text-2xl font-semibold text-amber-700 font-mono">
            {formatCurrency(financialSummary.outstandingBalance)}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Member Discounts Granted
          </p>
          <p className="mt-1 text-2xl font-semibold text-zinc-800 font-mono">
            {formatCurrency(financialSummary.totalDiscounts)}
          </p>
        </div>
      </div>

      {/* Ledger Table */}
      <SectionPanel className="overflow-hidden">
        <SectionHeader
          title="Billing & Cash Bill Transaction Ledger"
          description="Record and verify payment status, payment method, and download cash bills"
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50/70 px-5 py-3">
          <div className="flex items-center gap-1.5">
            {(
              [
                { key: "ALL", label: `All (${rentals.length})` },
                { key: "PAID", label: `Paid (${financialSummary.paidCount})` },
                {
                  key: "UNPAID",
                  label: `Unpaid (${financialSummary.unpaidCount})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setPaymentFilter(tab.key);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  paymentFilter === tab.key
                    ? "bg-zinc-950 text-white"
                    : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px] sm:w-80">
            <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search invoice no, rental ID, member..."
              className="w-full rounded-md border border-zinc-300 bg-white pl-8 pr-3 py-1.5 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <th className="py-2.5 px-4">Invoice / Rental ID</th>
                <th className="py-2.5 px-4">Member / Borrower</th>
                <th className="py-2.5 px-4">Rental Status</th>
                <th className="py-2.5 px-4 text-right">Subtotal</th>
                <th className="py-2.5 px-4 text-right">Discount</th>
                <th className="py-2.5 px-4 text-right">Payable</th>
                <th className="py-2.5 px-4">Payment Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-zinc-500">
                    No billing transactions match the current filter.
                  </td>
                </tr>
              ) : (
                paginated.map((r) => {
                  const paid = isRentalPaid(r);
                  const subtotal = r.subtotal ?? r.totalCost ?? r.grandTotal;
                  const discount =
                    r.discountAmount ?? Math.max(0, subtotal - r.grandTotal);

                  return (
                    <tr
                      key={r.id}
                      className="hover:bg-zinc-50/90 transition-colors"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-semibold text-zinc-950">
                          INV-{r.rentalId}
                        </div>
                        <div className="font-mono text-[10px] text-zinc-500">
                          Issued {formatDisplayDate(r.rentDate)}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-zinc-900">
                          {r.customerName}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-500">
                          {r.customerContact}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge
                          variant={
                            r.status === "returned" ? "neutral" : "warning"
                          }
                        >
                          {r.status}
                        </StatusBadge>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-zinc-700">
                        {formatCurrency(subtotal)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-700">
                        {discount > 0 ? `-${formatCurrency(discount)}` : "—"}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-zinc-950">
                        {formatCurrency(r.grandTotal)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {paid ? (
                          <div>
                            <StatusBadge variant="success">Paid</StatusBadge>
                            <div className="text-[10px] text-zinc-500 mt-0.5">
                              {r.paymentMethod || "Cash"}
                              {r.paymentDate
                                ? ` · ${formatDisplayDate(r.paymentDate)}`
                                : ""}
                            </div>
                          </div>
                        ) : (
                          <StatusBadge variant="warning">Unpaid</StatusBadge>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPaymentModalRental(r)}
                            className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                              paid
                                ? "border border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-700"
                                : "bg-zinc-950 hover:bg-zinc-800 text-white"
                            }`}
                          >
                            <CheckCircle className="h-3 w-3" />
                            {paid ? "Edit Payment" : "Mark Paid"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setInspectRental(r)}
                            className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white hover:bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-700 cursor-pointer"
                          >
                            <Eye className="h-3 w-3" />
                            Details
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              generateRentalInvoicePdf(r, inventoryLookup);
                              onToast(`Downloaded Cash Bill INV-${r.rentalId}.pdf`);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white hover:bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-700 cursor-pointer"
                          >
                            <FileDown className="h-3 w-3" />
                            PDF
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={safePage}
          pageSize={pageSize}
          totalItems={filtered.length}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      </SectionPanel>

      {/* Invoice Breakdown Modal */}
      {inspectRental && inspectedQuote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4">
          <div className="w-full max-w-2xl rounded-lg border border-zinc-300 bg-white text-zinc-950 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-6 py-4">
              <div>
                <h3 className="text-sm font-semibold text-zinc-950">
                  Invoice Breakdown — INV-{inspectRental.rentalId}
                </h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {inspectRental.customerName} · {inspectRental.customerContact}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectRental(null)}
                className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-md border border-zinc-200 bg-zinc-50 p-3.5">
                <div>
                  <span className="text-zinc-500 block">Issue Date</span>
                  <span className="font-medium text-zinc-950">
                    {formatDisplayDate(inspectRental.rentDate)}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 block">
                    {inspectRental.actualReturnDate
                      ? "Returned Date"
                      : "Expected Return"}
                  </span>
                  <span className="font-medium text-zinc-950">
                    {formatDisplayDate(
                      inspectRental.actualReturnDate ||
                        inspectRental.expectedReturnDate
                    )}
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Billed Duration</span>
                  <span className="font-mono font-medium text-zinc-950">
                    {inspectedQuote.period.days} day(s) ({inspectedQuote.period.ratePercent}%)
                  </span>
                </div>
                <div>
                  <span className="text-zinc-500 block">Payment Status</span>
                  {isRentalPaid(inspectRental) ? (
                    <StatusBadge variant="success">
                      Paid ({inspectRental.paymentMethod || "Cash"})
                    </StatusBadge>
                  ) : (
                    <StatusBadge variant="warning">Unpaid</StatusBadge>
                  )}
                </div>
              </div>

              <div className="rounded-md border border-zinc-200 overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      <th className="py-2 px-4">Component</th>
                      <th className="py-2 px-4 text-right">Qty</th>
                      <th className="py-2 px-4 text-right">Unit Value</th>
                      <th className="py-2 px-4 text-right">Rate</th>
                      <th className="py-2 px-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {inspectedQuote.items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 px-4 font-medium text-zinc-900">
                          {item.name}
                        </td>
                        <td className="py-2 px-4 text-right font-mono">
                          {item.quantity}
                        </td>
                        <td className="py-2 px-4 text-right font-mono text-zinc-600">
                          {formatCurrency(item.salePrice)}
                        </td>
                        <td className="py-2 px-4 text-right font-mono text-zinc-600">
                          {inspectedQuote.period.ratePercent}%
                        </td>
                        <td className="py-2 px-4 text-right font-mono font-semibold text-zinc-950">
                          {formatCurrency(item.totalPrice)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-md border border-zinc-200 bg-zinc-50 p-4 space-y-1.5">
                <div className="flex justify-between text-zinc-600">
                  <span>Subtotal</span>
                  <span className="font-mono text-zinc-900">
                    {formatCurrency(inspectedQuote.subtotal)}
                  </span>
                </div>
                {inspectedQuote.isRobocekMember && (
                  <div className="flex justify-between text-emerald-700">
                    <span>ROBOCEK Member Discount (50%)</span>
                    <span className="font-mono">
                      -{formatCurrency(inspectedQuote.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="border-t border-zinc-200 pt-2 flex justify-between text-sm font-semibold text-zinc-950">
                  <span>Total Payable</span>
                  <span className="font-mono">
                    {formatCurrency(inspectedQuote.grandTotal)}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] text-zinc-500">
                  <span>Payment Record</span>
                  <span className="font-mono">
                    {isRentalPaid(inspectRental)
                      ? `${formatCurrency(inspectedQuote.grandTotal)} paid via ${inspectRental.paymentMethod || "Cash"}${inspectRental.paymentDate ? ` on ${formatDisplayDate(inspectRental.paymentDate)}` : ""}`
                      : `₹0 collected / ${formatCurrency(inspectedQuote.grandTotal)} unpaid`}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2.5 border-t border-zinc-200 bg-zinc-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => {
                  const target = inspectRental;
                  setInspectRental(null);
                  setPaymentModalRental(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white hover:bg-zinc-100 px-3.5 py-2 text-xs font-medium text-zinc-800 cursor-pointer"
              >
                <CheckCircle className="h-3.5 w-3.5" />
                Update Payment Status
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInspectRental(null)}
                  className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    generateRentalInvoicePdf(inspectRental, inventoryLookup);
                    onToast(
                      `Downloaded Cash Bill INV-${inspectRental.rentalId}.pdf`
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-zinc-950 hover:bg-zinc-800 px-4 py-2 text-xs font-medium text-white cursor-pointer"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  Download PDF Invoice
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {paymentModalRental && (
        <PaymentStatusModal
          rental={paymentModalRental}
          adminProfile={adminProfile}
          onClose={() => setPaymentModalRental(null)}
          onUpdated={onToast}
        />
      )}
    </div>
  );
}
