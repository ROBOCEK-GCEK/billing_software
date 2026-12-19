"use client";

import { useMemo } from "react";
import {
  CheckCircle,
  FileDown,
  Plus,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { generateRentalInvoicePdf } from "@/lib/invoice-pdf";
import { formatCurrency, formatDisplayDate } from "@/lib/pricing";
import type { InventoryItem, RentalDoc } from "@/lib/types";
import { isRentalPaid } from "./BillingPanel";
import { isRentalOverdue, isRentalReturned } from "./RentalsPanel";
import { SectionHeader, SectionPanel, StatusBadge } from "./ui/Primitives";

interface OverviewPanelProps {
  inventory: InventoryItem[];
  rentals: RentalDoc[];
  inventoryLookup: Map<string, InventoryItem>;
  onNavigate: (
    tab: "initiate" | "rentals" | "inventory" | "billing"
  ) => void;
  onProcessReturn: (rental: RentalDoc) => void;
  onUpdatePayment: (rental: RentalDoc) => void;
  onAdjustStock: (item: InventoryItem) => void;
  onToast: (message: string) => void;
}

export default function OverviewPanel({
  inventory,
  rentals,
  inventoryLookup,
  onNavigate,
  onProcessReturn,
  onUpdatePayment,
  onAdjustStock,
  onToast,
}: OverviewPanelProps) {
  const metrics = useMemo(() => {
    const active = rentals.filter((r) => !isRentalReturned(r));
    const overdue = active.filter((r) => isRentalOverdue(r));

    const totalUnits = inventory.reduce((s, i) => s + i.total_qty, 0);
    const availableUnits = inventory.reduce((s, i) => s + i.available_qty, 0);
    const revenueCollected = rentals
      .filter((r) => isRentalPaid(r))
      .reduce((s, r) => s + (r.paidAmount ?? r.grandTotal ?? 0), 0);

    const lowStock = inventory
      .filter((i) => i.rentable && i.available_qty <= 2)
      .sort((a, b) => a.available_qty - b.available_qty);

    const categoryMap = new Map<
      string,
      { skus: number; total: number; available: number; damaged: number }
    >();
    inventory.forEach((item) => {
      const cat = item.category || "Uncategorized";
      const prev = categoryMap.get(cat) ?? {
        skus: 0,
        total: 0,
        available: 0,
        damaged: 0,
      };
      categoryMap.set(cat, {
        skus: prev.skus + 1,
        total: prev.total + item.total_qty,
        available: prev.available + item.available_qty,
        damaged: prev.damaged + (item.damaged_qty || 0),
      });
    });

    const categorySummary = Array.from(categoryMap.entries())
      .map(([category, data]) => {
        const rented = Math.max(
          0,
          data.total - data.available - data.damaged
        );
        const utilPct =
          data.total > 0 ? Math.round((rented / data.total) * 100) : 0;
        return { category, ...data, rented, utilPct };
      })
      .sort((a, b) => b.total - a.total);

    return {
      activeCount: active.length,
      overdueList: overdue,
      pendingReturns: active.length,
      availableUnits,
      totalUnits,
      revenueCollected,
      recentRentals: rentals.slice(0, 6),
      recentBilling: rentals.slice(0, 6),
      lowStock,
      categorySummary,
    };
  }, [inventory, rentals]);

  return (
    <div className="space-y-5">
      {/* Compact 6-Metric Operational KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Active Rentals
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono text-zinc-950">
            {metrics.activeCount}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Overdue Rentals
          </p>
          <p
            className={`mt-1 text-2xl font-semibold font-mono ${
              metrics.overdueList.length > 0
                ? "text-rose-700"
                : "text-zinc-950"
            }`}
          >
            {metrics.overdueList.length}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Pending Returns
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono text-zinc-950">
            {metrics.pendingReturns}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Available Inventory
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono text-emerald-700">
            {metrics.availableUnits}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Total Inventory Units
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono text-zinc-950">
            {metrics.totalUnits}
          </p>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Revenue Collected
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono text-zinc-950">
            {formatCurrency(metrics.revenueCollected)}
          </p>
        </div>
      </div>

      {/* Section 1: Overdue Rental Register */}
      <SectionPanel className="overflow-hidden">
        <SectionHeader
          title="1. Overdue Rental Register"
          description="Issued rentals past their expected return date requiring follow-up"
          actions={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate("initiate")}
                className="inline-flex items-center gap-1 rounded-md bg-zinc-950 hover:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Initiate Rental
              </button>
            </div>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <th className="py-2.5 px-4">Rental ID</th>
                <th className="py-2.5 px-4">Member / Student</th>
                <th className="py-2.5 px-4">Issued Components</th>
                <th className="py-2.5 px-4">Issue Date</th>
                <th className="py-2.5 px-4">Expected Return</th>
                <th className="py-2.5 px-4 text-right">Est. Amount</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {metrics.overdueList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-zinc-500">
                    No overdue rentals at this time.
                  </td>
                </tr>
              ) : (
                metrics.overdueList.slice(0, 8).map((r) => (
                  <tr
                    key={r.id}
                    className="border-l-2 border-l-rose-600 hover:bg-zinc-50"
                  >
                    <td className="py-2.5 px-4 font-mono font-semibold text-zinc-900">
                      {r.rentalId}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="font-medium text-zinc-950">
                        {r.customerName}
                      </span>{" "}
                      <span className="font-mono text-zinc-500">
                        ({r.customerContact})
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-zinc-700 max-w-[240px] truncate">
                      {r.items
                        .map((i) => `${i.name} ×${i.quantity}`)
                        .join(", ")}
                    </td>
                    <td className="py-2.5 px-4 text-zinc-600 whitespace-nowrap">
                      {formatDisplayDate(r.rentDate)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <StatusBadge variant="danger">
                        {formatDisplayDate(r.expectedReturnDate)}
                      </StatusBadge>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-zinc-950">
                      {formatCurrency(r.grandTotal)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onProcessReturn(r)}
                        className="inline-flex items-center gap-1 rounded bg-zinc-950 hover:bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Process Return
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionPanel>

      {/* Sections 2 & 3: Recent Rental Activity & Low Stock Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <SectionPanel className="xl:col-span-7 overflow-hidden">
          <SectionHeader
            title="2. Recent Rental Activity"
            description="Latest issuances and returns across the club register"
            actions={
              <button
                type="button"
                onClick={() => onNavigate("rentals")}
                className="text-xs font-medium text-zinc-700 hover:text-zinc-950 underline cursor-pointer"
              >
                Open Register
              </button>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  <th className="py-2.5 px-4">Rental ID</th>
                  <th className="py-2.5 px-4">Member</th>
                  <th className="py-2.5 px-4">Dates</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {metrics.recentRentals.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-zinc-500">
                      No rentals recorded yet.
                    </td>
                  </tr>
                ) : (
                  metrics.recentRentals.map((r) => {
                    const returned = isRentalReturned(r);
                    const overdue = isRentalOverdue(r);
                    return (
                      <tr key={r.id} className="hover:bg-zinc-50">
                        <td className="py-2.5 px-4 font-mono text-zinc-900">
                          {r.rentalId}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-zinc-950">
                            {r.customerName}
                          </div>
                          <div className="text-[11px] text-zinc-500 truncate max-w-[180px]">
                            {r.items
                              .map((i) => `${i.name} ×${i.quantity}`)
                              .join(", ")}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap text-zinc-600">
                          {formatDisplayDate(r.rentDate)} →{" "}
                          {formatDisplayDate(
                            returned ? r.actualReturnDate : r.expectedReturnDate
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-zinc-950">
                          {formatCurrency(r.grandTotal)}
                        </td>
                        <td className="py-2.5 px-4">
                          {returned ? (
                            <StatusBadge variant="success">Returned</StatusBadge>
                          ) : overdue ? (
                            <StatusBadge variant="danger">Overdue</StatusBadge>
                          ) : (
                            <StatusBadge variant="warning">Active</StatusBadge>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </SectionPanel>

        <SectionPanel className="xl:col-span-5 overflow-hidden">
          <SectionHeader
            title="3. Low Stock / Out of Stock Alerts"
            description="Rentable components with ≤ 2 units available"
            actions={
              <button
                type="button"
                onClick={() => onNavigate("inventory")}
                className="text-xs font-medium text-zinc-700 hover:text-zinc-950 underline cursor-pointer"
              >
                Manage Inventory
              </button>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  <th className="py-2.5 px-4">Component</th>
                  <th className="py-2.5 px-4 text-right">Avail / Total</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {metrics.lowStock.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-zinc-500">
                      All rentable assets have sufficient stock.
                    </td>
                  </tr>
                ) : (
                  metrics.lowStock.slice(0, 7).map((item) => (
                    <tr key={item.id} className="hover:bg-zinc-50">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-zinc-950 truncate max-w-[160px]">
                          {item.name}
                        </div>
                        <div className="text-[10px] text-zinc-500 truncate max-w-[160px]">
                          {item.category}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-zinc-900">
                        {item.available_qty} / {item.total_qty}
                      </td>
                      <td className="py-2.5 px-4">
                        {item.available_qty === 0 ? (
                          <StatusBadge variant="danger">Out</StatusBadge>
                        ) : (
                          <StatusBadge variant="warning">Low</StatusBadge>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onAdjustStock(item)}
                          className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white hover:bg-zinc-100 px-2 py-1 text-[11px] font-medium text-zinc-700 cursor-pointer"
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                          Adjust
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SectionPanel>
      </div>

      {/* Sections 4 & 5: Recent Billing Transactions & Inventory Availability Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <SectionPanel className="xl:col-span-6 overflow-hidden">
          <SectionHeader
            title="4. Recent Billing Transactions"
            description="Latest generated invoices and collection status"
            actions={
              <button
                type="button"
                onClick={() => onNavigate("billing")}
                className="text-xs font-medium text-zinc-700 hover:text-zinc-950 underline cursor-pointer"
              >
                Full Ledger
              </button>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  <th className="py-2.5 px-4">Invoice No</th>
                  <th className="py-2.5 px-4">Borrower</th>
                  <th className="py-2.5 px-4 text-right">Payable</th>
                  <th className="py-2.5 px-4">Payment</th>
                  <th className="py-2.5 px-4 text-right">Bill</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {metrics.recentBilling.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-zinc-500">
                      No billing transactions yet.
                    </td>
                  </tr>
                ) : (
                  metrics.recentBilling.map((r) => {
                    const paid = isRentalPaid(r);
                    return (
                      <tr key={r.id} className="hover:bg-zinc-50">
                        <td className="py-2.5 px-4 font-mono text-zinc-900">
                          INV-{r.rentalId}
                        </td>
                        <td className="py-2.5 px-4 text-zinc-800">
                          {r.customerName}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-semibold text-zinc-950">
                          {formatCurrency(r.grandTotal)}
                        </td>
                        <td className="py-2.5 px-4">
                          {paid ? (
                            <StatusBadge variant="success">Paid</StatusBadge>
                          ) : (
                            <StatusBadge variant="warning">Unpaid</StatusBadge>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onUpdatePayment(r)}
                              className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white hover:bg-zinc-100 px-2 py-1 text-[11px] font-medium text-zinc-700 cursor-pointer"
                            >
                              <CheckCircle className="h-3 w-3" />
                              {paid ? "Paid" : "Pay"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                generateRentalInvoicePdf(r, inventoryLookup);
                                onToast(
                                  `Downloaded Cash Bill INV-${r.rentalId}.pdf`
                                );
                              }}
                              className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white hover:bg-zinc-100 px-2 py-1 text-[11px] font-medium text-zinc-700 cursor-pointer"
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
        </SectionPanel>

        <SectionPanel className="xl:col-span-6 overflow-hidden">
          <SectionHeader
            title="5. Inventory Availability Summary"
            description="Category-wise laboratory stock allocation and utilization"
          />
          <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-zinc-50 border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4 text-right">SKUs</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-4 text-right">Avail.</th>
                  <th className="py-2.5 px-4 text-right">Out</th>
                  <th className="py-2.5 px-4 text-right">Util.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {metrics.categorySummary.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-zinc-500">
                      No inventory categories found.
                    </td>
                  </tr>
                ) : (
                  metrics.categorySummary.map((row) => (
                    <tr key={row.category} className="hover:bg-zinc-50">
                      <td className="py-2.5 px-4 font-medium text-zinc-900">
                        {row.category}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-zinc-600">
                        {row.skus}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-zinc-900">
                        {row.total}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-emerald-700 font-semibold">
                        {row.available}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-zinc-700">
                        {row.rented}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-zinc-600">
                        {row.utilPct}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SectionPanel>
      </div>
    </div>
  );
}
