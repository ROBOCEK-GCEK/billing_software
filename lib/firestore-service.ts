import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "./firebase";
import { calculateRentalQuote, roundCurrency, toDateInputValue } from "./pricing";
import type {
  AdminUserProfile,
  CashTransactionDoc,
  CashTransactionType,
  ComponentDoc,
  InventoryItem,
  PaymentStatus,
  RentalDoc,
  StockDoc,
  TradeLineItem,
} from "./types";

export function toIsoFromDateInput(dateInput: string): string {
  const normalized = toDateInputValue(dateInput);
  return `${normalized}T00:00:00.000Z`;
}

export function slugifyComponentId(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9()]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export async function fetchAdminProfile(
  uid: string
): Promise<AdminUserProfile | null> {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    uid,
    email: String(data.email ?? ""),
    name: String(data.name ?? ""),
    role: String(data.role ?? ""),
    userType: data.userType ? String(data.userType) : undefined,
    createdAt: data.createdAt ? String(data.createdAt) : undefined,
  };
}

export function subscribeInventory(
  onUpdate: (items: InventoryItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  let componentsMap = new Map<string, ComponentDoc>();
  let stockMap = new Map<string, StockDoc>();
  let hasComponents = false;
  let hasStock = false;

  const emit = () => {
    if (!hasComponents && !hasStock) return;
    const allIds = new Set([...componentsMap.keys(), ...stockMap.keys()]);
    const merged: InventoryItem[] = [];
    for (const id of allIds) {
      const comp = componentsMap.get(id);
      const stk = stockMap.get(id);
      if (!comp) continue;
      merged.push({
        id,
        name: comp.name,
        category: comp.category,
        rentable: comp.rentable,
        sale_price: comp.sale_price,
        imageUrl: comp.imageUrl,
        available_qty: stk ? stk.available_qty : 0,
        total_qty: stk ? stk.total_qty : 0,
        damaged_qty: stk?.damaged_qty ?? 0,
      });
    }
    merged.sort((a, b) => a.name.localeCompare(b.name));
    onUpdate(merged);
  };

  const unsubComponents = onSnapshot(
    collection(db, "components"),
    (snapshot) => {
      componentsMap = new Map();
      snapshot.forEach((d) => {
        const data = d.data();
        componentsMap.set(d.id, {
          id: d.id,
          name: String(data.name ?? d.id),
          category: String(data.category ?? "Uncategorized"),
          rentable: data.rentable !== false,
          sale_price: Number(data.sale_price ?? 0),
          imageUrl: data.imageUrl ? String(data.imageUrl) : undefined,
        });
      });
      hasComponents = true;
      emit();
    },
    (error) => onError(error)
  );

  const unsubStock = onSnapshot(
    collection(db, "stock"),
    (snapshot) => {
      stockMap = new Map();
      snapshot.forEach((d) => {
        const data = d.data();
        stockMap.set(d.id, {
          id: d.id,
          available_qty: Number(data.available_qty ?? 0),
          total_qty: Number(data.total_qty ?? 0),
          damaged_qty: Number(data.damaged_qty ?? 0),
        });
      });
      hasStock = true;
      emit();
    },
    (error) => onError(error)
  );

  return () => {
    unsubComponents();
    unsubStock();
  };
}

export function subscribeRentals(
  onUpdate: (rentals: RentalDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, "rentals"),
    (snapshot) => {
      const list: RentalDoc[] = [];
      snapshot.forEach((d) => {
        const data = d.data();
        const rawItems = Array.isArray(data.items) ? data.items : [];
        list.push({
          id: d.id,
          rentalId: String(data.rentalId ?? d.id),
          customerName: String(data.customerName ?? ""),
          customerContact: String(data.customerContact ?? ""),
          customerEmail: data.customerEmail
            ? String(data.customerEmail)
            : undefined,
          issuedBy: String(data.issuedBy ?? ""),
          position: String(data.position ?? ""),
          rentDate: String(data.rentDate ?? ""),
          expectedReturnDate: String(data.expectedReturnDate ?? ""),
          actualReturnDate: data.actualReturnDate
            ? String(data.actualReturnDate)
            : undefined,
          duration: Number(data.duration ?? 1),
          rentalDays:
            data.rentalDays !== undefined ? Number(data.rentalDays) : undefined,
          extraWeeks:
            data.extraWeeks !== undefined ? Number(data.extraWeeks) : undefined,
          isRobocekMember: Boolean(data.isRobocekMember),
          discountRate:
            data.discountRate !== undefined
              ? Number(data.discountRate)
              : undefined,
          discountAmount:
            data.discountAmount !== undefined
              ? Number(data.discountAmount)
              : undefined,
          subtotal:
            data.subtotal !== undefined ? Number(data.subtotal) : undefined,
          totalCost: Number(data.totalCost ?? 0),
          tax: Number(data.tax ?? 0),
          grandTotal: Number(data.grandTotal ?? data.totalCost ?? 0),
          items: rawItems.map((item: Record<string, unknown>) => ({
            id: String(item.id ?? ""),
            name: String(item.name ?? ""),
            quantity: Number(item.quantity ?? 1),
            salePrice:
              item.salePrice !== undefined ? Number(item.salePrice) : undefined,
            baseRentPrice: Number(item.baseRentPrice ?? 0),
            monthlyPrice: Number(item.monthlyPrice ?? item.baseRentPrice ?? 0),
            maxAvailable:
              item.maxAvailable !== undefined
                ? Number(item.maxAvailable)
                : undefined,
            totalPrice: Number(item.totalPrice ?? 0),
          })),
          status: String(data.status ?? "active"),
          paymentStatus:
            data.paymentStatus === "paid" ? "paid" : "unpaid",
          paidAmount:
            data.paidAmount !== undefined ? Number(data.paidAmount) : 0,
          paymentDate: data.paymentDate ? String(data.paymentDate) : undefined,
          paymentMethod: data.paymentMethod
            ? String(data.paymentMethod)
            : undefined,
          paymentNote: data.paymentNote ? String(data.paymentNote) : undefined,
          paymentUpdatedBy: data.paymentUpdatedBy
            ? String(data.paymentUpdatedBy)
            : undefined,
          source: data.source ? String(data.source) : undefined,
          createdFromRequest: data.createdFromRequest
            ? String(data.createdFromRequest)
            : undefined,
          notes: data.notes ? String(data.notes) : undefined,
        });
      });

      list.sort((a, b) => {
        const dateA = new Date(a.rentDate || 0).getTime();
        const dateB = new Date(b.rentDate || 0).getTime();
        if (dateB !== dateA) return dateB - dateA;
        return b.rentalId.localeCompare(a.rentalId);
      });
      onUpdate(list);
    },
    (error) => onError(error)
  );
}

