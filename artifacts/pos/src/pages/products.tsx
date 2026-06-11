import { useState } from "react";
import { useListProducts, useListCategories, useCreateProduct, updateProduct } from "@workspace/api-client-react";
import type { Product, Category } from "@workspace/api-client-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { formatMoney } from "@/lib/format";
import { Plus, Search, Edit, ToggleLeft, ToggleRight, Package, LayoutGrid, List, AlertTriangle } from "lucide-react";

function ProductForm({ product, categories, onClose }: {
  product: Product | null; categories: Category[]; onClose: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<{
    name: string; price: string; categoryId: string; sku: string;
    description: string; stock: string; minStock: string; type: "menu" | "product" | "package";
  }>({
    name: product?.name ?? "",
    price: String(product?.price ?? ""),
    categoryId: String(product?.categoryId ?? ""),
    sku: product?.sku ?? "",
    description: product?.description ?? "",
    stock: String(product?.stock ?? "0"),
    minStock: String(product?.minStock ?? "5"),
    type: (product?.type as "menu" | "product" | "package") ?? "menu",
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["/api/products"] });

  const { mutate: create, isPending: creating } = useCreateProduct({
    mutation: {
      onSuccess: () => { toast({ title: "Produk ditambahkan" }); invalidate(); onClose(); },
      onError: (e: Error) => toast({ title: "Gagal", description: e.message, variant: "destructive" }),
    },
  });

  const { mutate: update, isPending: updating } = useMutation({
    mutationFn: (data: Parameters<typeof updateProduct>[1]) => updateProduct(product!.id, data),
    onSuccess: () => { toast({ title: "Produk diperbarui" }); invalidate(); onClose(); },
    onError: (e: Error) => toast({ title: "Gagal", description: e.message, variant: "destructive" }),
  });

  const isPending = creating || updating;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      name: form.name,
      price: Number(form.price),
      categoryId: Number(form.categoryId) || 1,
      sku: form.sku,
      description: form.description,
      stock: Number(form.stock),
      minStock: Number(form.minStock),
      type: form.type as "menu" | "product" | "package",
    };
    if (product) update(data);
    else create({ data });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2 space-y-1.5">
          <Label>Nama Produk *</Label>
          <Input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} required autoFocus />
        </div>
        <div className="space-y-1.5">
          <Label>Harga (Rp) *</Label>
          <Input type="number" value={form.price} onChange={e => setForm(p => ({ ...p, price: e.target.value }))} required />
        </div>
        <div className="space-y-1.5">
          <Label>Kategori</Label>
          <Select value={form.categoryId} onValueChange={v => setForm(p => ({ ...p, categoryId: v }))}>
            <SelectTrigger><SelectValue placeholder="Pilih kategori" /></SelectTrigger>
            <SelectContent>
              {categories.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Tipe</Label>
          <Select value={form.type} onValueChange={v => setForm(p => ({ ...p, type: v as "menu" | "product" | "package" }))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="menu">Menu</SelectItem>
              <SelectItem value="product">Produk</SelectItem>
              <SelectItem value="package">Paket</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>SKU</Label>
          <Input value={form.sku} onChange={e => setForm(p => ({ ...p, sku: e.target.value }))} />
        </div>
        <div className="space-y-1.5">
          <Label>Stok Awal</Label>
          <Input type="number" value={form.stock} onChange={e => setForm(p => ({ ...p, stock: e.target.value }))} />
        </div>
        <div className="space-y-1.5">
          <Label>Stok Minimum (alert)</Label>
          <Input type="number" value={form.minStock} onChange={e => setForm(p => ({ ...p, minStock: e.target.value }))} />
        </div>
        <div className="col-span-2 space-y-1.5">
          <Label>Deskripsi</Label>
          <Input value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
        </div>
      </div>
      <div className="flex gap-3 pt-2">
        <Button type="button" variant="outline" onClick={onClose} className="flex-1">Batal</Button>
        <Button type="submit" disabled={isPending} className="flex-1">
          {isPending ? "Menyimpan..." : product ? "Simpan Perubahan" : "Tambah Produk"}
        </Button>
      </div>
    </form>
  );
}

