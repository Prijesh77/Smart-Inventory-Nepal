import { useState, type FormEvent } from "react";

import { api, ApiError } from "../../api/client";
import type { PurchaseOrder } from "../../api/types";
import { DateField } from "../../components/DateField";
import { Button, ErrorMessage } from "../../components/ui";
import { fmtInt } from "../../lib/format";
import { t } from "../../lib/i18n";

/** Lines to send: only quantities above 0, each no more than what is still expected. */
type ReceiveLine = { item_id: number; quantity: number; expiry_date?: string };

export function receiveLines(order: PurchaseOrder, qty: Record<number, string>, expiry: Record<number, string | null> = {}):
  { lines: ReceiveLine[]; error: string | null } {
  const lines: ReceiveLine[] = [];
  for (const line of order.lines) {
    const text = (qty[line.id] ?? "").trim();
    if (!text || text === "0") continue;
    if (!/^\d+$/.test(text)) return { lines: [], error: `${line.sku}: enter a whole number` };
    if (Number(text) > line.quantity_outstanding)
      return { lines: [], error: `${line.sku}: only ${line.quantity_outstanding} still expected` };
    const date = expiry[line.id];
    if (line.tracks_expiry && !date) return { lines: [], error: t("{sku}: enter the expiry date printed on the pack", { sku: line.sku }) };
    lines.push({ item_id: line.id, quantity: Number(text), ...(date ? { expiry_date: date } : {}) });
  }
  return { lines, error: lines.length ? null : "Enter a quantity for at least one line" };
}

/** Book a delivery. Every line is booked or none (the API guarantees this). */
export function ReceiveForm({ order, onReceived, onCancel }:
  { order: PurchaseOrder; onReceived: (po: PurchaseOrder) => void; onCancel: () => void }) {
  const open = order.lines.filter((l) => l.quantity_outstanding > 0);
  const [qty, setQty] = useState<Record<number, string>>(() =>
    Object.fromEntries(open.map((l) => [l.id, String(l.quantity_outstanding)])));
  const [expiry, setExpiry] = useState<Record<number, string | null>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const anyExpiry = open.some((l) => l.tracks_expiry);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const { lines, error: problem } = receiveLines(order, qty, expiry);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      onReceived(await api.post<PurchaseOrder>(`/purchase-orders/${order.id}/receive`, { lines }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Could not book the delivery"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <p className="text-sm text-slate-600">
        Enter what actually arrived. The full outstanding amount is filled in; lower it for a partial delivery, or set 0 for
        lines that did not arrive. Stock goes up and each line is recorded as a receipt in the inventory log.
      </p>
      {error && <ErrorMessage message={error} />}
      <table className="min-w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="py-2 pr-3 font-medium">{t("Product")}</th>
            <th scope="col" className="py-2 pr-3 font-medium">{t("Put on shelf")}</th>
            <th scope="col" className="py-2 pr-3 text-right font-medium">{t("Ordered")}</th>
            <th scope="col" className="py-2 pr-3 text-right font-medium">{t("Already received")}</th>
            <th scope="col" className="py-2 font-medium">{t("Received now")}</th>
            {anyExpiry && <th scope="col" className="py-2 pl-3 font-medium">{t("Expiry date")}</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {open.map((l) => (
            <tr key={l.id}>
              <td className="py-2 pr-3 font-medium">{l.sku}</td>
              <td className="py-2 pr-3 text-slate-600">{l.shelf_code ?? "—"}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{fmtInt(l.quantity_ordered)}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{fmtInt(l.quantity_received)}</td>
              <td className="py-2">
                <input aria-label={`Received now for ${l.sku}`} inputMode="numeric" value={qty[l.id] ?? ""}
                       onChange={(e) => setQty((q) => ({ ...q, [l.id]: e.target.value }))}
                       className="w-24 rounded-md border border-slate-300 px-2 py-1" />
                <span className="ml-2 text-xs text-slate-500">of {fmtInt(l.quantity_outstanding)}</span>
              </td>
              {anyExpiry && (
                <td className="py-2 pl-3">
                  {l.tracks_expiry
                    ? <DateField id={`expiry-${l.id}`} label={t("Expiry for {sku}", { sku: l.sku })} value={expiry[l.id] ?? ""}
                                 onChange={(iso) => setExpiry((e) => ({ ...e, [l.id]: iso }))} />
                    : <span className="text-slate-400">—</span>}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
        <Button variant="secondary" onClick={onCancel}>{t("Cancel")}</Button>
        <Button type="submit" disabled={saving}>{saving ? t("Booking…") : t("Book delivery")}</Button>
      </div>
    </form>
  );
}
