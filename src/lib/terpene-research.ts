/**
 * What researchers have studied each terpene for, shown on its Terpene page.
 * Worded as "studied for", never "treats": most of this is from animal or lab
 * work, and none of it is medical advice. Researched 2026-12-19 (PubMed/NIH,
 * Johns Hopkins, FDA). Add a source link to every new line.
 */

export type EvidenceLevel = "people" | "animals" | "lab";

export type Study = {
  /** What was studied, in plain words. */
  claim: string;
  level: EvidenceLevel;
  source?: { label: string; url: string };
};

export const EVIDENCE_LABEL: Record<EvidenceLevel, string> = {
  people: "🧑 Studied in people",
  animals: "🐭 Studied in animals",
  lab: "🧪 Lab tests only",
};

export const RESEARCH_NOTE =
  "Research isn't proof it will work for you. Most terpene studies use far bigger amounts than a strain has, and none of this is medical advice. Talk to a doctor before using cannabis for a health condition.";

export const TERPENE_RESEARCH: Record<string, Study[]> = {
  Myrcene: [
    { claim: "Relaxation and sleep: sedating in rodents at high doses; a small aroma study found people felt more relaxed", level: "animals", source: { label: "Surendran et al. 2021 review", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8326332/" } },
    { claim: "Calming inflammation and protecting cartilage in joint (arthritis) cells", level: "lab", source: { label: "Rufino et al. 2015", url: "https://pubmed.ncbi.nlm.nih.gov/25622554/" } },
  ],
  Limonene: [
    { claim: "Taking the edge off THC: lowered anxious and paranoid feelings when vaped with THC", level: "people", source: { label: "Johns Hopkins 2024", url: "https://www.hopkinsmedicine.org/news/newsroom/news-releases/2024/04/researchers-show-chemical-found-naturally-in-cannabis-may-reduce-anxiety-inducing-effects-of-thc" } },
    { claim: "Immune support: raised antibody-making cells in mice", level: "animals", source: { label: "2003 mouse study", url: "https://www.tandfonline.com/doi/abs/10.1081/IPH-120020476" } },
  ],
  Linalool: [
    { claim: "Anxiety: lavender oil capsules (rich in linalool) eased anxiety disorder symptoms in clinical trials", level: "people", source: { label: "Kasper et al. 2014", url: "https://pubmed.ncbi.nlm.nih.gov/24456909/" } },
    { claim: "Calm from the smell alone: lowered anxiety in mice through the nose", level: "animals", source: { label: "Harada et al. 2018", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC6206409/" } },
    { claim: "Pain relief and boosting cannabinoids", level: "animals", source: { label: "LaVigne et al. 2021", url: "https://www.nature.com/articles/s41598-021-87740-8" } },
    { claim: "Mood: antidepressant-like effects", level: "animals", source: { label: "Guzmán-Gutiérrez et al. 2015", url: "https://pubmed.ncbi.nlm.nih.gov/25771248/" } },
  ],
  "Alpha-Pinene": [
    { claim: "Memory: did NOT reduce THC memory loss, and had no effect on its own, in a human trial", level: "people", source: { label: "Johns Hopkins 2025", url: "https://karger.com/mca/article/8/1/144/929456/The-Individual-and-Interactive-Effects-of-Alpha" } },
    { claim: "Calm: daily breathing of pinene lowered anxiety-like behavior in mice", level: "animals", source: { label: "Kasuya et al. 2015", url: "https://pubmed.ncbi.nlm.nih.gov/25340185/" } },
    { claim: "Pain relief and boosting cannabinoids", level: "animals", source: { label: "LaVigne et al. 2021", url: "https://www.nature.com/articles/s41598-021-87740-8" } },
  ],
  "Beta-Pinene": [
    { claim: "Mood: antidepressant-like effects", level: "animals", source: { label: "Guzmán-Gutiérrez et al. 2012", url: "https://pubmed.ncbi.nlm.nih.gov/22867633/" } },
  ],
  Terpinolene: [
    { claim: "Sleepiness: breathing it in made mice sedated, which is the opposite of its \"energetic\" name", level: "animals", source: { label: "Ito & Ito", url: "https://link.springer.com/article/10.1007/s11418-010-0502-x" } },
    { claim: "Fighting germs (antimicrobial)", level: "lab", source: { label: "Guimarães et al. 2019 review", url: "https://www.mdpi.com/1420-3049/24/14/2631" } },
  ],
  "Beta-Caryophyllene": [
    { claim: "Works like a cannabinoid: binds the body's CB2 receptors, which calm inflammation, without getting you high", level: "lab", source: { label: "Gertsch et al. 2008 (PNAS)", url: "https://pubmed.ncbi.nlm.nih.gov/18574142/" } },
    { claim: "Anxiety and depression: calmer, less depressed-like behavior", level: "animals", source: { label: "Bahi et al. 2014", url: "https://pubmed.ncbi.nlm.nih.gov/24930711/" } },
    { claim: "Inflammation and pain", level: "animals", source: { label: "Gertsch et al. 2008", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC2449371/" } },
  ],
  Humulene: [
    { claim: "Inflammation: as strong as a steroid anti-inflammatory in rodent tests", level: "animals", source: { label: "Fernandes et al. 2007", url: "https://pubmed.ncbi.nlm.nih.gov/17559833/" } },
    { claim: "Pain relief: acted on CB1, the main cannabinoid receptor", level: "animals", source: { label: "LaVigne et al. 2021", url: "https://www.nature.com/articles/s41598-021-87740-8" } },
  ],
  Ocimene: [
    { claim: "Fighting parasites and some cancer cells", level: "lab", source: { label: "2023 β-ocimene study", url: "https://pubmed.ncbi.nlm.nih.gov/37259336/" } },
    { claim: "Antifungal and anti-inflammatory, as part of plant oils rich in ocimene", level: "lab", source: { label: "Valente et al. 2013 (plant oil)", url: "https://pubmed.ncbi.nlm.nih.gov/24012643/" } },
  ],
  Bisabolol: [
    { claim: "Skin soothing and inflammation: why it's in chamomile creams and cosmetics", level: "animals", source: { label: "2022 review (Nutrients)", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9002489/" } },
    { claim: "Fighting germs (antimicrobial)", level: "lab", source: { label: "Guimarães et al. 2019 review", url: "https://www.mdpi.com/1420-3049/24/14/2631" } },
  ],
  Borneol: [
    { claim: "Calm: boosts GABA, the brain's main \"slow down\" signal, the same target as some sleep and anxiety meds", level: "lab" },
    { claim: "Pain relief, long used in traditional Chinese medicine", level: "animals" },
  ],
  Phytol: [
    { claim: "Anxiety: calmer behavior through the GABA system", level: "animals", source: { label: "Costa et al. 2014", url: "https://pubmed.ncbi.nlm.nih.gov/24333358/" } },
    { claim: "Sleepiness and mood: sedative, antidepressant-like effects", level: "animals", source: { label: "2025 phytol study", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC11926570/" } },
  ],
  Eucalyptol: [
    { claim: "Breathing: capsules reduced airway inflammation and let people with asthma cut back on steroids", level: "people", source: { label: "Juergens et al. 2003", url: "https://pubmed.ncbi.nlm.nih.gov/12645832/" } },
    { claim: "Focus: more of it in the blood (from smelling rosemary) went with better scores on mental tasks", level: "people", source: { label: "Moss & Oliver 2012", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3736918/" } },
  ],
  Sabinene: [
    { claim: "Antifungal, antioxidant and anti-inflammatory, as part of plant oils rich in sabinene. Barely studied on its own", level: "lab" },
  ],
  Camphene: [
    { claim: "Cholesterol: lowered cholesterol and triglycerides in rats", level: "animals", source: { label: "Vallianou et al. 2011", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3207810/" } },
  ],
  Cedrene: [
    { claim: "Liver fat: cut fatty-liver buildup in mice on a high-fat diet", level: "animals", source: { label: "Tong et al. 2017", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC5573314/" } },
  ],
  "Delta-3-Carene": [
    { claim: "Sleep: helped mice fall asleep faster and sleep longer, through the same receptor as some sleep meds", level: "animals", source: { label: "Woo et al. 2019", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC6844839/" } },
  ],
  Elemene: [
    { claim: "Cancer: beta-elemene is an approved cancer medicine in China, studied alongside chemo", level: "people", source: { label: "2018 review", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC6186893/" } },
  ],
  Fenchol: [
    { claim: "Brain aging: cut Alzheimer's-type damage to nerve cells by switching on a gut-bacteria sensor (FFAR2)", level: "lab", source: { label: "Razazan et al. 2021", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC8544178/" } },
  ],
  Geraniol: [
    { claim: "Pain relief and boosting cannabinoids", level: "animals", source: { label: "LaVigne et al. 2021", url: "https://www.nature.com/articles/s41598-021-87740-8" } },
    { claim: "Inflammation, germs and cell protection", level: "lab", source: { label: "\"One Hundred Faces of Geraniol\" 2020 review", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC7397177/" } },
  ],
  Guaiol: [
    { claim: "Cancer: slowed lung cancer cells", level: "lab", source: { label: "Yang et al. 2016", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC5308748/" } },
  ],
  Nerolidol: [
    { claim: "Anxiety: calmer behavior", level: "animals", source: { label: "Goel et al. 2016", url: "https://pubmed.ncbi.nlm.nih.gov/26791997/" } },
  ],
  Phellandrene: [
    { claim: "Pain relief", level: "animals", source: { label: "Lima et al. 2012", url: "https://pubmed.ncbi.nlm.nih.gov/22221105/" } },
  ],
  Selinene: [
    { claim: "Barely studied yet. Shows up in plant oils tested for germ-fighting and antioxidant effects", level: "lab" },
  ],
  Terpineol: [
    { claim: "Calm and sleep, seizures and pain: sedative, anticonvulsant and pain-relieving", level: "animals", source: { label: "Khaleel et al. 2018 review", url: "https://www.degruyterbrill.com/document/doi/10.1515/chem-2018-0040/html" } },
  ],
};
