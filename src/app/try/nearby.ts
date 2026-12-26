"use client";

import { useEffect, useState } from "react";
import { miles, type Point } from "@/lib/distance";

/** A licensed shop where someone else logged the strain lately, with their latest entry. */
export type StrainShop = {
  strain_id: number;
  log_id: number;
  username: string;
  logged_on: string;
  shop: string;
  city: string | null;
  state: string | null;
  lat: number;
  lng: number;
};

/** How far away a suggested dispo can be. */
export const NEARBY_MILES = 25;

/** The nearest shop for each strain within NEARBY_MILES; the newer entry wins a tie. */
export function nearestShops(shops: StrainShop[], here: Point) {
  const best = new Map<number, { shop: StrainShop; away: number }>();
  for (const shop of shops) {
    const away = miles(here, shop);
    const id = Number(shop.strain_id);
    const old = best.get(id);
    if (away <= NEARBY_MILES && (!old || away < old.away || (away === old.away && shop.logged_on > old.shop.logged_on))) best.set(id, { shop, away });
  }
  return best;
}

/** Shop spots are ZIP code centers, so distances are rounded. */
export const awayText = (away: number) => (away < 1.5 ? "about 1 mi" : `about ${Math.round(away)} mi`);

export type LocationState = "ask" | "finding" | "on" | "off";

/**
 * The person's spot, kept in this browser tab only. It asks when they press the button,
 * or finds it right away if they already allowed it.
 */
export function useMyLocation(wanted: boolean) {
  const [here, setHere] = useState<Point | null>(null);
  const [state, setState] = useState<LocationState>("ask");

  function find() {
    if (!("geolocation" in navigator)) {
      setState("off");
      return;
    }
    setState("finding");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setHere({ lat: p.coords.latitude, lng: p.coords.longitude });
        setState("on");
      },
      () => setState("off"),
      { maximumAge: 60 * 60 * 1000, timeout: 10000 },
    );
  }

  useEffect(() => {
    if (!wanted || !navigator.permissions) return;
    let live = true;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((p) => {
        if (live && p.state === "granted") find();
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [wanted]);

  return { here, state, find };
}
