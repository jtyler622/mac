/** The chat, friends and buddy popups overlap on phones, so opening one closes the others. */
const EVENT = "sesh-popup-open";
type Popup = "chat" | "friends" | "buddy";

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

/** A visitor tried to do something that needs an account: shows the "Hey there!" pop-up (JoinPrompt). */
const NEED_ACCOUNT = "sesh-need-account";
export const needAccount = () => { window.dispatchEvent(new Event(NEED_ACCOUNT)); };

export function onNeedAccount(show: () => void) {
  window.addEventListener(NEED_ACCOUNT, show);
  return () => window.removeEventListener(NEED_ACCOUNT, show);
}
