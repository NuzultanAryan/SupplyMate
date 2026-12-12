"""Skema database SUPPLYMATE (sesuai bagian 9 master prompt).
Semua data operasional membawa business_id (langsung atau lewat relasi) untuk isolasi tenant.
"""
from datetime import datetime, timezone

from sqlalchemy import (JSON, Boolean, DateTime, ForeignKey, Integer, Numeric,
                        String, Text, UniqueConstraint)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def now():
    return datetime.now(timezone.utc)


def _pk():
    return mapped_column(Integer, primary_key=True, autoincrement=True)


def _ts():
    return mapped_column(DateTime(timezone=True), default=now)


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = _pk()
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20), default="owner")  # owner | manager | staff
    business_id: Mapped[int | None] = mapped_column(
        ForeignKey("businesses.id", use_alter=True, name="fk_users_business_id"), nullable=True, index=True)
    created_at: Mapped[datetime] = _ts()


class Business(Base):
    __tablename__ = "businesses"
    id: Mapped[int] = _pk()
    owner_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    business_name: Mapped[str] = mapped_column(String(160))
    business_type: Mapped[str] = mapped_column(String(60), default="food_beverage")
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)  # penanda data simulasi
    created_at: Mapped[datetime] = _ts()


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (UniqueConstraint("business_id", "sku"),)
    id: Mapped[int] = _pk()
    business_id: Mapped[int] = mapped_column(ForeignKey("businesses.id"), index=True)
    sku: Mapped[str] = mapped_column(String(40))
    name: Mapped[str] = mapped_column(String(160))
    category: Mapped[str] = mapped_column(String(80), default="Umum")
    unit: Mapped[str] = mapped_column(String(20), default="pcs")
    purchase_price: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    selling_price: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    minimum_stock: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = _ts()
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)
    inventory = relationship("Inventory", uselist=False, back_populates="product", cascade="all, delete-orphan")


class Inventory(Base):
    __tablename__ = "inventory"
    id: Mapped[int] = _pk()
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), unique=True, index=True)
    quantity: Mapped[int] = mapped_column(Integer, default=0)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)
    product = relationship("Product", back_populates="inventory")


class InventoryMovement(Base):
    __tablename__ = "inventory_movements"
    id: Mapped[int] = _pk()
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    movement_type: Mapped[str] = mapped_column(String(20))  # in | out | adjustment | sale | purchase
    quantity: Mapped[int] = mapped_column(Integer)  # bertanda: + masuk, - keluar
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = _ts()


class Supplier(Base):
    __tablename__ = "suppliers"
    id: Mapped[int] = _pk()
    business_id: Mapped[int] = mapped_column(ForeignKey("businesses.id"), index=True)
    name: Mapped[str] = mapped_column(String(160))
    contact_person: Mapped[str | None] = mapped_column(String(120), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(40), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    address: Mapped[str | None] = mapped_column(Text, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)  # catatan performa
    created_at: Mapped[datetime] = _ts()


class SupplierProduct(Base):
    __tablename__ = "supplier_products"
    __table_args__ = (UniqueConstraint("supplier_id", "product_id"),)
    id: Mapped[int] = _pk()
    supplier_id: Mapped[int] = mapped_column(ForeignKey("suppliers.id"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    price: Mapped[float | None] = mapped_column(Numeric(14, 2), nullable=True)
    lead_time_days: Mapped[int | None] = mapped_column(Integer, nullable=True)  # NULL = data tidak tersedia
    availability: Mapped[str | None] = mapped_column(String(30), nullable=True)


class Order(Base):
    __tablename__ = "orders"
    id: Mapped[int] = _pk()
    business_id: Mapped[int] = mapped_column(ForeignKey("businesses.id"), index=True)
    customer_name: Mapped[str] = mapped_column(String(160))
    order_date: Mapped[datetime] = _ts()
    status: Mapped[str] = mapped_column(String(20), default="New")
    total_amount: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    estimated_completion: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = _ts()
    items = relationship("OrderItem", cascade="all, delete-orphan")


class OrderItem(Base):
    __tablename__ = "order_items"
    id: Mapped[int] = _pk()
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    quantity: Mapped[int] = mapped_column(Integer)
    unit_price: Mapped[float] = mapped_column(Numeric(14, 2))


class Procurement(Base):
    __tablename__ = "procurements"
    id: Mapped[int] = _pk()
    business_id: Mapped[int] = mapped_column(ForeignKey("businesses.id"), index=True)  # ditambahkan untuk isolasi tenant
    supplier_id: Mapped[int] = mapped_column(ForeignKey("suppliers.id"), index=True)
    status: Mapped[str] = mapped_column(String(20), default="Draft")
    total_cost: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    created_by_agent: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = _ts()
    items = relationship("ProcurementItem", cascade="all, delete-orphan")


class ProcurementItem(Base):
    __tablename__ = "procurement_items"
    id: Mapped[int] = _pk()
    procurement_id: Mapped[int] = mapped_column(ForeignKey("procurements.id"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    quantity: Mapped[int] = mapped_column(Integer)
    unit_price: Mapped[float] = mapped_column(Numeric(14, 2))


class Shipment(Base):
    __tablename__ = "shipments"
    id: Mapped[int] = _pk()
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), index=True)
    courier: Mapped[str | None] = mapped_column(String(80), nullable=True)
    tracking_number: Mapped[str | None] = mapped_column(String(80), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="Preparing")
    estimated_delivery: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = _ts()


class AgentSession(Base):
    __tablename__ = "agent_sessions"
    id: Mapped[int] = _pk()
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    business_id: Mapped[int] = mapped_column(ForeignKey("businesses.id"), index=True)
    session_title: Mapped[str] = mapped_column(String(200), default="Percakapan baru")
    created_at: Mapped[datetime] = _ts()


class AgentLog(Base):
    __tablename__ = "agent_logs"
    id: Mapped[int] = _pk()
    session_id: Mapped[int] = mapped_column(ForeignKey("agent_sessions.id"), index=True)
    tool_name: Mapped[str] = mapped_column(String(80))
    input_data: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    output_data: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    execution_status: Mapped[str] = mapped_column(String(20), default="success")
    created_at: Mapped[datetime] = _ts()


class ApprovalRequest(Base):
    __tablename__ = "approval_requests"
    id: Mapped[int] = _pk()
    business_id: Mapped[int] = mapped_column(ForeignKey("businesses.id"), index=True)
    action_type: Mapped[str] = mapped_column(String(60))
    action_payload: Mapped[dict] = mapped_column(JSON)
    reasoning: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending|approved|rejected|executing|executed|failed
    session_id: Mapped[int | None] = mapped_column(ForeignKey("agent_sessions.id"), nullable=True, index=True)
    requested_by: Mapped[str] = mapped_column(String(60), default="agent")
    approved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    executed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    execution_result: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = _ts()


class AgentMessage(Base):
    __tablename__ = "agent_messages"
    id: Mapped[int] = _pk()
    session_id: Mapped[int] = mapped_column(ForeignKey("agent_sessions.id"), index=True)
    role: Mapped[str] = mapped_column(String(12))  # user | assistant
    content: Mapped[str] = mapped_column(Text)
    meta: Mapped[dict | None] = mapped_column(JSON, nullable=True)  # plan, approval ids, mode
    created_at: Mapped[datetime] = _ts()
