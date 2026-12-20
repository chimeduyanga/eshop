import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthForm } from "@/components/account/auth-form";
import { Eyebrow } from "@/components/shop/section-heading";
import { STORE_NAME } from "@/lib/constants";

export const metadata: Metadata = { title: "Бүртгэл үүсгэх" };

export default function SignUpPage() {
  return (
    <>
      <Eyebrow>{STORE_NAME}-д нэгдэх</Eyebrow>
      <h1 className="mt-3 font-heading text-4xl font-medium tracking-tight">Бүртгэл үүсгэх</h1>
      <p className="mt-2 mb-8 text-sm text-muted-foreground">Хурдан төлбөр, захиалгын хяналт, хаанаас ч нээгдэх хадгалсан бараа.</p>
      <Suspense>
        <AuthForm mode="sign-up" />
      </Suspense>
    </>
  );
}
