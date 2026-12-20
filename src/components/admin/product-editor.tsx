"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { upload } from "@imagekit/next";
import { ArchiveIcon, ChevronLeftIcon, ChevronRightIcon, ImagePlusIcon, Loader2Icon, PlusIcon, SparklesIcon, Trash2Icon, VideoIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { ProductStatusBadge } from "@/components/admin/status-badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { ProductStatus } from "@/db/schema";
import { productInput, slugify, type ProductInput } from "@/lib/admin-product";
import { STORE_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { draftProductCopy, saveProduct, setProductStatus } from "@/server/admin-actions";
import type { EditableProduct } from "@/server/admin";

const STATUS_ITEMS = [
  { value: "active", label: "Идэвхтэй" },
  { value: "draft", label: "Ноорог" },
  { value: "archived", label: "Архивласан" },
];
const MB = 1024 * 1024;
const LOW_STOCK = 5;

/** Uploads one file straight from the browser to ImageKit, signed by the admin-only route. Resolves to its URL. */
async function uploadFile(file: File, onProgress?: (percent: number) => void) {
  const res = await fetch("/api/imagekit/auth", { cache: "no-store" });
  const auth = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(auth.error ?? "Зөвхөн админ байршуулна. Дахин нэвтэрнэ үү.");
  const { url } = await upload({
    ...auth,
    file,
    fileName: file.name,
    folder: "/maison/products",
    onProgress: onProgress && ((e) => onProgress(Math.round((e.loaded / e.total) * 100))),
  });
  if (!url) throw new Error("ImageKit URL буцаасангүй.");
  return url;
}
const errorText = (e: unknown) => (e instanceof Error ? e.message : "Дахин оролдоно уу.");

type VariantRow = { id?: number; sku: string; color: string; size: string; price: string; compareAt: string; stock: string; threshold: string };
type Errors = Record<string, string>;
const key = (path: PropertyKey[]) => path.map(String).join(".");

function Field({ label, id, hint, error, children }: { label: string; id: string; hint?: React.ReactNode; error?: string; children: React.ReactNode }) {
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

export function ProductEditor({ product, categories }: { product?: EditableProduct; categories: { id: number; name: string; slug: string }[] }) {
  const CATEGORY_ITEMS = categories.map((c) => ({ value: String(c.id), label: c.name }));
  const router = useRouter();
  const isNew = !product;
  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [categoryId, setCategoryId] = useState(String(product?.categoryId ?? categories[0]?.id ?? ""));
  const [brand, setBrand] = useState(product?.brand ?? STORE_NAME);
  const [status, setStatus] = useState<ProductStatus>(product?.status ?? "draft");
  const [description, setDescription] = useState(product?.description ?? "");
  const [highlights, setHighlights] = useState((product?.highlights ?? []).join("\n"));
  const [tags, setTags] = useState<string[]>(product?.tags ?? []);
  const [tagDraft, setTagDraft] = useState("");
  const [specs, setSpecs] = useState<[string, string][]>(product?.specs?.length ? product.specs : [["", ""]]);
  const [images, setImages] = useState<string[]>(product?.media.filter((m) => m.type === "image").map((m) => m.url) ?? []);
  const [uploading, setUploading] = useState(0);
  const [video, setVideo] = useState(product?.media.find((m) => m.type === "video")?.url ?? "");
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [variants, setVariants] = useState<VariantRow[]>(
    (product?.variants.length ? product.variants : [null]).map((v) => ({
      id: v?.id,
      sku: v?.sku ?? "",
      color: v?.color ?? "",
      size: v?.size ?? "",
      price: v?.priceMnt ? String(v.priceMnt) : "",
      compareAt: v?.compareAtMnt ? String(v.compareAtMnt) : "",
      stock: String(v?.stock ?? 0),
      threshold: String(v?.lowStockThreshold ?? LOW_STOCK),
    })),
  );
  const [seoTitle, setSeoTitle] = useState(product?.seoTitle ?? "");
  const [seoDescription, setSeoDescription] = useState(product?.seoDescription ?? "");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [archiveOpen, setArchiveOpen] = useState(false);
  const categoryName = categories.find((c) => String(c.id) === categoryId)?.name ?? "";

  async function generate() {
    if (!name.trim()) return void toast.error("Эхлээд барааны нэрийг оруулна уу");
    setGenerating(true);
    const r = await draftProductCopy({ name, category: categoryName, highlights: highlights.split("\n") }).catch(() => null);
    setGenerating(false);
    if (!r?.ok) return void toast.error(r?.error ?? "Текст үүсгэж чадсангүй");
    setDescription(r.description);
    setSeoTitle(r.seoTitle);
    setSeoDescription(r.seoDescription);
    toast.success("Ноорог бэлэн", { description: r.mock ? "Туршилтын (mock) текст — хадгалахаас өмнө засна уу. Жинхэнэ AI 8-р үе шатанд." : "Хадгалахаас өмнө шалгана уу." });
  }

  function toInput(): ProductInput {
    const num = (s: string) => (s.trim() === "" ? NaN : Number(s));
    return {
      id: product?.id,
      name,
      slug,
      categoryId: Number(categoryId) || 0,
      brand,
      status,
      description,
      highlights: highlights.split("\n").map((h) => h.trim()).filter(Boolean),
      tags,
      specs: specs.filter(([k, v]) => k.trim() && v.trim()),
      images,
      video: video || undefined,
      seoTitle,
      seoDescription,
      variants: variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        color: v.color,
        size: v.size,
        priceMnt: num(v.price),
        compareAtMnt: v.compareAt.trim() ? num(v.compareAt) : undefined,
        stock: num(v.stock),
        lowStockThreshold: num(v.threshold),
      })),
    };
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const input = toInput();
    // Same schema as the server: show every problem at once, next to its field.
    const parsed = productInput.safeParse(input);
    if (!parsed.success) {
      const next: Errors = {};
      for (const i of parsed.error.issues) next[key(i.path)] ??= i.message;
      setErrors(next);
      return void toast.error("Алдаатай талбаруудыг засна уу", { description: parsed.error.issues[0].message });
    }
    setErrors({});
    setSaving(true);
    const res = await saveProduct(input).catch(() => ({ ok: false as const, error: "Хадгалж чадсангүй. Дахин оролдоно уу.", path: undefined }));
    setSaving(false);
    if (!res.ok) {
      if (res.path) setErrors({ [key(res.path)]: res.error });
      return void toast.error(res.error);
    }
    toast.success(isNew ? "Бараа үүслээ" : "Хадгалагдлаа", { description: name });
    if (isNew) router.push(`/admin/products/${res.id}`);
    else router.refresh();
  }

  async function addFiles(files: FileList | null) {
    const imgs = [...(files ?? [])].filter((f) => f.type.startsWith("image/"));
    const tooBig = imgs.filter((f) => f.size > 10 * MB);
    if (tooBig.length) toast.error("Зураг 10MB-аас ихгүй байна", { description: tooBig.map((f) => f.name).join(", ") });
    const ok = imgs.filter((f) => f.size <= 10 * MB);
    if (!ok.length) return;
    setUploading((n) => n + ok.length);
    const results = await Promise.allSettled(ok.map((f) => uploadFile(f).finally(() => setUploading((n) => n - 1))));
    setImages((m) => [...m, ...results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []))]);
    const failed = results.find((r) => r.status === "rejected");
    if (failed) toast.error("Зарим зураг байршсангүй", { description: errorText(failed.reason) });
  }

  async function addVideo(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("video/")) return void toast.error("Видео файл сонгоно уу");
    if (file.size > 100 * MB) return void toast.error("Видео 100MB-аас ихгүй байна");
    setVideoProgress(0);
    try {
      setVideo(await uploadFile(file, setVideoProgress));
    } catch (e) {
      toast.error("Видео байршсангүй", { description: errorText(e) });
    }
    setVideoProgress(null);
  }

  function moveImage(i: number, dir: -1 | 1) {
    setImages((m) => {
      const next = [...m];
      [next[i], next[i + dir]] = [next[i + dir], next[i]];
      return next;
    });
  }

  function addTag() {
    const t = tagDraft.trim().toLowerCase();
    if (t && !tags.includes(t)) setTags([...tags, t.slice(0, 50)]);
    setTagDraft("");
  }

  const updateVariant = (i: number, patch: Partial<VariantRow>) => setVariants((vs) => vs.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  const totalStock = variants.reduce((s, v) => s + (Number(v.stock) || 0), 0);
  const variantError = (i: number) => Object.entries(errors).find(([k]) => k.startsWith(`variants.${i}.`))?.[1];
  const err = (k: string) => errors[k];

  return (
    <form onSubmit={save} className="pb-24" noValidate>
      <div className="grid gap-6 p-4 md:p-8 xl:grid-cols-3">
        <div className="grid min-w-0 content-start gap-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Үндсэн мэдээлэл</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Нэр" id="name" error={err("name")}>
                  <Input
                    id="name"
                    value={name}
                    placeholder="ж: Маалинган дэрний уут"
                    aria-invalid={!!err("name")}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (!slugTouched) setSlug(slugify(e.target.value));
                    }}
                  />
                </Field>
                <Field label="Slug (URL)" id="slug" hint={`/products/${slug || "…"}`} error={err("slug")}>
                  <Input
                    id="slug"
                    value={slug}
                    aria-invalid={!!err("slug")}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(slugify(e.target.value));
                    }}
                  />
                </Field>
              </div>

              <div className="grid gap-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="description">Тайлбар</Label>
                  <Button type="button" variant="outline" size="xs" onClick={generate} disabled={generating}>
                    {generating ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
                    {generating ? "Бичиж байна…" : "AI-аар ноорог"}
                  </Button>
                </div>
                <Textarea id="description" rows={5} value={description} onChange={(e) => setDescription(e.target.value)} disabled={generating} className={cn(generating && "animate-pulse")} />
                {err("description") && <p className="text-xs text-destructive">{err("description")}</p>}
              </div>

              <Field label="Онцлогууд" id="highlights" hint="Мөр бүрт нэг. Барааны хуудсанд жагсаалтаар харагдана.">
                <Textarea id="highlights" rows={3} value={highlights} onChange={(e) => setHighlights(e.target.value)} />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Зураг, видео</CardTitle>
              <CardDescription>Эхний зураг нүүр зураг болно. Сумаар дарааллыг солино. Зураг ≤10MB, видео ≤100MB.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {images.map((src, i) => (
                  <div key={src} className="group relative aspect-4/5 overflow-hidden rounded-lg bg-muted ring-1 ring-foreground/10">
                    {/* eslint-disable-next-line @next/next/no-img-element -- just-uploaded ImageKit or seed URL */}
                    <img src={src} alt="" className="size-full object-cover" />
                    {i === 0 && <span className="absolute top-2 left-2 rounded-full bg-background/90 px-2 py-0.5 text-[11px] font-medium">Нүүр</span>}
                    <div className="absolute inset-x-2 bottom-2 flex justify-between opacity-100 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                      <div className="flex gap-1">
                        <Button type="button" size="icon-xs" variant="secondary" disabled={i === 0} onClick={() => moveImage(i, -1)} aria-label="Зүүн тийш">
                          <ChevronLeftIcon />
                        </Button>
                        <Button type="button" size="icon-xs" variant="secondary" disabled={i === images.length - 1} onClick={() => moveImage(i, 1)} aria-label="Баруун тийш">
                          <ChevronRightIcon />
                        </Button>
                      </div>
                      <Button type="button" size="icon-xs" variant="secondary" onClick={() => setImages((m) => m.filter((_, j) => j !== i))} aria-label="Зураг хасах">
                        <XIcon />
                      </Button>
                    </div>
                  </div>
                ))}
                {Array.from({ length: uploading }, (_, i) => (
                  <div key={i} className="flex aspect-4/5 items-center justify-center rounded-lg bg-muted ring-1 ring-foreground/10">
                    <Loader2Icon className="size-5 animate-spin text-muted-foreground" aria-label="Байршуулж байна" />
                  </div>
                ))}
                <label
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    addFiles(e.dataTransfer.files);
                  }}
                  className="flex aspect-4/5 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-foreground/20 p-3 text-center text-xs text-muted-foreground transition-colors hover:border-foreground/40 hover:bg-muted/50"
                >
                  <ImagePlusIcon className="size-5" />
                  <span>
                    <span className="font-medium text-foreground">Байршуулах</span> эсвэл чирж оруулах
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      addFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
              {err("images") && <p className="mt-2 text-xs text-destructive">{err("images")}</p>}

              <div className="mt-6 flex items-center gap-4 border-t pt-6">
                <div className="relative aspect-4/5 w-20 shrink-0 overflow-hidden rounded-lg bg-muted ring-1 ring-foreground/10">
                  {video ? <video key={video} src={video} muted loop autoPlay playsInline className="size-full object-cover" /> : <VideoIcon className="absolute inset-0 m-auto size-5 text-muted-foreground" />}
                </div>
                <div className="grid gap-2">
                  <div>
                    <p className="text-sm font-medium">Видео</p>
                    <p className="text-xs text-muted-foreground">{videoProgress !== null ? `Байршуулж байна… ${videoProgress}%` : video ? "Зургийн дараа галерейд тоглоно." : "Заавал биш. Богино бичлэг, ≤100MB."}</p>
                  </div>
                  <div className="flex gap-2">
                    <label className={cn(buttonVariants({ variant: "outline", size: "xs" }), "cursor-pointer", videoProgress !== null && "pointer-events-none opacity-50")}>
                      {videoProgress !== null ? <Loader2Icon className="animate-spin" /> : <VideoIcon />}
                      {video ? "Солих" : "Видео байршуулах"}
                      <input
                        type="file"
                        accept="video/*"
                        className="sr-only"
                        disabled={videoProgress !== null}
                        onChange={(e) => {
                          addVideo(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {video && videoProgress === null && (
                      <Button type="button" variant="ghost" size="xs" onClick={() => setVideo("")}>
                        Хасах
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Хувилбарууд</CardTitle>
              <CardDescription>
                {variants.length} хувилбар · нийт {totalStock} ширхэг. Өнгө + размер давхцахгүй, SKU давтагдахгүй.
              </CardDescription>
              <CardAction>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setVariants((vs) => [...vs, { sku: "", color: "", size: "", price: vs[0]?.price ?? "", compareAt: "", stock: "0", threshold: String(LOW_STOCK) }])}
                >
                  <PlusIcon /> Хувилбар нэмэх
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="overflow-x-auto px-0">
              {err("variants") && <p className="px-4 pb-2 text-xs text-destructive">{err("variants")}</p>}
              <Table className="[&_input]:h-8">
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Өнгө</TableHead>
                    <TableHead>Размер</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead>Үнэ ₮</TableHead>
                    <TableHead>Хуучин үнэ ₮</TableHead>
                    <TableHead>Нөөц</TableHead>
                    <TableHead>Доод</TableHead>
                    <TableHead className="pr-4" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {variants.map((v, i) => {
                    const bad = (f: string) => !!err(`variants.${i}.${f}`);
                    const rowErr = variantError(i);
                    return (
                      <TableRow key={i} className="hover:bg-transparent">
                        <TableCell className="pl-4 align-top">
                          <Input aria-label={`${i + 1}-р хувилбарын өнгө`} aria-invalid={bad("color")} value={v.color} placeholder="—" onChange={(e) => updateVariant(i, { color: e.target.value })} className="w-24" />
                          {rowErr && <p className="mt-1 w-60 text-xs whitespace-normal text-destructive">{rowErr}</p>}
                        </TableCell>
                        <TableCell className="align-top">
                          <Input aria-label={`${i + 1}-р хувилбарын размер`} aria-invalid={bad("size")} value={v.size} placeholder="—" onChange={(e) => updateVariant(i, { size: e.target.value })} className="w-16" />
                        </TableCell>
                        <TableCell className="align-top">
                          <Input aria-label={`${i + 1}-р хувилбарын SKU`} aria-invalid={bad("sku")} value={v.sku} onChange={(e) => updateVariant(i, { sku: e.target.value.toUpperCase() })} className="w-32 font-mono text-xs" />
                        </TableCell>
                        <TableCell className="align-top">
                          <Input aria-label={`${i + 1}-р хувилбарын үнэ`} aria-invalid={bad("priceMnt")} type="number" inputMode="numeric" min={100} step={1} value={v.price} onChange={(e) => updateVariant(i, { price: e.target.value })} className="w-28" />
                        </TableCell>
                        <TableCell className="align-top">
                          <Input aria-label={`${i + 1}-р хувилбарын хуучин үнэ`} aria-invalid={bad("compareAtMnt")} type="number" inputMode="numeric" min={0} step={1} value={v.compareAt} placeholder="—" onChange={(e) => updateVariant(i, { compareAt: e.target.value })} className="w-28" />
                        </TableCell>
                        <TableCell className="align-top">
                          <Input aria-label={`${i + 1}-р хувилбарын нөөц`} aria-invalid={bad("stock")} type="number" inputMode="numeric" min={0} value={v.stock} onChange={(e) => updateVariant(i, { stock: e.target.value })} className="w-20" />
                        </TableCell>
                        <TableCell className="align-top">
                          <Input aria-label={`${i + 1}-р хувилбарын доод хязгаар`} aria-invalid={bad("lowStockThreshold")} type="number" inputMode="numeric" min={0} value={v.threshold} onChange={(e) => updateVariant(i, { threshold: e.target.value })} className="w-16" />
                        </TableCell>
                        <TableCell className="pr-4 align-top">
                          <Button type="button" variant="ghost" size="icon-sm" aria-label={`${i + 1}-р хувилбарыг хасах`} disabled={variants.length === 1} onClick={() => setVariants((vs) => vs.filter((_, j) => j !== i))}>
                            <Trash2Icon />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Үзүүлэлтүүд</CardTitle>
              <CardDescription>Барааны хуудсын «Дэлгэрэнгүй» хүснэгтэд харагдана.</CardDescription>
              <CardAction>
                <Button type="button" variant="outline" size="sm" onClick={() => setSpecs((a) => [...a, ["", ""]])}>
                  <PlusIcon /> Нэмэх
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-2">
              {specs.map(([k, v], i) => (
                <div key={i} className="flex gap-2">
                  <Input aria-label="Үзүүлэлтийн нэр" placeholder="Материал" value={k} className="w-40 sm:w-48" onChange={(e) => setSpecs((a) => a.map((row, j) => (j === i ? [e.target.value, row[1]] : row)))} />
                  <Input aria-label="Үзүүлэлтийн утга" placeholder="100% маалинга" value={v} onChange={(e) => setSpecs((a) => a.map((row, j) => (j === i ? [row[0], e.target.value] : row)))} />
                  <Button type="button" variant="ghost" size="icon" aria-label="Үзүүлэлт хасах" onClick={() => setSpecs((a) => a.filter((_, j) => j !== i))}>
                    <Trash2Icon />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-6 md:grid-cols-2 xl:grid-cols-1">
          <Card>
            <CardHeader>
              <CardTitle>Төлөв</CardTitle>
              <CardAction>
                <ProductStatusBadge status={status} />
              </CardAction>
            </CardHeader>
            <CardContent>
              <Select items={STATUS_ITEMS} value={status} onValueChange={(v) => v && setStatus(v as ProductStatus)}>
                <SelectTrigger className="w-full" aria-label="Төлөв">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_ITEMS.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-2 text-xs text-muted-foreground">{status === "active" ? "Дэлгүүр, хайлтад харагдана." : status === "draft" ? "Нийтлэх хүртэл нуугдана." : "Нуугдана; захиалгын түүх хадгалагдана."}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Ангилал</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Field label="Ангилал" id="category" error={err("categoryId")}>
                <Select items={CATEGORY_ITEMS} value={categoryId} onValueChange={(v) => v && setCategoryId(v)}>
                  <SelectTrigger id="category" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORY_ITEMS.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Брэнд" id="brand">
                <Input id="brand" value={brand} onChange={(e) => setBrand(e.target.value)} />
              </Field>
              <Field label="Шошго" id="tags" hint="Enter дарж нэмнэ.">
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((t) => (
                    <span key={t} className="inline-flex h-6 items-center gap-1 rounded-full bg-secondary pr-1 pl-2.5 text-xs">
                      {t}
                      <button type="button" aria-label={`${t} хасах`} onClick={() => setTags(tags.filter((x) => x !== t))} className="rounded-full p-0.5 hover:bg-foreground/10">
                        <XIcon className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <Input
                  id="tags"
                  value={tagDraft}
                  placeholder="Шошго нэмэх"
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                />
              </Field>
            </CardContent>
          </Card>

          <Card className="md:col-span-2 xl:col-span-1">
            <CardHeader>
              <CardTitle>Хайлтын системд</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="rounded-lg bg-background p-3 ring-1 ring-foreground/10" aria-label="SEO урьдчилан харах">
                <p className="truncate text-xs text-muted-foreground">maison.mn › products › {slug || "…"}</p>
                <p className="mt-0.5 truncate text-base text-sky-900">{seoTitle || (name ? `${name} | ${STORE_NAME}` : "Барааны гарчиг")}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{seoDescription || description.slice(0, 160) || "Хайлтын үр дүнд харагдах тайлбар."}</p>
              </div>
              <Field label="SEO гарчиг" id="seo-title" hint={`${seoTitle.length}/70`} error={err("seoTitle")}>
                <Input id="seo-title" value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} aria-invalid={!!err("seoTitle")} />
              </Field>
              <Field label="SEO тайлбар" id="seo-description" hint={`${seoDescription.length}/160`} error={err("seoDescription")}>
                <Textarea id="seo-description" rows={3} value={seoDescription} onChange={(e) => setSeoDescription(e.target.value)} aria-invalid={!!err("seoDescription")} />
              </Field>
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="fixed right-0 bottom-0 left-0 z-30 border-t bg-background/95 backdrop-blur lg:left-60">
        <div className="flex h-16 items-center gap-2 px-4 md:px-8">
          <p className="mr-auto hidden truncate text-sm text-muted-foreground sm:block">{isNew ? "Шинэ бараа, хадгалаагүй" : `Засварлаж байна: ${product.name}`}</p>
          {!isNew && status !== "archived" && (
            <AlertDialog open={archiveOpen} onOpenChange={setArchiveOpen}>
              <AlertDialogTrigger render={<Button type="button" variant="ghost" />}>
                <ArchiveIcon /> Архивлах
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>«{product.name}»-г архивлах уу?</AlertDialogTitle>
                  <AlertDialogDescription>Дэлгүүр, хайлтаас нуугдана. Өмнөх захиалгын түүх хэвээр үлдэнэ, хүссэн үедээ сэргээж болно.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Болих</AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    onClick={async () => {
                      const r = await setProductStatus({ productId: product.id, status: "archived" }).catch(() => ({ ok: false as const, error: "Алдаа гарлаа." }));
                      setArchiveOpen(false);
                      if (!r.ok) return void toast.error(r.error);
                      setStatus("archived");
                      toast.success("Архивлагдлаа", { description: product.name });
                    }}
                  >
                    Архивлах
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          <Link href="/admin/products" className={buttonVariants({ variant: "outline" })}>
            Болих
          </Link>
          <Button type="submit" disabled={saving || uploading > 0 || videoProgress !== null}>
            {saving && <Loader2Icon className="animate-spin" />}
            {isNew ? "Бараа үүсгэх" : "Хадгалах"}
          </Button>
        </div>
      </div>
    </form>
  );
}
