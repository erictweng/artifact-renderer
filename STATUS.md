# Status

**2026-12-12 — M14 (library lookup forgives typing) built; PR waiting on Eric.** M0–M13 merged (PRs #1–#14). See docs/M14.md.
Eric dropped the first portfolio page on 2026-12-10; the goal is now "name a thing or a system, get an artifact".

- Objects on demand (`objects/`, `breakdown` format): two levels, sourced facts, outlines and turned profiles,
  finishes. Library: Raspberry Pi, Tesla Roadster 2008, Tesla Roadster 2026, Nintendo Switch OLED, Game Boy;
  through the M12 check: PlayStation 5 (88%), Raspberry Pi 5 (90%), Tesla Model 3 (90%), Nintendo DS Lite (80%).
- Draft mode (M10): `ar draft "<thing>"` puts a new object on screen in ~20-60 s from the model's own
  knowledge (marked unchecked). Library hits: 0.1 s.
- Check first (M12): drafts wait in `pending/`; a worker sources every line, `ar` opens every source and scores it.
  80%+ with no line under 50% goes into the library; anything else is held for a person (`ar review`, studio Review).
- Studio (M11): `ar studio` (Tailscale :4593). Type a thing; the first system is on screen in ~4-7 s and the
  whole object in ~17-26 s, drawn while the model writes it.
- Systems on demand (`systems/`, `flow` format, M8): up to 10 steps with forks, loops and skips, laid out
  automatically in one or two rows; a step can open into 10 of its own. Sources can be files in a repo at a
  commit, and `ar system <id> --verify` checks they exist and whether the repo has moved since.
  Library: Zoro (Prepare opens into 10 steps), Nineteenth invite cascade, the artifact skill itself, fitness tracker.
- Self-checks before render: flow stops on `text_does_not_fit`; breakdown warns `part_hidden` naming the part in front.
- `skills/artifact/SKILL.md`: object → breakdown; system → flow (drawing for one three-step idea, terminal for a
  command); 3D diagram only when asked. Reuse the library first.
- Measured once: Nineteenth, opening the repo to a verified system file in 37 s, render 8.5-11.7 s.
- Library lookup (M14): "gameboy", "a Game Boy", "ps5" find what is stored; "Game Boy Color" or "PS5 Digital" do not.
- 135 tests pass (`npm test`, about 7 minutes).

Not done / not verified
- Cold runs (M9): fresh agents ran the skill from a prompt alone. Reuse 69 s; a new system 6.3 min; a new object
  13.4 min. Research is the slow part, not the render. Only one prompt per path, all picked by the agent.
- A system whose code is not in git (for example `hsub`) cannot cite its files yet.
- The Roadsters' inner sizes and positions are guesses (listed in their `notes`).
- Nothing has run on a real phone or in Safari (open since M2). No export has run inside a real Claude artifact (open since M3).

Known gaps
- Text inside an artifact is about 7 px tall on a 390 px-wide phone.
- Crowded flow levels (stacks in two rows) have small boxes: notes must stay around 16 characters.
- Lane labels for several loops sit close together in the gap between rows.
