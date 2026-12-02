import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { ExpiryBatch, PurchaseOrder } from "../api/types";
import { orderMessage, whatsAppLink, whatsAppNumber } from "../lib/whatsapp";
import { receiveLines } from "../pages/purchase-orders/ReceiveForm";
import { mockFetch } from "../test/fetchMock";
import { meRoute, renderLoggedIn } from "../test/renderWithAuth";
import { ExpiryList, expiryLabel } from "./ExpiryList";

const MILK: ExpiryBatch = { batch_id: 1, product_id: 5, sku: "MILK-500ML", name: "Pasteurised milk 500 ml", shelf_code: "C-1",
                            expiry_date: "2026-12-01", days_left: -1, quantity_remaining: 6 };
const CURD: ExpiryBatch = { ...MILK, batch_id: 2, product_id: 6, sku: "CURD-1KG", name: "Curd 1 kg", days_left: 2, quantity_remaining: 3 };

const ORDER: PurchaseOrder = {
  id: 3, po_number: "PO-000003", supplier_id: 2, supplier_code: "BAG-DAIRY", supplier_name: "Bagmati Dairy", status: "draft",
  expected_date: "2026-12-05", submitted_at: null, received_at: null, notes: null, created_at: "2026-12-02T06:00:00Z",
  total_units: 30, total_cost: "1500.00", note: "",
  lines: [
    { id: 11, product_id: 5, sku: "MILK-500ML", name: "Milk 500 ml", shelf_code: "C-1", shelf_name: "Fridge", tracks_expiry: true,
      quantity_ordered: 20, quantity_received: 0, quantity_outstanding: 20, unit_cost: "50.00", line_total: "1000.00", recommendation_id: null },
    { id: 12, product_id: 7, sku: "TEA-500G", name: "Tea 500 g", shelf_code: null, shelf_name: null, tracks_expiry: false,
      quantity_ordered: 10, quantity_received: 0, quantity_outstanding: 10, unit_cost: "50.00", line_total: "500.00", recommendation_id: null },
  ],
};

describe("expiry", () => {
  it("labels how close each batch is to expiring", () => {
    expect(expiryLabel(-2)).toEqual({ text: "Expired 2 days ago", tone: "red" });
    expect(expiryLabel(0).text).toBe("Expires today");
    expect(expiryLabel(5).tone).toBe("amber");
    expect(expiryLabel(12).tone).toBe("gray");
  });

  it("lists expiring stock and lets managers write off what has expired", async () => {
    const { calls } = mockFetch({
      ...meRoute("manager"),
      "GET /inventory/expiry": () => ({ body: [MILK, CURD] }),
      "POST /inventory/expiry/1/write-off": () => ({ status: 201, body: {} }),
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderLoggedIn(<ExpiryList canWriteOff />);
    const milk = (await screen.findByText("MILK-500ML")).closest("tr")!;
    expect(within(milk).getByText("Expired 1 days ago")).toBeInTheDocument();
    const curd = screen.getByText("CURD-1KG").closest("tr")!;
    expect(within(curd).queryByRole("button", { name: "Write off" })).not.toBeInTheDocument();   // not expired yet
    await userEvent.setup().click(within(milk).getByRole("button", { name: "Write off" }));
    expect(calls.some((c) => c.init?.method === "POST" && c.url.includes("/inventory/expiry/1/write-off"))).toBe(true);
  });

  it("asks for the expiry date of tracked products when a delivery is received", () => {
    const qty = { 11: "20", 12: "10" };
    expect(receiveLines(ORDER, qty).error).toBe("MILK-500ML: enter the expiry date printed on the pack");
    expect(receiveLines(ORDER, qty, { 11: "2026-12-09" }).lines).toEqual([
      { item_id: 11, quantity: 20, expiry_date: "2026-12-09" }, { item_id: 12, quantity: 10 }]);
  });
});

describe("sending orders on WhatsApp", () => {
  it("adds Nepal's country code to a 10-digit mobile number", () => {
    expect(whatsAppNumber("984-123 4567")).toBe("9779841234567");
    expect(whatsAppNumber("+977 9841234567")).toBe("9779841234567");
    expect(whatsAppNumber("")).toBeNull();
  });

  it("writes the order as a message and opens the supplier's chat", () => {
    const text = orderMessage(ORDER, "Masto Mart");
    expect(text).toContain("Namaste Bagmati Dairy,");
    expect(text).toContain("Purchase order PO-000003 from Masto Mart:");
    expect(text).toContain("• Milk 500 ml (MILK-500ML): 20");
    expect(text).toContain("Total: 30 units");
    expect(whatsAppLink(ORDER, "Masto Mart", "9841234567")).toMatch(/^https:\/\/wa\.me\/9779841234567\?text=Namaste/);
    expect(whatsAppLink(ORDER, "Masto Mart", null)).toMatch(/^https:\/\/wa\.me\/\?text=/);   // WhatsApp asks which chat
  });
});
