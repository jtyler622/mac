"use client";

import { useState } from "react";
import { requestMessage, sendFriendRequest } from "./FriendButtons";

/** "Add friend" button for suggestions and profiles. */
export default function AddFriendButton({ username, initial = "none", compact = false }: { username: string; initial?: string; compact?: boolean }) {
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState(false);

  if (state === "friend" || state === "accepted" || state === "already_friends") return <span className="tag small">Friends ✓</span>;
  if (state === "outgoing" || state === "sent" || state === "already_sent") return <span className="tag small">{compact ? "Sent" : "Request sent"}</span>;
  return (
    <span className="add-friend-btn">
      <button
        type="button"
        className={compact ? "chip selected" : "button-ghost"}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setState(await sendFriendRequest(username));
          setBusy(false);
        }}
      >
        {state === "incoming" ? (compact ? "Accept" : "Accept friend request") : compact ? "Add" : "Add friend"}
      </button>
      {(state === "not_found" || state === "error" || state === "signed_out") && (
        <span className="small form-error" role="alert">{requestMessage(state)}</span>
      )}
    </span>
  );
}
