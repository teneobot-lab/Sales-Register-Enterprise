import { useState, useRef } from "react";
import { useListCategories, useListProducts, useCreateOrder, useListTables, useListCustomers } from "@workspace/api-client-react";
import type { Product, Category, Customer, Table } from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { formatMoney } from "@/lib/format";
import { Search, Plus, Minus, ShoppingCart, CreditCard, X, Package, MapPin, User, MessageSquare } from "lucide-react";
import { useDebounce } from "@/hooks/use-debounce";
import { useQueryClient } from "@tanstack/react-query";

interface CartItem {
  productId: number;
  name: string;
  price: number;
  qty: number;
  discount: number;
  notes: string;
}

const paymentMethods = [
  { value: "cash", label: "Tunai" },
  { value: "qris", label: "QRIS" },
  { value: "bank_transfer", label: "Transfer Bank" },
  { value: "ewallet", label: "E-Wallet" },
];

const CASH_PRESETS = [50000, 100000, 150000, 200000, 500000, 1000000, 2000000];

export default function POSPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const searchRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paidAmount, setPaidAmount] = useState("");
  const [orderType, setOrderType] = useState("dine_in");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [selectedTableId, setSelectedTableId] = useState<number | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerSearch, setCustomerSearch] = useState("");
  const [editingNotes, setEditingNotes] = useState<number | null>(null);
  const [orderDiscount, setOrderDiscount] = useState(0);

  const debouncedSearch = useDebounce(search, 300);
  const debouncedCustomerSearch = useDebounce(customerSearch, 300);

  const { data: categories } = useListCategories();
  const { data: productsData } = useListProducts({ search: debouncedSearch || undefined, isActive: true, limit: 100 });
  const { data: tablesData } = useListTables({});
  const { data: customersData } = useListCustomers({
    search: debouncedCustomerSearch || undefined,
    limit: 10,
  });

  const { mutate: createOrder, isPending } = useCreateOrder({
    mutation: {
      onSuccess: () => {
        toast({ title: "Transaksi berhasil!", description: "Pesanan telah diproses." });
        setCart([]);
        setCheckoutOpen(false);
        setPaidAmount("");
        setSelectedCustomer(null);
        setSelectedTableId(null);
        setOrderDiscount(0);
        queryClient.invalidateQueries({ queryKey: ["/api/dashboard"] });
        queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      },
      onError: (err: Error) => {
        toast({ title: "Gagal", description: err.message, variant: "destructive" });
      },
    },
  });

  const products = productsData?.data ?? [];
  const tables = (tablesData ?? []) as Table[];
  const customers = customersData?.data ?? [];

  const addToCart = (product: Product) => {
    setCart(prev => {
      const existing = prev.find(i => i.productId === product.id);
      if (existing) return prev.map(i => i.productId === product.id ? { ...i, qty: i.qty + 1 } : i);
      return [...prev, { productId: product.id, name: product.name, price: product.price, qty: 1, discount: 0, notes: "" }];
    });
  };

  const updateQty = (productId: number, delta: number) => {
    setCart(prev => {
      const updated = prev.map(i => i.productId === productId ? { ...i, qty: i.qty + delta } : i);
      return updated.filter(i => i.qty > 0);
    });
  };

  const updateNotes = (productId: number, notes: string) => {
    setCart(prev => prev.map(i => i.productId === productId ? { ...i, notes } : i));
  };

  const itemsSubtotal = cart.reduce((sum, i) => sum + (i.price * i.qty - i.discount), 0);
  const subtotalAfterDiscount = Math.max(0, itemsSubtotal - orderDiscount);
  const tax = subtotalAfterDiscount * 0.11;
  const total = subtotalAfterDiscount + tax;
  const paid = Number(paidAmount) || 0;
  const change = paid - total;

  const handleCheckout = () => {
    if (!cart.length) { toast({ title: "Keranjang kosong", variant: "destructive" }); return; }
    if (paymentMethod === "cash" && paid < total) {
      toast({ title: "Pembayaran kurang", description: `Kurang ${formatMoney(total - paid)}`, variant: "destructive" });
      return;
    }
    createOrder({
      data: {
        type: orderType as "dine_in" | "takeaway" | "delivery",
        tableId: selectedTableId ?? undefined,
        customerId: selectedCustomer?.id ?? undefined,
        branchId: user?.branchId ?? 1,
        items: cart.map(i => ({ productId: i.productId, unitPrice: i.price, qty: i.qty, discount: i.discount, notes: i.notes || undefined })),
        discount: orderDiscount,
        paymentMethod: paymentMethod as "cash" | "qris" | "bank_transfer" | "ewallet",
        paidAmount: paymentMethod === "cash" ? paid : total,
        notes: undefined,
      },
    });
  };

  const filtered = selectedCategory
    ? products.filter(p => p.categoryId === selectedCategory)
    : products;

  const availableTables = tables.filter(t => t.status === "available" || t.status === "occupied");

  return (
    <div className="h-[calc(100vh-3.5rem-3rem)] flex gap-0 -m-6 overflow-hidden">
      {/* Product panel */}
      <div className="flex-1 flex flex-col bg-background border-r border-border overflow-hidden">
        <div className="p-4 space-y-3 border-b border-border bg-muted/20">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input ref={searchRef} placeholder="Cari produk atau scan barcode..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
          </div>
          <div className="w-full overflow-x-auto">
            <div className="flex gap-2 pb-1">
              <Badge
                variant={selectedCategory === null ? "default" : "outline"}
                className="cursor-pointer whitespace-nowrap"
                onClick={() => setSelectedCategory(null)}
              >
                Semua
              </Badge>
              {(categories ?? []).map((cat: Category) => (
                <Badge
                  key={cat.id}
                  variant={selectedCategory === cat.id ? "default" : "outline"}
                  className="cursor-pointer whitespace-nowrap"
                  onClick={() => setSelectedCategory(cat.id)}
                >
                  {cat.name}
                </Badge>
              ))}
            </div>
          </div>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {filtered.map(product => {
              const inCart = cart.find(i => i.productId === product.id);
              return (
                <button
                  key={product.id}
                  onClick={() => addToCart(product)}
                  className="relative text-left rounded-xl border border-border bg-card hover:border-primary hover:shadow-sm transition-all p-3"
                >
                  <div className="aspect-square rounded-lg bg-muted mb-2 flex items-center justify-center overflow-hidden">
                    {product.imageUrl ? (
                      <img src={product.imageUrl} alt={product.name} className="w-full h-full object-cover" />
                    ) : (
                      <Package className="w-8 h-8 text-muted-foreground/30" />
                    )}
                  </div>
                  <p className="text-xs font-medium leading-tight line-clamp-2">{product.name}</p>
                  <p className="text-sm font-bold text-primary mt-1">{formatMoney(product.price)}</p>
                  {product.stock !== undefined && product.stock <= 5 && (
                    <p className="text-[10px] text-amber-600 mt-0.5">Stok: {product.stock}</p>
                  )}
                  {inCart && (
                    <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-bold">
                      {inCart.qty}
                    </div>
                  )}
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="col-span-full text-center py-12 text-muted-foreground">
                <Package className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>Tidak ada produk ditemukan</p>
              </div>
            )}
          </div>
        </ScrollArea>
      </div>

      {/* Cart panel */}
      <div className="w-80 xl:w-96 flex flex-col bg-background overflow-hidden">
        <div className="p-4 border-b border-border space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold flex items-center gap-2">
              <ShoppingCart className="w-4 h-4" />
              Keranjang
              {cart.length > 0 && <Badge className="ml-1">{cart.reduce((s, i) => s + i.qty, 0)}</Badge>}
            </h2>
            {cart.length > 0 && (
              <Button variant="ghost" size="sm" className="text-destructive h-7 text-xs" onClick={() => setCart([])}>
                Kosongkan
              </Button>
            )}
          </div>

          <Select value={orderType} onValueChange={setOrderType}>
            <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="dine_in">Makan di Tempat</SelectItem>
              <SelectItem value="takeaway">Bawa Pulang</SelectItem>
              <SelectItem value="delivery">Delivery</SelectItem>
            </SelectContent>
          </Select>

          {orderType === "dine_in" && availableTables.length > 0 && (
            <Select value={selectedTableId ? String(selectedTableId) : "none"} onValueChange={v => setSelectedTableId(v === "none" ? null : Number(v))}>
              <SelectTrigger className="h-8 text-xs">
                <MapPin className="w-3 h-3 mr-1" />
                <SelectValue placeholder="Pilih meja..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Tanpa meja</SelectItem>
                {availableTables.map(t => (
                  <SelectItem key={t.id} value={String(t.id)}>{t.name} — {t.capacity} orang</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <div className="relative">
            <User className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-muted-foreground" />
            <Input
              placeholder="Cari pelanggan..."
              value={selectedCustomer ? selectedCustomer.name : customerSearch}
              onChange={e => { setCustomerSearch(e.target.value); setSelectedCustomer(null); }}
              className="h-8 text-xs pl-7 pr-6"
            />
            {selectedCustomer && (
              <button onClick={() => { setSelectedCustomer(null); setCustomerSearch(""); }} className="absolute right-2 top-1/2 -translate-y-1/2">
                <X className="w-3 h-3 text-muted-foreground" />
              </button>
            )}
            {!selectedCustomer && customerSearch && customers.length > 0 && (
              <div className="absolute top-full mt-1 left-0 right-0 z-50 bg-popover border border-border rounded-lg shadow-lg max-h-32 overflow-y-auto">
                {customers.map(c => (
                  <button key={c.id} className="w-full text-left px-3 py-2 text-xs hover:bg-muted transition-colors" onClick={() => { setSelectedCustomer(c); setCustomerSearch(""); }}>
                    <span className="font-medium">{c.name}</span>
                    {c.phone && <span className="text-muted-foreground ml-2">{c.phone}</span>}
                    <span className="ml-2 text-primary">{c.points} poin</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-4 space-y-3">
            {cart.length === 0 && (
              <div className="text-center py-12 text-muted-foreground">
                <ShoppingCart className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p className="text-sm">Keranjang kosong</p>
                <p className="text-xs mt-1">Tap produk untuk menambahkan</p>
              </div>
            )}
            {cart.map(item => (
              <div key={item.productId} className="space-y-1">
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium leading-tight">{item.name}</p>
                    <p className="text-xs text-muted-foreground">{formatMoney(item.price)}</p>
                    {item.notes && (
                      <p className="text-[10px] text-muted-foreground italic mt-0.5">"{item.notes}"</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <Button variant="ghost" size="icon" className="h-5 w-5 text-muted-foreground" onClick={() => setEditingNotes(editingNotes === item.productId ? null : item.productId)}>
                      <MessageSquare className="w-3 h-3" />
                    </Button>
                    <Button variant="outline" size="icon" className="h-6 w-6" onClick={() => updateQty(item.productId, -1)}>
                      <Minus className="w-3 h-3" />
                    </Button>
                    <span className="w-6 text-center text-sm font-bold">{item.qty}</span>
                    <Button variant="outline" size="icon" className="h-6 w-6" onClick={() => updateQty(item.productId, 1)}>
                      <Plus className="w-3 h-3" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={() => setCart(p => p.filter(i => i.productId !== item.productId))}>
                      <X className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
                {editingNotes === item.productId && (
                  <Input
                    autoFocus
                    placeholder="Catatan item (misal: tidak pakai bawang)..."
                    value={item.notes}
                    onChange={e => updateNotes(item.productId, e.target.value)}
                    onBlur={() => setEditingNotes(null)}
                    className="h-7 text-xs"
                  />
                )}
              </div>
            ))}
          </div>
        </ScrollArea>

        {cart.length > 0 && (
          <div className="p-4 border-t border-border space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-muted-foreground"><span>Subtotal</span><span>{formatMoney(itemsSubtotal)}</span></div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Diskon Order</span>
                <div className="flex items-center gap-1">
                  <span className="text-xs">Rp</span>
                  <input
                    type="number"
                    value={orderDiscount || ""}
                    onChange={e => setOrderDiscount(Number(e.target.value) || 0)}
                    placeholder="0"
                    className="w-24 text-right text-sm bg-transparent border-b border-dashed border-muted-foreground/30 outline-none focus:border-primary"
                  />
                </div>
              </div>
              <div className="flex justify-between text-muted-foreground"><span>PPN 11%</span><span>{formatMoney(tax)}</span></div>
              <Separator />
              <div className="flex justify-between font-bold text-base"><span>Total</span><span>{formatMoney(total)}</span></div>
            </div>
            <Button className="w-full" size="lg" onClick={() => setCheckoutOpen(true)}>
              <CreditCard className="w-4 h-4 mr-2" />
              Bayar {formatMoney(total)}
            </Button>
          </div>
        )}
      </div>

      {/* Checkout Dialog */}
      <Dialog open={checkoutOpen} onOpenChange={setCheckoutOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Proses Pembayaran</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="rounded-xl bg-muted/50 p-4 space-y-2 text-sm">
              {selectedCustomer && (
                <div className="flex justify-between text-primary text-xs mb-2">
                  <span className="flex items-center gap-1"><User className="w-3 h-3" />{selectedCustomer.name}</span>
                  <span>{selectedCustomer.points} poin</span>
                </div>
              )}
              {cart.slice(0, 3).map(i => (
                <div key={i.productId} className="flex justify-between text-xs text-muted-foreground">
                  <span>{i.name} x{i.qty}</span><span>{formatMoney(i.price * i.qty)}</span>
                </div>
              ))}
              {cart.length > 3 && <p className="text-xs text-muted-foreground">+{cart.length - 3} item lainnya</p>}
              <Separator />
              <div className="flex justify-between text-muted-foreground"><span>Subtotal</span><span>{formatMoney(itemsSubtotal)}</span></div>
              {orderDiscount > 0 && <div className="flex justify-between text-emerald-600"><span>Diskon</span><span>-{formatMoney(orderDiscount)}</span></div>}
              <div className="flex justify-between text-muted-foreground"><span>PPN 11%</span><span>{formatMoney(tax)}</span></div>
              <Separator />
              <div className="flex justify-between font-bold text-lg"><span>Total</span><span className="text-primary">{formatMoney(total)}</span></div>
            </div>

            <div className="space-y-2">
              <Label>Metode Pembayaran</Label>
              <div className="grid grid-cols-2 gap-2">
                {paymentMethods.map(pm => (
                  <button
                    key={pm.value}
                    onClick={() => setPaymentMethod(pm.value)}
                    className={`p-3 rounded-xl border text-sm font-medium transition-colors ${paymentMethod === pm.value ? "border-primary bg-primary/10 text-primary" : "border-border hover:border-muted-foreground"}`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>
            </div>

            {paymentMethod === "cash" && (
              <div className="space-y-2">
                <Label>Uang Diterima</Label>
                <Input
                  type="number"
                  value={paidAmount}
                  onChange={e => setPaidAmount(e.target.value)}
                  placeholder={String(Math.ceil(total / 1000) * 1000)}
                  className="text-lg font-bold"
                  autoFocus
                />
                {paid >= total && (
                  <div className="flex justify-between text-sm font-semibold text-emerald-600">
                    <span>Kembalian</span><span>{formatMoney(change)}</span>
                  </div>
                )}
                <div className="grid grid-cols-4 gap-1.5">
                  {CASH_PRESETS.filter(amt => amt >= total * 0.8).slice(0, 8).map(amt => (
                    <Button key={amt} variant="outline" size="sm" className="text-xs h-8" onClick={() => setPaidAmount(String(amt))}>
                      {amt >= 1000000 ? `${amt / 1000000}jt` : `${amt / 1000}k`}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <Button
              className="w-full"
              size="lg"
              onClick={handleCheckout}
              disabled={isPending || (paymentMethod === "cash" && paid < total)}
            >
              {isPending ? "Memproses..." : "Konfirmasi Transaksi"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
