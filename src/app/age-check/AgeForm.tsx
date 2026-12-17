"use client";

import { useRef } from "react";

/** "Are you 21 or older?" Yes enters the site; No goes to the sorry page. Your birthday is asked when you make an account. */
export default function AgeForm() {
  const nextRef = useRef<HTMLInputElement>(null);
  return (
    <form
      className="age-form"
      method="post"
      action="/api/age-check"
      onSubmit={() => {
        const next = new URLSearchParams(window.location.search).get("next");
        if (nextRef.current) nextRef.current.value = next ?? "/";
      }}
    >
      <input ref={nextRef} type="hidden" name="next" defaultValue="/" />
      <div className="age-answers">
        <button type="submit" name="answer" value="yes" className="button-primary">Yes, I&apos;m 21+</button>
        <button type="submit" name="answer" value="no" className="button-ghost">No</button>
      </div>
    </form>
  );
}
