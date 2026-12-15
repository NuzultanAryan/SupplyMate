export type StockItem = {
  id: number; name: string; unit: string; quantity: number; minimum: number;
  pct_of_minimum: number | null; status: "In Stock" | "Low Stock" | "Out of Stock" | "Overstock";
};
export type Severity = "danger" | "warning" | "info";
export type Summary = {
  business_is_demo: boolean;
  total_products: number; inventory_value: number; skus_in_stock: number;
  low_stock_count: number; out_of_stock_count: number; overstock_count: number;
  supplier_count: number; pending_orders: number; pending_procurement: number; pending_approvals: number;
  active_shipments: number; shipments_in_transit: number; shipments_delivered: number;
  shipments_delayed: number; shipments_total: number;
  health_score: number | null; health_basis: string;
  fulfillment_rate: number | null; delivery_performance: number | null;
  procurement_by_status: Record<string, number>;
  stock: StockItem[];
  alerts: { severity: Severity; title: string; detail: string }[];
  at_risk_orders: { id: number; customer_name: string; reasons: string[] }[];
  incoming_supplies: { id: number; supplier_name: string; status: string; total_cost: number; items: string[] }[];
  insights: { severity: Severity; text: string }[];
  insights_source: string;
  attention_orders: { id: number; customer_name: string; status: string; total_amount: number; order_date: string }[];
  orders_by_day: { date: string; count: number }[];
};
export type ShipmentStatus = "Preparing" | "Ready" | "In Transit" | "Delivered" | "Delayed";
export type TrackedShipment = {
  id: number; code: string; order_id: number; customer_name: string; courier: string | null;
  status: ShipmentStatus; order_status: string; route_key: number; progress: number;
  estimated_delivery: string | null; items: string[];
};
export type TrackingResponse = { tracking_mode: "demo"; note: string; shipments: TrackedShipment[] };

export const rupiah = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
export const rupiahRingkas = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", notation: "compact", maximumFractionDigits: 1 }).format(n);
