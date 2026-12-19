"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle,
  FileDown,
  Minus,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { recordComponentTrade } from "@/lib/firestore-service";
import {
  formatCurrency,
  formatDisplayDate,
  roundCurrency,
  toDateInputValue,
} from "@/lib/pricing";
import type {
  AdminUserProfile,
  CashTransactionDoc,
  InventoryItem,
  PaymentStatus,
  TradeLineItem,
} from "@/lib/types";
import { generateCashTransactionPdf } from "@/lib/voucher-pdf";
import CashPaymentModal from "./CashPaymentModal";
import {
  PaginationBar,
  SectionHeader,
  SectionPanel,
  StatusBadge,
} from "./ui/Primitives";

interface ComponentTradePanelProps {
  inventory: InventoryItem[];
  transactions: CashTransactionDoc[];
  adminProfile: AdminUserProfile;
  onToast: (message: string) => void;
}

interface CartRow {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unitPrice: number;
  maxAvailable?: number;
  isUnlisted?: boolean;
  salePrice?: number;
}

export default function ComponentTradePanel({
  inventory,
  transactions,
  adminProfile,
  onToast,
}: ComponentTradePanelProps) {
  const [tradeMode, setTradeMode] = useState<
    "component_sale" | "component_purchase"
  >("component_sale");

  const [partyName, setPartyName] = useState("");
  const [partyContact, setPartyContact] = useState("");
  const [partyDetail, setPartyDetail] = useState("");
  const [transactionDate, setTransactionDate] = useState(() =>
    toDateInputValue()
  );
  const [discountInput, setDiscountInput] = useState("0");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("paid");
  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [notes, setNotes] = useState("");

  const [search, setSearch] = useState("");
  const [cartRows, setCartRows] = useState<CartRow[]>([]);

  const [showUnlisted, setShowUnlisted] = useState(false);
  const [unlistedName, setUnlistedName] = useState("");
  const [unlistedCategory, setUnlistedCategory] = useState("");
  const [unlistedUnitPrice, setUnlistedUnitPrice] = useState("");
  const [unlistedCatalogPrice, setUnlistedCatalogPrice] = useState("");
  const [unlistedQty, setUnlistedQty] = useState("1");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [historyFilter, setHistoryFilter] = useState<
    "ALL" | "component_sale" | "component_purchase"
  >("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [editingPaymentTx, setEditingPaymentTx] =
    useState<CashTransactionDoc | null>(null);

  const isSale = tradeMode === "component_sale";

  const filteredInventory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter(
      (item) =>
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
    );
  }, [inventory, search]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    inventory.forEach((i) => {
      if (i.category) set.add(i.category);
    });
    return Array.from(set).sort();
  }, [inventory]);

  const subtotal = useMemo(
    () =>
      roundCurrency(
        cartRows.reduce((s, r) => s + r.unitPrice * r.quantity, 0)
      ),
    [cartRows]
  );
  const discountAmount = isSale
    ? roundCurrency(Math.max(0, Math.min(subtotal, Number(discountInput) || 0)))
    : 0;
  const grandTotal = roundCurrency(subtotal - discountAmount);

  const addExistingItem = (item: InventoryItem) => {
    setError(null);
    setCartRows((prev) => {
      const existing = prev.find((r) => r.id === item.id && !r.isUnlisted);
      if (existing) {
        if (isSale && existing.quantity >= item.available_qty) return prev;
        return prev.map((r) =>
          r.id === item.id && !r.isUnlisted
            ? { ...r, quantity: r.quantity + 1 }
            : r
        );
      }
      if (isSale && item.available_qty <= 0) return prev;
      return [
        ...prev,
        {
          id: item.id,
          name: item.name,
          category: item.category,
          quantity: 1,
          unitPrice: item.sale_price,
          maxAvailable: item.available_qty,
          isUnlisted: false,
        },
      ];
    });
  };

  const updateRowQty = (id: string, nextQty: number) => {
    setCartRows((prev) => {
      if (nextQty <= 0) return prev.filter((r) => r.id !== id);
      return prev.map((r) => {
        if (r.id !== id) return r;
        const clamped =
          isSale && !r.isUnlisted && r.maxAvailable !== undefined
            ? Math.min(r.maxAvailable, nextQty)
            : nextQty;
        return { ...r, quantity: clamped };
      });
    });
  };

  const updateRowPrice = (id: string, nextPrice: number) => {
    setCartRows((prev) =>
      prev.map((r) =>
        r.id === id ? { ...r, unitPrice: Math.max(0, nextPrice) } : r
      )
    );
  };

  const handleAddUnlisted = () => {
    setError(null);
    const name = unlistedName.trim();
    const unitPrice = Number(unlistedUnitPrice);
    const qty = Math.floor(Number(unlistedQty));
    const catalogPrice = Number(unlistedCatalogPrice) || unitPrice;

    if (!name) {
      setError("Enter a component name.");
      return;
    }
    if (Number.isNaN(unitPrice) || unitPrice < 0) {
      setError("Enter a valid unit price.");
      return;
    }
    if (Number.isNaN(qty) || qty <= 0) {
      setError("Quantity must be at least 1.");
      return;
    }

    setCartRows((prev) => [
      ...prev,
      {
        id: `unlisted_${Date.now()}_${prev.length}`,
        name,
        category: unlistedCategory.trim() || "Unlisted / Custom",
        quantity: qty,
        unitPrice,
        salePrice: catalogPrice,
        isUnlisted: true,
      },
    ]);
    setUnlistedName("");
    setUnlistedCategory("");
    setUnlistedUnitPrice("");
    setUnlistedCatalogPrice("");
    setUnlistedQty("1");
    setShowUnlisted(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (cartRows.length === 0) {
      setError("Add at least one component line item.");
      return;
    }

    setSubmitting(true);
    try {
      const items: TradeLineItem[] = cartRows.map((r) => ({
        id: r.id,
        name: r.name,
        category: r.category,
        quantity: r.quantity,
        unitPrice: r.unitPrice,
        totalPrice: roundCurrency(r.unitPrice * r.quantity),
        isUnlisted: r.isUnlisted,
        salePrice: r.salePrice,
      }));

      const created = await recordComponentTrade({
        type: tradeMode,
        partyName,
        partyContact,
        partyDetail,
        transactionDate,
        discountAmount,
        paymentStatus,
        paymentMethod,
        issuedBy: adminProfile.name || adminProfile.email || "Admin",
        notes,
        items,
      });

      generateCashTransactionPdf(created);
      setCartRows([]);
      setPartyName("");
      setPartyContact("");
      setPartyDetail("");
      setDiscountInput("0");
      setNotes("");
      onToast(
        `${isSale ? "Sale" : "Purchase"} ${created.voucherId} saved, stock updated, and PDF Cash Bill downloaded.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to record transaction."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const tradeHistory = useMemo(() => {
    return transactions.filter((t) => {
      if (t.type !== "component_sale" && t.type !== "component_purchase") {
        return false;
      }
      if (historyFilter !== "ALL" && t.type !== historyFilter) return false;
      return true;
    });
  }, [transactions, historyFilter]);

  const totalPages = Math.max(1, Math.ceil(tradeHistory.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedHistory = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return tradeHistory.slice(start, start + pageSize);
  }, [tradeHistory, safePage, pageSize]);

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white p-4">
        <div>
          <h2 className="text-sm font-semibold text-zinc-950">
            Component Sales &amp; Procurement Desk
          </h2>
          <p className="text-xs text-zinc-500">
            Sell components (deducts total &amp; available stock) or record purchases (adds/restocks inventory) with Cash Bill PDFs
          </p>
        </div>
        <div className="inline-flex rounded-md border border-zinc-300 bg-zinc-50 p-1">
          <button
            type="button"
            onClick={() => {
              setTradeMode("component_sale");
              setCartRows([]);
              setError(null);
            }}
            className={`rounded px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
              isSale
                ? "bg-zinc-950 text-white"
                : "text-zinc-700 hover:text-zinc-950"
            }`}
          >
            Sell Components (Out)
          </button>
          <button
            type="button"
            onClick={() => {
              setTradeMode("component_purchase");
              setCartRows([]);
              setError(null);
            }}
            className={`rounded px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
              !isSale
                ? "bg-zinc-950 text-white"
                : "text-zinc-700 hover:text-zinc-950"
            }`}
          >
            Buy / Restock Components (In)
          </button>
        </div>
      </div>

      {/* Trade Order Entry */}
      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start"
      >
        <div className="xl:col-span-7 space-y-5">
          <SectionPanel>
            <SectionHeader
              title={
                isSale
                  ? "1. Buyer & Sales Bill Details"
                  : "1. Supplier / Vendor & Purchase Details"
              }
            />
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-medium text-zinc-700 mb-1">
                  {isSale ? "Buyer Name *" : "Vendor / Shop Name *"}
                </label>
                <input
                  type="text"
                  required
                  value={partyName}
                  onChange={(e) => setPartyName(e.target.value)}
                  placeholder={isSale ? "Student / Buyer name" : "Supplier / Store name"}
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-700 mb-1">
                  Contact Phone (optional)
                </label>
                <input
                  type="tel"
                  value={partyContact}
                  onChange={(e) => setPartyContact(e.target.value)}
                  placeholder="Phone number"
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-700 mb-1">
                  {isSale
                    ? "Dept / Purpose (optional)"
                    : "Vendor Bill / GST Ref (optional)"}
                </label>
                <input
                  type="text"
                  value={partyDetail}
                  onChange={(e) => setPartyDetail(e.target.value)}
                  placeholder={isSale ? "e.g. ECE Project" : "e.g. Bill #INV-402"}
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block font-medium text-zinc-700 mb-1">
                  Transaction Date *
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
                  Payment Status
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
                  Remarks (optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional note"
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>
          </SectionPanel>

          <SectionPanel className="overflow-hidden">
            <SectionHeader
              title={
                isSale
                  ? "2. Select Components to Sell"
                  : "2. Select Components to Purchase / Restock"
              }
              description={
                isSale
                  ? "Reduces both available and total stock on confirmation"
                  : "Increases both available and total stock on confirmation"
              }
              actions={
                <button
                  type="button"
                  onClick={() => setShowUnlisted((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-md bg-zinc-950 hover:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {showUnlisted ? "Close New Item" : "Add Unlisted / New Item"}
                </button>
              }
            />

            {showUnlisted && (
              <div className="border-b border-zinc-200 bg-zinc-50 p-4 space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                      Component Name *
                    </label>
                    <input
                      type="text"
                      value={unlistedName}
                      onChange={(e) => setUnlistedName(e.target.value)}
                      placeholder="e.g. LiPo Battery 3S"
                      className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                      {isSale ? "Sale Price (₹) *" : "Buy Cost (₹) *"}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={unlistedUnitPrice}
                      onChange={(e) => setUnlistedUnitPrice(e.target.value)}
                      placeholder="850"
                      className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  {!isSale && (
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                        Catalog Value
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={unlistedCatalogPrice}
                        onChange={(e) => setUnlistedCatalogPrice(e.target.value)}
                        placeholder="Same"
                        className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                  )}
                  <div className={isSale ? "sm:col-span-2" : "sm:col-span-1"}>
                    <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                      Qty *
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={unlistedQty}
                      onChange={(e) => setUnlistedQty(e.target.value)}
                      className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div className={isSale ? "sm:col-span-3" : "sm:col-span-2"}>
                    <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                      Category
                    </label>
                    <input
                      type="text"
                      list="trade-categories"
                      value={unlistedCategory}
                      onChange={(e) => setUnlistedCategory(e.target.value)}
                      placeholder="Optional"
                      className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <datalist id="trade-categories">
                      {categories.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddUnlisted}
                    className="inline-flex items-center gap-1 rounded-md bg-zinc-950 hover:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Line Item
                  </button>
                </div>
              </div>
            )}

            <div className="border-b border-zinc-200 bg-zinc-50/70 px-5 py-3">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search catalog components..."
                  className="w-full rounded-md border border-zinc-300 bg-white pl-8 pr-3 py-1.5 text-xs text-zinc-950 focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>

            <div className="max-h-[360px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-zinc-50 border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  <tr>
                    <th className="py-2.5 px-4">Component</th>
                    <th className="py-2.5 px-4 text-right">Stock (Avail/Tot)</th>
                    <th className="py-2.5 px-4 text-right">Unit Value</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {filteredInventory.map((item) => (
                    <tr key={item.id} className="hover:bg-zinc-50">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-zinc-950">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-zinc-500">
                          {item.category}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-zinc-700">
                        {item.available_qty} / {item.total_qty}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-zinc-800">
                        {formatCurrency(item.sale_price)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          disabled={isSale && item.available_qty <= 0}
                          onClick={() => addExistingItem(item)}
                          className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white hover:bg-zinc-950 hover:text-white hover:border-zinc-950 disabled:opacity-40 px-2.5 py-1 text-[11px] font-medium text-zinc-800 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                          {isSale ? "Sell" : "Buy"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionPanel>
        </div>

        {/* Right: Bill Summary */}
        <div className="xl:col-span-5 xl:sticky xl:top-20">
          <SectionPanel>
            <SectionHeader
              title={
                isSale
                  ? "3. Sales Cash Bill Summary"
                  : "3. Purchase Bill & Restock Summary"
              }
              description={`${cartRows.length} line item(s)`}
            />
            <div className="p-5 space-y-4 text-xs">
              {error && (
                <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-rose-800">
                  <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {cartRows.length === 0 ? (
                <div className="rounded-md border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center text-zinc-500">
                  Select components from Step 2 to build the{" "}
                  {isSale ? "sales" : "purchase"} cash bill.
                </div>
              ) : (
                <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                  {cartRows.map((row) => (
                    <div
                      key={row.id}
                      className="rounded-md border border-zinc-200 bg-zinc-50/70 p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-medium text-zinc-950">
                            {row.name}
                          </div>
                          {row.isUnlisted && (
                            <span className="text-[10px] font-mono text-zinc-500">
                              New inventory item ({isSale ? "0 avail" : `+${row.quantity} stock`})
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => updateRowQty(row.id, 0)}
                          className="text-zinc-400 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center rounded border border-zinc-300 bg-white">
                          <button
                            type="button"
                            onClick={() =>
                              updateRowQty(row.id, row.quantity - 1)
                            }
                            className="p-1 text-zinc-600 hover:text-zinc-950 cursor-pointer"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="px-2 font-mono font-semibold">
                            {row.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={
                              isSale &&
                              !row.isUnlisted &&
                              row.maxAvailable !== undefined &&
                              row.quantity >= row.maxAvailable
                            }
                            onClick={() =>
                              updateRowQty(row.id, row.quantity + 1)
                            }
                            className="p-1 text-zinc-600 hover:text-zinc-950 disabled:opacity-30 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="text-zinc-500">₹</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.unitPrice}
                            onChange={(e) =>
                              updateRowPrice(row.id, Number(e.target.value))
                            }
                            className="w-20 rounded border border-zinc-300 bg-white px-2 py-1 text-right font-mono text-xs"
                          />
                        </div>

                        <div className="font-mono font-semibold text-zinc-950">
                          {formatCurrency(row.unitPrice * row.quantity)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {isSale && (
                <div className="flex items-center justify-between">
                  <label className="text-zinc-600">Discount (INR)</label>
                  <input
                    type="number"
                    min="0"
                    max={subtotal}
                    step="0.01"
                    value={discountInput}
                    onChange={(e) => setDiscountInput(e.target.value)}
                    className="w-28 rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-right font-mono text-xs"
                  />
                </div>
              )}

              <div className="rounded-md border border-zinc-200 bg-zinc-50 p-4 space-y-2">
                <div className="flex justify-between text-zinc-600">
                  <span>Subtotal</span>
                  <span className="font-mono text-zinc-900">
                    {formatCurrency(subtotal)}
                  </span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span className="font-mono">
                      -{formatCurrency(discountAmount)}
                    </span>
                  </div>
                )}
                <div className="border-t border-zinc-200 pt-2 flex justify-between text-sm font-semibold text-zinc-950">
                  <span>{isSale ? "Total Receivable" : "Total Purchase"}</span>
                  <span className="font-mono text-base">
                    {formatCurrency(grandTotal)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || cartRows.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-zinc-950 hover:bg-zinc-800 disabled:opacity-40 px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-white cursor-pointer"
              >
                <Check className="h-4 w-4" />
                {submitting
                  ? "Recording & Updating Stock..."
                  : isSale
                  ? "Confirm Sale & Generate Cash Bill"
                  : "Confirm Purchase & Restock Inventory"}
              </button>
            </div>
          </SectionPanel>
        </div>
      </form>

      {/* Sales & Purchase History Register */}
      <SectionPanel className="overflow-hidden">
        <SectionHeader
          title="Component Sales & Procurement Register"
          description="Historical sales and purchase cash bills synced with Firestore"
          actions={
            <div className="flex items-center gap-1.5">
              {(
                [
                  { key: "ALL", label: "All" },
                  { key: "component_sale", label: "Sales" },
                  { key: "component_purchase", label: "Purchases" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setHistoryFilter(tab.key);
                    setPage(1);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                    historyFilter === tab.key
                      ? "bg-zinc-950 text-white"
                      : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <th className="py-2.5 px-4">Bill No</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Buyer / Vendor</th>
                <th className="py-2.5 px-4">Items</th>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
                <th className="py-2.5 px-4">Payment</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {paginatedHistory.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-zinc-500">
                    No sales or purchase transactions recorded yet.
                  </td>
                </tr>
              ) : (
                paginatedHistory.map((tx) => (
                  <tr key={tx.id} className="hover:bg-zinc-50">
                    <td className="py-2.5 px-4 font-mono font-semibold text-zinc-900">
                      {tx.voucherId}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusBadge
                        variant={
                          tx.type === "component_sale" ? "info" : "neutral"
                        }
                      >
                        {tx.type === "component_sale" ? "Sale" : "Purchase"}
                      </StatusBadge>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-zinc-950">
                        {tx.partyName}
                      </div>
                      {tx.partyContact && (
                        <div className="text-[11px] font-mono text-zinc-500">
                          {tx.partyContact}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-zinc-700 max-w-[240px] truncate">
                      {tx.items
                        ?.map((i) => `${i.name} ×${i.quantity}`)
                        .join(", ") || "—"}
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
          totalItems={tradeHistory.length}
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
