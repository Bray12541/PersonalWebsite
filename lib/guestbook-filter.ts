// Built-in guestbook filter: free, instant, runs before anything is stored.
// "reject" is shown to the visitor so they can fix the message; "hold" keeps
// it off the page until the owner approves it; "allow" passes it on (to the AI
// check, when one is configured).

export type FilterVerdict =
  | { action: "allow" }
  | { action: "hold"; reason: string }
  | { action: "reject"; reason: string; message: string };

// Hate slurs: always rejected. Short words match whole tokens only (so
// "spicy" or "raccoon" are fine); longer roots also match as prefixes.
const SLUR_EXACT = [
  "fag", "fags", "kike", "kikes", "chink", "chinks", "spic", "spics", "gook",
  "gooks", "coon", "coons", "paki", "pakis", "nigga", "niggas", "tranny",
  "trannies", "beaner", "beaners", "wetback", "wetbacks", "raghead",
  "towelhead", "dyke", "dykes",
];
const SLUR_PREFIX = ["nigger", "nigg", "faggot", "faggit", "retard"];

// Strong profanity and abuse: held for review (or judged by the AI check).
const PROFANITY_EXACT = [
  "cock", "cocks", "dick", "dicks", "dickhead", "rape", "raped", "rapist",
  "nude", "nudes", "fk", "fck", "stfu",
];
const PROFANITY_PREFIX = [
  "fuck", "fuk", "shit", "bitch", "cunt", "whore", "slut", "pussy",
  "bastard", "motherf", "asshole", "porn",
];
const ABUSE_PHRASES = ["kys", "kill yourself", "killyourself", "go die", "neck yourself"];

const LEET: Record<string, string> = {
  "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b",
  "@": "a", "$": "s", "!": "i", "|": "i", "+": "t",
};

/** Lower-case, undo look-alike tricks and squeeze stretched letters. */
export function normalizeForFilter(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ​-‏⁠﻿]/g, "")
    .toLowerCase()
    .replace(/[0134578@$!|+]/g, (char) => LEET[char] ?? char)
    .replace(/([a-z])\1{2,}/g, "$1$1");
}

/** Words, with spaced-out letters ("n i g g a") joined back together. */
function tokens(normalized: string) {
  const raw = normalized.split(/[^a-z]+/).filter(Boolean);
  const joined: string[] = [];
  let run = "";
  for (const token of raw) {
    if (token.length === 1) {
      run += token;
      continue;
    }
    if (run.length > 1) joined.push(run);
    run = "";
    joined.push(token);
  }
  if (run.length > 1) joined.push(run);
  return joined;
}

function hasWord(words: string[], exact: string[], prefixes: string[]) {
  return words.some(
    (word) =>
      exact.includes(word) ||
      prefixes.some((prefix) => word.startsWith(prefix)) ||
      // Doubled letters squeezed to two can still differ: "fuuuck" -> "fuuck".
      prefixes.some((prefix) => word.replace(/([a-z])\1/g, "$1").startsWith(prefix)),
  );
}

const EMOJI = /\p{Extended_Pictographic}/gu;
const COMBINING = /[̀-ͯ҃-҉᪰-᫿᷀-᷿⃐-⃿︠-︯]/g;

function reject(reason: string, message: string): FilterVerdict {
  return { action: "reject", reason, message };
}

export function filterGuestbookMessage(name: string, message: string): FilterVerdict {
  const text = `${name}\n${message}`;

  // Glitch ("zalgo") text: piles of combining marks on top of letters.
  const combining = (message.match(COMBINING) ?? []).length;
  if (combining > 6 && combining > message.length / 6) {
    return reject("glitch text", "Please write plain text without glitch effects.");
  }

  const letters = (message.match(/\p{L}/gu) ?? []).length;
  const emoji = (message.match(EMOJI) ?? []).length;
  if (letters < 2 && emoji === 0) {
    return reject("no words", "Write a few words for the guestbook.");
  }
  if (emoji > 12 || (emoji > 5 && emoji > letters)) {
    return reject("emoji spam", "That's a lot of emoji. Try a few words instead.");
  }

  if (/(.)\1{9,}/su.test(message.replace(/\s/g, ""))) {
    return reject("repetition", "Please don't repeat the same character over and over.");
  }

  const upper = (message.match(/\p{Lu}/gu) ?? []).length;
  if (letters >= 20 && upper / letters > 0.8) {
    return reject("shouting", "Please don't write in all caps.");
  }

  const normalized = normalizeForFilter(text);
  const words = tokens(normalized);

  const counts = new Map<string, number>();
  for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
  if ([...counts.values()].some((count) => count >= 6)) {
    return reject("repeated words", "Please don't repeat the same word over and over.");
  }

  if (hasWord(words, SLUR_EXACT, SLUR_PREFIX)) {
    return reject("slur", "That message can't be posted here.");
  }

  const spaced = ` ${words.join(" ")} `;
  if (ABUSE_PHRASES.some((phrase) => spaced.includes(` ${phrase} `))) {
    return reject("abuse", "That message can't be posted here.");
  }

  if (hasWord(words, PROFANITY_EXACT, PROFANITY_PREFIX)) {
    return { action: "hold", reason: "Strong language" };
  }

  // Keyboard mashing: long runs of consonants with no vowels ("sdfghjkl").
  if (words.some((word) => word.length >= 7 && !/[aeiouy]/.test(word))) {
    return { action: "hold", reason: "Looks like gibberish" };
  }

  return { action: "allow" };
}
