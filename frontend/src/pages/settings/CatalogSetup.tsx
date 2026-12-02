import { useEffect, useState, type FormEvent } from "react";

import { api, ApiError } from "../../api/client";
import type { Category, Supplier } from "../../api/types";
import { TextField } from "../../components/fields";
import { Button, EmptyState, ErrorMessage, Skeleton } from "../../components/ui";
import { useToast } from "../../components/Toast";
import { useReference } from "../../hooks/useReference";
import { t } from "../../lib/i18n";

const CODE = /^[A-Za-z0-9_-]+$/;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

interface SupplierValues { code: string; name: string; lead_time_days: string; contact_email: string; phone: string }
const EMPTY_SUPPLIER: SupplierValues = { code: "", name: "", lead_time_days: "", contact_email: "", phone: "" };
const PHONE = /^\+?[0-9 ()-]{7,30}$/;

export function validateSupplier(v: SupplierValues): Partial<Record<keyof SupplierValues, string>> {
  const e: Partial<Record<keyof SupplierValues, string>> = {};
  if (!v.code.trim()) e.code = t("Code is required");
  else if (!CODE.test(v.code.trim()) || v.code.trim().length > 30) e.code = "Up to 30 letters, digits, '-' or '_'";
  if (!v.name.trim()) e.name = t("Name is required");
  const days = Number(v.lead_time_days);
  if (!/^\d+$/.test(v.lead_time_days.trim()) || days < 1 || days > 365) e.lead_time_days = "Whole days, 1 to 365";
  if (v.contact_email.trim() && !EMAIL.test(v.contact_email.trim())) e.contact_email = "Not an email address";
  if (v.phone.trim() && !PHONE.test(v.phone.trim())) e.phone = t("Digits only, e.g. 9841234567");
  return e;
}

/**
 * The lists that products refer to. A new shop can fill them here one by one,
 * or all at once with the Suppliers and Products imports.
 */
