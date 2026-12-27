import type { Metadata } from "next";
import ForgotForm from "./ForgotForm";
import BrandCloud from "@/components/BrandCloud";

export const metadata: Metadata = { title: "Forgot password | Let's Sesh" };

export default function ForgotPasswordPage() {
  return (
    <main className="gate">
      <div className="gate-card">
        <p className="brand"><BrandCloud /></p>
        <h1>Forgot your password?</h1>
        <p className="muted">Enter your email and we&apos;ll send you a link to choose a new one.</p>
        <ForgotForm />
      </div>
    </main>
  );
}
