// Does a request ("Draw me a gameboy") ask for a thing by this name ("Nintendo Game Boy (DMG-01)")?
// Used to reuse the library and to find a draft already waiting for its check, so one thing is never stored twice.
//
// Rules, each with the case that needed it:
//  - every word of the name outside brackets, in the same order, other words may sit between them
//    ("show me a Raspberry Pi 4 Model B broken down" → "Raspberry Pi 4 Model B")
//  - two neighbouring name words may be typed as one ("gameboy", "playstation5")
//  - a year inside brackets must be said somewhere; other bracketed words need not be
//    ("Tesla Roadster 2026" → "Tesla Roadster (2026 reveal)"; "Game Boy" → "Game Boy (DMG-01)")
//  - a leading brand may be left out when the name has three or more words ("Game Boy" → "Nintendo Game Boy")
//  - a variant word the name does not have means a different thing ("Game Boy Color", "PS5 Digital")
//  - the id with its dashes left out counts as the name ("ps5")

export const words = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);
const YEAR = /^(19|20)\d\d$/;
const VARIANTS = new Set(["color", "colour", "advance", "pocket", "micro", "lite", "mini", "max", "pro", "plus",
  "slim", "xl", "ultra", "air", "oled", "se", "sp", "digital", "deluxe", "jr", "junior", "zero", "compute"]);

const outside = (name) => words(String(name).replace(/\([^)]*\)/g, " "));
const bracketYears = (name) => words((String(name).match(/\([^)]*\)/g) || []).join(" ")).filter((w) => YEAR.test(w));

// the name words appear in order in the request; a pair may be joined into one word
function inOrder(need, asked) {
  let j = 0;
  for (let i = 0; i < need.length; i++) {
    const joined = i + 1 < need.length ? need[i] + need[i + 1] : null;
    while (j < asked.length && asked[j] !== need[i] && asked[j] !== joined) j++;
    if (j === asked.length) return false;
    if (asked[j] === joined) i++;
    j++;
  }
  return true;
}

export function asksFor(thing, name, id = "") {
  const asked = words(thing), want = new Set(asked), all = new Set(words(name));
  for (const w of want) if (VARIANTS.has(w) && !all.has(w)) return false;
  if (id && want.has(id.replace(/-/g, ""))) return true;
  if (!bracketYears(name).every((y) => want.has(y))) return false;
  const need = outside(name);
  if (!need.length) return false;
  return inOrder(need, asked) || (need.length >= 3 && inOrder(need.slice(1), asked));
}
