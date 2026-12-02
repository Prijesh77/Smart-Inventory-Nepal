import type { PurchaseOrderStatus } from "../../api/types";
import { Badge } from "../../components/ui";
import { t } from "../../lib/i18n";

export const PO_STATUS: Record<PurchaseOrderStatus, { label: string; tone: "gray" | "blue" | "amber" | "green" | "red" }> = {
  draft: { label: "Draft", tone: "gray" },
  submitted: { label: "Submitted", tone: "blue" },
  partially_received: { label: "Partly received", tone: "amber" },
  received: { label: "Received", tone: "green" },
  cancelled: { label: "Cancelled", tone: "red" },
};

export function PoStatusBadge({ status }: { status: PurchaseOrderStatus }) {
  return <Badge tone={PO_STATUS[status].tone}>{t(PO_STATUS[status].label)}</Badge>;
}

export const NOT_SENT_NOTE = "The app never sends an order by itself. Use Download PDF or Send on WhatsApp on the order to send it yourself.";
