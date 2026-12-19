"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Award,
  BarChart3,
  Boxes,
  CheckCircle2,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusSquare,
  Receipt,
  Search,
  Settings,
  X,
} from "lucide-react";
import {
  subscribeCashTransactions,
  subscribeInventory,
  subscribeRentals,
} from "@/lib/firestore-service";
import type {
  AdminUserProfile,
  CashTransactionDoc,
  InventoryItem,
  RentalDoc,
} from "@/lib/types";
import AdminGate from "./AdminGate";
import BillingPanel from "./BillingPanel";
import ComponentTradePanel from "./ComponentTradePanel";
import InitiateRentalPanel from "./InitiateRentalPanel";
import InventoryModal from "./InventoryModal";
import InventoryPanel from "./InventoryPanel";
import OverviewPanel from "./OverviewPanel";
import PaymentStatusModal from "./PaymentStatusModal";
import RentalsPanel, { isRentalReturned } from "./RentalsPanel";
import ReportsPanel from "./ReportsPanel";
import ReturnRentalModal from "./ReturnRentalModal";
import SettingsPanel from "./SettingsPanel";
import VouchersPanel from "./VouchersPanel";

type NavKey =
  | "overview"
  | "initiate"
  | "rentals"
  | "inventory"
  | "trade"
  | "vouchers"
  | "billing"
  | "reports"
  | "settings";

const NAV_META: Record<
  NavKey,
  { label: string; breadcrumb: string; description: string }
> = {
  overview: {
    label: "Overview",
    breadcrumb: "Operational Overview",
    description: "Live laboratory rental activity, stock alerts, and collections",
  },
  initiate: {
    label: "Initiate Rental",
    breadcrumb: "Initiate Rental",
    description: "Issue laboratory components and deduct available stock",
  },
  rentals: {
    label: "Rentals & Returns",
    breadcrumb: "Rentals & Returns",
    description: "Active rental register, return settlement, and cash bills",
  },
  inventory: {
    label: "Inventory",
    breadcrumb: "Asset Inventory",
    description: "Manage laboratory components, stock quantities, and tariffs",
  },
  trade: {
    label: "Buy & Sell Components",
    breadcrumb: "Component Sales & Procurement",
    description:
      "Sell components from stock or record purchases with automatic stock sync and cash bills",
  },
  vouchers: {
    label: "Prize & Talk Cash Bills",
    breadcrumb: "Disbursement Vouchers",
    description:
      "Generate cash bills for event prize money and talk session speaker remunerations",
  },
  billing: {
    label: "Billing & Transactions",
    breadcrumb: "Billing & Transactions",
    description: "Component-wise invoices, member discounts, and payment ledger",
  },
  reports: {
    label: "Reports",
    breadcrumb: "Operational Reports",
    description: "Monthly summaries, utilization metrics, and CSV exports",
  },
  settings: {
    label: "Settings",
    breadcrumb: "System Settings",
    description: "Administrator profile, tariff policy, and workstation defaults",
  },
};

const POSITION_STORAGE_KEY = "robocek_default_issuer_position";

