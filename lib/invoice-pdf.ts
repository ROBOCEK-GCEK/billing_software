import { jsPDF } from "jspdf";
import {
  calculateRentalQuote,
  formatDisplayDate,
  formatPdfCurrency,
} from "./pricing";
import type { InventoryItem, RentalDoc } from "./types";

export function generateRentalInvoicePdf(
  rental: RentalDoc,
  inventoryLookup?: Map<string, InventoryItem>
): void {
  const endDate =
    rental.actualReturnDate || rental.expectedReturnDate || rental.rentDate;
  const isMember = Boolean(rental.isRobocekMember);

  const quote = calculateRentalQuote({
    rentDate: rental.rentDate,
    endDate,
    isRobocekMember: isMember,
    items: rental.items.map((item) => {
      const inv = inventoryLookup?.get(item.id);
      return {
        id: item.id,
        name: item.name,
        quantity: item.quantity,
        salePrice: item.salePrice ?? inv?.sale_price,
        baseRentPrice: item.baseRentPrice,
        monthlyPrice: item.monthlyPrice,
      };
    }),
  });

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  // Monochrome Institutional Header
  doc.setFillColor(9, 9, 11); // zinc-950
  doc.rect(0, 0, pageWidth, 34, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  doc.text("ROBOCEK", margin, 14);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(212, 212, 216);
  doc.text(
    "ROBOCEK Robotics Club  |  Government College of Engineering Kannur",
    margin,
    20.5
  );
  doc.text("Component Rental, Inventory & Billing System", margin, 26.5);

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("INVOICE / CASH BILL", pageWidth - margin, 14.5, {
    align: "right",
  });

  doc.setTextColor(212, 212, 216);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(`Invoice No: INV-${rental.rentalId}`, pageWidth - margin, 21, {
    align: "right",
  });
  const paymentLabel =
    rental.paymentStatus === "paid"
      ? `PAID (${rental.paymentMethod || "Cash"})`
      : "PAYMENT PENDING";
  doc.text(
    `Rental: ${rental.status.toUpperCase()}  |  ${paymentLabel}`,
    pageWidth - margin,
    26.5,
    { align: "right" }
  );

  y = 43;

  // Two-column metadata boxes
  doc.setDrawColor(212, 212, 216);
  doc.setFillColor(250, 250, 250);
  doc.roundedRect(margin, y, contentWidth / 2 - 3, 34, 1.5, 1.5, "FD");
  doc.roundedRect(
    margin + contentWidth / 2 + 3,
    y,
    contentWidth / 2 - 3,
    34,
    1.5,
    1.5,
    "FD"
  );

  // Left card: Borrower details
  doc.setTextColor(113, 113, 122);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("BILLED TO (MEMBER / BORROWER)", margin + 4, y + 6);

  doc.setTextColor(9, 9, 11);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(rental.customerName || "Customer", margin + 4, y + 13);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(63, 63, 70);
  doc.text(`Contact: ${rental.customerContact || "N/A"}`, margin + 4, y + 19);
  if (rental.customerEmail) {
    doc.text(`Email: ${rental.customerEmail}`, margin + 4, y + 24);
  }
  doc.text(
    `Membership: ${isMember ? "RoboceK Member (50% Discount)" : "Standard Borrower"}`,
    margin + 4,
    y + (rental.customerEmail ? 29.5 : 24.5)
  );

  // Right card: Rental & Dates
  const rightX = margin + contentWidth / 2 + 7;
  doc.setTextColor(113, 113, 122);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("RENTAL & DATE REGISTER", rightX, y + 6);

  doc.setTextColor(39, 39, 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(`Rental ID: ${rental.rentalId}`, rightX, y + 12.5);
  doc.text(`Issue Date: ${formatDisplayDate(rental.rentDate)}`, rightX, y + 18);
  doc.text(
    `${rental.actualReturnDate ? "Returned Date" : "Expected Return"}: ${formatDisplayDate(endDate)}`,
    rightX,
    y + 23.5
  );
  doc.text(
    `Issued By: ${rental.issuedBy || "Admin"} (${rental.position || "Admin"})`,
    rightX,
    y + 29
  );

  y += 41;

  // Tariff Rule Strip
  doc.setFillColor(244, 244, 245);
  doc.setDrawColor(212, 212, 216);
  doc.roundedRect(margin, y, contentWidth, 11, 1, 1, "FD");
  doc.setTextColor(24, 24, 27);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  const periodLabel =
    quote.period.extraWeeks === 0
      ? `Billing Period: ${quote.period.days} day(s) (<= 1 month)  |  Tariff Applied: 10% Minimum 1-Month Base Rate`
      : `Billing Period: ${quote.period.days} days (1 month + ${quote.period.extraWeeks} extra week(s))  |  Tariff Applied: 10% + ${quote.period.extraWeeks} x 5% = ${quote.period.ratePercent}%`;
  doc.text(periodLabel, margin + 4, y + 7);

  y += 17;

  // Table Header
  const cols = {
    idx: margin + 2,
    name: margin + 10,
    qty: margin + 84,
    price: margin + 106,
    rate: margin + 134,
    total: pageWidth - margin - 2,
  };

  doc.setFillColor(24, 24, 27);
  doc.rect(margin, y, contentWidth, 8.5, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("#", cols.idx, y + 5.7);
  doc.text("Component", cols.name, y + 5.7);
  doc.text("Qty", cols.qty, y + 5.7, { align: "right" });
  doc.text("Unit Value", cols.price, y + 5.7, { align: "right" });
  doc.text("Rate", cols.rate, y + 5.7, { align: "right" });
  doc.text("Line Total", cols.total, y + 5.7, { align: "right" });

  y += 8.5;

  // Table Rows
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);

  quote.items.forEach((item, index) => {
    if (y > 245) {
      doc.addPage();
      y = 20;
    }
    const rowHeight = 8.5;
    if (index % 2 === 1) {
      doc.setFillColor(250, 250, 250);
      doc.rect(margin, y, contentWidth, rowHeight, "F");
    }
    doc.setDrawColor(228, 228, 231);
    doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

    doc.setTextColor(82, 82, 91);
    doc.text(String(index + 1), cols.idx, y + 5.7);

    const truncatedName =
      item.name.length > 36 ? `${item.name.slice(0, 33)}...` : item.name;
    doc.setTextColor(9, 9, 11);
    doc.text(truncatedName, cols.name, y + 5.7);

    doc.setTextColor(63, 63, 70);
    doc.text(String(item.quantity), cols.qty, y + 5.7, { align: "right" });
    doc.text(formatPdfCurrency(item.salePrice), cols.price, y + 5.7, {
      align: "right",
    });
    doc.text(`${quote.period.ratePercent}%`, cols.rate, y + 5.7, {
      align: "right",
    });
    doc.setFont("helvetica", "bold");
    doc.text(formatPdfCurrency(item.totalPrice), cols.total, y + 5.7, {
      align: "right",
    });
    doc.setFont("helvetica", "normal");

    y += rowHeight;
  });

  y += 8;

  // Totals Box
  const summaryWidth = 84;
  const summaryX = pageWidth - margin - summaryWidth;
  const boxHeight = isMember ? 40 : 31;

  if (y + boxHeight + 30 > 285) {
    doc.addPage();
    y = 20;
  }

  doc.setFillColor(250, 250, 250);
  doc.setDrawColor(212, 212, 216);
  doc.roundedRect(summaryX, y, summaryWidth, boxHeight, 1.5, 1.5, "FD");

  let sy = y + 6.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text("Subtotal", summaryX + 4, sy);
  doc.text(formatPdfCurrency(quote.subtotal), pageWidth - margin - 4, sy, {
    align: "right",
  });

  if (isMember) {
    sy += 6.5;
    doc.setTextColor(21, 128, 61);
    doc.text("RoboceK Member (50% Off)", summaryX + 4, sy);
    doc.text(
      `- ${formatPdfCurrency(quote.discountAmount)}`,
      pageWidth - margin - 4,
      sy,
      { align: "right" }
    );
  }

  sy += 4;
  doc.setDrawColor(212, 212, 216);
  doc.line(summaryX + 4, sy, pageWidth - margin - 4, sy);

  sy += 6.5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(9, 9, 11);
  doc.text("Total Payable", summaryX + 4, sy);
  doc.text(formatPdfCurrency(quote.grandTotal), pageWidth - margin - 4, sy, {
    align: "right",
  });

  sy += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  const isPaid = rental.paymentStatus === "paid";
  doc.setTextColor(isPaid ? 21 : 180, isPaid ? 128 : 83, isPaid ? 61 : 9);
  doc.text("Payment Status", summaryX + 4, sy);
  doc.text(
    isPaid
      ? `PAID (${rental.paymentMethod || "Cash"}${rental.paymentDate ? ` · ${formatDisplayDate(rental.paymentDate)}` : ""})`
      : "UNPAID / PENDING",
    pageWidth - margin - 4,
    sy,
    { align: "right" }
  );

  if (rental.notes) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(113, 113, 122);
    doc.text("Notes:", margin, y + 6);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(63, 63, 70);
    const wrapped = doc.splitTextToSize(
      rental.notes,
      contentWidth - summaryWidth - 8
    );
    doc.text(wrapped, margin, y + 11.5);
  }

  // Footer
  const footerY = 274;
  doc.setDrawColor(228, 228, 231);
  doc.line(margin, footerY - 6, pageWidth - margin, footerY - 6);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(113, 113, 122);
  doc.text(
    `Generated on ${new Date().toLocaleString("en-IN")}  |  ROBOCEK Robotics Club, GCE Kannur`,
    margin,
    footerY
  );
  doc.text("Authorized Signatory (ROBOCEK)", pageWidth - margin, footerY, {
    align: "right",
  });

  doc.save(`RoboceK_Invoice_${rental.rentalId}.pdf`);
}
