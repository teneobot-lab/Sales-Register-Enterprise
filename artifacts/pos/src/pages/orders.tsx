import { useState } from "react";
import { useListOrders, useListUsers, updateOrder, type ListOrdersStatus } from "@workspace/api-client-react";
import type { Order } from "@workspace/api-client-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { formatMoney, formatDateTime } from "@/lib/format";
import { Search, Eye, ClipboardList, Printer, X } from "lucide-react";

const statusColors: Record<string, string> = {
  completed: "bg-emerald-100 text-emerald-700 border-emerald-200",
  pending: "bg-amber-100 text-amber-700 border-amber-200",
  processing: "bg-blue-100 text-blue-700 border-blue-200",
  cancelled: "bg-red-100 text-red-700 border-red-200",
  refunded: "bg-slate-100 text-slate-600 border-slate-200",
};
const statusLabels: Record<string, string> = {
  completed: "Selesai", pending: "Menunggu", processing: "Diproses", cancelled: "Dibatalkan", refunded: "Refund",
};
const typeLabels: Record<string, string> = {
  dine_in: "Makan di Tempat", takeaway: "Bawa Pulang", delivery: "Delivery",
};
const payLabels: Record<string, string> = {
  cash: "Tunai", qris: "QRIS", bank_transfer: "Transfer", ewallet: "E-Wallet",
};

function printReceipt(order: Order) {
  const w = window.open("", "_blank", "width=400,height=600");
  if (!w) return;
  w.document.write(`
    <html><head><title>Struk #${order.orderNumber}</title>
    <style>
      body { font-family: 'Courier New', monospace; font-size: 12px; margin: 0; padding: 16px; max-width: 320px; }
      h2 { text-align: center; margin: 0 0 4px; font-size: 16px; }
      .sub { text-align: center; color: #666; margin-bottom: 12px; font-size: 11px; }
      .line { border-top: 1px dashed #999; margin: 8px 0; }
      .row { display: flex; justify-content: space-between; margin: 3px 0; }
      .total { font-weight: bold; font-size: 14px; }
      .footer { text-align: center; margin-top: 12px; font-size: 10px; color: #666; }
    </style></head><body onload="window.print(); window.close();">
    <h2>KasirPro</h2>
    <div class="sub">Struk Pembelian</div>
    <div class="line"></div>
    <div class="row"><span>No. Order</span><span>${order.orderNumber}</span></div>
    <div class="row"><span>Kasir</span><span>${order.cashierName ?? ""}</span></div>
    <div class="row"><span>Tipe</span><span>${order.type ? (typeLabels[order.type] ?? order.type) : ""}</span></div>
    <div class="row"><span>Waktu</span><span>${formatDateTime(String(order.createdAt))}</span></div>
    <div class="line"></div>
    ${(order.items ?? []).map(i => `
      <div class="row"><span>${i.productName}</span><span></span></div>
      <div class="row"><span>  ${i.qty} x ${formatMoney(i.unitPrice ?? 0)}</span><span>${formatMoney(i.subtotal ?? 0)}</span></div>
      ${i.notes ? `<div style="color:#888;font-size:10px;margin-left:8px">  ↳ ${i.notes}</div>` : ""}
    `).join("")}
    <div class="line"></div>
    <div class="row"><span>Subtotal</span><span>${formatMoney(order.subtotal ?? 0)}</span></div>
    ${(order.discount ?? 0) > 0 ? `<div class="row"><span>Diskon</span><span>-${formatMoney(order.discount ?? 0)}</span></div>` : ""}
    <div class="row"><span>PPN 11%</span><span>${formatMoney(order.tax ?? 0)}</span></div>
    <div class="line"></div>
    <div class="row total"><span>TOTAL</span><span>${formatMoney(order.total)}</span></div>
    <div class="row"><span>Pembayaran</span><span>${order.paymentMethod ? (payLabels[order.paymentMethod] ?? order.paymentMethod) : ""}</span></div>
    ${order.paymentMethod === "cash" ? `
      <div class="row"><span>Dibayar</span><span>${formatMoney(order.paidAmount ?? 0)}</span></div>
      <div class="row"><span>Kembalian</span><span>${formatMoney(order.changeAmount ?? 0)}</span></div>
    ` : ""}
    <div class="footer">Terima kasih telah berbelanja!<br>${new Date().toLocaleDateString("id-ID", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}</div>
    </body></html>
  `);
  w.document.close();
}