export default function ProductsPage() {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useListProducts({
    search: search || undefined,
    categoryId: categoryFilter !== "all" ? Number(categoryFilter) : undefined,
    page,
    limit: viewMode === "grid" ? 20 : 50,
  });
  const { data: categories } = useListCategories();

  const { mutate: toggleActive } = useMutation({
    mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) => updateProduct(id, { isActive }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/products"] }),
    onError: (e: Error) => toast({ title: "Gagal", description: e.message, variant: "destructive" }),
  });

  const allProducts = data?.data ?? [];
  const products = stockFilter === "low_stock"
    ? allProducts.filter(p => (p.stock ?? 0) <= (p.minStock ?? 5) && p.isActive)
    : stockFilter === "out"
    ? allProducts.filter(p => (p.stock ?? 0) === 0)
    : allProducts;
  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / (viewMode === "grid" ? 20 : 50));

  const lowStockCount = allProducts.filter(p => (p.stock ?? 0) <= (p.minStock ?? 5) && p.isActive).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Produk</h1>
          <p className="text-muted-foreground text-sm mt-1">{total} produk terdaftar</p>
        </div>
        <Button onClick={() => { setEditProduct(null); setDialogOpen(true); }}>
          <Plus className="w-4 h-4 mr-2" />Tambah Produk
        </Button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Cari produk atau SKU..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} className="pl-9" />
        </div>
        <Select value={categoryFilter} onValueChange={v => { setCategoryFilter(v); setPage(1); }}>
          <SelectTrigger className="w-44"><SelectValue placeholder="Semua Kategori" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Kategori</SelectItem>
            {(categories ?? []).map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={stockFilter} onValueChange={setStockFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Stok</SelectItem>
            <SelectItem value="low_stock">Stok Rendah {lowStockCount > 0 && `(${lowStockCount})`}</SelectItem>
            <SelectItem value="out">Habis</SelectItem>
          </SelectContent>
        </Select>
        <div className="flex border border-border rounded-lg overflow-hidden">
          <Button variant={viewMode === "grid" ? "secondary" : "ghost"} size="icon" className="rounded-none h-9 w-9" onClick={() => setViewMode("grid")}>
            <LayoutGrid className="w-4 h-4" />
          </Button>
          <Button variant={viewMode === "list" ? "secondary" : "ghost"} size="icon" className="rounded-none h-9 w-9" onClick={() => setViewMode("list")}>
            <List className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {isLoading ? (
        viewMode === "grid" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => <Card key={i}><CardContent className="p-4"><Skeleton className="h-40" /></CardContent></Card>)}
          </div>
        ) : (
          <Card><CardContent className="p-4 space-y-3">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</CardContent></Card>
        )
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {products.map(product => (
            <Card key={product.id} className={`${product.isActive ? "" : "opacity-60"} hover:shadow-md transition-shadow`}>
              <CardContent className="p-4">
                <div className="aspect-square rounded-lg bg-muted mb-3 flex items-center justify-center overflow-hidden">
                  {product.imageUrl ? (
                    <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover rounded-lg" />
                  ) : (
                    <Package className="w-10 h-10 text-muted-foreground/30" />
                  )}
                </div>
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-sm leading-tight">{product.name}</p>
                    <Badge variant="outline" className="text-[10px] flex-shrink-0">{product.type}</Badge>
                  </div>
                  <p className="text-lg font-bold text-primary">{formatMoney(product.price)}</p>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Stok: {product.stock ?? 0}</span>
                    {(product.stock ?? 0) === 0 && (
                      <Badge variant="destructive" className="text-[10px]">Habis</Badge>
                    )}
                    {(product.stock ?? 0) > 0 && (product.stock ?? 0) <= (product.minStock ?? 5) && product.isActive && (
                      <span className="flex items-center gap-0.5 text-amber-600"><AlertTriangle className="w-3 h-3" />Rendah</span>
                    )}
                  </div>
                  {product.sku && <p className="text-[10px] text-muted-foreground">SKU: {product.sku}</p>}
                </div>
                <div className="flex gap-2 mt-3">
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => { setEditProduct(product); setDialogOpen(true); }}>
                    <Edit className="w-3 h-3 mr-1" />Edit
                  </Button>
                  <Button variant="ghost" size="sm" className="flex-shrink-0" onClick={() => toggleActive({ id: product.id, isActive: !product.isActive })}>
                    {product.isActive ? <ToggleRight className="w-4 h-4 text-emerald-500" /> : <ToggleLeft className="w-4 h-4 text-muted-foreground" />}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
          {products.length === 0 && (
            <div className="col-span-full text-center py-16 text-muted-foreground">
              <Package className="w-16 h-16 mx-auto mb-4 opacity-20" />
              <p className="font-medium">Tidak ada produk ditemukan</p>
            </div>
          )}
        </div>
      ) : (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/30 text-muted-foreground">
                  <th className="px-4 py-3 text-left font-medium">Produk</th>
                  <th className="px-4 py-3 text-left font-medium">SKU</th>
                  <th className="px-4 py-3 text-left font-medium">Kategori</th>
                  <th className="px-4 py-3 text-right font-medium">Harga</th>
                  <th className="px-4 py-3 text-right font-medium">Stok</th>
                  <th className="px-4 py-3 text-center font-medium">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {products.map(product => (
                  <tr key={product.id} className={`hover:bg-muted/20 transition-colors ${product.isActive ? "" : "opacity-60"}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded bg-muted flex items-center justify-center flex-shrink-0">
                          {product.imageUrl ? <img src={product.imageUrl} alt="" className="w-full h-full object-cover rounded" /> : <Package className="w-4 h-4 text-muted-foreground/30" />}
                        </div>
                        <div>
                          <p className="font-medium">{product.name}</p>
                          <p className="text-[10px] text-muted-foreground">{product.type}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs font-mono">{product.sku || "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">—</td>
                    <td className="px-4 py-3 text-right font-semibold">{formatMoney(product.price)}</td>
                    <td className="px-4 py-3 text-right">
                      <span className={`font-medium ${(product.stock ?? 0) === 0 ? "text-destructive" : (product.stock ?? 0) <= (product.minStock ?? 5) ? "text-amber-600" : ""}`}>
                        {product.stock ?? 0}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Badge variant={product.isActive ? "default" : "secondary"} className="text-xs">
                        {product.isActive ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { setEditProduct(product); setDialogOpen(true); }}>
                          <Edit className="w-3.5 h-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => toggleActive({ id: product.id, isActive: !product.isActive })}>
                          {product.isActive ? <ToggleRight className="w-3.5 h-3.5 text-emerald-500" /> : <ToggleLeft className="w-3.5 h-3.5 text-muted-foreground" />}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {products.length === 0 && (
                  <tr><td colSpan={7} className="py-12 text-center text-muted-foreground">Tidak ada produk ditemukan</td></tr>
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Sebelumnya</Button>
          <span className="text-sm text-muted-foreground">Halaman {page} dari {totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Selanjutnya</Button>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editProduct ? "Edit Produk" : "Tambah Produk Baru"}</DialogTitle>
          </DialogHeader>
          <ProductForm product={editProduct} categories={categories ?? []} onClose={() => setDialogOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
