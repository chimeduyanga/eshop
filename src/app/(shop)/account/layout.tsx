import { Suspense } from "react";
import type { Metadata } from "next";
import { AccountNav } from "@/components/account/account-nav";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

// Left nav + content. Every page calls requireUser() itself (a layout renders in parallel and can't gate a page).
export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <main className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-8 px-4 py-8 sm:px-6 md:grid-cols-[13rem_1fr] md:gap-12 md:py-14 lg:gap-16">
      <Suspense fallback={<AccountNav />}>
        <SignedInNav />
      </Suspense>
      <div className="min-w-0">{children}</div>
    </main>
  );
}

async function SignedInNav() {
  const user = await requireUser("/account");
  return <AccountNav user={{ name: user.name, email: user.email, role: user.role }} />;
}
