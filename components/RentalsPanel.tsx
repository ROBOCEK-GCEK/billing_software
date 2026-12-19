"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpDown,
  CheckCircle,
  FileDown,
  RotateCcw,
  Search,
} from "lucide-react";
import { generateRentalInvoicePdf } from "@/lib/invoice-pdf";
import {
  calculatePeriodBreakdown,
  formatCurrency,
  formatDisplayDate,
  toUtcDayMs,
} from "@/lib/pricing";
import type { AdminUserProfile, InventoryItem, RentalDoc } from "@/lib/types";
import { isRentalPaid } from "./BillingPanel";
import PaymentStatusModal from "./PaymentStatusModal";
import ReturnRentalModal from "./ReturnRentalModal";
import {
  PaginationBar,
  SectionHeader,
  SectionPanel,
  StatusBadge,
} from "./ui/Primitives";

interface RentalsPanelProps {
  rentals: RentalDoc[];
  inventoryLookup: Map<string, InventoryItem>;
  adminProfile: AdminUserProfile;
  globalSearch?: string;
  onToast: (message: string) => void;
}

export function isRentalReturned(rental: RentalDoc): boolean {
  return rental.status.toLowerCase() === "returned";
}

export function isRentalOverdue(rental: RentalDoc): boolean {
  if (isRentalReturned(rental)) return false;
  if (!rental.expectedReturnDate) return false;
  const todayMs = toUtcDayMs(new Date());
  const expectedMs = toUtcDayMs(rental.expectedReturnDate);
  return expectedMs < todayMs;
}

type SortKey = "rentDate" | "expectedReturnDate" | "customerName" | "grandTotal";

