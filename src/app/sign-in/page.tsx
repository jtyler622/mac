import type { Metadata } from "next";
import SignInForm from "./SignInForm";

export const metadata: Metadata = { title: "Sign in | Let's Sesh" };

export default function SignInPage() {
  return (
    <main className="gate">
      <div className="gate-card">
        <p className="brand">Let&apos;s Sesh</p>
        <h1>Welcome back</h1>
        <SignInForm />
      </div>
    </main>
  );
}
