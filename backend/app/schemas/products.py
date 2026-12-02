from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, field_validator

SkuStr = Annotated[str, Field(min_length=1, max_length=50, pattern=r"^[A-Za-z0-9_\-]+$",
                              description="Letters, digits, '_' or '-'. Stored in upper case.")]
MoneyIn = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)]


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str


class SupplierOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str
    lead_time_days: int
    lead_time_sd_days: Decimal
    contact_email: str | None = None
    phone: str | None = None


CodeStr = Annotated[str, Field(min_length=1, max_length=30, pattern=r"^[A-Za-z0-9_\-]+$",
                               description="Letters, digits, '_' or '-'. Stored in upper case.")]


class ShelfRef(BaseModel):
    """The shelf shown next to a product."""
    model_config = ConfigDict(from_attributes=True)
    id: int
    code: str
    name: str
    area: str | None = None


class ShelfOut(ShelfRef):
    product_count: int = Field(description="Active products kept on this shelf")


class ShelfCreate(BaseModel):
    code: CodeStr
    name: str = Field(min_length=1, max_length=120, description='e.g. "Aisle A, top shelf"')
    area: str | None = Field(default=None, max_length=60, description='e.g. "Front shop" or "Storeroom"')

    @field_validator("code", mode="before")
    @classmethod
    def normalise_code(cls, value: object) -> object:
        return value.strip().upper() if isinstance(value, str) else value

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("name cannot be blank")
        return value.strip()

    @field_validator("area")
    @classmethod
    def strip_area(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None


class ShelfUpdate(BaseModel):
    """Only the fields sent are changed; the code can change too (products refer to the shelf by id)."""
    code: CodeStr | None = None
    name: str | None = Field(default=None, min_length=1, max_length=120)
    area: str | None = Field(default=None, max_length=60)

    @field_validator("code", mode="before")
    @classmethod
    def normalise_code(cls, value: object) -> object:
        return value.strip().upper() if isinstance(value, str) else value


class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    code: CodeStr | None = Field(default=None, description="Leave empty to make one from the name")

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("name cannot be blank")
        return value.strip()


class SupplierCreate(BaseModel):
    code: CodeStr
    name: str = Field(min_length=1, max_length=120)
    lead_time_days: int = Field(ge=1, le=365, description="Days from ordering to delivery")
    lead_time_sd_days: Decimal = Field(default=Decimal("0"), ge=0, le=365, decimal_places=2)
    contact_email: str | None = Field(default=None, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    phone: str | None = Field(default=None, max_length=30, pattern=r"^\+?[0-9 ()-]{7,30}$", description="Mobile number for WhatsApp, e.g. 98XXXXXXXX")

    @field_validator("code", mode="before")
    @classmethod
    def normalise_code(cls, value: object) -> object:
        return value.strip().upper() if isinstance(value, str) else value

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("name cannot be blank")
        return value.strip()


class SupplierUpdate(BaseModel):
    """Only the fields sent are changed. The code cannot change (orders refer to it)."""

    name: str | None = Field(default=None, min_length=1, max_length=120)
    lead_time_days: int | None = Field(default=None, ge=1, le=365)
    lead_time_sd_days: Decimal | None = Field(default=None, ge=0, le=365, decimal_places=2)
    contact_email: str | None = Field(default=None, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    phone: str | None = Field(default=None, max_length=30, pattern=r"^\+?[0-9 ()-]{7,30}$", description="Mobile number for WhatsApp, e.g. 98XXXXXXXX")


class ProductCreate(BaseModel):
    sku: SkuStr
    name: str = Field(min_length=1, max_length=200)
    category_code: str = Field(min_length=1, max_length=30)
    department: str | None = Field(default=None, max_length=50)
    supplier_id: int | None = None
    shelf_id: int | None = None
    unit_price: MoneyIn
    unit_cost: MoneyIn | None = None
    lead_time_days: int | None = Field(default=None, ge=1, le=365,
                                       description="Leave empty to use the supplier's lead time")
    min_order_qty: int = Field(default=1, ge=1)
    pack_size: int = Field(default=1, ge=1)
    tracks_expiry: bool = Field(default=False, description="Record expiry dates when it arrives (dairy, bread...)")

    @field_validator("sku", mode="before")   # before: trim/upper-case, then check the pattern
    @classmethod
    def normalise_sku(cls, value: object) -> object:
        return value.strip().upper() if isinstance(value, str) else value

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("name cannot be blank")
        return value.strip()


class ProductUpdate(BaseModel):
    """All fields optional; only the ones sent are changed. The SKU cannot change (audit history uses it)."""

    name: str | None = Field(default=None, min_length=1, max_length=200)
    category_code: str | None = Field(default=None, min_length=1, max_length=30)
    department: str | None = Field(default=None, max_length=50)
    supplier_id: int | None = None
    shelf_id: int | None = None
    unit_price: MoneyIn | None = None
    unit_cost: MoneyIn | None = None
    lead_time_days: int | None = Field(default=None, ge=1, le=365)
    min_order_qty: int | None = Field(default=None, ge=1)
    pack_size: int | None = Field(default=None, ge=1)
    tracks_expiry: bool | None = None
    is_active: bool | None = None


class ProductOut(BaseModel):
    id: int
    sku: str
    name: str
    category: CategoryOut
    department: str | None
    supplier: SupplierOut | None
    shelf: ShelfRef | None = None
    unit_price: Decimal
    unit_cost: Decimal | None
    lead_time_days: int | None
    effective_lead_time_days: int | None
    min_order_qty: int
    pack_size: int
    demand_class: str | None
    tracks_expiry: bool = False
    is_active: bool
    on_hand: int
    created_at: datetime
    updated_at: datetime


class SalesPoint(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    sales_date: date
    units: int
    unit_price: Decimal | None
    is_available: bool


class SalesHistory(BaseModel):
    product_id: int
    sku: str
    start: date
    end: date
    total_units: int
    points: list[SalesPoint]
