/**
 * A purchase order as a WhatsApp message. The app only builds the link: WhatsApp opens with the text ready,
 * and the owner checks it and presses send. Nothing is sent automatically.
 */
import type { PurchaseOrder } from "../api/types";
import { fmtDate, fmtInt } from "./format";
import { t } from "./i18n";

/** Digits for wa.me: a 10-digit Nepali mobile (98..., 97...) gets the country code 977. */
export function whatsAppNumber(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 10 && digits.startsWith("9")) return `977${digits}`;
  return digits;
}

export function orderMessage(order: PurchaseOrder, shopName: string): string {
  const lines = order.lines.map((l) => `• ${l.name} (${l.sku}): ${fmtInt(l.quantity_ordered)}`);
  return [
    t("Namaste {supplier},", { supplier: order.supplier_name }),
    t("Purchase order {po} from {shop}:", { po: order.po_number, shop: shopName }),
    ...lines,
    t("Total: {n} units", { n: fmtInt(order.total_units) }),
    ...(order.expected_date ? [t("Please deliver by {date}.", { date: fmtDate(order.expected_date) })] : []),
    ...(order.notes ? [order.notes] : []),
    t("Please confirm. Thank you."),
  ].join("\n");
}

/** Opens WhatsApp (app or web) with the message; with no number, WhatsApp asks which chat to use. */
export function whatsAppLink(order: PurchaseOrder, shopName: string, phone: string | null | undefined): string {
  const number = whatsAppNumber(phone);
  return `https://wa.me/${number ?? ""}?text=${encodeURIComponent(orderMessage(order, shopName))}`;
}
