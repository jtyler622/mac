"use client";

import { useEffect, useRef, useState } from "react";
import BirthdayFields from "@/components/BirthdayFields";

export default function AgeForm() {
  const nextRef = useRef<HTMLInputElement>(null);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Reading the URL once after load is the only way to know about a bad date.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInvalid(params.get("invalid") === "1");
  }, []);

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
      <fieldset>
        <legend>Enter your birthday</legend>
        <BirthdayFields />
      </fieldset>
      <input ref={nextRef} type="hidden" name="next" defaultValue="/" />
      {invalid && <p className="age-error" role="alert">That date doesn&apos;t look right. Please check it and try again.</p>}
      <button type="submit" className="button-primary">Enter</button>
    </form>
  );
}