export async function saveInventoryItem(params: {
  id?: string;
  name: string;
  category: string;
  sale_price: number;
  rentable: boolean;
  total_qty: number;
  available_qty: number;
  damaged_qty?: number;
  isNew?: boolean;
}): Promise<string> {
  const id = params.id?.trim() || slugifyComponentId(params.name);
  const damagedQty = Number(params.damaged_qty ?? 0);
  if (!id) {
    throw new Error("Component name must produce a valid document ID.");
  }
  if (params.sale_price < 0) {
    throw new Error("Sale price cannot be negative.");
  }
  if (params.total_qty < 0 || params.available_qty < 0 || damagedQty < 0) {
    throw new Error("Stock quantities cannot be negative.");
  }
  if (params.available_qty + damagedQty > params.total_qty) {
    throw new Error(
      "Available + damaged quantity cannot exceed total stock quantity."
    );
  }

  const compRef = doc(db, "components", id);
  const stockRef = doc(db, "stock", id);

  if (params.isNew) {
    const existing = await getDoc(compRef);
    if (existing.exists()) {
      throw new Error(`A component with ID "${id}" already exists.`);
    }
  }

  const batch = writeBatch(db);
  batch.set(
    compRef,
    {
      name: params.name.trim(),
      category: params.category.trim(),
      sale_price: Number(params.sale_price),
      rentable: Boolean(params.rentable),
    },
    { merge: true }
  );
  batch.set(
    stockRef,
    {
      total_qty: Number(params.total_qty),
      available_qty: Number(params.available_qty),
      damaged_qty: damagedQty,
    },
    { merge: true }
  );
  await batch.commit();
  return id;
}

