import { useState } from "react";
import { useListInventory, useGetInventoryAlerts, useAdjustInventory } from "@workspace/api-client-react";
import type { InventoryItem } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, Warehouse, TrendingUp } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

function AdjustDialog({ item, onClose }: { item: InventoryItem; onClose: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [type, setType] = useState<"in" | "out" | "adjustment">("in");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");

  const { mutate, isPending } = useAdjustInventory({
    mutation: {
      onSuccess: () => {
        toast({ title: "Stok diperbarui" });
        queryClient.invalidateQueries({ queryKey: ["/api/inventory"] });
        onClose();
      },
      onError: (e: Error) => toast({ title: "Gagal", description: e.message, variant: "destructive" }),
    },
  });

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader><DialogTitle>Penyesuaian Stok — {item.productName}</DialogTitle></DialogHeader>
      <div className="space-y-4">
        <div className="p-3 rounded-lg bg-muted/50 text-sm">
          <p className="text-muted-foreground">Stok Saat Ini</p>
          <p className="text-2xl font-bold">{item.stock} <span className="text-sm font-normal text-muted-foreground">{item.unit}</span></p>
        </div>
        <div className="space-y-1.5">
          <Label>Tipe Penyesuaian</Label>
          <Select value={type} onValueChange={(v) => setType(v as "in" | "out" | "adjustment")}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="in">Stok Masuk (+)</SelectItem>
              <SelectItem value="out">Stok Keluar (-)</SelectItem>
              <SelectItem value="adjustment">Penyesuaian (set angka)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>{type === "adjustment" ? "Stok Akhir" : "Jumlah"}</Label>
          <Input type="number" value={qty} onChange={e => setQty(e.target.value)} placeholder="0" />
        </div>
        <div className="space-y-1.5">
          <Label>Alasan *</Label>
          <Input value={reason} onChange={e => setReason(e.target.value)} placeholder="Cth: Pembelian stok baru" />
        </div>
        <div className="space-y-1.5">
          <Label>Catatan</Label>
          <Input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Opsional" />
        </div>
        <div className="flex gap-3">
          <Button variant="outline" onClick={onClose} className="flex-1">Batal</Button>
          <Button
            disabled={isPending || !qty || !reason}
            onClick={() => mutate({ id: item.id, data: { type, qty: Number(qty), reason, notes: notes || undefined } })}
            className="flex-1"
          >
            {isPending ? "Menyimpan..." : "Simpan"}
          </Button>
        </div>
      </div>
    </DialogContent>
  );
}

export default function InventoryPage() {
  const [page, setPage] = useState(1);
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);

  const { data, isLoading } = useListInventory({ page, limit: 20, lowStock: lowStockOnly || undefined });
  const { data: alerts } = useGetInventoryAlerts({});

  const items = data?.data ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / 20);
  const alertCount = (alerts ?? []).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Inventori</h1>
        <p className="text-muted-foreground text-sm mt-1">Manajemen stok barang</p>
      </div>

      {alertCount > 0 && (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600" />
              <div>
                <p className="font-semibold text-amber-800">{alertCount} produk dengan stok rendah atau habis</p>
                <p className="text-xs text-amber-700 mt-0.5">
                  {(alerts ?? []).filter((a: any) => a.alertType === "out_of_stock").length} habis stok,{" "}
                  {(alerts ?? []).filter((a: any) => a.alertType === "low_stock").length} stok rendah
                </p>
              </div>
              <Button size="sm" variant="outline" className="ml-auto border-amber-300 text-amber-700" onClick={() => setLowStockOnly(true)}>
                Lihat
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex items-center gap-3">
        <Button variant={lowStockOnly ? "default" : "outline"} size="sm" onClick={() => setLowStockOnly(!lowStockOnly)}>
          {lowStockOnly ? "Tampilkan Semua" : "Stok Rendah Saja"}
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-3">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/30 text-muted-foreground">
                    <th className="px-4 py-3 text-left font-medium">Produk</th>
                    <th className="px-4 py-3 text-left font-medium">SKU</th>
                    <th className="px-4 py-3 text-center font-medium">Stok</th>
                    <th className="px-4 py-3 text-center font-medium">Min. Stok</th>
                    <th className="px-4 py-3 text-left font-medium">Status</th>
                    <th className="px-4 py-3 text-left font-medium">Cabang</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map(item => (
                    <tr key={item.id} className="hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3 font-medium">{item.productName}</td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{item.sku ?? "-"}</td>
                      <td className="px-4 py-3 text-center font-bold">
                        {item.stock} <span className="text-xs font-normal text-muted-foreground">{item.unit}</span>
                      </td>
                      <td className="px-4 py-3 text-center text-muted-foreground">{item.minStock}</td>
                      <td className="px-4 py-3">
                        {item.stock === 0 ? (
                          <Badge variant="destructive" className="text-xs">Habis</Badge>
                        ) : item.isLowStock ? (
                          <Badge className="text-xs bg-amber-100 text-amber-700 border-amber-200 hover:bg-amber-100">Rendah</Badge>
                        ) : (
                          <Badge variant="outline" className="text-xs text-emerald-600 border-emerald-200">Normal</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{item.branchName}</td>
                      <td className="px-4 py-3">
                        <Button variant="outline" size="sm" onClick={() => setSelectedItem(item)}>
                          <TrendingUp className="w-3 h-3 mr-1" />Sesuaikan
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr><td colSpan={7} className="py-12 text-center text-muted-foreground">
                      <Warehouse className="w-10 h-10 mx-auto mb-3 opacity-20" />
                      Tidak ada data inventori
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

      <Dialog open={!!selectedItem} onOpenChange={open => !open && setSelectedItem(null)}>
        {selectedItem && <AdjustDialog item={selectedItem} onClose={() => setSelectedItem(null)} />}
      </Dialog>
    </div>
  );
}
