import Link from "next/link";
import { ChevronLeftIcon } from "lucide-react";

/** Sticky top bar of every admin page: back link, serif title, actions. */
export function PageHeader({
  title,
  description,
  back,
  actions,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  back?: { href: string; label: string };
  actions?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
      <div className="flex min-h-18 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 md:px-8">
        <div className="min-w-0 flex-1">
          {back && (
            <Link href={back.href} className="mb-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              <ChevronLeftIcon className="size-3.5" />
              {back.label}
            </Link>
          )}
          <h1 className="truncate font-heading text-2xl leading-tight">{title}</h1>
          {description && <p className="truncate text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
