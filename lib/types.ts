export interface ComponentDoc {
  id: string;
  name: string;
  category: string;
  rentable: boolean;
  sale_price: number;
  imageUrl?: string;
}

export interface StockDoc {
  id: string;
  available_qty: number;
  total_qty: number;
  damaged_qty?: number;
}

export interface InventoryItem extends ComponentDoc {
  available_qty: number;
  total_qty: number;
  damaged_qty: number;
}

export interface RentalItem {
  id: string;
  name: string;
  quantity: number;
  salePrice?: number;
  baseRentPrice: number;
  monthlyPrice: number;
  maxAvailable?: number;
  totalPrice: number;
}

export type RentalStatus = "active" | "rented" | "returned" | "overdue";
export type PaymentStatus = "paid" | "unpaid";

export interface RentalDoc {
  id: string;
  rentalId: string;
  customerName: string;
  customerContact: string;
  customerEmail?: string;
  issuedBy: string;
  position: string;
  rentDate: string;
  expectedReturnDate: string;
  actualReturnDate?: string;
  duration: number;
  rentalDays?: number;
  extraWeeks?: number;
  isRobocekMember?: boolean;
  discountRate?: number;
  discountAmount?: number;
  subtotal?: number;
  totalCost: number;
  tax: number;
  grandTotal: number;
  items: RentalItem[];
  status: string;
  paymentStatus?: PaymentStatus;
  paidAmount?: number;
  paymentDate?: string;
  paymentMethod?: string;
  paymentNote?: string;
  paymentUpdatedBy?: string;
  source?: string;
  createdFromRequest?: string;
  notes?: string;
}

export interface AdminUserProfile {
  uid: string;
  email: string;
  name: string;
  role: string;
  userType?: string;
  createdAt?: string;
}

export type CashTransactionType =
  | "prize_money"
  | "talk_remuneration"
  | "component_sale"
  | "component_purchase";

export interface TradeLineItem {
  id: string;
  name: string;
  category?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  salePrice?: number;
  isUnlisted?: boolean;
}

export interface CashTransactionDoc {
  id: string;
  voucherId: string;
  type: CashTransactionType;
  partyName: string;
  partyContact?: string;
  partyDetail?: string;
  eventName?: string;
  prizePosition?: string;
  sessionTopic?: string;
  sessionDuration?: string;
  transactionDate: string;
  items?: TradeLineItem[];
  subtotal: number;
  discountAmount: number;
  grandTotal: number;
  paymentStatus: PaymentStatus;
  paymentMethod?: string;
  paymentDate?: string;
  paymentNote?: string;
  issuedBy: string;
  notes?: string;
  createdAt: string;
}
