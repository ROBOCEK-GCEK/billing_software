"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import type { AdminUserProfile } from "@/lib/types";
import { SectionHeader, SectionPanel, StatusBadge } from "./ui/Primitives";

interface SettingsPanelProps {
  adminProfile: AdminUserProfile;
  defaultIssuerPosition: string;
  onUpdateDefaultPosition: (next: string) => void;
  onToast: (message: string) => void;
}

export default function SettingsPanel({
  adminProfile,
  defaultIssuerPosition,
  onUpdateDefaultPosition,
  onToast,
}: SettingsPanelProps) {
  const [positionInput, setPositionInput] = useState(defaultIssuerPosition);

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = positionInput.trim() || "Admin";
    onUpdateDefaultPosition(cleaned);
    onToast(`Default issuer designation updated to "${cleaned}".`);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
      {/* Authenticated Administrator Record */}
      <SectionPanel>
        <SectionHeader
          title="Authenticated Administrator"
          description="Session identity verified via Firebase Authentication"
        />
        <div className="p-5 space-y-3 text-xs">
          <div className="flex justify-between border-b border-zinc-100 pb-2.5">
            <span className="text-zinc-500">Name</span>
            <span className="font-medium text-zinc-950">
              {adminProfile.name || "Administrator"}
            </span>
          </div>
          <div className="flex justify-between border-b border-zinc-100 pb-2.5">
            <span className="text-zinc-500">Email</span>
            <span className="font-mono text-zinc-900">{adminProfile.email}</span>
          </div>
          <div className="flex justify-between border-b border-zinc-100 pb-2.5">
            <span className="text-zinc-500">Access Role</span>
            <StatusBadge variant="info">
              {adminProfile.role.toUpperCase()}
            </StatusBadge>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Firebase UID</span>
            <span className="font-mono text-[11px] text-zinc-700 break-all">
              {adminProfile.uid}
            </span>
          </div>
        </div>
      </SectionPanel>

      {/* Active Tariff Policy Reference */}
      <SectionPanel>
        <SectionHeader
          title="ROBOCEK Rental Tariff & Discount Policy"
          description="Applied automatically during rental initiation, return settlement, and PDF billing"
        />
        <div className="p-5 space-y-3 text-xs">
          <div className="flex justify-between border-b border-zinc-100 pb-2.5">
            <span className="text-zinc-500">Minimum Billing Period</span>
            <span className="font-medium text-zinc-950">
              1 Month (≤ 30 days)
            </span>
          </div>
          <div className="flex justify-between border-b border-zinc-100 pb-2.5">
            <span className="text-zinc-500">1-Month Base Rate</span>
            <span className="font-mono font-medium text-zinc-950">
              10% of component price
            </span>
          </div>
          <div className="flex justify-between border-b border-zinc-100 pb-2.5">
            <span className="text-zinc-500">Extended Period (&gt; 30 days)</span>
            <span className="font-mono font-medium text-zinc-950">
              +5% per extra week (ceil)
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">ROBOCEK Member Discount</span>
            <span className="font-mono font-semibold text-emerald-700">
              50% off total bill
            </span>
          </div>
        </div>
      </SectionPanel>

      {/* Workstation Defaults */}
      <SectionPanel>
        <SectionHeader
          title="Admin Workstation Preferences"
          description="Local browser defaults for issuing rentals and generating invoices"
        />
        <form onSubmit={handleSavePreferences} className="p-5 space-y-4 text-xs">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">
              Default Issuer Role / Designation
            </label>
            <input
              type="text"
              value={positionInput}
              onChange={(e) => setPositionInput(e.target.value)}
              placeholder="e.g. President, Coordinator, Inventory Lead"
              className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-950 focus:outline-none focus:border-zinc-950"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-md bg-zinc-950 hover:bg-zinc-800 px-4 py-2 text-xs font-medium text-white cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            Save Preference
          </button>
        </form>
      </SectionPanel>

      {/* Firebase Project Connection */}
      <SectionPanel>
        <SectionHeader
          title="Connected Database & Organization"
          description="Live Firestore project backing this ERP instance"
        />
        <div className="p-5 space-y-3 text-xs">
          <div className="flex justify-between border-b border-zinc-100 pb-2.5">
            <span className="text-zinc-500">Organization</span>
            <span className="font-medium text-zinc-950">
              ROBOCEK Robotics Club | GCE Kannur
            </span>
          </div>
          <div className="flex justify-between border-b border-zinc-100 pb-2.5">
            <span className="text-zinc-500">Firebase Project ID</span>
            <span className="font-mono text-zinc-900">
              {process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "robocek-components"}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-500">Collections Synced</span>
            <span className="font-mono text-zinc-700">
              components, stock, rentals, cash_transactions
            </span>
          </div>
        </div>
      </SectionPanel>
    </div>
  );
}