export default function RentalsPanel({
  rentals,
  inventoryLookup,
  adminProfile,
  globalSearch = "",
  onToast,
}: RentalsPanelProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "ACTIVE" | "OVERDUE" | "RETURNED"
  >("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("rentDate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const [returningRental, setReturningRental] = useState<RentalDoc | null>(
    null
  );
  const [paymentModalRental, setPaymentModalRental] =
    useState<RentalDoc | null>(null);

  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const counts = useMemo(() => {
    let active = 0;
    let overdue = 0;
    let returned = 0;
    rentals.forEach((r) => {
      if (isRentalReturned(r)) returned += 1;
      else {
        active += 1;
        if (isRentalOverdue(r)) overdue += 1;
      }
    });
    return { all: rentals.length, active, overdue, returned };
  }, [rentals]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "customerName" ? "asc" : "desc");
    }
    setPage(1);
  };

  const filteredAndSorted = useMemo(() => {
    const list = rentals.filter((r) => {
      const returned = isRentalReturned(r);
      const overdue = isRentalOverdue(r);

      if (statusFilter === "ACTIVE" && returned) return false;
      if (statusFilter === "OVERDUE" && !overdue) return false;
      if (statusFilter === "RETURNED" && !returned) return false;

      if (!effectiveSearch) return true;
      const matchesMeta =
        r.rentalId.toLowerCase().includes(effectiveSearch) ||
        r.customerName.toLowerCase().includes(effectiveSearch) ||
        r.customerContact.toLowerCase().includes(effectiveSearch);
      const matchesItems = r.items.some((item) =>
        item.name.toLowerCase().includes(effectiveSearch)
      );
      return matchesMeta || matchesItems;
    });

    list.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "rentDate":
          cmp =
            new Date(a.rentDate || 0).getTime() -
            new Date(b.rentDate || 0).getTime();
          break;
        case "expectedReturnDate":
          cmp =
            new Date(a.expectedReturnDate || 0).getTime() -
            new Date(b.expectedReturnDate || 0).getTime();
          break;
        case "customerName":
          cmp = a.customerName.localeCompare(b.customerName);
          break;
        case "grandTotal":
          cmp = (a.grandTotal || 0) - (b.grandTotal || 0);
          break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return list;
  }, [rentals, effectiveSearch, statusFilter, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredAndSorted.slice(start, start + pageSize);
  }, [filteredAndSorted, safePage, pageSize]);

  return (
    <div className="space-y-4">
      <SectionPanel className="overflow-hidden">
        <SectionHeader
          title="Rental & Return Register"
          description="Track active issuances, overdue items, return processing, and cash bills"
        />

        {/* Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50/70 px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: "ALL", label: `All (${counts.all})` },
                { key: "ACTIVE", label: `Active (${counts.active})` },
                { key: "OVERDUE", label: `Overdue (${counts.overdue})` },
                { key: "RETURNED", label: `Returned (${counts.returned})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.key);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  statusFilter === tab.key
                    ? "bg-zinc-950 text-white"
                    : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px] lg:w-80">
            <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search rental ID, borrower, component..."
              className="w-full rounded-md border border-zinc-300 bg-white pl-8 pr-3 py-1.5 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
            />
          </div>
        </div>

        {/* Register Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <th className="py-2.5 px-4">Rental ID</th>
                <th className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort("customerName")}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                  >
                    Member / Student <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4">Issued Components</th>
                <th className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort("rentDate")}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                  >
                    Issue Date <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort("expectedReturnDate")}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                  >
                    Return Date <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4">Duration</th>
                <th className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("grandTotal")}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                  >
                    Amount <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4">Rental Status</th>
                <th className="py-2.5 px-4">Payment</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 text-xs">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-zinc-500">
                    No rental records found.
                  </td>
                </tr>
              ) : (
                paginated.map((rental) => {
                  const returned = isRentalReturned(rental);
                  const overdue = isRentalOverdue(rental);
                  const period = calculatePeriodBreakdown(
                    rental.rentDate,
                    returned && rental.actualReturnDate
                      ? rental.actualReturnDate
                      : rental.expectedReturnDate || rental.rentDate
                  );

                  return (
                    <tr
                      key={rental.id}
                      className={`hover:bg-zinc-50/90 transition-colors align-top ${
                        overdue ? "border-l-2 border-l-rose-600" : ""
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-semibold text-zinc-900">
                          {rental.rentalId}
                        </div>
                        <div className="text-[10px] text-zinc-500 mt-0.5">
                          by {rental.issuedBy || "Admin"}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-zinc-950">
                          {rental.customerName || "Unknown"}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-500">
                          {rental.customerContact}
                        </div>
                        {rental.isRobocekMember && (
                          <StatusBadge variant="info" className="mt-1">
                            ROBOCEK -50%
                          </StatusBadge>
                        )}
                      </td>

                      <td className="py-3 px-4 max-w-[240px]">
                        <ul className="space-y-0.5">
                          {rental.items.map((item, idx) => (
                            <li
                              key={`${rental.id}-${item.id}-${idx}`}
                              className="text-zinc-800"
                            >
                              {item.name}{" "}
                              <span className="font-mono text-zinc-500">
                                ×{item.quantity}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-zinc-700">
                        {formatDisplayDate(rental.rentDate)}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-zinc-800">
                          {formatDisplayDate(
                            returned
                              ? rental.actualReturnDate
                              : rental.expectedReturnDate
                          )}
                        </div>
                        <div className="text-[10px] text-zinc-400">
                          {returned ? "Actual return" : "Expected"}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap font-mono text-zinc-700">
                        <div>{rental.rentalDays ?? period.days}d</div>
                        {(rental.extraWeeks ?? period.extraWeeks) > 0 && (
                          <div className="text-[10px] text-zinc-500">
                            +{rental.extraWeeks ?? period.extraWeeks} wk
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="font-mono font-semibold text-zinc-950">
                          {formatCurrency(rental.grandTotal)}
                        </div>
                        {rental.isRobocekMember &&
                          rental.subtotal !== undefined && (
                            <div className="font-mono text-[10px] text-zinc-400 line-through">
                              {formatCurrency(rental.subtotal)}
                            </div>
                          )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {returned ? (
                          <StatusBadge variant="success">Returned</StatusBadge>
                        ) : overdue ? (
                          <StatusBadge variant="danger">Overdue</StatusBadge>
                        ) : (
                          <StatusBadge variant="warning">Active</StatusBadge>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {isRentalPaid(rental) ? (
                          <div>
                            <StatusBadge variant="success">Paid</StatusBadge>
                            {rental.paymentMethod && (
                              <div className="text-[10px] text-zinc-500 mt-0.5">
                                {rental.paymentMethod}
                              </div>
                            )}
                          </div>
                        ) : (
                          <StatusBadge variant="warning">Unpaid</StatusBadge>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {!returned && (
                            <button
                              type="button"
                              onClick={() => setReturningRental(rental)}
                              className="inline-flex items-center gap-1 rounded bg-zinc-950 hover:bg-zinc-800 px-2.5 py-1 text-[11px] font-medium text-white transition cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Return
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPaymentModalRental(rental)}
                            className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white hover:bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition cursor-pointer"
                            title="Update payment status"
                          >
                            <CheckCircle className="h-3 w-3" />
                            {isRentalPaid(rental) ? "Paid" : "Pay"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              generateRentalInvoicePdf(rental, inventoryLookup);
                              onToast(
                                `Downloaded Cash Bill PDF for ${rental.rentalId}.`
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white hover:bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition cursor-pointer"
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
          totalItems={filteredAndSorted.length}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      </SectionPanel>

      {returningRental && (
        <ReturnRentalModal
          rental={returningRental}
          inventoryLookup={inventoryLookup}
          adminName={adminProfile.name || adminProfile.email || "Admin"}
          onClose={() => setReturningRental(null)}
          onReturned={(updated) => {
            onToast(
              `Processed return for ${updated.rentalId}, restored stock, and saved PDF cash bill.`
            );
          }}
        />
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