export async function initiateRental(params: {
  customerName: string;
  customerContact: string;
  customerEmail?: string;
  issuedBy: string;
  position: string;
  rentDate: string;
  expectedReturnDate: string;
  isRobocekMember: boolean;
  paymentStatus?: PaymentStatus;
  paymentMethod?: string;
  notes?: string;
  items: Array<{
    id: string;
    name: string;
    quantity: number;
    salePrice: number;
    isUnlisted?: boolean;
    category?: string;
  }>;
}): Promise<RentalDoc> {
  if (!params.customerName.trim()) {
    throw new Error("Borrower name is required.");
  }
  if (!params.customerContact.trim()) {
    throw new Error("Borrower contact number is required.");
  }
  if (params.items.length === 0) {
    throw new Error("Select at least one component to rent.");
  }

  const quote = calculateRentalQuote({
    rentDate: params.rentDate,
    endDate: params.expectedReturnDate,
    isRobocekMember: params.isRobocekMember,
    items: params.items,
  });

  const rentalId = `RENT_${Date.now()}`;
  const rentalRef = doc(db, "rentals", rentalId);

  const createdRental = await runTransaction(db, async (tx) => {
    const stockSnapshots = await Promise.all(
      quote.items.map((item, idx) => {
        const rawItem = params.items[idx];
        if (rawItem?.isUnlisted) {
          const baseSlug =
            slugifyComponentId(item.name) || `item_${Date.now()}_${idx}`;
          return tx.get(doc(db, "components", baseSlug));
        }
        return tx.get(doc(db, "stock", item.id));
      })
    );

    const stockUpdates: Array<{
      id: string;
      newAvailable: number;
      currentAvailable: number;
    }> = [];
    const newInventoryItems: Array<{
      id: string;
      name: string;
      category: string;
      sale_price: number;
      quantity: number;
    }> = [];
    const resolvedIds: string[] = [];

    for (let i = 0; i < quote.items.length; i++) {
      const item = quote.items[i];
      const rawItem = params.items[i];
      const snap = stockSnapshots[i];

      if (item.quantity <= 0) {
        throw new Error(`Quantity for "${item.name}" must be at least 1.`);
      }

      if (rawItem?.isUnlisted) {
        const baseSlug =
          slugifyComponentId(item.name) || `item_${Date.now()}_${i}`;
        const finalId = snap.exists()
          ? `${baseSlug}_${Date.now().toString().slice(-5)}_${i}`
          : baseSlug;
        resolvedIds.push(finalId);
        newInventoryItems.push({
          id: finalId,
          name: item.name.trim(),
          category: rawItem.category?.trim() || "Unlisted / Custom",
          sale_price: item.salePrice,
          quantity: item.quantity,
        });
      } else {
        if (!snap.exists()) {
          throw new Error(`Stock record not found for "${item.name}".`);
        }
        const data = snap.data();
        const currentAvailable = Number(data.available_qty ?? 0);
        if (currentAvailable < item.quantity) {
          throw new Error(
            `Insufficient stock for "${item.name}" (available: ${currentAvailable}, requested: ${item.quantity}).`
          );
        }
        resolvedIds.push(item.id);
        stockUpdates.push({
          id: item.id,
          newAvailable: currentAvailable - item.quantity,
          currentAvailable,
        });
      }
    }

    for (const upd of stockUpdates) {
      tx.update(doc(db, "stock", upd.id), {
        available_qty: upd.newAvailable,
      });
    }

    for (const newItem of newInventoryItems) {
      tx.set(doc(db, "components", newItem.id), {
        name: newItem.name,
        category: newItem.category,
        sale_price: newItem.sale_price,
        rentable: true,
      });
      tx.set(doc(db, "stock", newItem.id), {
        available_qty: 0,
        total_qty: newItem.quantity,
        damaged_qty: 0,
      });
    }

    const stockAvailMap = new Map(
      stockUpdates.map((u) => [u.id, u.currentAvailable])
    );

    const rentalPayload: Omit<RentalDoc, "id"> = {
      rentalId,
      customerName: params.customerName.trim(),
      customerContact: params.customerContact.trim(),
      ...(params.customerEmail?.trim()
        ? { customerEmail: params.customerEmail.trim() }
        : {}),
      issuedBy: params.issuedBy.trim(),
      position: params.position.trim() || "Admin",
      rentDate: toIsoFromDateInput(params.rentDate),
      expectedReturnDate: toIsoFromDateInput(params.expectedReturnDate),
      duration: Math.max(1, Math.ceil(quote.period.days / 30)),
      rentalDays: quote.period.days,
      extraWeeks: quote.period.extraWeeks,
      isRobocekMember: quote.isRobocekMember,
      discountRate: quote.discountRate,
      discountAmount: quote.discountAmount,
      subtotal: quote.subtotal,
      totalCost: quote.subtotal,
      tax: 0,
      grandTotal: quote.grandTotal,
      items: quote.items.map((item, idx) => {
        const finalId = resolvedIds[idx];
        const maxAvail = stockAvailMap.get(finalId);
        return {
          id: finalId,
          name: item.name,
          quantity: item.quantity,
          salePrice: item.salePrice,
          baseRentPrice: item.baseRentPrice,
          monthlyPrice: item.monthlyPrice,
          ...(maxAvail !== undefined ? { maxAvailable: maxAvail } : {}),
          totalPrice: item.totalPrice,
        };
      }),
      status: "active",
      paymentStatus: params.paymentStatus ?? "unpaid",
      paidAmount: params.paymentStatus === "paid" ? quote.grandTotal : 0,
      ...(params.paymentStatus === "paid"
        ? {
            paymentDate: toIsoFromDateInput(params.rentDate),
            paymentMethod: params.paymentMethod || "Cash",
            paymentUpdatedBy: params.issuedBy.trim(),
          }
        : {}),
      source: "admin",
      ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    };

    tx.set(rentalRef, rentalPayload);
    return { id: rentalId, ...rentalPayload };
  });

  return createdRental;
}