function OrderDetailDialog({ order, onClose }: { order: Order; onClose: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { mutate } = useMutation({
    mutationFn: (status: string) => updateOrder(order.id, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      toast({ title: "Status diperbarui" });
      onClose();
    },
    onError: (e: Error) => toast({ title: "Gagal", description: e.message, variant: "destructive" }),
  });

  return (
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <div className="flex items-center justify-between pr-8">
          <DialogTitle>Detail Pesanan</DialogTitle>
          <Button variant="outline" size="sm" onClick={() => printReceipt(order)}>
            <Printer className="w-4 h-4 mr-1.5" />Cetak Struk
          </Button>
        </div>
      </DialogHeader>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div><p className="text-muted-foreground">No. Order</p><p className="font-mono font-bold text-xs">{order.orderNumber}</p></div>
          <div><p className="text-muted-foreground">Status</p>
            <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium border ${statusColors[order.status] ?? "bg-muted"}`}>
              {statusLabels[order.status] ?? order.status}
            </span>
          </div>
          <div><p className="text-muted-foreground">Tipe</p><p>{order.type ? (typeLabels[order.type] ?? order.type) : "—"}</p></div>
          <div><p className="text-muted-foreground">Pembayaran</p><p>{order.paymentMethod ? (payLabels[order.paymentMethod] ?? order.paymentMethod) : "—"}</p></div>
          <div><p className="text-muted-foreground">Kasir</p><p>{order.cashierName ?? "—"}</p></div>
          <div><p className="text-muted-foreground">Waktu</p><p className="text-xs">{formatDateTime(String(order.createdAt))}</p></div>
          {order.customerName && <div className="col-span-2"><p className="text-muted-foreground">Pelanggan</p><p>{order.customerName}</p></div>}
        </div>
        <Separator />
        <div>
          <p className="font-medium mb-2">Item Pesanan</p>
          <div className="space-y-1.5">
            {(order.items ?? []).map((item, i) => (
              <div key={i} className="space-y-0.5">
                <div className="flex justify-between text-sm">
                  <span>{item.productName} <span className="text-muted-foreground">x{item.qty}</span></span>
                  <span className="font-medium">{formatMoney(item.subtotal ?? 0)}</span>
                </div>
                {item.notes && <p className="text-xs text-muted-foreground pl-2 italic">↳ {item.notes}</p>}
              </div>
            ))}
          </div>
        </div>
        <Separator />
        <div className="space-y-1 text-sm">
          <div className="flex justify-between text-muted-foreground"><span>Subtotal</span><span>{formatMoney(order.subtotal ?? 0)}</span></div>
          {(order.discount ?? 0) > 0 && <div className="flex justify-between text-emerald-600"><span>Diskon</span><span>-{formatMoney(order.discount ?? 0)}</span></div>}
          <div className="flex justify-between text-muted-foreground"><span>PPN 11%</span><span>{formatMoney(order.tax ?? 0)}</span></div>
          <div className="flex justify-between font-bold text-base"><span>Total</span><span>{formatMoney(order.total)}</span></div>
          {order.paymentMethod === "cash" && (
            <>
              <div className="flex justify-between text-muted-foreground"><span>Dibayar</span><span>{formatMoney(order.paidAmount ?? 0)}</span></div>
              <div className="flex justify-between text-muted-foreground"><span>Kembalian</span><span>{formatMoney(order.changeAmount ?? 0)}</span></div>
            </>
          )}
        </div>
        {(order.status === "pending" || order.status === "processing") && (
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1 text-destructive border-destructive/30" onClick={() => mutate("cancelled")}>Batalkan</Button>
            <Button className="flex-1" onClick={() => mutate("completed")}>Selesaikan</Button>
          </div>
        )}
      </div>
    </DialogContent>
  );
}

function today() { return new Date().toISOString().split("T")[0]; }
function daysAgo(n: number) { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().split("T")[0]; }

export default function OrdersPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [cashierFilter, setCashierFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState(daysAgo(30));
  const [dateTo, setDateTo] = useState(today());
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  const { data, isLoading } = useListOrders({
    status: statusFilter !== "all" ? (statusFilter as ListOrdersStatus) : undefined,
    cashierId: cashierFilter !== "all" ? Number(cashierFilter) : undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    search: search || undefined,
    page,
    limit: 20,
  });

  const { data: usersData } = useListUsers({});
  const cashiers = usersData ?? [];

  const orders = data?.data ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / 20);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Pesanan</h1>
        <p className="text-muted-foreground text-sm mt-1">{total} total transaksi ditemukan</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Cari no. order..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} className="pl-9" />
        </div>
        <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Status</SelectItem>
            <SelectItem value="completed">Selesai</SelectItem>
            <SelectItem value="pending">Menunggu</SelectItem>
            <SelectItem value="processing">Diproses</SelectItem>
            <SelectItem value="cancelled">Dibatalkan</SelectItem>
            <SelectItem value="refunded">Refund</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={() => setShowFilters(f => !f)}>
          Filter {showFilters ? <X className="w-3 h-3 ml-1" /> : ""}
        </Button>
      </div>

      {showFilters && (
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-wrap gap-4 items-end">
              <div className="space-y-1.5">
                <Label className="text-xs">Dari Tanggal</Label>
                <Input type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setPage(1); }} className="w-40 h-8 text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Sampai Tanggal</Label>
                <Input type="date" value={dateTo} onChange={e => { setDateTo(e.target.value); setPage(1); }} className="w-40 h-8 text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Kasir</Label>
                <Select value={cashierFilter} onValueChange={v => { setCashierFilter(v); setPage(1); }}>
                  <SelectTrigger className="w-44 h-8 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Semua Kasir</SelectItem>
                    {cashiers.map((c: { id: number; name: string; role?: string }) => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => { setDateFrom(daysAgo(7)); setDateTo(today()); setPage(1); }}>7 Hari</Button>
                <Button variant="outline" size="sm" onClick={() => { setDateFrom(daysAgo(30)); setDateTo(today()); setPage(1); }}>30 Hari</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-3">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/30 text-muted-foreground">
                    <th className="px-4 py-3 text-left font-medium">No. Order</th>
                    <th className="px-4 py-3 text-left font-medium">Tipe</th>
                    <th className="px-4 py-3 text-left font-medium">Kasir</th>
                    <th className="px-4 py-3 text-left font-medium">Pembayaran</th>
                    <th className="px-4 py-3 text-left font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Total</th>
                    <th className="px-4 py-3 text-right font-medium">Waktu</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {orders.map(order => (
                    <tr key={order.id} className="hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs font-medium">{order.orderNumber}</td>
                      <td className="px-4 py-3 text-xs">{order.type ? (typeLabels[order.type] ?? order.type) : "—"}</td>
                      <td className="px-4 py-3">{order.cashierName ?? "—"}</td>
                      <td className="px-4 py-3">{order.paymentMethod ? (payLabels[order.paymentMethod] ?? order.paymentMethod) : "—"}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${statusColors[order.status] ?? "bg-muted"}`}>
                          {statusLabels[order.status] ?? order.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">{formatMoney(order.total)}</td>
                      <td className="px-4 py-3 text-right text-muted-foreground text-xs">{formatDateTime(String(order.createdAt))}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => printReceipt(order)} title="Cetak">
                            <Printer className="w-3.5 h-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setSelectedOrder(order)} title="Detail">
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {orders.length === 0 && (
                    <tr><td colSpan={8} className="py-12 text-center text-muted-foreground">
                      <ClipboardList className="w-10 h-10 mx-auto mb-3 opacity-20" />
                      Tidak ada pesanan ditemukan
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Sebelumnya</Button>
          <span className="text-sm text-muted-foreground">Halaman {page} dari {totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Selanjutnya</Button>
        </div>
      )}

      <Dialog open={!!selectedOrder} onOpenChange={open => !open && setSelectedOrder(null)}>
        {selectedOrder && <OrderDetailDialog order={selectedOrder} onClose={() => setSelectedOrder(null)} />}
      </Dialog>
    </div>
  );
}
