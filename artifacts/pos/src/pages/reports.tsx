import { useState } from "react";
import { useGetSalesReport, useGetProductsReport, useGetCashiersReport } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatMoney } from "@/lib/format";
import { BarChart3, Download } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";

function today() { return new Date().toISOString().split("T")[0]; }
function daysAgo(n: number) { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().split("T")[0]; }

async function exportToExcel(data: object[], filename: string) {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Data");
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export default function ReportsPage() {
  const [from, setFrom] = useState(daysAgo(30));
  const [to, setTo] = useState(today());
  const [groupBy, setGroupBy] = useState("day");

  const { data: salesReport, isLoading: loadingSales } = useGetSalesReport({ from, to, groupBy: groupBy as "day" | "week" | "month" });
  const { data: productsReport, isLoading: loadingProducts } = useGetProductsReport({ from, to, limit: 20 });
  const { data: cashiersReport, isLoading: loadingCashiers } = useGetCashiersReport({ from, to });

  const salesRows = salesReport?.rows ?? [];
  const totals = salesReport?.totals;

  const handleExportSales = () => {
    if (!salesRows.length) return;
    exportToExcel(salesRows.map(r => ({
      Tanggal: r.date,
      Transaksi: r.orders,
      Pendapatan: r.revenue,
      "Rata-rata": r.avgOrderValue,
      Pajak: r.tax,
      Diskon: r.discount,
    })), `laporan-penjualan-${from}-${to}`);
  };

  const handleExportProducts = () => {
    if (!productsReport?.length) return;
    exportToExcel((productsReport ?? []).map((p, i) => ({
      No: i + 1,
      Produk: p.name,
      "Total Terjual": p.qtySold,
      Pendapatan: p.revenue,
      "Laba Kotor": p.grossProfit,
    })), `laporan-produk-${from}-${to}`);
  };

  const handleExportCashiers = () => {
    if (!cashiersReport?.length) return;
    exportToExcel((cashiersReport ?? []).map(c => ({
      Kasir: c.name,
      Transaksi: c.totalOrders,
      "Total Pendapatan": c.totalRevenue,
      "Rata-rata": c.avgOrderValue,
    })), `laporan-kasir-${from}-${to}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Laporan</h1>
          <p className="text-muted-foreground text-sm mt-1">Analisis performa penjualan</p>
        </div>
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-muted-foreground" />
        </div>
      </div>

      {/* Filter */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-4 items-end">
            <div className="space-y-1.5">
              <Label>Dari Tanggal</Label>
              <Input type="date" value={from} onChange={e => setFrom(e.target.value)} className="w-40" />
            </div>
            <div className="space-y-1.5">
              <Label>Sampai Tanggal</Label>
              <Input type="date" value={to} onChange={e => setTo(e.target.value)} className="w-40" />
            </div>
            <div className="space-y-1.5">
              <Label>Kelompokkan Per</Label>
              <Select value={groupBy} onValueChange={setGroupBy}>
                <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="day">Hari</SelectItem>
                  <SelectItem value="week">Minggu</SelectItem>
                  <SelectItem value="month">Bulan</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => { setFrom(daysAgo(7)); setTo(today()); }}>7 Hari</Button>
              <Button variant="outline" onClick={() => { setFrom(daysAgo(30)); setTo(today()); }}>30 Hari</Button>
              <Button variant="outline" onClick={() => { setFrom(daysAgo(90)); setTo(today()); }}>3 Bulan</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary totals */}
      {totals && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Pendapatan</p>
            <p className="text-xl font-bold mt-1">{formatMoney(totals.revenue)}</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Transaksi</p>
            <p className="text-xl font-bold mt-1">{totals.orders}</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Rata-rata Transaksi</p>
            <p className="text-xl font-bold mt-1">{formatMoney(totals.avgOrderValue)}</p>
          </CardContent></Card>
          <Card><CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Est. Laba Kotor (35%)</p>
            <p className="text-xl font-bold mt-1 text-emerald-600">{formatMoney(totals.grossProfit)}</p>
          </CardContent></Card>
        </div>
      )}

      <Tabs defaultValue="sales">
        <TabsList>
          <TabsTrigger value="sales">Penjualan</TabsTrigger>
          <TabsTrigger value="products">Produk</TabsTrigger>
          <TabsTrigger value="cashiers">Kasir</TabsTrigger>
        </TabsList>

        <TabsContent value="sales" className="space-y-4 mt-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Grafik Penjualan</CardTitle>
              <Button variant="outline" size="sm" onClick={handleExportSales} disabled={!salesRows.length}>
                <Download className="w-4 h-4 mr-2" />Export Excel
              </Button>
            </CardHeader>
            <CardContent>
              {loadingSales ? <Skeleton className="h-56" /> : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={salesRows} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={d => d.slice(5)} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `${(v/1000).toFixed(0)}k`} />
                    <Tooltip formatter={(v: number) => formatMoney(v)} />
                    <Bar dataKey="revenue" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/30 text-muted-foreground">
                      <th className="px-4 py-3 text-left font-medium">Tanggal</th>
                      <th className="px-4 py-3 text-right font-medium">Transaksi</th>
                      <th className="px-4 py-3 text-right font-medium">Pendapatan</th>
                      <th className="px-4 py-3 text-right font-medium">Rata-rata</th>
                      <th className="px-4 py-3 text-right font-medium">Diskon</th>
                      <th className="px-4 py-3 text-right font-medium">Pajak</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {loadingSales ? (
                      Array.from({ length: 5 }).map((_, i) => <tr key={i}><td colSpan={6} className="p-4"><Skeleton className="h-6" /></td></tr>)
                    ) : salesRows.map(row => (
                      <tr key={row.date} className="hover:bg-muted/20">
                        <td className="px-4 py-3">{row.date}</td>
                        <td className="px-4 py-3 text-right">{row.orders}</td>
                        <td className="px-4 py-3 text-right font-semibold">{formatMoney(row.revenue)}</td>
                        <td className="px-4 py-3 text-right text-muted-foreground">{formatMoney(row.avgOrderValue)}</td>
                        <td className="px-4 py-3 text-right text-red-500">{(row.discount ?? 0) > 0 ? formatMoney(row.discount ?? 0) : "-"}</td>
                        <td className="px-4 py-3 text-right text-muted-foreground">{formatMoney(row.tax ?? 0)}</td>
                      </tr>
                    ))}
                    {!loadingSales && salesRows.length === 0 && (
                      <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Tidak ada data</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="products" className="mt-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Produk Terlaris</CardTitle>
              <Button variant="outline" size="sm" onClick={handleExportProducts} disabled={!(productsReport ?? []).length}>
                <Download className="w-4 h-4 mr-2" />Export Excel
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/30 text-muted-foreground">
                      <th className="px-4 py-3 text-left font-medium">#</th>
                      <th className="px-4 py-3 text-left font-medium">Produk</th>
                      <th className="px-4 py-3 text-right font-medium">Terjual</th>
                      <th className="px-4 py-3 text-right font-medium">Pendapatan</th>
                      <th className="px-4 py-3 text-right font-medium">Laba Kotor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {loadingProducts ? (
                      Array.from({ length: 5 }).map((_, i) => <tr key={i}><td colSpan={5} className="p-4"><Skeleton className="h-6" /></td></tr>)
                    ) : (productsReport ?? []).map((p, i) => (
                      <tr key={p.productId} className="hover:bg-muted/20">
                        <td className="px-4 py-3 text-muted-foreground">{i + 1}</td>
                        <td className="px-4 py-3 font-medium">{p.name}</td>
                        <td className="px-4 py-3 text-right">{p.qtySold}</td>
                        <td className="px-4 py-3 text-right font-semibold">{formatMoney(p.revenue)}</td>
                        <td className="px-4 py-3 text-right text-emerald-600">{formatMoney(p.grossProfit)}</td>
                      </tr>
                    ))}
                    {!loadingProducts && (productsReport ?? []).length === 0 && (
                      <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">Tidak ada data</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="cashiers" className="mt-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Performa Kasir</CardTitle>
              <Button variant="outline" size="sm" onClick={handleExportCashiers} disabled={!(cashiersReport ?? []).length}>
                <Download className="w-4 h-4 mr-2" />Export Excel
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/30 text-muted-foreground">
                      <th className="px-4 py-3 text-left font-medium">Kasir</th>
                      <th className="px-4 py-3 text-right font-medium">Transaksi</th>
                      <th className="px-4 py-3 text-right font-medium">Total Pendapatan</th>
                      <th className="px-4 py-3 text-right font-medium">Rata-rata</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {loadingCashiers ? (
                      Array.from({ length: 3 }).map((_, i) => <tr key={i}><td colSpan={4} className="p-4"><Skeleton className="h-6" /></td></tr>)
                    ) : (cashiersReport ?? []).map(c => (
                      <tr key={c.userId} className="hover:bg-muted/20">
                        <td className="px-4 py-3 font-medium">{c.name}</td>
                        <td className="px-4 py-3 text-right">{c.totalOrders}</td>
                        <td className="px-4 py-3 text-right font-semibold">{formatMoney(c.totalRevenue)}</td>
                        <td className="px-4 py-3 text-right text-muted-foreground">{formatMoney(c.avgOrderValue)}</td>
                      </tr>
                    ))}
                    {!loadingCashiers && (cashiersReport ?? []).length === 0 && (
                      <tr><td colSpan={4} className="py-8 text-center text-muted-foreground">Tidak ada data</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