export async function completeRentalReturn(params: {
  rental: RentalDoc;
  rentDate: string;
  actualReturnDate: string;
  isRobocekMember: boolean;
  paymentStatus: PaymentStatus;
  paymentMethod?: string;
  paymentDate?: string;
  paymentNote?: string;
  updatedBy?: string;
  inventoryLookup?: Map<string, InventoryItem>;
}): Promise<RentalDoc> {
  const quote = calculateRentalQuote({
    rentDate: params.rentDate,
    endDate: params.actualReturnDate,
    isRobocekMember: params.isRobocekMember,
    items: params.rental.items.map((item) => {
      const inv = params.inventoryLookup?.get(item.id);
      return {
        id: item.id,
        name: item.name,
        quantity: item.quantity,
        salePrice: item.salePrice ?? inv?.sale_price,
        baseRentPrice: item.baseRentPrice,
        monthlyPrice: item.monthlyPrice,
        maxAvailable: item.maxAvailable,
      };
    }),
  });

  const rentalRef = doc(db, "rentals", params.rental.id);

  const updatedRental = await runTransaction(db, async (tx) => {
    const rentalSnap = await tx.get(rentalRef);
    if (!rentalSnap.exists()) {
      throw new Error("Rental record no longer exists.");
    }
    const existingData = rentalSnap.data();
    if (existingData.status === "returned") {
      throw new Error("This rental has already been marked as returned.");
    }

    const stockSnaps = await Promise.all(
      params.rental.items.map((item) => tx.get(doc(db, "stock", item.id)))
    );

    for (let i = 0; i < params.rental.items.length; i++) {
      const item = params.rental.items[i];
      const snap = stockSnaps[i];
      if (snap.exists()) {
        const sData = snap.data();
        const currentAvail = Number(sData.available_qty ?? 0);
        const totalQty = Number(sData.total_qty ?? currentAvail + item.quantity);
        const restored = Math.min(totalQty, currentAvail + item.quantity);
        tx.update(doc(db, "stock", item.id), { available_qty: restored });
      }
    }

    const rentIso = toIsoFromDateInput(params.rentDate);
    const actualReturnIso = toIsoFromDateInput(params.actualReturnDate);
    const durationMonths = Math.max(1, Math.ceil(quote.period.days / 30));

    const updatedItems = quote.items.map((item) => ({
      id: item.id,
      name: item.name,
      quantity: item.quantity,
      salePrice: item.salePrice,
      baseRentPrice: item.baseRentPrice,
      monthlyPrice: item.monthlyPrice,
      ...(item.maxAvailable !== undefined
        ? { maxAvailable: item.maxAvailable }
        : {}),
      totalPrice: item.totalPrice,
    }));

    const isPaid = params.paymentStatus === "paid";

    const patch: Partial<RentalDoc> = {
      status: "returned",
      rentDate: rentIso,
      actualReturnDate: actualReturnIso,
      duration: durationMonths,
      rentalDays: quote.period.days,
      extraWeeks: quote.period.extraWeeks,
      isRobocekMember: quote.isRobocekMember,
      discountRate: quote.discountRate,
      discountAmount: quote.discountAmount,
      subtotal: quote.subtotal,
      totalCost: quote.subtotal,
      tax: 0,
      grandTotal: quote.grandTotal,
      items: updatedItems,
      paymentStatus: params.paymentStatus,
      paidAmount: isPaid ? quote.grandTotal : 0,
      ...(isPaid
        ? {
            paymentDate: toIsoFromDateInput(
              params.paymentDate || params.actualReturnDate
            ),
            paymentMethod: params.paymentMethod || "Cash",
            ...(params.paymentNote?.trim()
              ? { paymentNote: params.paymentNote.trim() }
              : {}),
            ...(params.updatedBy ? { paymentUpdatedBy: params.updatedBy } : {}),
          }
        : {
            paymentDate: "",
            paymentMethod: "",
          }),
    };

    tx.update(rentalRef, patch);

    return {
      ...params.rental,
      ...patch,
    };
  });

  return updatedRental;
}

