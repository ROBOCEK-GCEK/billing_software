import { jsPDF } from "jspdf";
import { formatDisplayDate, formatPdfCurrency } from "./pricing";
import type { CashTransactionDoc, CashTransactionType } from "./types";

const TITLE_MAP: Record<CashTransactionType, string> = {
  prize_money: "PRIZE MONEY CASH VOUCHER",
  talk_remuneration: "TALK SESSION REMUNERATION VOUCHER",
  component_sale: "COMPONENT SALES CASH BILL",
  component_purchase: "COMPONENT PURCHASE CASH BILL",
};

const SUBTITLE_MAP: Record<CashTransactionType, string> = {
  prize_money: "Official Event Prize Disbursement Receipt",
  talk_remuneration: "Speaker & Resource Person Honorarium Voucher",
  component_sale: "ROBOCEK Laboratory Component Sales Invoice",
  component_purchase: "ROBOCEK Laboratory Procurement & Stock Bill",
};

export function generateCashTransactionPdf(tx: CashTransactionDoc): void {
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
  doc.setFillColor(9, 9, 11);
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
  doc.text(SUBTITLE_MAP[tx.type], margin, 26.5);

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(TITLE_MAP[tx.type], pageWidth - margin, 14.5, { align: "right" });

  doc.setTextColor(212, 212, 216);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(`Voucher No: ${tx.voucherId}`, pageWidth - margin, 21, {
    align: "right",
  });
  const isPaid = tx.paymentStatus === "paid";
  doc.text(
    `Payment: ${isPaid ? `PAID (${tx.paymentMethod || "Cash"})` : "UNPAID / PENDING"}`,
    pageWidth - margin,
    26.5,
    { align: "right" }
  );

  y = 43;

  // Metadata cards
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

  const partyHeading =
    tx.type === "prize_money"
      ? "PAID TO (PRIZE RECIPIENT)"
      : tx.type === "talk_remuneration"
      ? "PAID TO (SPEAKER / RESOURCE PERSON)"
      : tx.type === "component_sale"
      ? "BILLED TO (BUYER)"
      : "SUPPLIER / VENDOR";

  doc.setTextColor(113, 113, 122);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text(partyHeading, margin + 4, y + 6);

  doc.setTextColor(9, 9, 11);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(tx.partyName || "—", margin + 4, y + 13);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(63, 63, 70);
  if (tx.partyContact) {
    doc.text(`Contact: ${tx.partyContact}`, margin + 4, y + 19);
  }
  if (tx.partyDetail) {
    doc.text(tx.partyDetail.slice(0, 44), margin + 4, y + 25);
  }

  // Right Card
  const rightX = margin + contentWidth / 2 + 7;
  doc.setTextColor(113, 113, 122);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("TRANSACTION DETAILS", rightX, y + 6);

  doc.setTextColor(39, 39, 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(`Date: ${formatDisplayDate(tx.transactionDate)}`, rightX, y + 12.5);
  doc.text(`Issued By: ${tx.issuedBy || "Admin"}`, rightX, y + 18);

  if (tx.type === "prize_money") {
    doc.text(
      `Event: ${(tx.eventName || "—").slice(0, 34)}`,
      rightX,
      y + 23.5
    );
    doc.text(`Position: ${tx.prizePosition || "—"}`, rightX, y + 29);
  } else if (tx.type === "talk_remuneration") {
    doc.text(
      `Topic: ${(tx.sessionTopic || "—").slice(0, 34)}`,
      rightX,
      y + 23.5
    );
    doc.text(`Duration: ${tx.sessionDuration || "—"}`, rightX, y + 29);
  } else {
    doc.text(
      `Category: ${tx.type === "component_sale" ? "Inventory Sale" : "Inventory Purchase"}`,
      rightX,
      y + 23.5
    );
    doc.text(
      `Line Items: ${tx.items?.length ?? 0}`,
      rightX,
      y + 29
    );
  }

  y += 42;

  // Body Table
  if (
    (tx.type === "component_sale" || tx.type === "component_purchase") &&
    tx.items &&
    tx.items.length > 0
  ) {
    const cols = {
      idx: margin + 2,
      name: margin + 10,
      qty: margin + 95,
      unit: margin + 132,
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
    doc.text(
      tx.type === "component_sale" ? "Unit Price" : "Unit Cost",
      cols.unit,
      y + 5.7,
      { align: "right" }
    );
    doc.text("Line Total", cols.total, y + 5.7, { align: "right" });

    y += 8.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);

    tx.items.forEach((item, index) => {
      if (y > 240) {
        doc.addPage();
        y = 20;
      }
      const rowH = 8.5;
      if (index % 2 === 1) {
        doc.setFillColor(250, 250, 250);
        doc.rect(margin, y, contentWidth, rowH, "F");
      }
      doc.setDrawColor(228, 228, 231);
      doc.line(margin, y + rowH, pageWidth - margin, y + rowH);

      doc.setTextColor(82, 82, 91);
      doc.text(String(index + 1), cols.idx, y + 5.7);

      const label =
        item.name.length > 42 ? `${item.name.slice(0, 39)}...` : item.name;
      doc.setTextColor(9, 9, 11);
      doc.text(label, cols.name, y + 5.7);

      doc.setTextColor(63, 63, 70);
      doc.text(String(item.quantity), cols.qty, y + 5.7, { align: "right" });
      doc.text(formatPdfCurrency(item.unitPrice), cols.unit, y + 5.7, {
        align: "right",
      });
      doc.setFont("helvetica", "bold");
      doc.text(formatPdfCurrency(item.totalPrice), cols.total, y + 5.7, {
        align: "right",
      });
      doc.setFont("helvetica", "normal");

      y += rowH;
    });
  } else {
    // Prize Money or Talk Remuneration Voucher Table
    doc.setFillColor(24, 24, 27);
    doc.rect(margin, y, contentWidth, 8.5, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("Particulars", margin + 3, y + 5.7);
    doc.text("Details", margin + 62, y + 5.7);
    doc.text("Amount", pageWidth - margin - 3, y + 5.7, { align: "right" });

    y += 8.5;
    doc.setDrawColor(228, 228, 231);
    doc.rect(margin, y, contentWidth, 18);

    doc.setTextColor(9, 9, 11);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(
      tx.type === "prize_money"
        ? "Prize Money Disbursement"
        : "Talk Session Remuneration",
      margin + 3,
      y + 7
    );

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(63, 63, 70);
    const detailLine =
      tx.type === "prize_money"
        ? `${tx.eventName || "Club Event"} — ${tx.prizePosition || "Winner"}`
        : `${tx.sessionTopic || "Technical Session"}${tx.sessionDuration ? ` (${tx.sessionDuration})` : ""}`;
    const wrappedDetail = doc.splitTextToSize(detailLine, 80);
    doc.text(wrappedDetail, margin + 62, y + 7);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(9, 9, 11);
    doc.text(formatPdfCurrency(tx.grandTotal), pageWidth - margin - 3, y + 8, {
      align: "right",
    });

    y += 18;
  }

  y += 10;

  // Totals Box
  const summaryWidth = 84;
  const summaryX = pageWidth - margin - summaryWidth;
  const hasDiscount = tx.discountAmount > 0;
  const boxH = hasDiscount ? 36 : 27;

  doc.setFillColor(250, 250, 250);
  doc.setDrawColor(212, 212, 216);
  doc.roundedRect(summaryX, y, summaryWidth, boxH, 1.5, 1.5, "FD");

  let sy = y + 6.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text("Subtotal", summaryX + 4, sy);
  doc.text(formatPdfCurrency(tx.subtotal), pageWidth - margin - 4, sy, {
    align: "right",
  });

  if (hasDiscount) {
    sy += 6.5;
    doc.setTextColor(21, 128, 61);
    doc.text("Discount", summaryX + 4, sy);
    doc.text(
      `- ${formatPdfCurrency(tx.discountAmount)}`,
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
  doc.text(
    tx.type === "component_sale" ? "Total Payable" : "Total Amount",
    summaryX + 4,
    sy
  );
  doc.text(formatPdfCurrency(tx.grandTotal), pageWidth - margin - 4, sy, {
    align: "right",
  });

  sy += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(isPaid ? 21 : 180, isPaid ? 128 : 83, isPaid ? 61 : 9);
  doc.text("Payment", summaryX + 4, sy);
  doc.text(
    isPaid
      ? `PAID (${tx.paymentMethod || "Cash"}${tx.paymentDate ? ` · ${formatDisplayDate(tx.paymentDate)}` : ""})`
      : "UNPAID / PENDING",
    pageWidth - margin - 4,
    sy,
    { align: "right" }
  );

  if (tx.notes || tx.paymentNote) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(113, 113, 122);
    doc.text("Remarks:", margin, y + 6);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(63, 63, 70);
    const noteText = [tx.notes, tx.paymentNote].filter(Boolean).join(" | ");
    const wrapped = doc.splitTextToSize(
      noteText,
      contentWidth - summaryWidth - 8
    );
    doc.text(wrapped, margin, y + 11.5);
  }

  // Dual Signature Footer
  const sigY = 258;
  doc.setDrawColor(161, 161, 170);
  doc.line(margin, sigY, margin + 55, sigY);
  doc.line(pageWidth - margin - 55, sigY, pageWidth - margin, sigY);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(82, 82, 91);
  const leftSigLabel =
    tx.type === "prize_money"
      ? "Recipient Signature"
      : tx.type === "talk_remuneration"
      ? "Speaker Signature"
      : tx.type === "component_sale"
      ? "Buyer Signature"
      : "Vendor / Receiver Signature";
  doc.text(leftSigLabel, margin, sigY + 4.5);
  doc.text("Authorized Signatory (ROBOCEK)", pageWidth - margin, sigY + 4.5, {
    align: "right",
  });

  const footerY = 274;
  doc.setDrawColor(228, 228, 231);
  doc.line(margin, footerY - 6, pageWidth - margin, footerY - 6);
  doc.setFontSize(7.5);
  doc.setTextColor(113, 113, 122);
  doc.text(
    `Generated on ${new Date().toLocaleString("en-IN")}  |  ROBOCEK Robotics Club, GCE Kannur`,
    margin,
    footerY
  );

  doc.save(`RoboceK_${tx.voucherId}.pdf`);
}
