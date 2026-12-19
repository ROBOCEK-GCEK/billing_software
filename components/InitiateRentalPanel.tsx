"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  Minus,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { initiateRental } from "@/lib/firestore-service";
import {
  addDaysToDateInput,
  calculateRentalQuote,
  formatCurrency,
  toDateInputValue,
} from "@/lib/pricing";
import type {
  AdminUserProfile,
  InventoryItem,
  PaymentStatus,
  RentalDoc,
} from "@/lib/types";
import { SectionHeader, SectionPanel, StatusBadge } from "./ui/Primitives";

interface InitiateRentalPanelProps {
  inventory: InventoryItem[];
  adminProfile: AdminUserProfile;
  defaultIssuerPosition?: string;
  onRentalCreated: (rental: RentalDoc) => void;
}

interface UnlistedCartItem {
  tempId: string;
  name: string;
  category: string;
  salePrice: number;
  quantity: number;
}

export default function InitiateRentalPanel({
  inventory,
  adminProfile,
  defaultIssuerPosition = "Admin",
  onRentalCreated,
}: InitiateRentalPanelProps) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  const [cart, setCart] = useState<Map<string, number>>(new Map());
  const [unlistedItems, setUnlistedItems] = useState<UnlistedCartItem[]>([]);
  const [showUnlistedForm, setShowUnlistedForm] = useState(false);
  const [unlistedName, setUnlistedName] = useState("");
  const [unlistedPrice, setUnlistedPrice] = useState("");
  const [unlistedCategory, setUnlistedCategory] = useState("");
  const [unlistedQty, setUnlistedQty] = useState("1");

  const [customerName, setCustomerName] = useState("");
  const [customerContact, setCustomerContact] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [position, setPosition] = useState(defaultIssuerPosition);
  const [notes, setNotes] = useState("");

  const [rentDate, setRentDate] = useState(() => toDateInputValue());
  const [expectedReturnDate, setExpectedReturnDate] = useState(() =>
    addDaysToDateInput(toDateInputValue(), 30)
  );
  const [isRobocekMember, setIsRobocekMember] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("unpaid");
  const [paymentMethod, setPaymentMethod] = useState("Cash");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inventoryById = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    inventory.forEach((item) => map.set(item.id, item));
    return map;
  }, [inventory]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    inventory.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set).sort();
  }, [inventory]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (!item.rentable) return false;
      if (categoryFilter !== "ALL" && item.category !== categoryFilter) {
        return false;
      }
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q) &&
        !item.id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [inventory, search, categoryFilter]);

  const combinedCartItems = useMemo(() => {
    const list: Array<{
      id: string;
      name: string;
      quantity: number;
      salePrice: number;
      availableQty?: number;
      isUnlisted?: boolean;
      category?: string;
    }> = [];

    cart.forEach((qty, id) => {
      const inv = inventoryById.get(id);
      if (!inv || qty <= 0) return;
      list.push({
        id: inv.id,
        name: inv.name,
        quantity: qty,
        salePrice: inv.sale_price,
        availableQty: inv.available_qty,
        isUnlisted: false,
      });
    });

    unlistedItems.forEach((u) => {
      if (u.quantity <= 0) return;
      list.push({
        id: u.tempId,
        name: u.name,
        quantity: u.quantity,
        salePrice: u.salePrice,
        isUnlisted: true,
        category: u.category,
      });
    });

    return list;
  }, [cart, unlistedItems, inventoryById]);

  const quote = useMemo(
    () =>
      calculateRentalQuote({
        rentDate,
        endDate: expectedReturnDate,
        isRobocekMember,
        items: combinedCartItems.map((c) => ({
          id: c.id,
          name: c.name,
          quantity: c.quantity,
          salePrice: c.salePrice,
          ...(c.availableQty !== undefined
            ? { maxAvailable: c.availableQty }
            : {}),
        })),
      }),
    [rentDate, expectedReturnDate, isRobocekMember, combinedCartItems]
  );

  const setItemQty = (item: InventoryItem, nextQty: number) => {
    setError(null);
    setCart((prev) => {
      const next = new Map(prev);
      const clamped = Math.max(0, Math.min(item.available_qty, nextQty));
      if (clamped === 0) {
        next.delete(item.id);
      } else {
        next.set(item.id, clamped);
      }
      return next;
    });
  };

  const handleAddUnlisted = () => {
    setError(null);
    const trimmedName = unlistedName.trim();
    const numericPrice = Number(unlistedPrice);
    const numericQty = Math.floor(Number(unlistedQty));

    if (!trimmedName) {
      setError("Enter a component name for the unlisted item.");
      return;
    }
    if (Number.isNaN(numericPrice) || numericPrice <= 0) {
      setError("Enter a valid positive unit price for the unlisted item.");
      return;
    }
    if (Number.isNaN(numericQty) || numericQty <= 0) {
      setError("Quantity for the unlisted item must be at least 1.");
      return;
    }

    setUnlistedItems((prev) => [
      ...prev,
      {
        tempId: `unlisted_${Date.now()}_${prev.length}`,
        name: trimmedName,
        category: unlistedCategory.trim() || "Unlisted / Custom",
        salePrice: numericPrice,
        quantity: numericQty,
      },
    ]);

    setUnlistedName("");
    setUnlistedPrice("");
    setUnlistedCategory("");
    setUnlistedQty("1");
    setShowUnlistedForm(false);
  };

  const updateUnlistedQty = (tempId: string, nextQty: number) => {
    setUnlistedItems((prev) =>
      nextQty <= 0
        ? prev.filter((u) => u.tempId !== tempId)
        : prev.map((u) =>
            u.tempId === tempId ? { ...u, quantity: nextQty } : u
          )
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (combinedCartItems.length === 0) {
      setError("Select at least one component line item before issuing.");
      return;
    }
    if (expectedReturnDate < rentDate) {
      setError("Expected return date cannot be earlier than the issue date.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await initiateRental({
        customerName,
        customerContact,
        customerEmail,
        issuedBy: adminProfile.name || adminProfile.email || "Admin",
        position,
        rentDate,
        expectedReturnDate,
        isRobocekMember,
        paymentStatus,
        paymentMethod,
        notes,
        items: combinedCartItems.map((c) => ({
          id: c.id,
          name: c.name,
          quantity: c.quantity,
          salePrice: c.salePrice,
          isUnlisted: c.isUnlisted,
          category: c.category,
        })),
      });

      setCart(new Map());
      setUnlistedItems([]);
      setCustomerName("");
      setCustomerContact("");
      setCustomerEmail("");
      setNotes("");
      setIsRobocekMember(false);
      setPaymentStatus("unpaid");
      onRentalCreated(created);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to initiate rental."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start"
    >
      {/* Left Column: Structured 2-Step Workflow */}
      <div className="xl:col-span-7 space-y-5">
        {/* Step 1: Member & Schedule */}
        <SectionPanel>
          <SectionHeader
            title="1. Member Details & Rental Schedule"
            description="Record borrower details, membership eligibility, and issue/return dates"
          />
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Member / Student Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Full name"
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Contact Phone *
                </label>
                <input
                  type="tel"
                  required
                  value={customerContact}
                  onChange={(e) => setCustomerContact(e.target.value)}
                  placeholder="10-digit phone number"
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Email Address (optional)
                </label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="student@gcek.ac.in"
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Issuer Role / Designation
                </label>
                <input
                  type="text"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  placeholder="Admin / Coordinator"
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Issue / Rent Date *
                </label>
                <input
                  type="date"
                  required
                  value={rentDate}
                  onChange={(e) => {
                    const nextRent = e.target.value;
                    setRentDate(nextRent);
                    if (expectedReturnDate < nextRent) {
                      setExpectedReturnDate(addDaysToDateInput(nextRent, 30));
                    }
                  }}
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Expected Return Date *
                </label>
                <input
                  type="date"
                  required
                  min={rentDate}
                  value={expectedReturnDate}
                  onChange={(e) => setExpectedReturnDate(e.target.value)}
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center pt-1">
              <label className="flex items-center justify-between rounded-md border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 cursor-pointer">
                <div>
                  <span className="text-xs font-semibold text-zinc-950 block">
                    ROBOCEK Club Member
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    Applies 50% member discount on total
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={isRobocekMember}
                  onChange={(e) => setIsRobocekMember(e.target.checked)}
                  className="h-4 w-4 accent-zinc-950 rounded cursor-pointer"
                />
              </label>

              <div className="flex items-center justify-between rounded-md border border-zinc-300 bg-zinc-50 px-3.5 py-2">
                <div>
                  <span className="text-xs font-semibold text-zinc-950 block">
                    Initial Payment
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    Collect now or on return
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <select
                    value={paymentStatus}
                    onChange={(e) =>
                      setPaymentStatus(e.target.value as PaymentStatus)
                    }
                    className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-900"
                    aria-label="Initial payment status"
                  >
                    <option value="unpaid">Unpaid</option>
                    <option value="paid">Paid</option>
                  </select>
                  {paymentStatus === "paid" && (
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="rounded border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-900"
                      aria-label="Payment method"
                    >
                      <option value="Cash">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="Bank Transfer">Bank</option>
                    </select>
                  )}
                </div>
              </div>
            </div>

            <div>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional remarks (project / ID verified)"
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
              />
            </div>
          </div>
        </SectionPanel>

        {/* Step 2: Component Selector Table + Unlisted Component Entry */}
        <SectionPanel className="overflow-hidden">
          <SectionHeader
            title="2. Component & Quantity Selection"
            description="Pick existing stock or add an unlisted component (auto-added to inventory with 0 available stock)"
            actions={
              <button
                type="button"
                onClick={() => setShowUnlistedForm((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  showUnlistedForm
                    ? "border border-zinc-300 bg-zinc-100 text-zinc-800"
                    : "bg-zinc-950 hover:bg-zinc-800 text-white"
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                {showUnlistedForm ? "Close Unlisted" : "Add Unlisted Item"}
              </button>
            }
          />

          {/* Inline Unlisted Component Entry Box */}
          {showUnlistedForm && (
            <div className="border-b border-zinc-200 bg-zinc-50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-zinc-950">
                  Add Unlisted Component to Rental &amp; Inventory
                </p>
                <span className="text-[11px] font-mono text-zinc-500">
                  Available stock will be set to 0
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                    Component Name *
                  </label>
                  <input
                    type="text"
                    value={unlistedName}
                    onChange={(e) => setUnlistedName(e.target.value)}
                    placeholder="e.g. Raspberry Pi 5"
                    className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                    Unit Price (INR) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={unlistedPrice}
                    onChange={(e) => setUnlistedPrice(e.target.value)}
                    placeholder="e.g. 6500"
                    className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                    Qty *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={unlistedQty}
                    onChange={(e) => setUnlistedQty(e.target.value)}
                    className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-mono text-zinc-950 focus:outline-none focus:border-zinc-950"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    list="unlisted-categories"
                    value={unlistedCategory}
                    onChange={(e) => setUnlistedCategory(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
                  />
                  <datalist id="unlisted-categories">
                    {categories.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-zinc-500">
                  {Number(unlistedPrice) > 0
                    ? `1-Mo Base Rent (10%): ${formatCurrency(Number(unlistedPrice) * 0.1)}`
                    : "Rent is calculated at 10% of unit price for 1st month"}
                </span>
                <button
                  type="button"
                  onClick={handleAddUnlisted}
                  className="inline-flex items-center gap-1 rounded-md bg-zinc-950 hover:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add to Rental Order
                </button>
              </div>
            </div>
          )}

          {/* Staged Unlisted Items List */}
          {unlistedItems.length > 0 && (
            <div className="border-b border-zinc-200 bg-zinc-50/50 px-5 py-3 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Unlisted Items Queued (Will auto-add to inventory with 0 avail. stock)
              </div>
              <div className="space-y-1.5">
                {unlistedItems.map((u) => (
                  <div
                    key={u.tempId}
                    className="flex items-center justify-between rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-medium text-zinc-950">
                        {u.name}
                      </span>{" "}
                      <StatusBadge variant="info" className="ml-1">
                        Unlisted · 0 avail
                      </StatusBadge>
                      <div className="text-[11px] text-zinc-500 mt-0.5">
                        {u.category} · Value {formatCurrency(u.salePrice)} ·
                        1-Mo {formatCurrency(u.salePrice * 0.1)}
                      </div>
                    </div>

                    <div className="inline-flex items-center gap-2">
                      <div className="inline-flex items-center rounded border border-zinc-300 bg-white">
                        <button
                          type="button"
                          onClick={() =>
                            updateUnlistedQty(u.tempId, u.quantity - 1)
                          }
                          className="p-1 text-zinc-600 hover:text-zinc-950 cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="px-2 font-mono font-semibold text-zinc-950">
                          {u.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateUnlistedQty(u.tempId, u.quantity + 1)
                          }
                          className="p-1 text-zinc-600 hover:text-zinc-950 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateUnlistedQty(u.tempId, 0)}
                        className="p-1 text-zinc-400 hover:text-rose-700 cursor-pointer"
                        title="Remove unlisted item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 border-b border-zinc-200 bg-zinc-50/70 px-5 py-3">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search rentable components..."
                className="w-full rounded-md border border-zinc-300 bg-white pl-8 pr-3 py-1.5 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-800 focus:outline-none focus:border-zinc-950"
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="max-h-[420px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-zinc-50 border-b border-zinc-200 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="py-2.5 px-4">Component</th>
                  <th className="py-2.5 px-4 text-right">Avail.</th>
                  <th className="py-2.5 px-4 text-right">1-Mo (10%)</th>
                  <th className="py-2.5 px-4 text-right">Issue Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {filteredCatalog.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-8 text-center text-zinc-500"
                    >
                      No rentable components match your filter. Use &quot;Add Unlisted Item&quot; above if needed.
                    </td>
                  </tr>
                ) : (
                  filteredCatalog.map((item) => {
                    const qtyInCart = cart.get(item.id) ?? 0;
                    const outOfStock = item.available_qty <= 0;
                    return (
                      <tr
                        key={item.id}
                        className={
                          qtyInCart > 0
                            ? "bg-zinc-100/70"
                            : "hover:bg-zinc-50 transition-colors"
                        }
                      >
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-zinc-950">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {item.category} · Value{" "}
                            {formatCurrency(item.sale_price)}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono">
                          {outOfStock ? (
                            <StatusBadge variant="danger">0</StatusBadge>
                          ) : (
                            <span className="font-semibold text-zinc-900">
                              {item.available_qty}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-zinc-700">
                          {formatCurrency(item.sale_price * 0.1)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {qtyInCart === 0 ? (
                            <button
                              type="button"
                              disabled={outOfStock}
                              onClick={() => setItemQty(item, 1)}
                              className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white hover:bg-zinc-950 hover:text-white hover:border-zinc-950 disabled:opacity-40 disabled:hover:bg-white disabled:hover:text-zinc-500 px-2.5 py-1 text-[11px] font-medium text-zinc-800 transition cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                              Add
                            </button>
                          ) : (
                            <div className="inline-flex items-center rounded border border-zinc-300 bg-white">
                              <button
                                type="button"
                                onClick={() => setItemQty(item, qtyInCart - 1)}
                                className="p-1 text-zinc-600 hover:text-zinc-950 cursor-pointer"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="px-2 font-mono font-semibold text-zinc-950">
                                {qtyInCart}
                              </span>
                              <button
                                type="button"
                                disabled={qtyInCart >= item.available_qty}
                                onClick={() => setItemQty(item, qtyInCart + 1)}
                                className="p-1 text-zinc-600 hover:text-zinc-950 disabled:opacity-30 cursor-pointer"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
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
      </div>

      {/* Right Column: Sticky Order & Billing Ledger */}
      <div className="xl:col-span-5 xl:sticky xl:top-20">
        <SectionPanel>
          <SectionHeader
            title="3. Issuance & Billing Summary"
            description={`${combinedCartItems.length} component line item(s) selected`}
            actions={
              combinedCartItems.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setCart(new Map());
                    setUnlistedItems([]);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-rose-700 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear
                </button>
              ) : undefined
            }
          />

          <div className="p-5 space-y-4">
            {error && (
              <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Line Items */}
            {combinedCartItems.length === 0 ? (
              <div className="rounded-md border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center text-xs text-zinc-500">
                Select components from Step 2 (or add an unlisted item) to populate the rental order ledger.
              </div>
            ) : (
              <div className="rounded-md border border-zinc-200 overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-zinc-50 border-b border-zinc-200 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      <th className="py-2 px-3">Item</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Rate</th>
                      <th className="py-2 px-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {quote.items.map((item, idx) => {
                      const isUnlisted = combinedCartItems[idx]?.isUnlisted;
                      return (
                        <tr key={item.id}>
                          <td className="py-2 px-3 font-medium text-zinc-900">
                            {item.name}
                            {isUnlisted && (
                              <span className="ml-1.5 rounded bg-zinc-200 px-1 py-0.5 text-[9px] font-mono uppercase text-zinc-700">
                                New · 0 Avail
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-zinc-700">
                            {item.quantity}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-zinc-600">
                            {quote.period.ratePercent}%
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-zinc-950">
                            {formatCurrency(item.totalPrice)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Tariff Calculation Box */}
            <div className="rounded-md border border-zinc-200 bg-zinc-50 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between text-zinc-600">
                <span>Duration ({quote.period.days} days)</span>
                <span className="font-medium text-zinc-900">
                  {quote.period.extraWeeks === 0
                    ? "≤ 1 Month (10% base)"
                    : `1 Mo + ${quote.period.extraWeeks} wk(s) (${quote.period.ratePercent}%)`}
                </span>
              </div>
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
                <span>Estimated Total Payable</span>
                <span className="font-mono text-base">
                  {formatCurrency(quote.grandTotal)}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || combinedCartItems.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-zinc-950 hover:bg-zinc-800 disabled:opacity-40 px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-white transition cursor-pointer"
            >
              <Check className="h-4 w-4" />
              {submitting
                ? "Issuing Rental & Updating Stock..."
                : "Confirm & Issue Rental"}
            </button>
          </div>
        </SectionPanel>
      </div>
    </form>
  );
}
