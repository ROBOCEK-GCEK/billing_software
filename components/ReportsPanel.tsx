"use client";

import { useMemo } from "react";
import { Download } from "lucide-react";
import { formatCurrency } from "@/lib/pricing";
import type {
  CashTransactionDoc,
  InventoryItem,
  RentalDoc,
} from "@/lib/types";
import { isRentalPaid } from "./BillingPanel";
import { isRentalOverdue, isRentalReturned } from "./RentalsPanel";
import { SectionHeader, SectionPanel } from "./ui/Primitives";

interface ReportsPanelProps {
  inventory: InventoryItem[];
  rentals: RentalDoc[];
  cashTransactions?: CashTransactionDoc[];
  onToast: (message: string) => void;
}

function downloadCsv(filename: string, headers: string[], rows: string[][]) {
  const escapeCell = (val: string) => {
    const str = String(val ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [
    headers.map(escapeCell).join(","),
    ...rows.map((r) => r.map(escapeCell).join(",")),
  ].join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPanel({
  inventory,
  rentals,
  cashTransactions = [],
  onToast,
}: ReportsPanelProps) {
  const monthlySummary = useMemo(() => {
    const map = new Map<
      string,
      {
        month: string;
        issuedCount: number;
        returnedCount: number;
        overdueCount: number;
        billedTotal: number;
        collectedTotal: number;
      }
    >();

    rentals.forEach((r) => {
      const month = (r.rentDate || "").slice(0, 7) || "Unknown";
      const prev = map.get(month) ?? {
        month,
        issuedCount: 0,
        returnedCount: 0,
        overdueCount: 0,
        billedTotal: 0,
        collectedTotal: 0,
      };
      const returned = isRentalReturned(r);
      const overdue = isRentalOverdue(r);
      const paid = isRentalPaid(r);
      prev.issuedCount += 1;
      if (returned) {
        prev.returnedCount += 1;
      }
      if (paid) {
        prev.collectedTotal += r.paidAmount ?? r.grandTotal ?? 0;
      }
      if (overdue) prev.overdueCount += 1;
      prev.billedTotal += r.grandTotal || 0;
      map.set(month, prev);
    });

    return Array.from(map.values()).sort((a, b) =>
      b.month.localeCompare(a.month)
    );
  }, [rentals]);

  const topComponents = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; rentalCount: number; unitsIssued: number; revenue: number }
    >();
    rentals.forEach((r) => {
      r.items.forEach((item) => {
        const prev = map.get(item.id) ?? {
          id: item.id,
          name: item.name,
          rentalCount: 0,
          unitsIssued: 0,
          revenue: 0,
        };
        prev.rentalCount += 1;
        prev.unitsIssued += item.quantity;
        prev.revenue += item.totalPrice || 0;
        map.set(item.id, prev);
      });
    });
    return Array.from(map.values())
      .sort((a, b) => b.unitsIssued - a.unitsIssued)
      .slice(0, 15);
  }, [rentals]);

  const exportInventoryCsv = () => {
    downloadCsv(
      "robocek_inventory_register.csv",
      [
        "Doc ID",
        "Component Name",
        "Category",
        "Total Stock",
        "Available Qty",
        "Damaged Qty",
        "Unit Price (INR)",
        "1-Mo Base Rent (INR)",
        "Rentable",
      ],
      inventory.map((i) => [
        i.id,
        i.name,
        i.category,
        String(i.total_qty),
        String(i.available_qty),
        String(i.damaged_qty || 0),
        String(i.sale_price),
        String(i.sale_price * 0.1),
        i.rentable ? "Yes" : "No",
      ])
    );
    onToast("Exported robocek_inventory_register.csv");
  };

  const exportRentalsCsv = () => {
    downloadCsv(
      "robocek_rental_register.csv",
      [
        "Rental ID",
        "Member Name",
        "Contact",
        "Issue Date",
        "Expected Return",
        "Actual Return",
        "RoboceK Member",
        "Subtotal (INR)",
        "Discount (INR)",
        "Total Payable (INR)",
        "Rental Status",
        "Payment Status",
        "Payment Method",
        "Payment Date",
        "Items",
      ],
      rentals.map((r) => [
        r.rentalId,
        r.customerName,
        r.customerContact,
        r.rentDate,
        r.expectedReturnDate,
        r.actualReturnDate || "",
        r.isRobocekMember ? "Yes" : "No",
        String(r.subtotal ?? r.totalCost ?? r.grandTotal),
        String(r.discountAmount ?? 0),
        String(r.grandTotal),
        r.status,
        r.paymentStatus === "paid" ? "Paid" : "Unpaid",
        r.paymentMethod || "",
        r.paymentDate || "",
        r.items.map((i) => `${i.name} x${i.quantity}`).join("; "),
      ])
    );
    onToast("Exported robocek_rental_register.csv");
  };

  const exportCashTransactionsCsv = () => {
    downloadCsv(
      "robocek_cash_vouchers_trade.csv",
      [
        "Voucher ID",
        "Type",
        "Party Name",
        "Contact",
        "Details / Event / Topic",
        "Date",
        "Subtotal (INR)",
        "Discount (INR)",
        "Total (INR)",
        "Payment Status",
        "Payment Method",
        "Issued By",
      ],
      cashTransactions.map((t) => [
        t.voucherId,
        t.type,
        t.partyName,
        t.partyContact || "",
        t.eventName || t.sessionTopic || t.partyDetail || "",
        t.transactionDate,
        String(t.subtotal),
        String(t.discountAmount),
        String(t.grandTotal),
        t.paymentStatus,
        t.paymentMethod || "",
        t.issuedBy,
      ])
    );
    onToast("Exported robocek_cash_vouchers_trade.csv");
  };

  return (
    <div className="space-y-5">
      {/* CSV Export Panel */}
      <SectionPanel>
        <SectionHeader
          title="Audit & Register CSV Exports"
          description="Download live snapshots of Firestore registers for club accounting and lab audits"
        />
        <div className="p-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={exportInventoryCsv}
            className="inline-flex items-center gap-2 rounded-md border border-zinc-300 bg-white hover:bg-zinc-100 px-3.5 py-2 text-xs font-medium text-zinc-800 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export Inventory Register ({inventory.length} SKUs)
          </button>
          <button
            type="button"
            onClick={exportRentalsCsv}
            className="inline-flex items-center gap-2 rounded-md bg-zinc-950 hover:bg-zinc-800 px-3.5 py-2 text-xs font-medium text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export Rental &amp; Billing Register ({rentals.length} records)
          </button>
          <button
            type="button"
            onClick={exportCashTransactionsCsv}
            className="inline-flex items-center gap-2 rounded-md border border-zinc-300 bg-white hover:bg-zinc-100 px-3.5 py-2 text-xs font-medium text-zinc-800 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export Sales, Purchases &amp; Vouchers ({cashTransactions.length})
          </button>
        </div>
      </SectionPanel>

      {/* Monthly Financial & Rental Summary */}
      <SectionPanel className="overflow-hidden">
        <SectionHeader
          title="Monthly Rental & Collection Summary"
          description="Aggregated issuance volume, return completion, and collected INR revenue"
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <th className="py-2.5 px-4">Month</th>
                <th className="py-2.5 px-4 text-right">Rentals Issued</th>
                <th className="py-2.5 px-4 text-right">Returned</th>
                <th className="py-2.5 px-4 text-right">Overdue</th>
                <th className="py-2.5 px-4 text-right">Total Billed</th>
                <th className="py-2.5 px-4 text-right">Collected</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {monthlySummary.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-zinc-500">
                    No monthly data available yet.
                  </td>
                </tr>
              ) : (
                monthlySummary.map((row) => (
                  <tr key={row.month} className="hover:bg-zinc-50">
                    <td className="py-2.5 px-4 font-mono font-semibold text-zinc-900">
                      {row.month}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {row.issuedCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-emerald-700">
                      {row.returnedCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-rose-700">
                      {row.overdueCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-zinc-900">
                      {formatCurrency(row.billedTotal)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-zinc-950">
                      {formatCurrency(row.collectedTotal)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionPanel>

      {/* Most Rented Components */}
      <SectionPanel className="overflow-hidden">
        <SectionHeader
          title="Most Issued Components"
          description="Cumulative component demand ranked by issued units"
        />
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <th className="py-2.5 px-4">Component</th>
                <th className="py-2.5 px-4">Asset ID</th>
                <th className="py-2.5 px-4 text-right">Rental Orders</th>
                <th className="py-2.5 px-4 text-right">Units Issued</th>
                <th className="py-2.5 px-4 text-right">Gross Line Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {topComponents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-zinc-500">
                    No component issuance history available yet.
                  </td>
                </tr>
              ) : (
                topComponents.map((c) => (
                  <tr key={c.id} className="hover:bg-zinc-50">
                    <td className="py-2.5 px-4 font-medium text-zinc-950">
                      {c.name}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-zinc-500">
                      {c.id}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {c.rentalCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-zinc-950">
                      {c.unitsIssued}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-zinc-800">
                      {formatCurrency(c.revenue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionPanel>
    </div>
  );
}
