/** The chat and friends popups open in the same corner, so opening one closes the other. */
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
