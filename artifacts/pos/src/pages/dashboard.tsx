import { useState } from "react";
import { useGetDashboardSummary, useGetSalesChart, useGetTopProducts, useGetRecentOrders, useGetInventoryAlerts } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney, formatDateTime } from "@/lib/format";
import { TrendingUp, TrendingDown, ShoppingCart, Users, Package, DollarSign, ArrowRight, AlertTriangle, Clock } from "lucide-react";
import { Link } from "wouter";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";

function StatCard({ title, value, growth, icon: Icon, color, href }: {
  title: string; value: string; growth?: number; icon: React.ElementType; color: string; href?: string;
}) {
  const content = (
    <Card className={href ? "hover:shadow-md transition-shadow cursor-pointer" : ""}>
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <p className="text-sm text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold mt-1">{value}</p>
            {growth !== undefined && (
              <div className={`flex items-center gap-1 mt-1 text-xs ${growth >= 0 ? "text-emerald-600" : "text-red-500"}`}>
                {growth >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                <span>{Math.abs(growth).toFixed(1)}% vs kemarin</span>
              </div>
            )}
          </div>
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${color}`}>
            <Icon className="w-6 h-6" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
  if (href) return <Link href={href}>{content}</Link>;
  return content;
}

const statusColors: Record<string, string> = {
  completed: "bg-emerald-100 text-emerald-700",
  pending: "bg-amber-100 text-amber-700",
  cancelled: "bg-red-100 text-red-700",
  refunded: "bg-slate-100 text-slate-700",
};
const statusLabels: Record<string, string> = {
  completed: "Selesai", pending: "Proses", cancelled: "Batal", refunded: "Refund",
};
const paymentLabels: Record<string, string> = {
  cash: "Tunai", qris: "QRIS", bank_transfer: "Transfer", ewallet: "E-Wallet",
};

type ChartPeriod = "7d" | "30d";

export default function DashboardPage() {
  const [chartPeriod, setChartPeriod] = useState<ChartPeriod>("7d");

  const { data: summary, isLoading: loadingSummary } = useGetDashboardSummary({});
  const { data: chartData, isLoading: loadingChart } = useGetSalesChart({ period: chartPeriod });
  const { data: topProducts } = useGetTopProducts({ limit: 5 });
  const { data: recentOrders } = useGetRecentOrders({ limit: 8 });
  const { data: inventoryAlerts } = useGetInventoryAlerts({});

  const lowStockItems = inventoryAlerts ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground text-sm mt-1">Ringkasan performa bisnis hari ini</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {loadingSummary ? (
          Array.from({ length: 4 }).map((_, i) => <Card key={i}><CardContent className="p-6"><Skeleton className="h-20" /></CardContent></Card>)
        ) : (
          <>
            <StatCard title="Pendapatan Hari Ini" value={formatMoney(summary?.totalRevenue ?? 0)} growth={summary?.revenueGrowth} icon={DollarSign} color="bg-emerald-100 text-emerald-600" />
            <StatCard title="Transaksi Hari Ini" value={String(summary?.totalOrders ?? 0)} growth={summary?.ordersGrowth} icon={ShoppingCart} color="bg-blue-100 text-blue-600" />
            <StatCard title="Total Pelanggan" value={String(summary?.totalCustomers ?? 0)} icon={Users} color="bg-purple-100 text-purple-600" />
            <StatCard
              title="Pesanan Pending"
              value={String(summary?.pendingOrders ?? 0)}
              icon={Clock}
              color={(summary?.pendingOrders ?? 0) > 0 ? "bg-amber-100 text-amber-600" : "bg-slate-100 text-slate-500"}
              href="/orders"
            />
          </>
        )}
      </div>

      {/* Alert row */}
      {lowStockItems.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/50">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <p className="text-sm font-semibold text-amber-800">{lowStockItems.length} produk stok rendah</p>
              </div>
              <Link href="/inventory">
                <span className="text-xs text-amber-700 cursor-pointer flex items-center gap-1">Kelola stok <ArrowRight className="w-3 h-3" /></span>
              </Link>
            </div>
            <div className="flex flex-wrap gap-2">
              {lowStockItems.slice(0, 6).map(item => (
                <span key={item.productId} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-100 text-amber-800 text-xs">
                  <span className="font-medium">{item.productName}</span>
                  <span className={`px-1 rounded ${item.alertType === "out_of_stock" ? "bg-red-200 text-red-700" : "bg-amber-200 text-amber-700"}`}>
                    {item.alertType === "out_of_stock" ? "Habis" : `Sisa ${item.currentStock}`}
                  </span>
                </span>
              ))}
              {lowStockItems.length > 6 && (
                <span className="text-xs text-amber-700">+{lowStockItems.length - 6} lainnya</span>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Charts row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">
              Tren Penjualan
            </CardTitle>
            <div className="flex gap-1">
              <Button variant={chartPeriod === "7d" ? "default" : "outline"} size="sm" className="h-7 text-xs" onClick={() => setChartPeriod("7d")}>7 Hari</Button>
              <Button variant={chartPeriod === "30d" ? "default" : "outline"} size="sm" className="h-7 text-xs" onClick={() => setChartPeriod("30d")}>30 Hari</Button>
            </div>
          </CardHeader>
          <CardContent>
            {loadingChart ? (
              <Skeleton className="h-48" />
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={chartData ?? []} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={d => d.slice(5)} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: number) => formatMoney(v)} labelFormatter={l => `Tanggal: ${l}`} />
                  <Area type="monotone" dataKey="revenue" stroke="#3b82f6" fill="url(#colorRevenue)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Produk Terlaris</CardTitle>
            <Link href="/reports"><span className="text-xs text-primary cursor-pointer flex items-center gap-1">Lihat semua <ArrowRight className="w-3 h-3" /></span></Link>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {(topProducts ?? []).map((p, i) => (
                <div key={p.productId} className="flex items-center gap-3">
                  <span className="w-5 h-5 rounded-full bg-muted text-muted-foreground text-xs flex items-center justify-center font-bold">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{p.name}</p>
                    <p className="text-xs text-muted-foreground">{p.qty} terjual</p>
                  </div>
                  <p className="text-sm font-semibold text-right">{formatMoney(p.revenue)}</p>
                </div>
              ))}
              {(!topProducts || topProducts.length === 0) && (
                <p className="text-sm text-muted-foreground text-center py-4">Belum ada data</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent orders */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Transaksi Terbaru</CardTitle>
          <Link href="/orders"><span className="text-xs text-primary cursor-pointer flex items-center gap-1">Lihat semua <ArrowRight className="w-3 h-3" /></span></Link>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="pb-3 text-left font-medium">No. Order</th>
                  <th className="pb-3 text-left font-medium">Kasir</th>
                  <th className="pb-3 text-left font-medium">Pembayaran</th>
                  <th className="pb-3 text-left font-medium">Status</th>
                  <th className="pb-3 text-right font-medium">Total</th>
                  <th className="pb-3 text-right font-medium">Waktu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(recentOrders ?? []).map(order => (
                  <tr key={order.id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3 font-mono text-xs">{order.orderNumber}</td>
                    <td className="py-3">{order.cashierName ?? "—"}</td>
                    <td className="py-3">{order.paymentMethod ? (paymentLabels[order.paymentMethod] ?? order.paymentMethod) : "—"}</td>
                    <td className="py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${order.status ? (statusColors[order.status] ?? "bg-muted text-muted-foreground") : "bg-muted text-muted-foreground"}`}>
                        {order.status ? (statusLabels[order.status] ?? order.status) : "—"}
                      </span>
                    </td>
                    <td className="py-3 text-right font-semibold">{formatMoney(order.total)}</td>
                    <td className="py-3 text-right text-muted-foreground text-xs">{formatDateTime(String(order.createdAt))}</td>
                  </tr>
                ))}
                {(!recentOrders || recentOrders.length === 0) && (
                  <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Belum ada transaksi</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
