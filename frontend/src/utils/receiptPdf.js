import { jsPDF } from "jspdf";

// Theme colours as RGB triples (jsPDF takes numbers, not hex strings).
const PRIMARY = [22, 74, 65]; // #164A41
const SECONDARY = [45, 122, 110]; // #2D7A6E
const HEADING = [24, 56, 46]; // #18382E
const SAGE = [230, 239, 234]; // #E6EFEA
const BORDER = [226, 225, 217]; // #E2E1D9
const MUTED = [96, 112, 106];

const PAGE_WIDTH = 210;
const MARGIN = 20;
const LABEL_X = MARGIN;
const VALUE_X = 75;
const VALUE_WIDTH = PAGE_WIDTH - MARGIN - VALUE_X;

function parseYmd(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  return match ? { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) } : null;
}

function formatLongDate(value) {
  const parts = parseYmd(value);
  if (!parts) return value || "-";
  return new Date(Date.UTC(parts.y, parts.m - 1, parts.d)).toLocaleDateString("en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function to12Hour(value) {
  const match = /^(\d{2}):(\d{2})$/.exec(value || "");
  if (!match) return value || "";
  const hour = Number(match[1]);
  const suffix = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 === 0 ? 12 : hour % 12}:${match[2]} ${suffix}`;
}

function formatTimeWindow(start, end) {
  if (!start) return "-";
  const from = to12Hour(start);
  if (!end) return `${from} PHT`;
  const to = to12Hour(end);
  // "10:30 - 11:00 AM" when both ends share a meridiem.
  const shared = from.slice(-2) === to.slice(-2);
  return `${shared ? from.slice(0, -3) : from} - ${to} PHT`;
}

function formatManilaDateTime(iso) {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return `${date.toLocaleString("en-US", {
    timeZone: "Asia/Manila",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })} PHT`;
}

function formatPhp(amount) {
  const value = Number(amount);
  const safe = Number.isFinite(value) ? value : 0;
  return `PHP ${safe.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function safeFileSegment(value) {
  return String(value || "receipt").replace(/[^A-Za-z0-9_-]/g, "_");
}

/**
 * Builds and downloads a PetCare Nexus payment receipt for a PAID or REFUNDED booking.
 * Throws for a booking that has no receipt, so callers can show a message.
 */
export function downloadBookingReceiptPdf(booking) {
  if (!booking || !booking.bookingId) {
    throw new Error("A booking is required to generate a receipt.");
  }
  const paymentStatus = String(booking.paymentStatus || "").toUpperCase();
  if (paymentStatus !== "PAID" && paymentStatus !== "REFUNDED") {
    throw new Error("A receipt is only available for paid or refunded bookings.");
  }
  const refunded = paymentStatus === "REFUNDED";

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  doc.setProperties({
    title: `PetCare Nexus receipt ${booking.bookingId}`,
    subject: "Payment receipt",
    creator: "PetCare Nexus",
  });

  // Header band
  doc.setFillColor(...PRIMARY);
  doc.rect(0, 0, PAGE_WIDTH, 36, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("PetCare Nexus", MARGIN, 18);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text("Payment receipt", MARGIN, 27);

  // Status badge
  const badgeLabel = refunded ? "REFUNDED" : "PAID";
  const badgeWidth = 34;
  const badgeX = PAGE_WIDTH - MARGIN - badgeWidth;
  doc.setFillColor(...SAGE);
  doc.roundedRect(badgeX, 14, badgeWidth, 10, 5, 5, "F");
  doc.setTextColor(...PRIMARY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(badgeLabel, badgeX + badgeWidth / 2, 20.4, { align: "center" });

  // Amount block
  let y = 54;
  doc.setTextColor(...MUTED);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(refunded ? "Amount refunded" : "Amount paid", MARGIN, y);
  y += 11;
  doc.setTextColor(...PRIMARY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(26);
  doc.text(formatPhp(booking.consultationFee), MARGIN, y);
  y += 8;
  doc.setTextColor(...HEADING);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  const clinicLines = doc.splitTextToSize(
    `${refunded ? "Refund for" : "Paid to"} ${booking.clinicName || "your clinic"}`,
    PAGE_WIDTH - MARGIN * 2,
  );
  doc.text(clinicLines, MARGIN, y);
  y += clinicLines.length * 5 + 4;

  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.line(MARGIN, y, PAGE_WIDTH - MARGIN, y);
  y += 9;

  const rows = [
    ["Receipt / booking ID", booking.bookingId],
    ["Clinic", booking.clinicName || "-"],
    ["Pet", booking.petName || "-"],
  ];
  if (booking.petvaxShareCode) rows.push(["PetVax share code", booking.petvaxShareCode]);
  rows.push(
    ["Appointment date", formatLongDate(booking.slotDate)],
    ["Appointment time", formatTimeWindow(booking.slotStartTime, booking.slotEndTime)],
    ["Consultation fee", formatPhp(booking.consultationFee)],
    ["Maya payment ID", booking.mayaPaymentId || "-"],
    ["Payment status", paymentStatus],
    ["Paid on", formatManilaDateTime(booking.paidAt)],
  );

  doc.setFontSize(10);
  rows.forEach(([label, value]) => {
    doc.setFont("helvetica", "normal");
    doc.setTextColor(...MUTED);
    doc.text(label, LABEL_X, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(...HEADING);
    const lines = doc.splitTextToSize(String(value), VALUE_WIDTH);
    doc.text(lines, VALUE_X, y);
    y += Math.max(lines.length, 1) * 5 + 4;
  });

  // Total box
  y += 2;
  doc.setFillColor(...SAGE);
  doc.roundedRect(MARGIN, y, PAGE_WIDTH - MARGIN * 2, 18, 2, 2, "F");
  doc.setTextColor(...HEADING);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(refunded ? "Total refunded" : "Total paid", MARGIN + 6, y + 11);
  doc.setTextColor(...PRIMARY);
  doc.setFontSize(14);
  doc.text(formatPhp(booking.consultationFee), PAGE_WIDTH - MARGIN - 6, y + 11.5, { align: "right" });
  y += 28;

  // Notes
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  const note = refunded
    ? "This booking was cancelled and its payment is marked as refunded. Refunds are arranged with the clinic and are not issued automatically."
    : "Payment confirmed securely by Maya.";
  const noteLines = doc.splitTextToSize(note, PAGE_WIDTH - MARGIN * 2);
  doc.text(noteLines, MARGIN, y);

  // Footer
  doc.setDrawColor(...SECONDARY);
  doc.setLineWidth(0.4);
  doc.line(MARGIN, 276, PAGE_WIDTH - MARGIN, 276);
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text("All amounts in PHP. All times in Philippine Time (PHT).", MARGIN, 282);
  doc.text(`Generated ${formatManilaDateTime(new Date().toISOString())}`, PAGE_WIDTH - MARGIN, 282, {
    align: "right",
  });

  doc.save(`PetCareNexus-Receipt-${safeFileSegment(booking.bookingId)}.pdf`);
}