export async function updateRentalPayment(params: {
  rental: RentalDoc;
  paymentStatus: PaymentStatus;
  paymentMethod?: string;
  paymentDate?: string;
  paymentNote?: string;
  updatedBy: string;
}): Promise<void> {
  const isPaid = params.paymentStatus === "paid";
  const rentalRef = doc(db, "rentals", params.rental.id);
  await updateDoc(rentalRef, {
    paymentStatus: params.paymentStatus,
    paidAmount: isPaid ? params.rental.grandTotal : 0,
    paymentDate: isPaid
      ? toIsoFromDateInput(params.paymentDate || toDateInputValue())
      : "",
    paymentMethod: isPaid ? params.paymentMethod || "Cash" : "",
    paymentNote: params.paymentNote?.trim() || "",
    paymentUpdatedBy: params.updatedBy,
  });
}

const VOUCHER_PREFIX: Record<CashTransactionType, string> = {
  prize_money: "PRIZE",
  talk_remuneration: "TALK",
  component_sale: "SALE",
  component_purchase: "BUY",
};

export function subscribeCashTransactions(
  onUpdate: (transactions: CashTransactionDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, "cash_transactions"),
    (snapshot) => {
      const list: CashTransactionDoc[] = [];
      snapshot.forEach((d) => {
        const data = d.data();
        const rawItems = Array.isArray(data.items) ? data.items : undefined;
        list.push({
          id: d.id,
          voucherId: String(data.voucherId ?? d.id),
          type: (data.type as CashTransactionType) || "prize_money",
          partyName: String(data.partyName ?? ""),
          partyContact: data.partyContact
            ? String(data.partyContact)
            : undefined,
          partyDetail: data.partyDetail ? String(data.partyDetail) : undefined,
          eventName: data.eventName ? String(data.eventName) : undefined,
          prizePosition: data.prizePosition
            ? String(data.prizePosition)
            : undefined,
          sessionTopic: data.sessionTopic
            ? String(data.sessionTopic)
            : undefined,
          sessionDuration: data.sessionDuration
            ? String(data.sessionDuration)
            : undefined,
          transactionDate: String(data.transactionDate ?? ""),
          items: rawItems?.map((it: Record<string, unknown>) => ({
            id: String(it.id ?? ""),
            name: String(it.name ?? ""),
            category: it.category ? String(it.category) : undefined,
            quantity: Number(it.quantity ?? 1),
            unitPrice: Number(it.unitPrice ?? 0),
            totalPrice: Number(it.totalPrice ?? 0),
            salePrice:
              it.salePrice !== undefined ? Number(it.salePrice) : undefined,
          })),
          subtotal: Number(data.subtotal ?? 0),
          discountAmount: Number(data.discountAmount ?? 0),
          grandTotal: Number(data.grandTotal ?? 0),
          paymentStatus: data.paymentStatus === "paid" ? "paid" : "unpaid",
          paymentMethod: data.paymentMethod
            ? String(data.paymentMethod)
            : undefined,
          paymentDate: data.paymentDate ? String(data.paymentDate) : undefined,
          paymentNote: data.paymentNote ? String(data.paymentNote) : undefined,
          issuedBy: String(data.issuedBy ?? ""),
          notes: data.notes ? String(data.notes) : undefined,
          createdAt: String(data.createdAt ?? data.transactionDate ?? ""),
        });
      });

      list.sort((a, b) => {
        const tA = new Date(a.transactionDate || a.createdAt || 0).getTime();
        const tB = new Date(b.transactionDate || b.createdAt || 0).getTime();
        if (tB !== tA) return tB - tA;
        return b.voucherId.localeCompare(a.voucherId);
      });
      onUpdate(list);
    },
    (error) => onError(error)
  );
}

