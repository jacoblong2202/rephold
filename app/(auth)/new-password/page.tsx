import type { Metadata } from "next";
import { NewPasswordForm } from "@/components/auth/PasswordForms";

export const metadata: Metadata = { title: "Choose a new password" };

/** The reset link signs the person in and lands here. Signed out, the proxy sends them to sign in. */
export default function NewPasswordPage() {
  return <NewPasswordForm />;
}
