/** The chat and friends popups overlap on phones, so opening one closes the other. */
const EVENT = "sesh-popup-open";
type Popup = "chat" | "friends";

export const announcePopup = (who: Popup) => window.dispatchEvent(new CustomEvent<Popup>(EVENT, { detail: who }));

export function onOtherPopup(me: Popup, close: () => void) {
  const listen = (e: Event) => {
    if ((e as CustomEvent<Popup>).detail !== me) close();
  };
  window.addEventListener(EVENT, listen);
  return () => window.removeEventListener(EVENT, listen);
}

/** Opens the chatbot with a question already asked. */
const ASK = "sesh-chat-ask";
export const askChat = (question: string) => window.dispatchEvent(new CustomEvent<string>(ASK, { detail: question }));

export function onAskChat(answer: (question: string) => void) {
  const listen = (e: Event) => answer((e as CustomEvent<string>).detail);
  window.addEventListener(ASK, listen);
  return () => window.removeEventListener(ASK, listen);
}
