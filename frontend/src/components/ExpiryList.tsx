import { Link } from "react-router-dom";

import { api, ApiError } from "../api/client";
import type { ExpiryBatch } from "../api/types";
import { useApi } from "../hooks/useApi";
import { fmtDate, fmtInt } from "../lib/format";
import { t } from "../lib/i18n";
import { Badge, Button, EmptyState, ErrorMessage, Notice, Skeleton } from "./ui";
import { useToast } from "./Toast";

/** Days ahead that count as "expiring soon" on the Overview. */
export const EXPIRY_ALERT_DAYS = 7;

export function expiryLabel(daysLeft: number): { text: string; tone: "red" | "amber" | "gray" } {
  if (daysLeft < 0) return { text: t("Expired {n} days ago", { n: fmtInt(-daysLeft) }), tone: "red" };
  if (daysLeft === 0) return { text: t("Expires today"), tone: "red" };
  if (daysLeft <= 3) return { text: t("{n} days left", { n: fmtInt(daysLeft) }), tone: "red" };
  if (daysLeft <= EXPIRY_ALERT_DAYS) return { text: t("{n} days left", { n: fmtInt(daysLeft) }), tone: "amber" };
  return { text: t("{n} days left", { n: fmtInt(daysLeft) }), tone: "gray" };
}

/** Inventory tab: stock expiring in the next 14 days (or already expired), with write-off for managers. */
export function ExpiryList({ canWriteOff, onChanged }: { canWriteOff: boolean; onChanged?: () => void }) {
  const toast = useToast();
  const { data, error, loading, reload } = useApi((signal) => api.get<ExpiryBatch[]>("/inventory/expiry", { within_days: 14 }, signal));

  async function writeOff(b: ExpiryBatch) {
    if (!window.confirm(t("Write off {n} units of {sku} that expire on {date}? They are taken out of stock.",
      { n: fmtInt(b.quantity_remaining), sku: b.sku, date: fmtDate(b.expiry_date) }))) return;
    try {
      await api.post(`/inventory/expiry/${b.batch_id}/write-off`);
      toast(t("{sku}: {n} expired units written off.", { sku: b.sku, n: fmtInt(b.quantity_remaining) }));
      reload();
      onChanged?.();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : t("Could not write off the stock"));
      reload();
    }
  }

  if (error) return <ErrorMessage message={error} onRetry={reload} />;
  if (loading && !data) return <Skeleton label={t("Loading expiry dates…")} />;
  if (!data || data.length === 0) {
    return (
      <EmptyState icon="check" title={t("Nothing expires in the next 14 days")}>
        {t("Products that track expiry get their dates when deliveries are received.")}
      </EmptyState>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="py-2 pr-4 font-medium">{t("Product")}</th>
            <th scope="col" className="py-2 pr-4 font-medium">{t("Shelf")}</th>
            <th scope="col" className="py-2 pr-4 font-medium">{t("Expiry date")}</th>
            <th scope="col" className="py-2 pr-4 font-medium">{t("Status")}</th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">{t("Units left")}</th>
            {canWriteOff && <th scope="col" className="py-2"><span className="sr-only">{t("Actions")}</span></th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {data.map((b) => {
            const label = expiryLabel(b.days_left);
            return (
              <tr key={b.batch_id}>
                <td className="py-2 pr-4">
                  <Link to={`/products/${b.product_id}`} className="font-medium text-brand-600 hover:underline">{b.sku}</Link>
                  <span className="ml-2 text-slate-600">{b.name}</span>
                </td>
                <td className="py-2 pr-4 text-slate-600">{b.shelf_code ?? "—"}</td>
                <td className="py-2 pr-4 tabular-nums">{fmtDate(b.expiry_date)}</td>
                <td className="py-2 pr-4"><Badge tone={label.tone}>{label.text}</Badge></td>
                <td className="py-2 pr-4 text-right tabular-nums">{fmtInt(b.quantity_remaining)}</td>
                {canWriteOff && (
                  <td className="py-2 text-right">
                    {b.days_left < 0 && <Button variant="secondary" onClick={() => writeOff(b)}>{t("Write off")}</Button>}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-slate-500">
        {t("Sales use up the stock that expires first. Sell items that expire soon first, or discount them.")}
      </p>
    </div>
  );
}

/** Overview: a short warning when stock has expired or expires within a week. */
export function ExpiryNote({ className = "" }: { className?: string }) {
  const { data } = useApi((signal) => api.get<ExpiryBatch[]>("/inventory/expiry", { within_days: EXPIRY_ALERT_DAYS }, signal));
  if (!data || data.length === 0) return null;
  const expired = data.filter((b) => b.days_left < 0).length;
  const soon = data.length - expired;
  return (
    <Notice tone="warning" className={className}>
      {expired > 0 && t("{n} batches have expired. ", { n: fmtInt(expired) })}
      {soon > 0 && t("{n} batches expire within {days} days. ", { n: fmtInt(soon), days: EXPIRY_ALERT_DAYS })}
      <Link to="/inventory?tab=expiry" className="font-medium underline">{t("See expiring stock")}</Link>
    </Notice>
  );
}