export async function createCashVoucher(params: {
  type: "prize_money" | "talk_remuneration";
  partyName: string;
  partyContact?: string;
  partyDetail?: string;
  eventName?: string;
  prizePosition?: string;
  sessionTopic?: string;
  sessionDuration?: string;
  transactionDate: string;
  amount: number;
  paymentStatus: PaymentStatus;
  paymentMethod?: string;
  paymentNote?: string;
  issuedBy: string;
  notes?: string;
}): Promise<CashTransactionDoc> {
  if (!params.partyName.trim()) {
    throw new Error("Recipient / speaker name is required.");
  }
  if (params.amount <= 0 || Number.isNaN(params.amount)) {
    throw new Error("Amount must be greater than zero.");
  }

  const voucherId = `${VOUCHER_PREFIX[params.type]}_${Date.now()}`;
  const cleanAmount = roundCurrency(params.amount);
  const dateIso = toIsoFromDateInput(params.transactionDate);
  const isPaid = params.paymentStatus === "paid";

  const payload: Omit<CashTransactionDoc, "id"> = {
    voucherId,
    type: params.type,
    partyName: params.partyName.trim(),
    ...(params.partyContact?.trim()
      ? { partyContact: params.partyContact.trim() }
      : {}),
    ...(params.partyDetail?.trim()
      ? { partyDetail: params.partyDetail.trim() }
      : {}),
    ...(params.eventName?.trim()
      ? { eventName: params.eventName.trim() }
      : {}),
    ...(params.prizePosition?.trim()
      ? { prizePosition: params.prizePosition.trim() }
      : {}),
    ...(params.sessionTopic?.trim()
      ? { sessionTopic: params.sessionTopic.trim() }
      : {}),
    ...(params.sessionDuration?.trim()
      ? { sessionDuration: params.sessionDuration.trim() }
      : {}),
    transactionDate: dateIso,
    subtotal: cleanAmount,
    discountAmount: 0,
    grandTotal: cleanAmount,
    paymentStatus: params.paymentStatus,
    ...(isPaid
      ? {
          paymentMethod: params.paymentMethod || "Cash",
          paymentDate: dateIso,
          ...(params.paymentNote?.trim()
            ? { paymentNote: params.paymentNote.trim() }
            : {}),
        }
      : {}),
    issuedBy: params.issuedBy.trim() || "Admin",
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    createdAt: new Date().toISOString(),
  };

  await setDoc(doc(db, "cash_transactions", voucherId), payload);
  return { id: voucherId, ...payload };
}

