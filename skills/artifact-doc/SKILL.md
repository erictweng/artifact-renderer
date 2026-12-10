---
name: artifact-doc
description: Use when writing an artifact-renderer document. Outline first.
---

# artifact-doc

Turn sources into a document: a scrolling page of short text with playable artifacts in it, built by
`~/projects/artifact-renderer`. You choose formats and fill slots. You never write animation code, invent a format,
or invent an object.

## Steps
1. **Read the sources** the user names (repo, README, notes). Every name and number on the page must come from
   them. If the sources do not say it, it does not go on the page.
2. **See what the library has:** `cd ~/projects/artifact-renderer && node bin/ar.mjs formats --json`. That lists
   every format with its slots and limits, and every object. That list is all there is.
3. **Draft an outline and stop.** One line per section:
   `N. <heading>: <the one point this section makes> → <format id, or "text only">`
   - 3 to 6 sections. Each artifact must show something the text cannot; if it only decorates, make it text only.
   - If a section needs a picture and no format fits, write `→ NO FORMAT FITS: <what it would need>` and stop
     there. Do not bend a format into something it is not.
   - Post the outline and wait. Do not write the document until the user approves or edits it.
4. **Write `<name>.doc.md`** (format below) next to the user's project or in `examples/docs/`.
5. **Check, then build:**
   `node bin/ar.mjs doc <file> --check-only` (milliseconds; fix every line it names), then
   `node bin/ar.mjs doc <file> --out <dir>`. The build renders each artifact and tries the page in a browser at
   desktop and phone width.
6. **Fix failures by changing slots or text only.** If the build says text is too long, shorten the text. If it
   still fails after two tries on one artifact, make that section text only and say so.
7. **Report:** the page path, a preview command (`node bin/ar.mjs serve <dir>`), each artifact's format, and
   anything you left out or marked illustrative.

## Document format
A document is a text file. See `examples/docs/pi-weather-station.doc.md` for a complete one.

- First line: `# Title`.
- Sections: `## Heading`. No deeper headings.
- Paragraphs are separated by a blank line. Inline: `**bold**`, backtick code, `[text](https://link)`. No HTML;
  anything that looks like a tag is shown as typed.
- Lists: lines starting with `- `.
- An artifact is a fenced block whose opening line is three backticks, the word `artifact`, and a short id
  (lowercase letters, digits, dashes; unique in the file). Its body is one storyboard as JSON:
  `{ "format": "<format id>", "slots": { "<slot>": { "value": "..." } } }`

## Slot rules
- `{ "value": ... }` for something the sources state. Add `"source": "<where>"` when you can point at it.
- `{ "value": ..., "illustrative": true }` for anything made up to show the idea (an example command, sample
  output, an invented split). The format's caption slot must then be filled and must say so.
- Respect every `maxLength`. Count before you write; the checker counts too.
- Hover details (`*_detail` slots) should say something the picture does not. Leave them out rather than repeat
  the label.
- `breakdown` takes an `object` from the library. If the object the user wants is not there, build it first by
  following `skills/artifact/SKILL.md` (look up, source every line, check, render), then use it here.

## Writing
- Short. Two or three sentences per section, plain words, one idea each.
- The text sets up the artifact; the artifact shows it. Do not describe the animation.
- Say what the reader can do ("hover a part", "drag to turn it") once, near the first artifact that supports it.

## Never
- Never write HTML, JavaScript or CSS into a document.
- Never state a number, name or claim the sources do not contain.
- Never skip the outline approval.
