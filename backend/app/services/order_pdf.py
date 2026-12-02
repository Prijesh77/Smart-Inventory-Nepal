"""A purchase order as a one-page PDF the shop can send to its supplier (by email, WhatsApp or Viber).

Built with reportlab. Dates are given in Bikram Sambat with the AD date, amounts in rupees.
"""

from __future__ import annotations

import io
from datetime import date

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.orm import Session

from app.db.tenancy import current_shop_id
from app.models import Shop, Supplier
from app.schemas.purchasing import PurchaseOrderOut
from app.services.bs_calendar import to_bs

BLUE = colors.HexColor("#1E40AF")


def _day(value: date | None) -> str:
    if value is None:
        return "-"
    try:
        return f"{to_bs(value).label} ({value:%d %b %Y})"
    except Exception:                   # outside the BS table: AD only
        return f"{value:%d %b %Y}"


def _rs(value) -> str:
    return "-" if value is None else f"Rs {value:,.2f}"


def order_pdf(db: Session, po: PurchaseOrderOut) -> bytes:
    shop = db.get(Shop, current_shop_id(db))
    supplier = db.get(Supplier, po.supplier_id)
    styles = getSampleStyleSheet()
    small = styles["Normal"].clone("small", fontSize=9, leading=12)
    out = io.BytesIO()
    doc = SimpleDocTemplate(out, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm,
                            bottomMargin=16 * mm, title=f"Purchase order {po.po_number}", author=shop.name)

    story = [
        Paragraph(f"<font color='#1E40AF' size=18><b>Purchase order {po.po_number}</b></font>", styles["Title"]),
        Spacer(1, 4 * mm),
    ]
    contact = " · ".join(x for x in [supplier.phone, supplier.contact_email] if x) if supplier else ""
    header = [
        [Paragraph("<b>From</b>", small), Paragraph(shop.name, small),
         Paragraph("<b>Order date</b>", small), Paragraph(_day(po.created_at.date()), small)],
        [Paragraph("<b>To</b>", small), Paragraph(f"{po.supplier_name}<br/>{contact}", small),
         Paragraph("<b>Deliver by</b>", small), Paragraph(_day(po.expected_date), small)],
    ]
    t = Table(header, colWidths=[18 * mm, 72 * mm, 24 * mm, 60 * mm])
    t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("BOTTOMPADDING", (0, 0), (-1, -1), 4)]))
    story += [t, Spacer(1, 6 * mm)]

    rows = [["#", "Product", "Quantity", "Unit cost", "Line total"]]
    for i, line in enumerate(po.lines, start=1):
        rows.append([str(i), Paragraph(f"<b>{line.sku}</b><br/>{line.name}", small), f"{line.quantity_ordered:,}",
                     _rs(line.unit_cost), _rs(line.line_total)])
    rows.append(["", Paragraph("<b>Total</b>", small), f"{po.total_units:,}", "", _rs(po.total_cost)])
    items = Table(rows, colWidths=[8 * mm, 86 * mm, 22 * mm, 28 * mm, 30 * mm], repeatRows=1)
    items.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), BLUE), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"), ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ALIGN", (2, 0), (-1, -1), "RIGHT"), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -2), [colors.white, colors.HexColor("#F1F5F9")]),
        ("LINEABOVE", (0, -1), (-1, -1), 0.8, colors.black), ("FONTNAME", (2, -1), (-1, -1), "Helvetica-Bold"),
        ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story += [items, Spacer(1, 6 * mm)]
    if po.notes:
        story += [Paragraph(f"<b>Notes:</b> {po.notes}", small), Spacer(1, 4 * mm)]
    story.append(Paragraph("Please confirm the order and the delivery date. Thank you.", small))
    doc.build(story)
    return out.getvalue()
