import { Link } from "wouter";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
      <h1 className="text-6xl font-black text-muted-foreground/20">404</h1>
      <h2 className="text-xl font-bold mt-4">Halaman tidak ditemukan</h2>
      <p className="text-muted-foreground mt-2">Halaman yang Anda cari tidak tersedia.</p>
      <Button asChild className="mt-6">
        <Link href="/">Kembali ke Dashboard</Link>
      </Button>
    </div>
  );
}
