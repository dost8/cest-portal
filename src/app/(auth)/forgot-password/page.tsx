import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotPasswordContent } from "@/components/auth/forgot-password-content";
import { connection } from "next/server";

export const metadata = {
  title: "Forgot Password",
};

export default async function ForgotPasswordPage() {
  await connection();

  return (
    <AuthShell>
      <Suspense fallback={null}>
        <ForgotPasswordContent />
      </Suspense>
    </AuthShell>
  );
}
