/**
 * What researchers have studied each terpene for, shown on its Terpene page.
 * Worded as "studied for", never "treats": none of this is medical advice.
 * Let's Sesh is a vegan brand (JT, 2026-12-27): never add a finding from tests on
 * live animals, and check "lab" studies for them too. Terpenes with nothing left
 * are simply not listed here, and their page says so. Researched 2026-12-19 (PubMed/NIH,
 * Johns Hopkins, FDA). Add a source link to every new line.
 */

export type EvidenceLevel = "people" | "lab";

export type Study = {
  /** What was studied, in plain words. */
  claim: string;
  level: EvidenceLevel;
  source?: { label: string; url: string };
};

export const EVIDENCE_LABEL: Record<EvidenceLevel, string> = {
  people: "🧑 Studied in people",
  lab: "🧪 Lab tests only",
};

export const RESEARCH_NOTE =
  "Research isn't proof it will work for you. Most terpene studies use far bigger amounts than a strain has, and none of this is medical advice. Talk to a doctor before using cannabis for a health condition.";

export const TERPENE_RESEARCH: Record<string, Study[]> = {
  Myrcene: [
    { claim: "Relaxation: in one very small study, five people felt calmer and more relaxed after breathing cannabis oil that was about a quarter myrcene", level: "people", source: { label: "Surendran et al. 2021 review", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8326332/" } },
    { claim: "Calming inflammation and protecting cartilage in joint (arthritis) cells", level: "lab", source: { label: "Rufino et al. 2015", url: "https://pubmed.ncbi.nlm.nih.gov/25622554/" } },
  ],
  Limonene: [
    { claim: "Taking the edge off THC: lowered anxious and paranoid feelings when vaped with THC", level: "people", source: { label: "Johns Hopkins 2024", url: "https://www.hopkinsmedicine.org/news/newsroom/news-releases/2024/04/researchers-show-chemical-found-naturally-in-cannabis-may-reduce-anxiety-inducing-effects-of-thc" } },
  ],
  Linalool: [
    { claim: "Anxiety: lavender oil capsules (rich in linalool) eased anxiety disorder symptoms in clinical trials", level: "people", source: { label: "Kasper et al. 2014", url: "https://pubmed.ncbi.nlm.nih.gov/24456909/" } },
  ],
  "Alpha-Pinene": [
    { claim: "Memory: did NOT reduce THC memory loss, and had no effect on its own, in a human trial", level: "people", source: { label: "Johns Hopkins 2025", url: "https://karger.com/mca/article/8/1/144/929456/The-Individual-and-Interactive-Effects-of-Alpha" } },
  ],
  Terpinolene: [
    { claim: "Fighting germs (antimicrobial)", level: "lab", source: { label: "Guimarães et al. 2019 review", url: "https://www.mdpi.com/1420-3049/24/14/2631" } },
  ],
  Ocimene: [
    { claim: "Fighting parasites and some cancer cells", level: "lab", source: { label: "2023 β-ocimene study", url: "https://pubmed.ncbi.nlm.nih.gov/37259336/" } },
    { claim: "Antifungal and anti-inflammatory, as part of plant oils rich in ocimene", level: "lab", source: { label: "Valente et al. 2013 (plant oil)", url: "https://pubmed.ncbi.nlm.nih.gov/24012643/" } },
  ],
  Bisabolol: [
    { claim: "Fighting germs (antimicrobial)", level: "lab", source: { label: "Guimarães et al. 2019 review", url: "https://www.mdpi.com/1420-3049/24/14/2631" } },
  ],
  Eucalyptol: [
    { claim: "Breathing: capsules reduced airway inflammation and let people with asthma cut back on steroids", level: "people", source: { label: "Juergens et al. 2003", url: "https://pubmed.ncbi.nlm.nih.gov/12645832/" } },
    { claim: "Focus: more of it in the blood (from smelling rosemary) went with better scores on mental tasks", level: "people", source: { label: "Moss & Oliver 2012", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3736918/" } },
  ],
  Sabinene: [
    { claim: "Antifungal, antioxidant and anti-inflammatory, as part of plant oils rich in sabinene. Barely studied on its own", level: "lab" },
  ],
  Elemene: [
    { claim: "Cancer: beta-elemene is an approved cancer medicine in China, studied alongside chemo", level: "people", source: { label: "2018 review", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC6186893/" } },
  ],
  Geraniol: [
    { claim: "Fighting germs (antimicrobial)", level: "lab", source: { label: "\"One Hundred Faces of Geraniol\" 2020 review", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC7397177/" } },
  ],
  Selinene: [
    { claim: "Barely studied yet. Shows up in plant oils tested for germ-fighting and antioxidant effects", level: "lab" },
  ],
};