export async function recordComponentTrade(params: {
  type: "component_sale" | "component_purchase";
  partyName: string;
  partyContact?: string;
  partyDetail?: string;
  transactionDate: string;
  discountAmount?: number;
  paymentStatus: PaymentStatus;
  paymentMethod?: string;
  paymentNote?: string;
  issuedBy: string;
  notes?: string;
  items: TradeLineItem[];
}): Promise<CashTransactionDoc> {
  if (!params.partyName.trim()) {
    throw new Error(
      params.type === "component_sale"
        ? "Buyer name is required."
        : "Vendor / supplier name is required."
    );
  }
  if (params.items.length === 0) {
    throw new Error("Add at least one component line item.");
  }

  const voucherId = `${VOUCHER_PREFIX[params.type]}_${Date.now()}`;
  const txRef = doc(db, "cash_transactions", voucherId);
  const dateIso = toIsoFromDateInput(params.transactionDate);

  const created = await runTransaction(db, async (tx) => {
    const snapshots = await Promise.all(
      params.items.map((item, idx) => {
        if (item.isUnlisted) {
          const baseSlug =
            slugifyComponentId(item.name) || `item_${Date.now()}_${idx}`;
          return tx.get(doc(db, "components", baseSlug));
        }
        return tx.get(doc(db, "stock", item.id));
      })
    );

    const stockUpdates: Array<{
      id: string;
      available_qty: number;
      total_qty: number;
    }> = [];
    const newInventoryItems: Array<{
      id: string;
      name: string;
      category: string;
      sale_price: number;
      available_qty: number;
      total_qty: number;
    }> = [];
    const resolvedItems: TradeLineItem[] = [];

    for (let i = 0; i < params.items.length; i++) {
      const item = params.items[i];
      const snap = snapshots[i];
      if (item.quantity <= 0) {
        throw new Error(`Quantity for "${item.name}" must be at least 1.`);
      }
      if (item.unitPrice < 0) {
        throw new Error(`Price for "${item.name}" cannot be negative.`);
      }

      if (item.isUnlisted) {
        const baseSlug =
          slugifyComponentId(item.name) || `item_${Date.now()}_${i}`;
        const finalId = snap.exists()
          ? `${baseSlug}_${Date.now().toString().slice(-5)}_${i}`
          : baseSlug;

        // Sale of unlisted item leaves 0 available; purchase adds purchased qty to available & total
        const avail = params.type === "component_purchase" ? item.quantity : 0;
        const total = item.quantity;
        const catalogPrice =
          item.salePrice !== undefined && item.salePrice > 0
            ? item.salePrice
            : item.unitPrice;

        newInventoryItems.push({
          id: finalId,
          name: item.name.trim(),
          category: item.category?.trim() || "Unlisted / Custom",
          sale_price: roundCurrency(catalogPrice),
          available_qty: avail,
          total_qty: total,
        });
        resolvedItems.push({
          id: finalId,
          name: item.name.trim(),
          category: item.category?.trim() || "Unlisted / Custom",
          quantity: item.quantity,
          unitPrice: roundCurrency(item.unitPrice),
          totalPrice: roundCurrency(item.unitPrice * item.quantity),
        });
      } else {
        if (!snap.exists()) {
          throw new Error(`Stock record not found for "${item.name}".`);
        }
        const data = snap.data();
        const currAvail = Number(data.available_qty ?? 0);
        const currTotal = Number(data.total_qty ?? 0);

        if (params.type === "component_sale") {
          if (currAvail < item.quantity) {
            throw new Error(
              `Insufficient available stock to sell "${item.name}" (available: ${currAvail}, requested: ${item.quantity}).`
            );
          }
          stockUpdates.push({
            id: item.id,
            available_qty: currAvail - item.quantity,
            total_qty: Math.max(0, currTotal - item.quantity),
          });
        } else {
          stockUpdates.push({
            id: item.id,
            available_qty: currAvail + item.quantity,
            total_qty: currTotal + item.quantity,
          });
        }

        resolvedItems.push({
          id: item.id,
          name: item.name,
          category: item.category,
          quantity: item.quantity,
          unitPrice: roundCurrency(item.unitPrice),
          totalPrice: roundCurrency(item.unitPrice * item.quantity),
        });
      }
    }

    for (const upd of stockUpdates) {
      tx.update(doc(db, "stock", upd.id), {
        available_qty: upd.available_qty,
        total_qty: upd.total_qty,
      });
    }

    for (const newItem of newInventoryItems) {
      tx.set(doc(db, "components", newItem.id), {
        name: newItem.name,
        category: newItem.category,
        sale_price: newItem.sale_price,
        rentable: true,
      });
      tx.set(doc(db, "stock", newItem.id), {
        available_qty: newItem.available_qty,
        total_qty: newItem.total_qty,
        damaged_qty: 0,
      });
    }

    const subtotal = roundCurrency(
      resolvedItems.reduce((sum, it) => sum + it.totalPrice, 0)
    );
    const discountAmount = roundCurrency(
      Math.max(0, Math.min(subtotal, params.discountAmount ?? 0))
    );
    const grandTotal = roundCurrency(subtotal - discountAmount);
    const isPaid = params.paymentStatus === "paid";

    const payload: Omit<CashTransactionDoc, "id"> = {
      voucherId,
      type: params.type,
      partyName: params.partyName.trim(),
      ...(params.partyContact?.trim()
        ? { partyContact: params.partyContact.trim() }
        : {}),
      ...(params.partyDetail?.trim()
        ? { partyDetail: params.partyDetail.trim() }
        : {}),
      transactionDate: dateIso,
      items: resolvedItems,
      subtotal,
      discountAmount,
      grandTotal,
      paymentStatus: params.paymentStatus,
      ...(isPaid
        ? {
            paymentMethod: params.paymentMethod || "Cash",
            paymentDate: dateIso,
            ...(params.paymentNote?.trim()
              ? { paymentNote: params.paymentNote.trim() }
              : {}),
          }
        : {}),
      issuedBy: params.issuedBy.trim() || "Admin",
      ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
      createdAt: new Date().toISOString(),
    };

    tx.set(txRef, payload);
    return { id: voucherId, ...payload };
  });

  return created;
}

export async function updateCashTransactionPayment(params: {
  transaction: CashTransactionDoc;
  paymentStatus: PaymentStatus;
  paymentMethod?: string;
  paymentDate?: string;
  paymentNote?: string;
}): Promise<void> {
  const isPaid = params.paymentStatus === "paid";
  await updateDoc(doc(db, "cash_transactions", params.transaction.id), {
    paymentStatus: params.paymentStatus,
    paymentDate: isPaid
      ? toIsoFromDateInput(params.paymentDate || toDateInputValue())
      : "",
    paymentMethod: isPaid ? params.paymentMethod || "Cash" : "",
    paymentNote: params.paymentNote?.trim() || "",
  });
}