function AdminPortalWorkspace({
  adminProfile,
  onSignOut,
}: {
  adminProfile: AdminUserProfile;
  onSignOut: () => Promise<void>;
}) {
  const [activeNav, setActiveNav] = useState<NavKey>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");

  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [rentals, setRentals] = useState<RentalDoc[]>([]);
  const [cashTransactions, setCashTransactions] = useState<
    CashTransactionDoc[]
  >([]);
  const [loadingData, setLoadingData] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [defaultIssuerPosition, setDefaultIssuerPosition] = useState(() => {
    if (typeof window === "undefined") return "Admin";
    return localStorage.getItem(POSITION_STORAGE_KEY) || "Admin";
  });

  const [quickReturnRental, setQuickReturnRental] = useState<RentalDoc | null>(
    null
  );
  const [quickPaymentRental, setQuickPaymentRental] =
    useState<RentalDoc | null>(null);
  const [quickStockItem, setQuickStockItem] = useState<InventoryItem | null>(
    null
  );

  const showToast = (message: string) => {
    setToast(message);
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let invLoaded = false;
    let rentLoaded = false;

    const unsubInv = subscribeInventory(
      (items) => {
        setInventory(items);
        invLoaded = true;
        if (rentLoaded) setLoadingData(false);
      },
      (err) => {
        setSyncError(err.message);
        setLoadingData(false);
      }
    );

    const unsubRentals = subscribeRentals(
      (list) => {
        setRentals(list);
        rentLoaded = true;
        if (invLoaded) setLoadingData(false);
      },
      (err) => {
        setSyncError(err.message);
        setLoadingData(false);
      }
    );

    const unsubCash = subscribeCashTransactions(
      (list) => {
        setCashTransactions(list);
      },
      (err) => {
        setSyncError(err.message);
      }
    );

    return () => {
      unsubInv();
      unsubRentals();
      unsubCash();
    };
  }, []);

  const inventoryLookup = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    inventory.forEach((item) => map.set(item.id, item));
    return map;
  }, [inventory]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    inventory.forEach((i) => {
      if (i.category) set.add(i.category);
    });
    return Array.from(set).sort();
  }, [inventory]);

  const activeRentalsCount = useMemo(
    () => rentals.filter((r) => !isRentalReturned(r)).length,
    [rentals]
  );

  const handleUpdateDefaultPosition = (next: string) => {
    setDefaultIssuerPosition(next);
    if (typeof window !== "undefined") {
      localStorage.setItem(POSITION_STORAGE_KEY, next);
    }
  };

  const navItems: Array<{
    key: NavKey;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "initiate", label: "Initiate Rental", icon: PlusSquare },
    {
      key: "rentals",
      label: "Rentals & Returns",
      icon: ClipboardList,
      count: activeRentalsCount,
    },
    {
      key: "inventory",
      label: "Inventory",
      icon: Boxes,
      count: inventory.length,
    },
    {
      key: "trade",
      label: "Buy & Sell Components",
      icon: ArrowLeftRight,
    },
    {
      key: "vouchers",
      label: "Prize & Talk Cash Bills",
      icon: Award,
    },
    { key: "billing", label: "Billing & Transactions", icon: Receipt },
    { key: "reports", label: "Reports", icon: BarChart3 },
    { key: "settings", label: "Settings", icon: Settings },
  ];

  const handleSelectNav = (key: NavKey) => {
    setActiveNav(key);
    setMobileMenuOpen(false);
  };

  const currentMeta = NAV_META[activeNav];

  return (
    <div className="min-h-screen bg-[#F7F7F8] text-zinc-950 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-zinc-200 bg-white z-30">
        {/* Brand Header */}
        <div className="h-16 px-5 border-b border-zinc-200 flex items-center gap-3">
          <Image
            src="/logo_black.png"
            alt="ROBOCEK Logo"
            width={96}
            height={28}
            className="h-7 w-auto object-contain shrink-0"
            priority
          />
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500 leading-tight">
              Asset &amp; Rental ERP
            </div>
            <div className="text-[11px] text-zinc-700 font-medium truncate">
              GCE Kannur
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
            Operations
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelectNav(item.key)}
                className={`w-full flex items-center justify-between rounded-md px-3 py-2 text-xs font-medium transition cursor-pointer ${
                  active
                    ? "bg-zinc-950 text-white"
                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span
                    className={`font-mono text-[10px] rounded px-1.5 py-0.5 ${
                      active
                        ? "bg-zinc-800 text-zinc-200"
                        : "bg-zinc-100 text-zinc-600"
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="border-t border-zinc-200 p-4 space-y-2">
          <div className="flex items-center gap-2 text-[11px] text-zinc-600">
            <span className="h-2 w-2 rounded-full bg-emerald-600" />
            <span>Firestore Connected</span>
          </div>
          <p className="text-[10px] text-zinc-400 leading-relaxed">
            ROBOCEK Robotics Club
            <br />
            Government College of Engineering Kannur
          </p>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-zinc-950/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white border-r border-zinc-200 flex flex-col z-10">
            <div className="h-14 px-4 border-b border-zinc-200 flex items-center justify-between">
              <Image
                src="/logo_black.png"
                alt="ROBOCEK Logo"
                width={84}
                height={24}
                className="h-6 w-auto object-contain"
                priority
              />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1 text-zinc-500 hover:text-zinc-950 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleSelectNav(item.key)}
                    className={`w-full flex items-center justify-between rounded-md px-3 py-2 text-xs font-medium cursor-pointer ${
                      active
                        ? "bg-zinc-950 text-white"
                        : "text-zinc-700 hover:bg-zinc-100"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.count !== undefined && (
                      <span className="font-mono text-[10px]">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Navigation Header */}
        <header className="sticky top-0 z-20 h-16 border-b border-zinc-200 bg-white px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-md border border-zinc-300 p-1.5 text-zinc-700 hover:bg-zinc-100 cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] font-mono text-zinc-500 truncate">
                ROBOCEK ERP / {currentMeta.breadcrumb}
              </div>
              <h1 className="text-sm sm:text-base font-semibold text-zinc-950 truncate">
                {currentMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {(activeNav === "inventory" ||
              activeNav === "rentals" ||
              activeNav === "billing") && (
              <div className="relative hidden md:block w-56">
                <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder="Quick search..."
                  className="w-full rounded-md border border-zinc-300 bg-zinc-50 pl-8 pr-3 py-1.5 text-xs text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:bg-white focus:border-zinc-950"
                />
              </div>
            )}

            <div className="hidden sm:flex items-center gap-2.5 border-l border-zinc-200 pl-3">
              <div className="text-right">
                <div className="text-xs font-medium text-zinc-950 leading-tight">
                  {adminProfile.name || adminProfile.email}
                </div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  {adminProfile.role}
                </div>
              </div>
              <span className="rounded border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 text-[10px] font-mono font-semibold uppercase text-zinc-800">
                ADMIN
              </span>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white hover:bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-800 transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </header>

        {/* Workspace Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-5">
          {/* Sub-header context line */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-200 pb-3">
            <p className="text-xs text-zinc-500">{currentMeta.description}</p>
            <div className="text-[11px] font-mono text-zinc-500">
              Tariff: 10% (≤30d) · +5%/wk (&gt;30d) · 50% Member Discount
            </div>
          </div>

          {toast && (
            <div className="flex items-center justify-between gap-3 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>{toast}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-[11px] font-medium text-emerald-800 hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {syncError && (
            <div className="flex items-start gap-2.5 rounded-md border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
              <AlertTriangle className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Firestore Synchronization Error</p>
                <p className="text-rose-700 mt-0.5">{syncError}</p>
              </div>
            </div>
          )}

          {loadingData ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div
                    key={n}
                    className="h-20 rounded-lg border border-zinc-200 bg-white animate-pulse"
                  />
                ))}
              </div>
              <div className="h-64 rounded-lg border border-zinc-200 bg-white animate-pulse" />
            </div>
          ) : (
            <>
              {activeNav === "overview" && (
                <OverviewPanel
                  inventory={inventory}
                  rentals={rentals}
                  inventoryLookup={inventoryLookup}
                  onNavigate={(tab) => handleSelectNav(tab)}
                  onProcessReturn={(rental) => setQuickReturnRental(rental)}
                  onUpdatePayment={(rental) => setQuickPaymentRental(rental)}
                  onAdjustStock={(item) => setQuickStockItem(item)}
                  onToast={showToast}
                />
              )}

              {activeNav === "initiate" && (
                <InitiateRentalPanel
                  inventory={inventory}
                  adminProfile={adminProfile}
                  defaultIssuerPosition={defaultIssuerPosition}
                  onRentalCreated={(created) => {
                    showToast(
                      `Issued rental ${created.rentalId} and updated Firestore stock.`
                    );
                    handleSelectNav("rentals");
                  }}
                />
              )}

              {activeNav === "rentals" && (
                <RentalsPanel
                  rentals={rentals}
                  inventoryLookup={inventoryLookup}
                  adminProfile={adminProfile}
                  globalSearch={globalSearch}
                  onToast={showToast}
                />
              )}

              {activeNav === "inventory" && (
                <InventoryPanel
                  inventory={inventory}
                  rentals={rentals}
                  globalSearch={globalSearch}
                  onToast={showToast}
                />
              )}

              {activeNav === "trade" && (
                <ComponentTradePanel
                  inventory={inventory}
                  transactions={cashTransactions}
                  adminProfile={adminProfile}
                  onToast={showToast}
                />
              )}

              {activeNav === "vouchers" && (
                <VouchersPanel
                  transactions={cashTransactions}
                  adminProfile={adminProfile}
                  onToast={showToast}
                />
              )}

              {activeNav === "billing" && (
                <BillingPanel
                  rentals={rentals}
                  inventoryLookup={inventoryLookup}
                  adminProfile={adminProfile}
                  globalSearch={globalSearch}
                  onToast={showToast}
                />
              )}

              {activeNav === "reports" && (
                <ReportsPanel
                  inventory={inventory}
                  rentals={rentals}
                  cashTransactions={cashTransactions}
                  onToast={showToast}
                />
              )}

              {activeNav === "settings" && (
                <SettingsPanel
                  adminProfile={adminProfile}
                  defaultIssuerPosition={defaultIssuerPosition}
                  onUpdateDefaultPosition={handleUpdateDefaultPosition}
                  onToast={showToast}
                />
              )}
            </>
          )}
        </main>
      </div>

      {quickReturnRental && (
        <ReturnRentalModal
          rental={quickReturnRental}
          inventoryLookup={inventoryLookup}
          adminName={adminProfile.name || adminProfile.email || "Admin"}
          onClose={() => setQuickReturnRental(null)}
          onReturned={(updated) => {
            showToast(
              `Processed return for ${updated.rentalId}, restored stock, and saved PDF cash bill.`
            );
          }}
        />
      )}

      {quickPaymentRental && (
        <PaymentStatusModal
          rental={quickPaymentRental}
          adminProfile={adminProfile}
          onClose={() => setQuickPaymentRental(null)}
          onUpdated={showToast}
        />
      )}

      {quickStockItem && (
        <InventoryModal
          item={quickStockItem}
          existingCategories={categories}
          initialFocus="stock"
          onClose={() => setQuickStockItem(null)}
          onSaved={showToast}
        />
      )}
    </div>
  );
}

export default function AdminPortal() {
  return (
    <AdminGate>
      {({ adminProfile, onSignOut }) => (
        <AdminPortalWorkspace
          adminProfile={adminProfile}
          onSignOut={onSignOut}
        />
      )}
    </AdminGate>
  );
}
