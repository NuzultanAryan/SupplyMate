import { Order, Procurement } from "@/lib/models";
import { rupiah } from "@/lib/types";
import { fmtDateTime, fmtDay } from "@/lib/use-api";

function esc(v: string | number | null | undefined): string {
  return String(v ?? "-")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function openPrintWindow(title: string, bodyHtml: string) {
  const win = window.open("", "_blank", "width=900,height=720");
  if (!win) return false;
  win.document.open();
  win.document.write(`<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: "Inter", Arial, sans-serif; color: #0f172a; margin: 0; padding: 32px; background: #fff; }
    .doc { max-width: 780px; margin: 0 auto; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #172554; padding-bottom: 16px; margin-bottom: 20px; }
    .brand { font-size: 20px; font-weight: 700; color: #172554; }
    .biz { font-size: 13px; color: #475569; margin-top: 4px; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: #eaf1ff; color: #1d4ed8; font-size: 12px; font-weight: 600; }
    .meta { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-bottom: 22px; font-size: 13px; }
    .meta-box { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; }
    .meta-label { font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: #64748b; margin-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 20px; }
    th { text-align: left; background: #f8fafc; color: #334155; padding: 10px 12px; border-bottom: 1px solid #cbd5e1; font-size: 12px; }
    td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .total-row { display: flex; justify-content: flex-end; margin-top: 8px; }
    .total-box { min-width: 260px; border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px 16px; background: #f8fafc; display: flex; justify-content: space-between; font-size: 15px; font-weight: 700; color: #172554; }
    .sign { display: grid; grid-template-columns: repeat(2, 1fr); gap: 40px; margin-top: 48px; font-size: 12px; color: #475569; text-align: center; }
    .sign-line { margin-top: 56px; border-top: 1px solid #94a3b8; padding-top: 6px; }
    .foot { margin-top: 28px; font-size: 11px; color: #64748b; text-align: center; }
    @media print { body { padding: 0; } }
  </style>
</head>
<body>
  <div class="doc">${bodyHtml}</div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`);
  win.document.close();
  return true;
}

export function printPurchaseOrder(p: Procurement, businessName: string) {
  const rows = p.items
    .map(
      (i, idx) => `<tr>
        <td>${idx + 1}</td>
        <td>${esc(i.product_name)}</td>
        <td class="num">${esc(i.quantity)} ${esc(i.unit)}</td>
        <td class="num">${esc(rupiah(i.unit_price))}</td>
        <td class="num">${esc(rupiah(i.subtotal))}</td>
      </tr>`,
    )
    .join("");

  return openPrintWindow(
    `Purchase Order #PO-${p.id}`,
    `<div class="top">
      <div>
        <div class="brand">PURCHASE ORDER</div>
        <div class="biz">${esc(businessName)} · SUPPLYMATE</div>
      </div>
      <div style="text-align:right">
        <div style="font-weight:700;font-size:15px">#PO-${esc(p.id)}</div>
        <div style="margin-top:6px"><span class="badge">${esc(p.status)}</span></div>
      </div>
    </div>
    <div class="meta">
      <div class="meta-box">
        <div class="meta-label">Kepada Supplier</div>
        <div><b>${esc(p.supplier_name)}</b></div>
      </div>
      <div class="meta-box">
        <div class="meta-label">Informasi Dokumen</div>
        <div>Tanggal: <b>${esc(fmtDay(p.created_at))}</b></div>
        <div>Sumber: ${p.created_by_agent ? "AI Assistant (Disetujui Manusia)" : "Pengadaan Manual"}</div>
      </div>
    </div>
    <table>
      <thead><tr><th>No</th><th>Produk</th><th class="num">Jumlah</th><th class="num">Harga Satuan</th><th class="num">Subtotal</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="total-row"><div class="total-box"><span>Total Estimasi</span><span>${esc(rupiah(p.total_cost))}</span></div></div>
    <div class="sign">
      <div>Disetujui Oleh,<div class="sign-line">${esc(businessName)}</div></div>
      <div>Diterima Oleh,<div class="sign-line">${esc(p.supplier_name)}</div></div>
    </div>
    <div class="foot">Dicetak dari SUPPLYMATE · Gunakan dialog print browser untuk menyimpan sebagai PDF.</div>`,
  );
}

export function printOrderInvoice(o: Order, businessName: string) {
  const rows = o.items
    .map(
      (i, idx) => `<tr>
        <td>${idx + 1}</td>
        <td>${esc(i.product_name)}</td>
        <td class="num">${esc(i.quantity)} ${esc(i.unit)}</td>
        <td class="num">${esc(rupiah(i.unit_price))}</td>
        <td class="num">${esc(rupiah(i.quantity * i.unit_price))}</td>
      </tr>`,
    )
    .join("");

  return openPrintWindow(
    `Invoice #ORD-${o.id}`,
    `<div class="top">
      <div>
        <div class="brand">INVOICE & SURAT JALAN</div>
        <div class="biz">${esc(businessName)} · SUPPLYMATE</div>
      </div>
      <div style="text-align:right">
        <div style="font-weight:700;font-size:15px">#ORD-${esc(o.id)}</div>
        <div style="margin-top:6px"><span class="badge">${esc(o.status)}</span></div>
      </div>
    </div>
    <div class="meta">
      <div class="meta-box">
        <div class="meta-label">Pelanggan</div>
        <div><b>${esc(o.customer_name)}</b></div>
        <div>Pengiriman: ${esc(o.shipment ? o.shipment.status : "Belum dijadwalkan")}</div>
      </div>
      <div class="meta-box">
        <div class="meta-label">Informasi Pesanan</div>
        <div>Tanggal Pesan: <b>${esc(fmtDateTime(o.order_date))}</b></div>
        <div>Estimasi Selesai: ${esc(fmtDateTime(o.estimated_completion))}</div>
      </div>
    </div>
    <table>
      <thead><tr><th>No</th><th>Produk</th><th class="num">Jumlah</th><th class="num">Harga Satuan</th><th class="num">Subtotal</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="total-row"><div class="total-box"><span>Total Tagihan</span><span>${esc(rupiah(o.total_amount))}</span></div></div>
    <div class="sign">
      <div>Pengirim,<div class="sign-line">${esc(businessName)}</div></div>
      <div>Penerima,<div class="sign-line">${esc(o.customer_name)}</div></div>
    </div>
    <div class="foot">Dicetak dari SUPPLYMATE · Gunakan dialog print browser untuk menyimpan sebagai PDF.</div>`,
  );
}
