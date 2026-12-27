import type { Metadata } from "next";
import GoogleButton from "@/components/GoogleButton";
import SignInForm from "./SignInForm";
import BrandCloud from "@/components/BrandCloud";

export const metadata: Metadata = { title: "Sign in | Let's Sesh" };

export default function SignInPage() {
  return (
    <main className="gate">
      <div className="gate-card">
        <p className="brand"><BrandCloud /></p>
        <h1>Welcome back</h1>
        <GoogleButton />
        <SignInForm />
      </div>
    </main>
  );
}
