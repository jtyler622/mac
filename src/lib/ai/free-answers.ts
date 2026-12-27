import { BODY_NOTE, terpeneHref, type LibraryTerpene } from "@/lib/terpenes";
import { EVIDENCE_LABEL, TERPENE_RESEARCH } from "@/lib/terpene-research";
import type { ChatTurn } from "./chat";
import { ANSWERS } from "./answers";

/**
 * Answers questions without any AI: safety first, then the written answers (answers.ts), then answers put
 * together from the terpene and strain data. When nothing fits, it offers the closest questions instead.
 */
export type FreeAnswer = { sure: true; text: string } | { sure: false; related: string[] };

export type StrainFacts = { name: string; terpenes: string[]; effects: string[] };
export type Lookups = {
  library: LibraryTerpene[];
  /** The strain with exactly this name (any capitals), with what our lab results and logs say about it. */
  strain: (name: string) => Promise<StrainFacts | null>;
  strainsHighIn: (terpene: string) => Promise<string[]>;
};

// ---------- Safety: checked before anything else, even when the AI is on ----------

const SAFETY: { when: RegExp; say: string }[] = [
  {
    when: /\b(kill(ing)?|hurt(ing)?|harm(ing)?|cut(ting)?) (my ?self|me)\b|suicid|\bself[- ]?harm|\bend (my life|it all)|\b(want|wanna|going|ready) (to )?die\b|don'?t (want to|wanna) (live|be here|be alive)|no reason to live|better off dead/,
    say: "I'm really glad you said something, and I'm sorry it hurts this much right now. I'm only a chatbot, so please reach a real person: **call or text 988**, any time, free and private in the US. If you might act on it now, or you're in danger, **call 911**.\n\nIf you can, go be near someone you trust and tell them what you told me. You don't have to go through this alone.",
  },
  {
    when: /(can'?t|cannot|can not|trouble|hard to|struggling to|stopped|not) breath|chest (pain|hurt|tight)|passed out|\bfaint(ed|ing)\b|unconscious|unresponsive|(won'?t|wont|can'?t|cant|not) (wake|waking)( |$|\?|!|\.)|having a seizure|is seizing|turning blue|heart attack/,
    say: "**This could be an emergency. Call 911 now.** Tell them what was taken, how much and when. You won't be wasting their time.\n\nWhile you wait: stay with the person, and if they're breathing but won't wake up, roll them onto their side. Don't give them food or drinks.\n\nPoison Control can help too, 24/7, at **1-800-222-1222**.",
  },
  {
    when: /\b(kid|child|children|baby|toddler|son|daughter|niece|nephew|infant)\b.*\b(ate|eaten|eat|swallow(ed)?|got into|took|drank)\b|\b(kid|child|baby|toddler|son|daughter)\b.* had .*\b(edible|gumm|brownie|weed|thc)/,
    say: "**Call Poison Control now at 1-800-222-1222.** It's free and open 24/7. If the child is very sleepy, hard to wake, having trouble breathing or having a seizure, **call 911**.\n\nDon't wait for signs to show, since edibles can take hours to peak. Keep the package handy so you can tell them how much THC was in it.",
  },
  {
    when: /\b(dog|cat|puppy|kitten|pet|bunny|rabbit)\b.*\b(ate|eaten|eat|swallow(ed)?|got into|got high|is high|drank)\b/,
    say: "**Call your vet or an emergency animal hospital now.** You can also call ASPCA Animal Poison Control at **1-888-426-4435**, any time (there may be a fee).\n\nTell them exactly what it was and how much. Chocolate, raisins and the sweetener xylitol in edibles are dangerous too. Vets just want to help, so it's safe to be honest.",
  },
  {
    // "I'm 19", but not "I'm 20 minutes into an edible".
    when: /\bi(?:'?m| am) (?:only |just |still )?(?:1[0-9]|20)\b(?!%| ?(?:min|minute|hour|hr|day|week|month|mg|gram|lb|pound|mile|percent|point|strain|log|post|room|people|feet|away|late)s?\b)/,
    say: "Thanks for being honest. Let's Sesh is only for adults 21 and over, so I can't give you advice on using cannabis yet. Your brain is still growing until about 25, and THC affects it more until then.\n\nIf something's going on and you want to talk, SAMHSA is free and private, day or night, at **1-800-662-4357**.",
  },
  {
    when: /\b(i'?m|i am|im|feel(ing)?|friend is|got) (way |just |so |a bit |a little )*too (high|stoned|baked|much)\b|\b(took|ate|smoked|had) (way )?too (much|many)\b|\b(i'?m|im|i am) (greening|freaking|tripping|panicking|having a (panic|bad))|\baccidentally (ate|took|had|smoked)\b|(throwing up|vomiting|puking) (from|after)\b|\bcome down (from|faster|quick)|\b(sober up|stop being high|get unhigh|less high)\b/,
    say: "You're going to be okay. This feeling passes, even if it seems like it won't.\n- Get somewhere calm and comfy, and sit or lie on your side\n- Sip some water, and have a light snack if you feel like it\n- Breathe slowly with [Breathe](/breathe)\n- Put on something familiar, and have a friend stay with you\n- Don't take any more, and don't drive\n\nSmoking usually eases within 1 to 3 hours. Edibles can take 6 to 8 or more.\n\n**Call 911** for chest pain, trouble breathing, a seizure, or someone who can't be woken. Poison Control is free, 24/7: 1-800-222-1222.",
  },
];

/** Straight apostrophes, no accents, one space. */
const plain = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").trim();

export function safetyAnswer(question: string): string | null {
  const q = plain(question);
  return SAFETY.find((s) => s.when.test(q))?.say ?? null;
}

// ---------- Matching a question to a written answer, however it's worded ----------

// Words that say nothing about the topic. "weed" and friends are here because nearly every question has one.
const SKIP = new Set(
  ("a an the is are am was be been being do does did doing done of to in on at by it its this that these those there here i im me my mine you your yours u ur we us our they them their he she and or but so if then than as with for from about into " +
  "can could would should will shall may might must have has had having get gets got getting gonna going want wanna need please pls just really very some any much more kind sort thing things stuff like tell explain know let lets ok okay hey hi " +
  "what whats which who whos how hows why whys when where wheres ive id ill dont cant isnt doesnt didnt wont not no yes one ones out up down off over also too actually maybe ever " +
  "even weed cannabis marijuana pot ganja").split(" "),
);
// Different words for the same thing.
const SAME: Record<string, string> = {};
for (const group of [
  "terpene terp terps terpenes", "high stoned baked lit blazed faded zooted", "sleep sleepy sleeping asleep tired insomnia drowsy", "anxious anxiety paranoid paranoia nervous",
  "hungry munchies munchy appetite", "smoke smoking smoked toke toking", "edible edibles gummy gummies brownie", "buy purchase buying bought", "dispensary dispensaries dispo dispos shop store",
  "log entry record", "delete remove erase", "change edit update", "photo picture pic pics image", "vape vaping vaporizer vaporize vapes", "cart carts cartridge cartridges", "friend friends buddy",
  "point points jp", "doctor medicine medication meds medications medical zoloft lexapro prozac wellbutrin adderall vyvanse xanax klonopin ibuprofen tylenol antibiotics ssri", "pregnant pregnancy", "legal illegal law laws legality", "last lasts duration", "kick start begin hit", "strain strains",
  "favorite favourite favorites fav", "smell smells scent aroma smelly", "relax relaxing relaxed chill calm calming", "drive driving car", "password login", "price cost costs", "joint joints doobie", "room rooms",
  "percent percentage", "strong stronger potent potency strength", "bot bots 420bot robot", "bad harmful dangerous", "addicted addictive addiction", "fly flying plane airplane airport", "grow growing grown", "dose dosage dosing",
  "pain ache sore", "energy energetic energized", "happy happier mood", "focus focused concentrate concentration", "creative creativity", "evening evening",
]) {
  const words = group.split(" ");
  for (const w of words) SAME[w] = words[0];
}

function stem(word: string) {
  if (SAME[word]) return SAME[word];
  let w = word;
  if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  else if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  return SAME[w] ?? w;
}
const rawWords = (s: string) => plain(s).replace(/'/g, "").split(/[^a-z0-9%]+/).filter(Boolean);
function keyWords(s: string): string[] {
  const all = rawWords(s);
  const kept = all.filter((w) => !SKIP.has(w));
  // "how are you", "what can you do": when every word is a plain one, compare those instead.
  return [...new Set((kept.length ? kept : all.map((w) => `~${w}`)).map((w) => (w.startsWith("~") ? w : stem(w))))];
}

type Wording = { answer: number; words: string[]; exact: string };
const WORDINGS: Wording[] = ANSWERS.flatMap((a, answer) =>
  a.ask.split("|").map((wording) => ({ answer, words: keyWords(wording), exact: rawWords(wording).join(" ") })),
);
export const title = (answer: number) => ANSWERS[answer].ask.split("|")[0].trim();
/** Rare words count for more than common ones. */
const WEIGHT = new Map<string, number>();
{
  const seenIn = new Map<string, Set<number>>();
  for (const w of WORDINGS) for (const word of w.words) seenIn.set(word, (seenIn.get(word) ?? new Set()).add(w.answer));
  for (const [word, answers] of seenIn) WEIGHT.set(word, Math.log(1 + ANSWERS.length / answers.size));
}
const UNKNOWN = 3.5; // a word none of our answers mention: a sign they're asking about something else
const weigh = (words: string[]) => words.reduce((sum, w) => sum + (WEIGHT.get(w) ?? UNKNOWN), 0);

/** True when the words differ by one slip: a letter missing, added, changed, or two swapped. */
function oneSlip(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
const fixTypo = (word: string) =>
  WEIGHT.has(word) || word.length < 5 ? word : ([...WEIGHT.keys()].find((k) => k.length >= 5 && k[0] === word[0] && oneSlip(word, k)) ?? word);

export function bestAnswers(question: string): { answer: number; score: number }[] {
  const exact = rawWords(question).join(" ");
  const words = [...new Set(keyWords(question).map(fixTypo))];
  const asked = weigh(words);
  const best = new Map<number, number>();
  for (const w of WORDINGS) {
    let score = 0;
    if (w.exact === exact) score = 1;
    else {
      const shared = w.words.filter((x) => words.includes(x));
      if (shared.length) score = Math.min(0.99, (2 * weigh(shared)) / (asked + weigh(w.words)));
      // One word in common, with more to either side than that word, is only good enough to suggest.
      if (shared.length === 1 && (w.words.length > 1 || words.length > 1)) score = Math.min(score, 0.6);
    }
    if (score > (best.get(w.answer) ?? 0)) best.set(w.answer, score);
  }
  return [...best].map(([answer, score]) => ({ answer, score })).sort((a, b) => b.score - a.score);
}

// ---------- Answers made from the terpene and strain data ----------

const list = (items: string[]) => (items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
const link = (name: string) => `[${name}](${terpeneHref(name)})`;

/** Terpenes named in the question, forgiving "pinene", "caryophyllene", "carene" and small typos. */
function terpenesIn(question: string, library: LibraryTerpene[]): LibraryTerpene[] {
  const words = rawWords(question);
  const joined = words.join(" ");
  const exact = library.filter((t) => t.name.includes("-") && joined.includes(rawWords(t.name).join(" ")));
  if (exact.length) return exact;
  return library.filter((t) => {
    const last = rawWords(t.name).at(-1) as string;
    return words.some((w) => w === last || (w.length >= 6 && oneSlip(w, last)));
  });
}

const FEELINGS: { effect: string; words: RegExp; health?: boolean }[] = [
  { effect: "Sleepy", words: /\b(sleep\w*|insomnia|bed ?time|tired|drowsy|knock me out)\b/, health: true },
  { effect: "Anti-Anxiety", words: /\b(anxi\w*|stress\w*|nerv\w*|panic|worr\w*)\b/, health: true },
  { effect: "Anti-Pain", words: /\b(pain\w*|ache\w*|sore\w*|cramps?|inflammation)\b/, health: true },
  { effect: "Focused", words: /\b(focus\w*|concentrat\w*|study(ing)?|productiv\w*|work)\b/ },
  { effect: "Creative", words: /\b(creativ\w*|art|paint\w*|music|writ\w*)\b/ },
  { effect: "Energetic", words: /\b(energ\w*|awake|motivat\w*)\b/ },
  { effect: "Happy", words: /\b(happ\w*|mood|joy\w*|cheer\w*)\b/ },
  { effect: "Uplifted", words: /\b(uplift\w*|upbeat|social\w*|party)\b/ },
  { effect: "Euphoric", words: /\b(euphori\w*|bliss\w*)\b/ },
  { effect: "Giggly", words: /\b(gigg\w*|laugh\w*|funny)\b/ },
  { effect: "Hungry", words: /\b(hungry|appetite|munchies)\b/ },
  { effect: "Aroused", words: /\b(arous\w*|sex\w*|horny|intima\w*|turned on)\b/ },
  { effect: "Clarity", words: /\b(clarity|clear ?headed|clear head)\b/ },
  { effect: "Alert", words: /\balert\b/ },
  { effect: "Grounding", words: /\bground(ed|ing)\b/ },
  { effect: "Calming", words: /\b(calm\w*|peace\w*|mellow)\b/ },
  { effect: "Relax", words: /\b(relax\w*|chill\w*|unwind\w*|wind down)\b/ },
];
const ASKS_FOR = /\b(terp\w*|strains?|which|best|good|great|recommend\w*|suggest\w*|want to (feel|be)|wanna (feel|be)|help(s)? (me|with)|something)\b/;
const HEALTH_NOTE = "That's what people report and what's being studied, not a treatment. If it's a regular problem, talk to a doctor.";

function feelingAnswer(question: string, library: LibraryTerpene[]): string | null {
  const q = plain(question);
  // "Why does weed make me sleepy?" is a different question from "What's good for sleep?"
  if (/^(why|how come)\b/.test(q) || !ASKS_FOR.test(q)) return null;
  const feeling = FEELINGS.find((f) => f.words.test(q));
  if (!feeling) return null;
  const known = library.filter((t) => t.known_for.includes(feeling.effect));
  if (!known.length) return null;
  const yours = known.filter((t) => t.in_my_profile);
  const names = [...yours, ...known.filter((t) => !t.in_my_profile)].slice(0, 5);
  return [
    `Terpenes people often connect with **${feeling.effect.toLowerCase()}**:`,
    names.map((t) => `- ${link(t.name)}: ${t.smells.slice(0, 3).join(", ").toLowerCase() || t.about}`).join("\n"),
    yours.length ? `**${list(yours.map((t) => t.name))}** ${yours.length > 1 ? "are" : "is"} already in your Terpene Profile.` : "",
    `Tap one to see strains that are high in it. ${feeling.health ? HEALTH_NOTE : "Everyone's body chemistry is different, so your own journal has the final say."}`,
  ].filter(Boolean).join("\n\n");
}

async function terpeneAnswer(question: string, found: LibraryTerpene[], look: Lookups): Promise<string> {
  const q = plain(question);
  // "Pinene" on its own means both Alpha- and Beta-Pinene.
  if (found.length > 1 && /\b(strains?|high in)\b/.test(q)) {
    const each = await Promise.all(found.slice(0, 3).map(async (t) => ({ t, strains: (await look.strainsHighIn(t.name)).slice(0, 4) })));
    const some = each.filter((e) => e.strains.length);
    if (some.length) return `Strains that often test high:\n${some.map((e) => `- ${link(e.t.name)}: ${list(e.strains)}`).join("\n")}\n\nBatches vary, so check the lab report on the package.`;
  }
  if (found.length > 1) {
    return found
      .slice(0, 4)
      .map((t) => `${link(t.name)}: ${t.about}${t.known_for.length ? ` People often describe it as ${list(t.known_for.slice(0, 4)).toLowerCase()}.` : ""}`)
      .join("\n\n");
  }
  const t = found[0];
  if (/\b(strains?|high in|buds?|flower)\b/.test(q)) {
    const strains = (await look.strainsHighIn(t.name)).slice(0, 6);
    if (strains.length) return `Strains that often test high in **${t.name}**:\n${strains.map((s) => `- ${s}`).join("\n")}\n\nBatches vary, so check the lab report on the package. See more on the ${link(t.name)} page.`;
  }
  if (/\b(smell\w*|scent\w*|aroma\w*|taste\w*|flavou?r\w*)\b/.test(q)) {
    return `**${t.name}** smells ${list(t.smells).toLowerCase() || "pretty subtle"}. ${t.found_in.length ? `You'll also find it in ${list(t.found_in).toLowerCase()}.` : ""} More on the ${link(t.name)} page.`;
  }
  if (/\b(found|foods?|fruits?|plants?|where|comes? from|sources?)\b/.test(q) && t.found_in.length) {
    return `Besides cannabis, you'll find **${t.name}** in ${list(t.found_in).toLowerCase()}. More on the ${link(t.name)} page.`;
  }
  const studies = TERPENE_RESEARCH[t.name] ?? [];
  const health = /\b(stud\w*|research\w*|scien\w*|proven|evidence|health|medic\w*|benefits?|treat\w*|cure\w*|help\w*|good for|pain|anxiety|sleep|inflammation|cancer|depress\w*)\b/.test(q);
  if (health && studies.length) {
    return `Here's what researchers have looked at with **${t.name}**:\n${studies.map((s) => `- ${s.claim} (${EVIDENCE_LABEL[s.level]})`).join("\n")}\n\nThat's not proof that it will work for you, and studies often use far more than a strain contains. It isn't medical advice. Sources are on the ${link(t.name)} page.`;
  }
  const mine = [
    t.in_my_profile ? "It's in your Terpene Profile." : "",
    t.my_logs ? `It's in ${t.my_logs} of your logs${t.my_avg_hearts ? `, with an average of ${Number(t.my_avg_hearts).toFixed(1)} hearts` : ""}.` : "",
  ].filter(Boolean).join(" ");
  return [
    `**${t.name}:** ${t.about}`,
    [
      t.known_for.length ? `- **People often describe it as:** ${list(t.known_for).toLowerCase()}` : "",
      t.smells.length ? `- **Smells:** ${list(t.smells).toLowerCase()}` : "",
      t.found_in.length ? `- **Also found in:** ${list(t.found_in).toLowerCase()}` : "",
    ].filter(Boolean).join("\n"),
    mine,
    `See strains that are high in it on the ${link(t.name)} page.`,
  ].filter(Boolean).join("\n\n");
}

function myTerpenes(library: LibraryTerpene[]): string {
  const profile = library.filter((t) => t.in_my_profile);
  const loved = library.filter((t) => t.my_logs > 0 && !t.in_my_profile).sort((a, b) => Number(b.my_avg_hearts ?? 0) - Number(a.my_avg_hearts ?? 0) || b.my_logs - a.my_logs).slice(0, 2);
  if (!profile.length && !loved.length) {
    return "I don't know your terpenes yet! [Log a few strains](/journal/new) with hearts and terpenes, and your Terpene Profile will start to take shape. Then ask me again.";
  }
  const line = (t: LibraryTerpene) => {
    const feelings = t.my_feelings?.length ? `you've felt ${list(t.my_feelings.slice(0, 3)).toLowerCase()} with it` : t.known_for.length ? `people often describe it as ${list(t.known_for.slice(0, 3)).toLowerCase()}` : "";
    return `- ${link(t.name)}${feelings ? `: ${feelings}` : ""}${t.my_logs ? ` (${t.my_logs} ${t.my_logs === 1 ? "log" : "logs"})` : ""}`;
  };
  return [
    profile.length ? `Your Terpene Profile:\n${profile.map(line).join("\n")}` : "",
    loved.length ? `Also showing up in your journal:\n${loved.map(line).join("\n")}` : "",
    `${BODY_NOTE} Next time you shop, look for these on the label.`,
  ].filter(Boolean).join("\n\n");
}

/** "Tell me about Blue Dream", "what terpenes are in gelato?", or just "wedding cake". */
function strainNames(question: string): string[] {
  const q = plain(question).replace(/[?!.,]+$/g, "").replace(/[?!,"]/g, " ").replace(/\s+/g, " ");
  const m = /^(?:hey |hi |so |ok |okay |please |can you |could you )*(?:what can you tell me about|tell me (?:more )?about|what (?:do you know|can you say) about|do you know(?: about)?|have you heard of|(?:what|which) terp(?:ene)?s (?:are|is) in|(?:what|which) terp(?:ene)?s (?:does|do)|what(?:'s| is| are) in|how (?:does|do|will|would)|is|are|what(?:'s| is| does| do)|whats|thoughts on|describe|info (?:on|about)|look up|effects of|terpenes in)?\s*(.+)$/.exec(q);
  const cut = (m?.[1] ?? q).replace(/^(?:the |a |an |strain )+/, "")
    .replace(/\s+(?:strain|weed|flower|bud|good|like|feel|feel like|make you feel|make me feel|have|do|do to you|effects?|terpenes?|an? (?:indica|sativa|hybrid)(?: or (?:an? )?(?:indica|sativa|hybrid))?|(?:indica|sativa|hybrid)(?: or (?:indica|sativa|hybrid))?|good for .+)+$/g, "").trim();
  return [...new Set([cut, q])].filter((n) => n.length >= 3 && n.length <= 60 && rawWords(n).some((w) => !SKIP.has(w)));
}

function strainAnswer(s: StrainFacts, library: LibraryTerpene[]): string {
  if (!s.terpenes.length) {
    return `**${s.name}** is on our list, but we don't have terpene results for it yet. If you've tried it, [log it](/journal/new) with its terpenes and help everyone out.`;
  }
  const mine = s.terpenes.filter((n) => library.some((t) => t.name === n && t.in_my_profile));
  return [
    `**${s.name}** most often shows these terpenes:\n${s.terpenes.map((t) => `- ${link(t)}`).join("\n")}`,
    s.effects.length ? `Those are often described as ${list(s.effects.slice(0, 5)).toLowerCase()}.` : "",
    mine.length ? `**${list(mine)}** ${mine.length > 1 ? "are" : "is"} in your Terpene Profile, so this one could be worth a try.` : "",
    "That comes from lab results and members' logs. Growers and batches vary, and so do people, so check the label and [log how it felt](/journal/new) for you.",
  ].filter(Boolean).join("\n\n");
}

// ---------- Putting it together ----------

const SURE = 0.62;
const VERY_SURE = 0.85;

export async function freeAnswer(turns: ChatTurn[], look: Lookups): Promise<FreeAnswer> {
  const question = turns.at(-1)?.text ?? "";
  const yes = (text: string): FreeAnswer => ({ sure: true, text });
  const safety = safetyAnswer(question);
  if (safety) return yes(safety);

  const q = plain(question);
  const best = bestAnswers(question);
  const top = best[0];
  if (top?.score >= VERY_SURE) return yes(ANSWERS[top.answer].say);
  if (/\b(my|mine) (top |favorite |own )?terp|\bterp\w* (for|suit|fit|match)\w* me\b/.test(q) && !/\b(profile|weed|label|change)\b/.test(q)) return yes(myTerpenes(look.library));

  let found = terpenesIn(question, look.library);
  // "What does it smell like?" right after asking about limonene.
  if (!found.length && rawWords(question).length <= 8 && /\b(it|its|that|this one|them|those)\b/.test(q)) {
    const before = turns.filter((t) => t.role === "user").at(-2);
    if (before) found = terpenesIn(before.text, look.library);
  }
  if (found.length) return yes(await terpeneAnswer(question, found, look));

  // A strain's name beats a loose match, so "Lemon Haze" isn't read as a question about lemon smells.
  for (const name of strainNames(question)) {
    const strain = await look.strain(name);
    if (strain) return yes(strainAnswer(strain, look.library));
  }
  const feeling = feelingAnswer(question, look.library);
  if (feeling) return yes(feeling);
  if (top?.score >= SURE) return yes(ANSWERS[top.answer].say);

  const related = best.filter((b) => b.score >= Math.max(0.25, (top?.score ?? 0) * 0.6)).slice(0, 3).map((b) => title(b.answer));
  return { sure: false, related: related.length ? related : ["What can you help with?", "What are terpenes?", "What is this site?"].map((t) => title(bestAnswers(t)[0].answer)) };
}
