import type { Metadata } from "next";
import SignUpForm from "./SignUpForm";

export const metadata: Metadata = { title: "Sign up | Let's Sesh" };

export default function SignUpPage() {
  return (
    <main className="gate">
      <div className="gate-card wide">
        <p className="brand">Let&apos;s Sesh</p>
        <h1>Create your account</h1>
        <SignUpForm />
      </div>
    </main>
  );
}
