import type { Metadata } from "next";
import ResetForm from "./ResetForm";

export const metadata: Metadata = { title: "Choose a new password | Let's Sesh" };

export default function ResetPasswordPage() {
  return (
    <main className="gate">
      <div className="gate-card">
        <p className="brand">Let&apos;s Sesh</p>
        <h1>Choose a new password</h1>
        <ResetForm />
      </div>
    </main>
  );
}
