import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  LayoutDashboard, ShoppingCart, Package, ClipboardList,
  Users, BarChart3, Warehouse, Settings, Menu, X, LogOut, ChevronRight, Bell, AlertTriangle,
} from "lucide-react";
import { useGetInventoryAlerts } from "@workspace/api-client-react";

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
  roles?: string[];
}

const navItems: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/pos", label: "Kasir", icon: ShoppingCart },
  { href: "/orders", label: "Pesanan", icon: ClipboardList },
  { href: "/products", label: "Produk", icon: Package },
  { href: "/customers", label: "Pelanggan", icon: Users },
  { href: "/inventory", label: "Inventori", icon: Warehouse },
  { href: "/reports", label: "Laporan", icon: BarChart3, roles: ["owner", "manager", "super_admin"] },
  { href: "/users", label: "Pengguna", icon: Settings, roles: ["owner", "manager", "super_admin"] },
];

const roleLabels: Record<string, string> = {
  owner: "Pemilik", manager: "Manajer", cashier: "Kasir",
  warehouse: "Gudang", production: "Produksi", super_admin: "Super Admin",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const [location] = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const { data: inventoryAlerts } = useGetInventoryAlerts({});
  const alertCount = (inventoryAlerts ?? []).length;

  const initials = user?.name?.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2) ?? "?";

  const visibleNavItems = navItems.filter(item => {
    if (!item.roles) return true;
    return item.roles.includes(user?.role ?? "");
  });

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 bg-sidebar border-r border-sidebar-border flex flex-col transition-transform duration-300 ease-in-out",
        "lg:static lg:translate-x-0",
        sidebarOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="flex items-center justify-between px-6 py-5 border-b border-sidebar-border">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <span className="text-sm font-black text-primary-foreground">K</span>
            </div>
            <div>
              <p className="font-bold text-sidebar-foreground text-sm">KasirPro</p>
              <p className="text-[10px] text-sidebar-foreground/50">Enterprise POS</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setSidebarOpen(false)}>
            <X className="w-4 h-4" />
          </Button>
        </div>

        <nav className="flex-1 py-4 px-3 overflow-y-auto">
          <div className="space-y-1">
            {visibleNavItems.map(item => {
              const Icon = item.icon;
              const active = location === item.href || (item.href !== "/" && location.startsWith(item.href));
              const isInventory = item.href === "/inventory";
              return (
                <Link key={item.href} href={item.href} onClick={() => setSidebarOpen(false)}>
                  <div className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer",
                    active
                      ? "bg-sidebar-primary text-sidebar-primary-foreground"
                      : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                  )}>
                    <Icon className="w-4 h-4 flex-shrink-0" />
                    <span className="flex-1">{item.label}</span>
                    {isInventory && alertCount > 0 && (
                      <span className="w-5 h-5 rounded-full bg-amber-500 text-white text-[10px] flex items-center justify-center font-bold">
                        {alertCount > 9 ? "9+" : alertCount}
                      </span>
                    )}
                    {active && !isInventory && <ChevronRight className="w-3 h-3 ml-auto opacity-60" />}
                  </div>
                </Link>
              );
            })}
          </div>
        </nav>

        <div className="p-3 border-t border-sidebar-border">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-sidebar-accent transition-colors text-left">
                <Avatar className="w-8 h-8 flex-shrink-0">
                  <AvatarFallback className="text-xs bg-primary text-primary-foreground">{initials}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-sidebar-foreground truncate">{user?.name}</p>
                  <p className="text-[11px] text-sidebar-foreground/50">{roleLabels[user?.role ?? ""] ?? user?.role}</p>
                </div>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={logout} className="text-destructive">
                <LogOut className="w-4 h-4 mr-2" />
                Keluar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-14 border-b border-border bg-background flex items-center px-4 gap-3 flex-shrink-0">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setSidebarOpen(true)}>
            <Menu className="w-5 h-5" />
          </Button>
          <div className="flex-1" />

          <DropdownMenu open={alertsOpen} onOpenChange={setAlertsOpen}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="relative">
                <Bell className="w-5 h-5" />
                {alertCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-destructive text-destructive-foreground text-[10px] flex items-center justify-center font-bold">
                    {alertCount > 9 ? "9+" : alertCount}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              <div className="px-3 py-2 border-b">
                <p className="text-sm font-semibold">Notifikasi</p>
              </div>
              {alertCount === 0 ? (
                <div className="px-3 py-4 text-center text-sm text-muted-foreground">Tidak ada notifikasi</div>
              ) : (
                <>
                  <div className="px-3 py-2">
                    <p className="text-xs text-muted-foreground font-medium mb-2">STOK RENDAH</p>
                    <div className="space-y-1.5">
                      {(inventoryAlerts ?? []).slice(0, 5).map(item => (
                        <div key={item.productId} className="flex items-center gap-2 text-xs">
                          <AlertTriangle className="w-3 h-3 text-amber-500 flex-shrink-0" />
                          <span className="flex-1 truncate">{item.productName}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${item.alertType === "out_of_stock" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>
                            {item.alertType === "out_of_stock" ? "Habis" : `Sisa ${item.currentStock}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/inventory" onClick={() => setAlertsOpen(false)}>
                      <span className="text-xs text-primary w-full text-center py-1">Lihat semua di Inventori</span>
                    </Link>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <Badge variant="outline" className="text-xs">
            {user?.branchId ? (user as { branchName?: string }).branchName ?? `Cabang ${user.branchId}` : "Semua Cabang"}
          </Badge>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
