"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpDown,
  Box,
  Edit3,
  History,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { formatCurrency, formatDisplayDate } from "@/lib/pricing";
import type { InventoryItem, RentalDoc } from "@/lib/types";
import InventoryModal from "./InventoryModal";
import {
  PaginationBar,
  SectionHeader,
  SectionPanel,
  StatusBadge,
} from "./ui/Primitives";

interface InventoryPanelProps {
  inventory: InventoryItem[];
  rentals: RentalDoc[];
  globalSearch?: string;
  onToast: (message: string) => void;
}

type SortKey =
  | "name"
  | "category"
  | "total_qty"
  | "available_qty"
  | "rented_qty"
  | "sale_price";

export default function InventoryPanel({
  inventory,
  rentals,
  globalSearch = "",
  onToast,
}: InventoryPanelProps) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" | "NON_RENTABLE"
  >("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const [modalState, setModalState] = useState<{
    item: InventoryItem | null;
    focus: "details" | "stock";
  } | null>(null);
  const [historyItem, setHistoryItem] = useState<InventoryItem | null>(null);

  const effectiveSearch = (search || globalSearch).trim().toLowerCase();

  const categories = useMemo(() => {
    const set = new Set<string>();
    inventory.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set).sort();
  }, [inventory]);

  const summary = useMemo(() => {
    let totalUnits = 0;
    let availableUnits = 0;
    let damagedUnits = 0;
    let outOfStockSkus = 0;
    let lowStockSkus = 0;
    inventory.forEach((item) => {
      totalUnits += item.total_qty;
      availableUnits += item.available_qty;
      damagedUnits += item.damaged_qty || 0;
      if (item.available_qty === 0) outOfStockSkus += 1;
      else if (item.available_qty <= 2) lowStockSkus += 1;
    });
    const rentedUnits = Math.max(0, totalUnits - availableUnits - damagedUnits);
    return {
      skus: inventory.length,
      totalUnits,
      availableUnits,
      rentedUnits,
      damagedUnits,
      lowStockSkus,
      outOfStockSkus,
    };
  }, [inventory]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
    setPage(1);
  };

  const filteredAndSorted = useMemo(() => {
    const list = inventory.filter((item) => {
      if (
        effectiveSearch &&
        !item.name.toLowerCase().includes(effectiveSearch) &&
        !item.id.toLowerCase().includes(effectiveSearch) &&
        !item.category.toLowerCase().includes(effectiveSearch)
      ) {
        return false;
      }
      if (categoryFilter !== "ALL" && item.category !== categoryFilter) {
        return false;
      }
      if (statusFilter === "IN_STOCK" && item.available_qty <= 2) return false;
      if (
        statusFilter === "LOW_STOCK" &&
        (item.available_qty <= 0 || item.available_qty > 2)
      ) {
        return false;
      }
      if (statusFilter === "OUT_OF_STOCK" && item.available_qty !== 0) {
        return false;
      }
      if (statusFilter === "NON_RENTABLE" && item.rentable) return false;
      return true;
    });

    list.sort((a, b) => {
      const rentedA = Math.max(
        0,
        a.total_qty - a.available_qty - (a.damaged_qty || 0)
      );
      const rentedB = Math.max(
        0,
        b.total_qty - b.available_qty - (b.damaged_qty || 0)
      );
      let cmp = 0;
      switch (sortKey) {
        case "name":
          cmp = a.name.localeCompare(b.name);
          break;
        case "category":
          cmp = a.category.localeCompare(b.category);
          break;
        case "total_qty":
          cmp = a.total_qty - b.total_qty;
          break;
        case "available_qty":
          cmp = a.available_qty - b.available_qty;
          break;
        case "rented_qty":
          cmp = rentedA - rentedB;
          break;
        case "sale_price":
          cmp = a.sale_price - b.sale_price;
          break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return list;
  }, [
    inventory,
    effectiveSearch,
    categoryFilter,
    statusFilter,
    sortKey,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredAndSorted.slice(start, start + pageSize);
  }, [filteredAndSorted, safePage, pageSize]);

  const itemMovements = useMemo(() => {
    if (!historyItem) return [];
    const rows: Array<{
      rentalId: string;
      customerName: string;
      qty: number;
      rentDate: string;
      returnDate?: string;
      status: string;
    }> = [];
    rentals.forEach((r) => {
      r.items.forEach((ri) => {
        if (ri.id === historyItem.id) {
          rows.push({
            rentalId: r.rentalId,
            customerName: r.customerName,
            qty: ri.quantity,
            rentDate: r.rentDate,
            returnDate: r.actualReturnDate || r.expectedReturnDate,
            status: r.status,
          });
        }
      });
    });
    return rows;
  }, [historyItem, rentals]);

  return (
    <div className="space-y-5">
      {/* Compact Institutional Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Total SKUs
          </p>
          <p className="mt-1 text-xl font-semibold text-zinc-950 font-mono">
            {summary.skus}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Total Stock
          </p>
          <p className="mt-1 text-xl font-semibold text-zinc-950 font-mono">
            {summary.totalUnits}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Available
          </p>
          <p className="mt-1 text-xl font-semibold text-emerald-700 font-mono">
            {summary.availableUnits}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Rented Out
          </p>
          <p className="mt-1 text-xl font-semibold text-zinc-950 font-mono">
            {summary.rentedUnits}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Damaged / Unavail
          </p>
          <p className="mt-1 text-xl font-semibold text-zinc-700 font-mono">
            {summary.damagedUnits}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Low / Out SKUs
          </p>
          <p className="mt-1 text-xl font-semibold text-amber-700 font-mono">
            {summary.lowStockSkus + summary.outOfStockSkus}
          </p>
        </div>
      </div>

      {/* Main Asset Register Table */}
      <SectionPanel className="overflow-hidden">
        <SectionHeader
          title="Laboratory Component Asset Register"
          description="Real-time stock levels across components and stock Firestore collections"
          actions={
            <button
              type="button"
              onClick={() => setModalState({ item: null, focus: "details" })}
              className="inline-flex items-center gap-1.5 rounded-md bg-zinc-950 hover:bg-zinc-800 px-3.5 py-2 text-xs font-medium text-white transition cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Component
            </button>
          }
        />

        {/* Filter Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50/60 px-5 py-3">
          <div className="relative flex-1 max-w-md">
            <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by component name, asset ID, or category..."
              className="w-full rounded-md border border-zinc-300 bg-white pl-8 pr-3 py-1.5 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-800 focus:outline-none focus:border-zinc-950"
              aria-label="Filter by category"
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(
                  e.target.value as
                    | "ALL"
                    | "IN_STOCK"
                    | "LOW_STOCK"
                    | "OUT_OF_STOCK"
                    | "NON_RENTABLE"
                );
                setPage(1);
              }}
              className="rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-800 focus:outline-none focus:border-zinc-950"
              aria-label="Filter by stock availability"
            >
              <option value="ALL">All Stock Statuses</option>
              <option value="IN_STOCK">In Stock (&gt; 2)</option>
              <option value="LOW_STOCK">Low Stock (1–2)</option>
              <option value="OUT_OF_STOCK">Out of Stock (0)</option>
              <option value="NON_RENTABLE">Non-Rentable</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <th className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort("name")}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                  >
                    Component <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4">
                  <button
                    type="button"
                    onClick={() => toggleSort("category")}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                  >
                    Category <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("total_qty")}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                  >
                    Total <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("available_qty")}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                  >
                    Avail. <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("rented_qty")}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                  >
                    Rented <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-right">Damaged</th>
                <th className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort("sale_price")}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 cursor-pointer"
                  >
                    Unit Price <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-right">Rental Tariff</th>
                <th className="py-2.5 px-4">Stock Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 text-xs">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-zinc-500">
                    No inventory items match the selected criteria.
                  </td>
                </tr>
              ) : (
                paginated.map((item) => {
                  const damaged = item.damaged_qty || 0;
                  const rented = Math.max(
                    0,
                    item.total_qty - item.available_qty - damaged
                  );
                  const statusBadge =
                    item.available_qty === 0 ? (
                      <StatusBadge variant="danger">Out of Stock</StatusBadge>
                    ) : item.available_qty <= 2 ? (
                      <StatusBadge variant="warning">Low Stock</StatusBadge>
                    ) : (
                      <StatusBadge variant="success">In Stock</StatusBadge>
                    );

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-zinc-50/90 transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2.5">
                          {item.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="h-8 w-8 rounded border border-zinc-200 object-cover bg-zinc-50 shrink-0"
                            />
                          ) : (
                            <div className="h-8 w-8 rounded border border-zinc-200 bg-zinc-50 flex items-center justify-center shrink-0">
                              <Box className="h-4 w-4 text-zinc-400" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-medium text-zinc-950 truncate max-w-[220px]">
                              {item.name}
                            </div>
                            <div className="font-mono text-[10px] text-zinc-400 truncate max-w-[220px]">
                              {item.id}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-zinc-600 max-w-[180px] truncate">
                        {item.category}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-zinc-900">
                        {item.total_qty}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-zinc-950">
                        {item.available_qty}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-zinc-600">
                        {rented}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-zinc-500">
                        {damaged}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-zinc-900">
                        {formatCurrency(item.sale_price)}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="font-mono font-medium text-zinc-900">
                          {formatCurrency(item.sale_price * 0.1)}/mo
                        </div>
                        <div className="font-mono text-[10px] text-zinc-500">
                          +{formatCurrency(item.sale_price * 0.05)}/wk
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex flex-col items-start gap-1">
                          {statusBadge}
                          {!item.rentable && (
                            <span className="text-[10px] text-zinc-400">
                              Non-rentable
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              setModalState({ item, focus: "stock" })
                            }
                            title="Adjust stock"
                            className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white hover:bg-zinc-100 px-2 py-1 text-[11px] font-medium text-zinc-700 cursor-pointer"
                          >
                            <SlidersHorizontal className="h-3 w-3" />
                            Stock
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setModalState({ item, focus: "details" })
                            }
                            title="Edit component"
                            className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white hover:bg-zinc-100 px-2 py-1 text-[11px] font-medium text-zinc-700 cursor-pointer"
                          >
                            <Edit3 className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistoryItem(item)}
                            title="Rental movement history"
                            className="inline-flex items-center rounded border border-zinc-300 bg-white hover:bg-zinc-100 p-1 text-zinc-600 cursor-pointer"
                          >
                            <History className="h-3.5 w-3.5" />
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

      {modalState && (
        <InventoryModal
          item={modalState.item}
          existingCategories={categories}
          initialFocus={modalState.focus}
          onClose={() => setModalState(null)}
          onSaved={onToast}
        />
      )}

      {/* Component Movement History Drawer/Modal */}
      {historyItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4">
          <div className="w-full max-w-2xl rounded-lg border border-zinc-300 bg-white text-zinc-950 shadow-xl overflow-hidden max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-50 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-zinc-950">
                  Asset Movement History — {historyItem.name}
                </h3>
                <p className="text-xs text-zinc-500 font-mono">
                  {historyItem.id} · Avail {historyItem.available_qty} / Total{" "}
                  {historyItem.total_qty}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryItem(null)}
                className="rounded p-1 text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-900 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1">
              {itemMovements.length === 0 ? (
                <div className="p-10 text-center text-xs text-zinc-500">
                  No rental transactions recorded for this component yet.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      <th className="py-2.5 px-4">Rental ID</th>
                      <th className="py-2.5 px-4">Borrower</th>
                      <th className="py-2.5 px-4 text-right">Qty</th>
                      <th className="py-2.5 px-4">Issued</th>
                      <th className="py-2.5 px-4">Return</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200">
                    {itemMovements.map((m) => (
                      <tr key={`${m.rentalId}-${m.customerName}`}>
                        <td className="py-2.5 px-4 font-mono text-zinc-900">
                          {m.rentalId}
                        </td>
                        <td className="py-2.5 px-4 text-zinc-800">
                          {m.customerName}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono">
                          {m.qty}
                        </td>
                        <td className="py-2.5 px-4 text-zinc-600">
                          {formatDisplayDate(m.rentDate)}
                        </td>
                        <td className="py-2.5 px-4 text-zinc-600">
                          {formatDisplayDate(m.returnDate)}
                        </td>
                        <td className="py-2.5 px-4">
                          <StatusBadge
                            variant={
                              m.status === "returned" ? "success" : "warning"
                            }
                          >
                            {m.status}
                          </StatusBadge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
