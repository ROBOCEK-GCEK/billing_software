"use client";

import { useState } from "react";
import { AlertCircle, X } from "lucide-react";
import { saveInventoryItem, slugifyComponentId } from "@/lib/firestore-service";
import { formatCurrency } from "@/lib/pricing";
import type { InventoryItem } from "@/lib/types";

interface InventoryModalProps {
  item: InventoryItem | null; // null = create new
  existingCategories: string[];
  initialFocus?: "details" | "stock";
  onClose: () => void;
  onSaved: (message: string) => void;
}

export default function InventoryModal({
  item,
  existingCategories,
  initialFocus = "details",
  onClose,
  onSaved,
}: InventoryModalProps) {
  const isNew = !item;

  const [name, setName] = useState(item?.name ?? "");
  const [customId, setCustomId] = useState(item?.id ?? "");
  const [category, setCategory] = useState(item?.category ?? "");
  const [salePrice, setSalePrice] = useState(
    item ? String(item.sale_price) : ""
  );
  const [totalQty, setTotalQty] = useState(item ? String(item.total_qty) : "1");
  const [availableQty, setAvailableQty] = useState(
    item ? String(item.available_qty) : "1"
  );
  const [damagedQty, setDamagedQty] = useState(
    item ? String(item.damaged_qty ?? 0) : "0"
  );
  const [rentable, setRentable] = useState(item ? item.rentable : true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generatedId = isNew
    ? customId.trim() || slugifyComponentId(name)
    : item.id;
  const numericPrice = Number(salePrice) || 0;
  const numericTotal = Number(totalQty) || 0;
  const numericAvailable = Number(availableQty) || 0;
  const numericDamaged = Number(damagedQty) || 0;
  const rentedOut = Math.max(
    0,
    numericTotal - numericAvailable - numericDamaged
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Component name is required.");
      return;
    }
    if (!category.trim()) {
      setError("Category is required.");
      return;
    }
    if (numericPrice < 0) {
      setError("Unit price cannot be negative.");
      return;
    }
    if (numericTotal < 0 || numericAvailable < 0 || numericDamaged < 0) {
      setError("Stock quantities cannot be negative.");
      return;
    }
    if (numericAvailable + numericDamaged > numericTotal) {
      setError(
        "Available + damaged quantity cannot exceed total stock quantity."
      );
      return;
    }

    setSaving(true);
    try {
      const savedId = await saveInventoryItem({
        id: generatedId,
        name: name.trim(),
        category: category.trim(),
        sale_price: numericPrice,
        rentable,
        total_qty: numericTotal,
        available_qty: numericAvailable,
        damaged_qty: numericDamaged,
        isNew,
      });
      onSaved(
        isNew
          ? `Added component "${name.trim()}" (${savedId}) to inventory.`
          : `Updated inventory record for "${name.trim()}" (${savedId}).`
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save component."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4">
      <div className="w-full max-w-xl rounded-lg border border-zinc-300 bg-white text-zinc-950 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-6 py-4">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950">
              {isNew
                ? "Add Inventory Component"
                : initialFocus === "stock"
                ? `Stock Adjustment — ${item.name}`
                : `Edit Component — ${item.name}`}
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Synchronizes <code className="text-zinc-800">components</code> and{" "}
              <code className="text-zinc-800">stock</code> collections in Firestore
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

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Component Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. 2 Channel Relay Module"
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Asset / Document ID
              </label>
              <input
                type="text"
                disabled={!isNew}
                value={isNew ? customId : item.id}
                onChange={(e) => setCustomId(e.target.value)}
                placeholder={generatedId || "auto_generated_id"}
                className="w-full rounded-md border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs font-mono text-zinc-800 placeholder:text-zinc-400 disabled:opacity-70 focus:outline-none focus:border-zinc-950"
              />
              {isNew && (
                <p className="mt-1 text-[11px] text-zinc-500">
                  Doc ID: <span className="font-mono text-zinc-800">{generatedId || "—"}</span>
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Category *
              </label>
              <input
                type="text"
                required
                list="robocek-categories"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g. Microcontroller"
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
              />
              <datalist id="robocek-categories">
                {existingCategories.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Unit Value (INR) *
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
                placeholder="150"
                className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
              />
            </div>

            <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 flex flex-col justify-center">
              <span className="text-[11px] text-zinc-500">
                Rental Tariff (10% / 1st mo)
              </span>
              <span className="text-sm font-semibold text-zinc-950">
                {formatCurrency(numericPrice * 0.1)}{" "}
                <span className="text-[11px] font-normal text-zinc-500">
                  (+{formatCurrency(numericPrice * 0.05)}/wk)
                </span>
              </span>
            </div>
          </div>

          {/* Stock Ledger Grid */}
          <div className="rounded-md border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                Stock Ledger Quantities
              </span>
              <span className="text-xs text-zinc-500">
                Currently Rented Out:{" "}
                <strong className="text-zinc-950">{rentedOut}</strong>
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                  Total Stock *
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={totalQty}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTotalQty(val);
                    if (isNew) setAvailableQty(val);
                  }}
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-mono text-zinc-950 focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                  Available Qty *
                </label>
                <input
                  type="number"
                  min="0"
                  max={numericTotal}
                  step="1"
                  required
                  value={availableQty}
                  onChange={(e) => setAvailableQty(e.target.value)}
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-mono text-zinc-950 focus:outline-none focus:border-zinc-950"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                  Damaged / Unavail.
                </label>
                <input
                  type="number"
                  min="0"
                  max={numericTotal}
                  step="1"
                  value={damagedQty}
                  onChange={(e) => setDamagedQty(e.target.value)}
                  className="w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-mono text-zinc-950 focus:outline-none focus:border-zinc-950"
                />
              </div>
            </div>
          </div>

          <label className="flex items-center justify-between rounded-md border border-zinc-200 bg-white px-4 py-3 cursor-pointer">
            <div>
              <span className="text-xs font-semibold text-zinc-900 block">
                Eligible for Rental Issuance
              </span>
              <span className="text-[11px] text-zinc-500">
                Allow administrators to select this component when issuing rentals
              </span>
            </div>
            <input
              type="checkbox"
              checked={rentable}
              onChange={(e) => setRentable(e.target.checked)}
              className="h-4 w-4 accent-zinc-950 rounded cursor-pointer"
            />
          </label>

          <div className="flex items-center justify-end gap-2.5 border-t border-zinc-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-zinc-950 hover:bg-zinc-800 disabled:opacity-50 px-4 py-2 text-xs font-medium text-white transition cursor-pointer"
            >
              {saving
                ? "Saving..."
                : isNew
                ? "Create Component"
                : "Save Inventory Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
