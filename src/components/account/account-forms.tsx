"use client";

import { useState, useTransition } from "react";
import { StarIcon } from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { reviewInput } from "@/lib/review";
import { cn } from "@/lib/utils";
import { deleteAccount, submitReview, updateProfileName } from "@/server/account-actions";

const failed = { ok: false as const, error: "Алдаа гарлаа. Дахин оролдоно уу." };

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const value = String(new FormData(e.currentTarget).get("name") ?? "");
        start(async () => {
          const r = await updateProfileName({ name: value }).catch(() => failed);
          if (r.ok) toast.success("Нэр хадгалагдлаа");
          else toast.error(r.error);
        });
      }}
    >
      <div className="space-y-2">
        <Label htmlFor="profile-name">Овог нэр</Label>
        <Input id="profile-name" name="name" defaultValue={name} autoComplete="name" required minLength={2} maxLength={80} />
        <p className="text-xs text-muted-foreground">Сэтгэгдэл дээр «Нэр О.» хэлбэрээр харагдана.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="profile-email">Имэйл</Label>
        <Input id="profile-email" type="email" defaultValue={email} readOnly className="bg-muted/60 text-muted-foreground" />
        <p className="text-xs text-muted-foreground">Имэйл нь нэвтрэхэд ашиглагддаг тул энд солих боломжгүй.</p>
      </div>
      <Button type="submit" className="rounded-full px-5" disabled={pending}>
        {pending ? "Хадгалж байна…" : "Хадгалах"}
      </Button>
    </form>
  );
}

export function DeleteAccountDialog() {
  const [confirm, setConfirm] = useState("");
  const [pending, start] = useTransition();
  const ready = confirm.trim().toUpperCase() === "УСТГАХ";
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="destructive" className="rounded-full px-5" />}>Бүртгэл устгах</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Бүртгэлээ устгах уу?</AlertDialogTitle>
          <AlertDialogDescription>
            Таны профайл, сагс, хадгалсан бараа, сэтгэгдлүүд бүрмөсөн устна. Өмнөх захиалгууд нягтлан бодох бүртгэл, татварын шаардлагаар хадгалагдах боловч танай бүртгэлтэй холбоогүй болно. Үүнийг буцаах боломжгүй.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2">
          <Label htmlFor="delete-confirm">Баталгаажуулахын тулд «УСТГАХ» гэж бичнэ үү</Label>
          <Input id="delete-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Болих</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={!ready || pending}
            onClick={() =>
              start(async () => {
                const r = await deleteAccount({ confirm }).catch(() => failed);
                if (!r.ok) return void toast.error(r.error);
                // Full load on purpose: drops every signed-in page the client router has cached.
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                location.assign("/?account=deleted");
              })
            }
          >
            {pending ? "Устгаж байна…" : "Бүрмөсөн устгах"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type Existing = { rating: number; title: string; body: string } | null;

export function ReviewDialog({ product, existing, triggerClassName }: { product: { id: number; name: string; image?: string }; existing: Existing; triggerClassName?: string }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const input = { productId: product.id, rating, title: String(form.get("title") ?? ""), body: String(form.get("body") ?? "") };
    const parsed = reviewInput.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const i of parsed.error.issues) next[String(i.path[0])] ??= i.message;
      return setErrors(next);
    }
    setErrors({});
    start(async () => {
      const r = await submitReview(input).catch(() => failed);
      if (!r.ok) return void toast.error(r.error);
      setOpen(false);
      toast.success(r.edited ? "Сэтгэгдэл шинэчлэгдлээ" : "Сэтгэгдэл нийтлэгдлээ", { description: product.name });
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" className={cn("rounded-full", triggerClassName)} />}>{existing ? "Сэтгэгдэл засах" : "Сэтгэгдэл бичих"}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-2xl font-medium">{existing ? "Сэтгэгдэл засах" : "Сэтгэгдэл бичих"}</DialogTitle>
          <DialogDescription>Баталгаажсан худалдан авалт — барааны хуудсанд шууд харагдана.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit} noValidate>
          <div className="flex items-center gap-3 rounded-xl border bg-card p-2">
            {product.image && (
              // eslint-disable-next-line @next/next/no-img-element -- order snapshot image, any host
              <img src={product.image} alt="" width={48} height={48} className="size-12 rounded-lg bg-muted object-cover" />
            )}
            <span className="text-sm">
              <span className="block font-medium">{product.name}</span>
              <span className="text-xs text-muted-foreground">Худалдан авсан</span>
            </span>
          </div>
          <div className="space-y-2">
            <Label id="rating-label">Үнэлгээ</Label>
            <div role="radiogroup" aria-labelledby="rating-label" className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={rating === n}
                  aria-label={`${n} од`}
                  onClick={() => setRating(n)}
                  className="rounded p-0.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <StarIcon className={cn("size-7 text-caramel", n <= rating && "fill-caramel")} />
                </button>
              ))}
            </div>
            {errors.rating && <p className="text-xs text-destructive">{errors.rating}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="review-title">Гарчиг</Label>
            <Input id="review-title" name="title" defaultValue={existing?.title} maxLength={120} placeholder="Товчхон дүгнэлт" aria-invalid={!!errors.title} />
            {errors.title && <p className="text-xs text-destructive">{errors.title}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="review-body">Сэтгэгдэл</Label>
            <Textarea id="review-body" name="body" defaultValue={existing?.body} rows={4} maxLength={4000} placeholder="Чанар, хэмжээ, хэрэглээ ямар байна?" aria-invalid={!!errors.body} />
            {errors.body && <p className="text-xs text-destructive">{errors.body}</p>}
          </div>
          <DialogFooter>
            <Button type="submit" className="rounded-full px-5" disabled={pending}>
              {pending ? "Илгээж байна…" : existing ? "Хадгалах" : "Нийтлэх"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