export function CatalogSetup({ canEdit, version }: { canEdit: boolean; version: number }) {
  const { data, error, loading, reload } = useReference();
  const [supplier, setSupplier] = useState<SupplierValues>(EMPTY_SUPPLIER);
  const [supplierErrors, setSupplierErrors] = useState<ReturnType<typeof validateSupplier>>({});
  const [category, setCategory] = useState("");
  const toast = useToast();
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => { if (version) reload(); }, [version]);  // eslint-disable-line react-hooks/exhaustive-deps

  async function save<T>(request: () => Promise<T>, success: (result: T) => string) {
    setFailure(null);
    try {
      toast(success(await request()));
      reload();
      return true;
    } catch (err) {
      setFailure(err instanceof ApiError ? err.message : t("Could not save; please try again"));
      return false;
    }
  }

  async function addSupplier(event: FormEvent) {
    event.preventDefault();
    const errors = validateSupplier(supplier);
    setSupplierErrors(errors);
    if (Object.keys(errors).length) return;
    const body = { code: supplier.code.trim(), name: supplier.name.trim(), lead_time_days: Number(supplier.lead_time_days),
      contact_email: supplier.contact_email.trim() || null, phone: supplier.phone.trim() || null };
    if (await save(() => api.post<Supplier>("/suppliers", body), (s) => `Supplier ${s.code} added.`)) setSupplier(EMPTY_SUPPLIER);
  }

  async function addCategory(event: FormEvent) {
    event.preventDefault();
    if (!category.trim()) return setFailure(t("Enter a category name"));
    if (await save(() => api.post<Category>("/categories", { name: category.trim() }), (c) => `Category ${c.name} added.`)) setCategory("");
  }

  const field = (key: keyof SupplierValues, label: string, extra = {}) => (
    <TextField id={`supplier-${key}`} label={label} value={supplier[key]} error={supplierErrors[key]}
               onChange={(e) => setSupplier({ ...supplier, [key]: e.target.value })} {...extra} />
  );

  if (error) return <ErrorMessage message={error} onRetry={reload} />;
  if (loading && !data) return <Skeleton variant="text" />;
  if (!data) return null;
  return (
    <div className="space-y-6">
      {failure && <ErrorMessage message={failure} />}

      <section aria-labelledby="suppliers-heading" className="space-y-3">
        <h3 id="suppliers-heading" className="text-sm font-semibold text-slate-800">Suppliers ({data.suppliers.length})</h3>
        {data.suppliers.length === 0
          ? <EmptyState icon="clipboard" title={t("No suppliers yet")}>{t("Add one below, or import the Suppliers sheet.")}</EmptyState>
          : (
            <div className="max-h-56 overflow-y-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr><th scope="col" className="py-1 pr-3 font-medium">{t("Code")}</th><th scope="col" className="py-1 pr-3 font-medium">{t("Name")}</th>
                    <th scope="col" className="py-1 pr-3 text-right font-medium">{t("Lead time")}</th><th scope="col" className="py-1 pr-3 font-medium">{t("Email")}</th><th scope="col" className="py-1 font-medium">{t("WhatsApp")}</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.suppliers.map((s) => (
                    <tr key={s.id}><td className="py-1 pr-3 font-mono text-xs">{s.code}</td><td className="py-1 pr-3">{s.name}</td>
                      <td className="py-1 pr-3 text-right tabular-nums">{s.lead_time_days} days</td><td className="py-1 pr-3 text-slate-500">{s.contact_email ?? "—"}</td>
                      <td className="py-1"><PhoneCell supplier={s} canEdit={canEdit} onSaved={reload} /></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        {canEdit && (
          <form onSubmit={addSupplier} noValidate aria-label={t("Add supplier")}
                className="grid grid-cols-1 items-start gap-3 sm:grid-cols-[1fr_2fr_1fr_2fr_2fr_auto]">
            {field("code", "Code", { placeholder: "KTM-GRAIN" })}
            {field("name", "Name")}
            {field("lead_time_days", t("Lead time (days)"), { inputMode: "numeric" })}
            {field("contact_email", "Email (optional)", { type: "email" })}
            {field("phone", t("WhatsApp number (optional)"), { inputMode: "tel", placeholder: "98XXXXXXXX" })}
            <Button type="submit" className="sm:mt-6">{t("Add supplier")}</Button>
          </form>
        )}
      </section>

      <section aria-labelledby="categories-heading" className="space-y-3">
        <h3 id="categories-heading" className="text-sm font-semibold text-slate-800">Categories ({data.categories.length})</h3>
        {data.categories.length === 0
          ? <EmptyState icon="box" title={t("No categories yet")}>{t("Add one below; importing products also creates them.")}</EmptyState>
          : (
            <ul className="flex flex-wrap gap-2">
              {data.categories.map((c) => (
                <li key={c.id} className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700" title={c.code}>{c.name}</li>
              ))}
            </ul>
          )}
        {canEdit && (
          <form onSubmit={addCategory} noValidate aria-label={t("Add category")} className="flex items-end gap-3">
            <div className="w-64">
              <TextField id="category-name" label={t("New category")} value={category} placeholder={t("Cold drinks")}
                         onChange={(e) => setCategory(e.target.value)} />
            </div>
            <Button type="submit">{t("Add category")}</Button>
          </form>
        )}
      </section>
    </div>
  );
}

/** A supplier's WhatsApp number in the list, with a small editor for managers. */
function PhoneCell({ supplier, canEdit, onSaved }: { supplier: Supplier; canEdit: boolean; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(supplier.phone ?? "");
  const [error, setError] = useState<string | null>(null);
  async function save() {
    const phone = value.trim();
    if (phone && !PHONE.test(phone)) return setError(t("Digits only, e.g. 9841234567"));
    try {
      await api.patch<Supplier>(`/suppliers/${supplier.id}`, { phone: phone || null });
      setEditing(false);
      setError(null);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Could not save; please try again"));
    }
  }
  if (!editing) {
    return (
      <span className="flex items-center gap-2">
        <span className="text-slate-500">{supplier.phone ?? "—"}</span>
        {canEdit && <button type="button" className="text-xs font-medium text-brand-600 hover:underline"
                            onClick={() => setEditing(true)}>{supplier.phone ? t("Edit") : t("Add")}</button>}
      </span>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <input aria-label={t("WhatsApp number for {name}", { name: supplier.name })} inputMode="tel" value={value}
             onChange={(e) => setValue(e.target.value)} placeholder="98XXXXXXXX"
             className="w-36 rounded-md border border-slate-300 px-2 py-1 text-sm" />
      <button type="button" className="text-xs font-medium text-brand-600 hover:underline" onClick={save}>{t("Save")}</button>
      <button type="button" className="text-xs text-slate-500 hover:underline" onClick={() => { setEditing(false); setError(null); }}>{t("Cancel")}</button>
      {error && <span role="alert" className="w-full text-xs text-red-600">{error}</span>}
    </span>
  );
}
