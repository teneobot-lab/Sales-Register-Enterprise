import { useState } from "react";
import { useListUsers, useCreateUser, deleteUser } from "@workspace/api-client-react";
import type { User } from "@workspace/api-client-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, Users } from "lucide-react";
import { formatDate } from "@/lib/format";

const roles = [
  { value: "owner", label: "Pemilik" },
  { value: "manager", label: "Manajer" },
  { value: "cashier", label: "Kasir" },
  { value: "warehouse", label: "Gudang" },
  { value: "production", label: "Produksi" },
];

const roleColors: Record<string, string> = {
  owner: "bg-purple-100 text-purple-700",
  manager: "bg-blue-100 text-blue-700",
  cashier: "bg-emerald-100 text-emerald-700",
  warehouse: "bg-amber-100 text-amber-700",
  production: "bg-red-100 text-red-700",
  super_admin: "bg-slate-100 text-slate-700",
};

export default function UsersPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "cashier" });
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: users, isLoading } = useListUsers({});
  const { mutate: create, isPending } = useCreateUser({
    mutation: {
      onSuccess: () => {
        toast({ title: "Pengguna ditambahkan" });
        queryClient.invalidateQueries({ queryKey: ["/api/users"] });
        setDialogOpen(false);
        setForm({ name: "", email: "", password: "", role: "cashier" });
      },
      onError: (e: Error) => toast({ title: "Gagal", description: e.message, variant: "destructive" }),
    },
  });

  const { mutate: remove } = useMutation({
    mutationFn: (id: number) => deleteUser(id),
    onSuccess: () => {
      toast({ title: "Pengguna dinonaktifkan" });
      queryClient.invalidateQueries({ queryKey: ["/api/users"] });
    },
    onError: (e: Error) => toast({ title: "Gagal", description: e.message, variant: "destructive" }),
  });

  const userList = (users ?? []) as User[];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Pengguna</h1>
          <p className="text-muted-foreground text-sm mt-1">{userList.filter(u => u.isActive).length} pengguna aktif</p>
        </div>
        <Button onClick={() => setDialogOpen(true)}>
          <Plus className="w-4 h-4 mr-2" />Tambah Pengguna
        </Button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => <Card key={i}><CardContent className="p-4"><Skeleton className="h-20" /></CardContent></Card>)}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {userList.map(user => {
            const initials = user.name.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2);
            const roleLabel = roles.find(r => r.value === user.role)?.label ?? user.role;
            return (
              <Card key={user.id} className={user.isActive ? "" : "opacity-50"}>
                <CardContent className="p-4">
                  <div className="flex items-center gap-3">
                    <Avatar className="w-12 h-12">
                      <AvatarFallback className="bg-primary/10 text-primary font-bold text-sm">{initials}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold truncate">{user.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${roleColors[user.role] ?? "bg-muted"}`}>
                          {roleLabel}
                        </span>
                        {!user.isActive && <Badge variant="outline" className="text-[10px]">Nonaktif</Badge>}
                      </div>
                    </div>
                    {user.isActive && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        onClick={() => {
                          if (confirm(`Nonaktifkan ${user.name}?`)) remove(user.id);
                        }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                  <div className="mt-3 pt-3 border-t border-border text-xs text-muted-foreground">
                    Bergabung: {formatDate(String(user.createdAt))}
                  </div>
                </CardContent>
              </Card>
            );
          })}
          {userList.length === 0 && (
            <div className="col-span-full text-center py-16 text-muted-foreground">
              <Users className="w-16 h-16 mx-auto mb-4 opacity-20" />
              <p className="font-medium">Tidak ada pengguna</p>
            </div>
          )}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Tambah Pengguna Baru</DialogTitle></DialogHeader>
          <form onSubmit={e => { e.preventDefault(); create({ data: form }); }} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nama Lengkap *</Label>
              <Input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} required />
            </div>
            <div className="space-y-1.5">
              <Label>Email *</Label>
              <Input type="email" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} required />
            </div>
            <div className="space-y-1.5">
              <Label>Password *</Label>
              <Input type="password" value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} required />
            </div>
            <div className="space-y-1.5">
              <Label>Peran *</Label>
              <Select value={form.role} onValueChange={v => setForm(p => ({ ...p, role: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {roles.map(r => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-3">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} className="flex-1">Batal</Button>
              <Button type="submit" disabled={isPending} className="flex-1">{isPending ? "Menyimpan..." : "Tambah"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
