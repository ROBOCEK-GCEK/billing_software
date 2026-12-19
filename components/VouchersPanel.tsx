"use client";

import { useMemo, useState } from "react";
import { AlertCircle, CheckCircle, FileDown, Search } from "lucide-react";
import { createCashVoucher } from "@/lib/firestore-service";
import {
  formatCurrency,
  formatDisplayDate,
  toDateInputValue,
} from "@/lib/pricing";
import type {
  AdminUserProfile,
  CashTransactionDoc,
  PaymentStatus,
} from "@/lib/types";
import { generateCashTransactionPdf } from "@/lib/voucher-pdf";
import CashPaymentModal from "./CashPaymentModal";
import {
  PaginationBar,
  SectionHeader,
  SectionPanel,
  StatusBadge,
} from "./ui/Primitives";

interface VouchersPanelProps {
  transactions: CashTransactionDoc[];
  adminProfile: AdminUserProfile;
  onToast: (message: string) => void;
}

export default function VouchersPanel({
  transactions,
  adminProfile,
  onToast,
}: VouchersPanelProps) {
  const [voucherType, setVoucherType] = useState<
    "prize_money" | "talk_remuneration"
  >("prize_money");

  // Shared fields
  const [partyName, setPartyName] = useState("");
  const [partyContact, setPartyContact] = useState("");
  const [partyDetail, setPartyDetail] = useState("");
  const [transactionDate, setTransactionDate] = useState(() =>
    toDateInputValue()
  );
  const [amount, setAmount] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("paid");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [paymentNote, setPaymentNote] = useState("");
  const [notes, setNotes] = useState("");

  // Prize money specific
  const [eventName, setEventName] = useState("");
  const [prizePosition, setPrizePosition] = useState("1st Prize");

  // Talk session specific
  const [sessionTopic, setSessionTopic] = useState("");
  const [sessionDuration, setSessionDuration] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Register filters
  const [filterType, setFilterType] = useState<
    "ALL" | "prize_money" | "talk_remuneration"
  >("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [editingPaymentTx, setEditingPaymentTx] =
    useState<CashTransactionDoc | null>(null);

  const isPrize = voucherType === "prize_money";

  const vouchers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (t.type !== "prize_money" && t.type !== "talk_remuneration") {
        return false;
      }
      if (filterType !== "ALL" && t.type !== filterType) return false;
      if (!q) return true;
      return (
        t.voucherId.toLowerCase().includes(q) ||
        t.partyName.toLowerCase().includes(q) ||
        (t.eventName || "").toLowerCase().includes(q) ||
        (t.sessionTopic || "").toLowerCase().includes(q)
      );
    });
  }, [transactions, filterType, search]);

  const summary = useMemo(() => {
    let prizeTotal = 0;
    let talkTotal = 0;
    let unpaidCount = 0;
    transactions.forEach((t) => {
      if (t.type === "prize_money") prizeTotal += t.grandTotal;
      else if (t.type === "talk_remuneration") talkTotal += t.grandTotal;
      else return;
      if (t.paymentStatus !== "paid") unpaidCount += 1;
    });
    return { prizeTotal, talkTotal, unpaidCount };
  }, [transactions]);

  const totalPages = Math.max(1, Math.ceil(vouchers.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return vouchers.slice(start, start + pageSize);
  }, [vouchers, safePage, pageSize]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const numericAmount = Number(amount);

    if (!partyName.trim()) {
      setError(
        isPrize
          ? "Prize recipient name is required."
          : "Speaker / resource person name is required."
      );
      return;
    }
    if (isPrize && !eventName.trim()) {
      setError("Event / competition name is required.");
      return;
    }
    if (!isPrize && !sessionTopic.trim()) {
      setError("Talk session / workshop topic is required.");
      return;
    }
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      setError("Enter a valid positive amount.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createCashVoucher({
        type: voucherType,
        partyName,
        partyContact,
        partyDetail,
        ...(isPrize
          ? { eventName, prizePosition }
          : { sessionTopic, sessionDuration }),
        transactionDate,
        amount: numericAmount,
        paymentStatus,
        paymentMethod,
        paymentNote,
        issuedBy: adminProfile.name || adminProfile.email || "Admin",
        notes,
      });

      generateCashTransactionPdf(created);
      setPartyName("");
      setPartyContact("");
      setPartyDetail("");
      setAmount("");
      setPaymentNote("");
      setNotes("");
      setEventName("");
      setSessionTopic("");
      setSessionDuration("");
      onToast(
        `${isPrize ? "Prize Money" : "Talk Remuneration"} voucher ${created.voucherId} created & PDF downloaded.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create cash voucher."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Compact Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Prize Money Disbursed
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono text-zinc-950">
            {formatCurrency(summary.prizeTotal)}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Talk Session Remunerations
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono text-zinc-950">
            {formatCurrency(summary.talkTotal)}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-4">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Pending / Unpaid Vouchers
          </p>
          <p className="mt-1 text-2xl font-semibold font-mono text-amber-700">
            {summary.unpaidCount}
          </p>
        </div>
      </div>

      {/* Voucher Creation Form */}
      <SectionPanel>
        <SectionHeader
          title="Issue Cash Bill / Disbursement Voucher"
          description="Generate printable ROBOCEK PDF vouchers for event prize money or talk session remuneration"
          actions={
            <div className="inline-flex rounded-md border border-zinc-300 bg-zinc-50 p-1">
              <button
                type="button"
                onClick={() => {
                  setVoucherType("prize_money");
                  setError(null);
                }}
                className={`rounded px-3 py-1 text-xs font-medium cursor-pointer ${
                  isPrize
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-700 hover:text-zinc-950"
                }`}
              >
                Prize Money Bill
              </button>
              <button
                type="button"
                onClick={() => {
                  setVoucherType("talk_remuneration");
                  setError(null);
                }}
                className={`rounded px-3 py-1 text-xs font-medium cursor-pointer ${
                  !isPrize
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-700 hover:text-zinc-950"
                }`}
              >
                Talk Session Remuneration
              </button>
            </div>
          }
        />

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {error && (
            <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-rose-800">
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block font-medium text-zinc-700 mb-1">
                {isPrize
                  ? "Recipient / Team Lead Name *"
                  : "Speaker / Resource Person *"}
              </label>
              <input
                type="text"
                required
                value={partyName}
                onChange={(e) => setPartyName(e.target.value)}
                placeholder={isPrize ? "Winner full name" : "Speaker full name"}
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
              />
            </div>

            <div>
              <label className="block font-medium text-zinc-700 mb-1">
                Contact Phone / Email
              </label>
              <input
                type="text"
                value={partyContact}
                onChange={(e) => setPartyContact(e.target.value)}
                placeholder="Phone or email"
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
              />
            </div>

            <div>
              <label className="block font-medium text-zinc-700 mb-1">
                {isPrize
                  ? "College / Department"
                  : "Designation / Organization"}
              </label>
              <input
                type="text"
                value={partyDetail}
                onChange={(e) => setPartyDetail(e.target.value)}
                placeholder={
                  isPrize ? "e.g. GCE Kannur · ECE" : "e.g. Robotics Engineer"
                }
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
              />
            </div>

            {isPrize ? (
              <>
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">
                    Event / Competition Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={eventName}
                    onChange={(e) => setEventName(e.target.value)}
                    placeholder="e.g. RoboWar 2026"
                    className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
                  />
                </div>
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">
                    Prize Position *
                  </label>
                  <input
                    type="text"
                    required
                    value={prizePosition}
                    onChange={(e) => setPrizePosition(e.target.value)}
                    placeholder="1st Prize / 2nd Prize"
                    className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">
                    Talk / Workshop Topic *
                  </label>
                  <input
                    type="text"
                    required
                    value={sessionTopic}
                    onChange={(e) => setSessionTopic(e.target.value)}
                    placeholder="e.g. ROS2 Navigation Stack"
                    className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
                  />
                </div>
                <div>
                  <label className="block font-medium text-zinc-700 mb-1">
                    Session Duration
                  </label>
                  <input
                    type="text"
                    value={sessionDuration}
                    onChange={(e) => setSessionDuration(e.target.value)}
                    placeholder="e.g. 2 Hours / Full Day"
                    className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block font-medium text-zinc-700 mb-1">
                {isPrize ? "Prize Amount (INR) *" : "Remuneration Amount (INR) *"}
              </label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 2500"
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm font-mono text-zinc-950 focus:outline-none focus:border-zinc-950"
              />
            </div>

            <div>
              <label className="block font-medium text-zinc-700 mb-1">
                {isPrize ? "Disbursement Date *" : "Session / Payment Date *"}
              </label>
              <input
                type="date"
                required
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
              />
            </div>

            <div>
              <label className="block font-medium text-zinc-700 mb-1">
                Payment Status &amp; Method
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={paymentStatus}
                  onChange={(e) =>
                    setPaymentStatus(e.target.value as PaymentStatus)
                  }
                  className="flex-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-950"
                >
                  <option value="paid">Paid</option>
                  <option value="unpaid">Unpaid / Pending</option>
                </select>
                {paymentStatus === "paid" && (
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="flex-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-950"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                )}
              </div>
            </div>

            <div>
              <label className="block font-medium text-zinc-700 mb-1">
                Payment Ref / Remarks
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="UPI ID, receipt note, or remarks"
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
              />
            </div>
          </div>

          <div className="flex items-center justify-end border-t border-zinc-200 pt-4">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-md bg-zinc-950 hover:bg-zinc-800 disabled:opacity-50 px-4 py-2 text-xs font-medium text-white cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" />
              {submitting
                ? "Generating Voucher..."
                : isPrize
                ? "Create Prize Cash Bill & Download PDF"
                : "Create Talk Remuneration Bill & Download PDF"}
            </button>
          </div>
        </form>
      </SectionPanel>

      {/* Voucher Register */}
      <SectionPanel className="overflow-hidden">
        <SectionHeader
          title="Prize Money & Remuneration Voucher Register"
          description="All prize disbursements and speaker honorarium vouchers"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { key: "ALL", label: "All" },
                  { key: "prize_money", label: "Prize Money" },
                  { key: "talk_remuneration", label: "Talk Sessions" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setFilterType(tab.key);
                    setPage(1);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    filterType === tab.key
                      ? "bg-zinc-950 text-white"
                      : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search vouchers..."
                  className="rounded-md border border-zinc-300 bg-white pl-8 pr-3 py-1 text-xs text-zinc-950 focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <th className="py-2.5 px-4">Voucher No</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Recipient / Speaker</th>
                <th className="py-2.5 px-4">Event / Topic</th>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
                <th className="py-2.5 px-4">Payment</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-zinc-500">
                    No prize money or remuneration vouchers recorded yet.
                  </td>
                </tr>
              ) : (
                paginated.map((tx) => (
                  <tr key={tx.id} className="hover:bg-zinc-50">
                    <td className="py-2.5 px-4 font-mono font-semibold text-zinc-900">
                      {tx.voucherId}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusBadge variant="neutral">
                        {tx.type === "prize_money"
                          ? "Prize Money"
                          : "Talk Session"}
                      </StatusBadge>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-zinc-950">
                        {tx.partyName}
                      </div>
                      {tx.partyDetail && (
                        <div className="text-[11px] text-zinc-500">
                          {tx.partyDetail}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-zinc-700">
                      {tx.type === "prize_money"
                        ? `${tx.eventName || "—"} (${tx.prizePosition || ""})`
                        : `${tx.sessionTopic || "—"}${tx.sessionDuration ? ` · ${tx.sessionDuration}` : ""}`}
                    </td>
                    <td className="py-2.5 px-4 text-zinc-600 whitespace-nowrap">
                      {formatDisplayDate(tx.transactionDate)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-zinc-950">
                      {formatCurrency(tx.grandTotal)}
                    </td>
                    <td className="py-2.5 px-4">
                      {tx.paymentStatus === "paid" ? (
                        <StatusBadge variant="success">
                          Paid ({tx.paymentMethod || "Cash"})
                        </StatusBadge>
                      ) : (
                        <StatusBadge variant="warning">Unpaid</StatusBadge>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingPaymentTx(tx)}
                          className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white hover:bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-700 cursor-pointer"
                        >
                          <CheckCircle className="h-3 w-3" />
                          {tx.paymentStatus === "paid" ? "Paid" : "Pay"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            generateCashTransactionPdf(tx);
                            onToast(`Downloaded RoboceK_${tx.voucherId}.pdf`);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white hover:bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-700 cursor-pointer"
                        >
                          <FileDown className="h-3 w-3" />
                          PDF
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={safePage}
          pageSize={pageSize}
          totalItems={vouchers.length}
          onPageChange={setPage}
          onPageSizeChange={(s) => {
            setPageSize(s);
            setPage(1);
          }}
        />
      </SectionPanel>

      {editingPaymentTx && (
        <CashPaymentModal
          transaction={editingPaymentTx}
          onClose={() => setEditingPaymentTx(null)}
          onUpdated={onToast}
        />
      )}
    </div>
  );
}
