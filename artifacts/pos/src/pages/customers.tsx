import { useState } from "react";
import { useListCustomers, useCreateCustomer, updateCustomer } from "@workspace/api-client-react";
import type { Customer } from "@workspace/api-client-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useToast } from "@/hooks/use-toast";
import { formatMoney, formatDateTime } from "@/lib/format";
import { Plus, Search, Users, Crown, Star, Award, Edit } from "lucide-react";

const tierConfig: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  bronze: { label: "Bronze", color: "text-amber-700 bg-amber-50 border-amber-200", icon: Award },
  silver: { label: "Silver", color: "text-slate-600 bg-slate-50 border-slate-200", icon: Star },
  gold: { label: "Gold", color: "text-yellow-700 bg-yellow-50 border-yellow-200", icon: Crown },
  platinum: { label: "Platinum", color: "text-purple-700 bg-purple-50 border-purple-200", icon: Crown },
};

function CustomerForm({ customer, onClose }: { customer?: Customer; onClose: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: customer?.name ?? "",
    email: customer?.email ?? "",
    phone: customer?.phone ?? "",
    address: customer?.address ?? "",
  });

  const { mutate: create, isPending: creating } = useCreateCustomer({
    mutation: {
      onSuccess: () => {
        toast({ title: "Pelanggan ditambahkan" });
        queryClient.invalidateQueries({ queryKey: ["/api/customers"] });
        onClose();
      },
      onError: (e: Error) => toast({ title: "Gagal", description: e.message, variant: "destructive" }),
    },
  });

  const { mutate: update, isPending: updating } = useMutation({
    mutationFn: (data: Record<string, unknown>) => updateCustomer(customer!.id, data as never),
    onSuccess: () => {
      toast({ title: "Pelanggan diperbarui" });
      queryClient.invalidateQueries({ queryKey: ["/api/customers"] });
      onClose();
    },
    onError: (e: Error) => toast({ title: "Gagal", description: e.message, variant: "destructive" }),
  });

  const isPending = creating || updating;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (customer) update(form);
    else create({ data: form });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <Label>Nama *</Label>
        <Input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} required autoFocus />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Telepon</Label>
          <Input value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} />
        </div>
        <div className="space-y-1.5">
          <Label>Email</Label>
          <Input type="email" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Alamat</Label>
        <Input value={form.address} onChange={e => setForm(p => ({ ...p, address: e.target.value }))} />
      </div>
      <div className="flex gap-3">
        <Button type="button" variant="outline" onClick={onClose} className="flex-1">Batal</Button>
        <Button type="submit" disabled={isPending} className="flex-1">{isPending ? "Menyimpan..." : customer ? "Simpan Perubahan" : "Tambah"}</Button>
      </div>
    </form>
  );
}

export default function CustomersPage() {
  const [search, setSearch] = useState("");
  const [tierFilter, setTierFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editCustomer, setEditCustomer] = useState<Customer | undefined>(undefined);

  const { data, isLoading } = useListCustomers({
    search: search || undefined,
    tier: tierFilter !== "all" ? (tierFilter as Customer["tier"]) : undefined,
    page,
    limit: 20,
  });

  const customers = data?.data ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / 20);

  const openAddDialog = () => { setEditCustomer(undefined); setDialogOpen(true); };
  const openEditDialog = (customer: Customer) => { setEditCustomer(customer); setDialogOpen(true); };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Pelanggan</h1>
          <p className="text-muted-foreground text-sm mt-1">{total} pelanggan terdaftar</p>
        </div>
        <Button onClick={openAddDialog}>
          <Plus className="w-4 h-4 mr-2" />Tambah Pelanggan
        </Button>
      </div>

      <div className="flex gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Cari nama, email, telepon..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} className="pl-9" />
        </div>
        <Select value={tierFilter} onValueChange={v => { setTierFilter(v); setPage(1); }}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua Tier</SelectItem>
            <SelectItem value="bronze">Bronze</SelectItem>
            <SelectItem value="silver">Silver</SelectItem>
            <SelectItem value="gold">Gold</SelectItem>
            <SelectItem value="platinum">Platinum</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <Card key={i}><CardContent className="p-4"><Skeleton className="h-24" /></CardContent></Card>)}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {customers.map(customer => {
            const tier = tierConfig[customer.tier ?? "bronze"] ?? tierConfig.bronze;
            const TierIcon = tier.icon;
            const initials = customer.name.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2);
            return (
              <Card key={customer.id} className="hover:shadow-md transition-shadow">
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <Avatar className="w-12 h-12 flex-shrink-0">
                      <AvatarFallback className="bg-primary/10 text-primary font-bold">{initials}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <p className="font-semibold truncate">{customer.name}</p>
                          <span className={`flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold border flex-shrink-0 ${tier.color}`}>
                            <TierIcon className="w-2.5 h-2.5" />{tier.label}
                          </span>
                        </div>
                        <Button variant="ghost" size="icon" className="h-6 w-6 flex-shrink-0" onClick={() => openEditDialog(customer)}>
                          <Edit className="w-3 h-3" />
                        </Button>
                      </div>
                      {customer.phone && <p className="text-xs text-muted-foreground mt-0.5">{customer.phone}</p>}
                      {customer.email && <p className="text-xs text-muted-foreground">{customer.email}</p>}
                    </div>
                  </div>
                  <div className="mt-3 pt-3 border-t border-border grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="text-xs text-muted-foreground">Total Belanja</p>
                      <p className="text-xs font-bold">{formatMoney(customer.totalSpent ?? 0)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Transaksi</p>
                      <p className="text-sm font-bold">{customer.totalOrders}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Poin</p>
                      <p className="text-sm font-bold text-primary">{customer.points}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
          {customers.length === 0 && (
            <div className="col-span-full text-center py-16 text-muted-foreground">
              <Users className="w-16 h-16 mx-auto mb-4 opacity-20" />
              <p className="font-medium">Tidak ada pelanggan</p>
              {search && <p className="text-sm mt-1">Tidak ada hasil untuk "{search}"</p>}
            </div>
          )}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Sebelumnya</Button>
          <span className="text-sm text-muted-foreground">Halaman {page} dari {totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Selanjutnya</Button>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{editCustomer ? "Edit Pelanggan" : "Tambah Pelanggan Baru"}</DialogTitle></DialogHeader>
          <CustomerForm customer={editCustomer} onClose={() => setDialogOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
