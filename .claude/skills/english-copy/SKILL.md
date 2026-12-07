---
name: english-copy
description: Write or edit visitor-facing English text for pdf.jakub.page (page copy, headings, button labels, status and error messages, meta descriptions) so it reads like a person wrote it, not a language model or a SaaS landing page. Use before writing any text that ships in src/, and to review a draft.
---

# English copy that doesn't read as AI

The site is a small, free tool. People come with a task ("I need these three PDFs as one file"),
often in a hurry and slightly suspicious of PDF websites. Text that sounds like a chatbot or a
startup landing page costs their trust, and trust is the whole point of the site. This skill
follows Wikipedia's field guide
[Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) (WikiProject AI
Cleanup), applied to interface copy. Its warning applies here too: **the signs are symptoms, not
the problem.** Scrubbing words from a hollow sentence leaves a hollow sentence. Start from what
the user needs to know, then write; check the signs last.

## 1. Before writing

- **Know what you're saying.** Every string answers one question the user has right now: what is
  this, what do I do, what happened, what next. A sentence that answers none of them ("PDF tools
  made simple") is cut, not reworded.
- **Claims must be true and checkable.** "Files never leave your device" is true because the CSP
  blocks outgoing requests; say only what the code guarantees. No "100% secure", "military-grade",
  "instant", "unlimited", no feature that doesn't exist yet. Never invent numbers, users or
  reviews.
- **Who reads it?** Someone with files in hand, not a buyer. Describe the tool; don't sell it.
- **Voice: warm and alive, like a helpful person talking, not a machine reporting.** Contractions
  ("you’re", "didn’t"), second person ("your files"), active voice, everyday phrasing ("Done!",
  "Add one more and you’re ready"). US English spelling. See § 6.
- **The other failure mode is robotic.** Over-correcting into clipped, impersonal status-speak
  ("File has been downloaded.", "Operation failed.") is as bad as marketing fluff. If a string
  sounds like a log line, rewrite it the way you’d say it to a friend at the next desk.

## 2. Words that give a model away

Avoid these, above all when two or more land close together. One alone is not a crime; a cluster
is the tell.

| Avoid                                                                                                 | Write instead                                  |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| seamless, effortless, hassle-free, with ease, in seconds, at your fingertips, simply, just            | nothing, or the actual step: "Drop files here" |
| powerful, robust, cutting-edge, state-of-the-art, blazing fast, lightweight, intuitive, sleek         | what it does: "Runs in your browser"           |
| unlock, empower, elevate, streamline, supercharge, leverage, harness, transform                       | the plain verb: merge, add, remove, save       |
| ensure, ensuring, enable, allows you to, lets you easily                                              | say the result: "Nothing is uploaded"          |
| crucial, vital, pivotal, key, essential, important, critical                                          | say why: "Encrypted files can't be merged"     |
| comprehensive, all-in-one, versatile, one-stop, everything you need                                   | list what exists                               |
| delve, navigate, journey, realm, landscape, tapestry, testament, boasts, showcase, underscore, foster | the ordinary word, or cut                      |
| furthermore, moreover, additionally, it's worth noting, notably, importantly                          | nothing, or "and", "also", a new sentence      |
| peace of mind, rest assured, worry-free, safe and secure, privacy-first (in visitor text)             | the fact: "Files stay on your device"          |
| in today's digital world, whether you're a student or a professional, look no further, say goodbye to | cut                                            |
| Oops!, Uh-oh, Whoops, Something went wrong (alone)                                                    | what failed and what to do                     |

## 3. Shapes that give a model away

- **Negative parallelism**: "It's not just a PDF merger, it's…". Say the thing once. Staccato
  slogan fragments ("No uploads. No tracking. No limits.") are the same tell; a plain list of
  true facts in one sentence is fine ("No uploads, no tracking, no ads.").
- **Rule of three**: three adjectives ("fast, free and secure"), three parallel fragments. Use a
  list of three only when there are exactly three things.
- **Trailing -ing clauses**: "Merge files locally, ensuring your privacy." Make it a separate
  sentence, or cut.
- **Inflated significance**: telling the reader it matters instead of showing it ("Your privacy is
  our top priority"). Give the fact instead.
- **Tidy endings**: a paragraph that restates itself ("In short, …", "That's it!", "Enjoy!"). End
  on the last fact.
- **Elegant variation**: cycling synonyms for one thing (files → documents → PDFs → uploads). Pick
  one word and repeat it. Fixed words: "file" (one input), "PDF" (the format), "merge" (the
  action), "merged file" (the result). Never "upload" for adding files: nothing is uploaded.
- **Uniform rhythm**: every sentence the same length and shape. Mix a short sentence with a longer
  one.
- **Chat leftovers and hedging**: "Sure!", "Great choice!", "Feel free to…", "Don't worry, …",
  "Please note that…". Cut.
- **Promises about the future**: "coming soon", "more tools on the way", "stay tuned". The site
  reads as finished; unreleased tools don't exist on the page.
- **Marketing scaffolding**: hero taglines, "Why choose us?", feature grids with icons for three
  sentences, testimonials. Not here.

## 4. Typography and markup

- **Dashes**: the em dash (—) is the single loudest tell. Don't use it in visitor text. A full
  stop, comma, colon or brackets do the job. Ranges use an en dash without spaces: "2–3 pages".
- **Quotes and apostrophes**: typographic in visible text: ’ “ ” (“doesn’t”, not "doesn't"). This
  includes strings set from TypeScript.
- **Sentence case** for headings, buttons and labels: "Merge PDF files", not "Merge PDF Files".
- **Exclamation marks**: at most one, and only for a real moment of success ("Done! …"). Never in
  errors, headings or running text.
- No emoji, no bold for emphasis in running text, no bold run-in labels on list items.
- **Ellipsis** (…) only for an ongoing action: "Merging…", "Checking files…".
- **Numbers**: digits ("3 files"), units with a space ("1.5 MB"), pluralize correctly ("1 page").
  Use the helpers in `@shared` (`formatBytes`, `pluralize`).

## 5. Interface copy

- **Buttons**: a verb, plus a noun when needed: "Merge PDFs", "Clear all", "Remove". Not "Submit",
  "OK", "Click here", "Let’s go".
- **Labels** name the thing: "Output file name". Placeholders show an example value, never an
  instruction that disappears on typing.
- **Status messages** (`role="status"`) say what is happening or what happened, with the specific
  object, in a friendly voice: "Merging 3 files…", "Done! combined.pdf is in your downloads."
- **Error messages**: what went wrong, for which file, and what to do, in that order and without
  blame: "“report.pdf” is password-protected. Remove the password and add it again." Never only
  "Error" or "Invalid file".
- **Empty states and hints** tell the next action, encouragingly: "Add one more PDF and you’re
  ready to merge."
- **Accessible names** (`aria-label`) follow the same rules and include the object:
  "Remove: report.pdf".
- **Meta descriptions**: one or two plain sentences about what the page does. No keyword lists.

## 6. What human text has

- Plain verbs: add, drop, choose, merge, remove, save, move.
- Concrete nouns and numbers: "2 files · 5 pages", "1.5 MB".
- Ordinary connectives: "and", "but", "so", "then".
- Short strings. A button is 1–3 words, a status line one sentence, an explanation two or three.
- Warmth from specifics and tone, not adjectives: "This happens on your device, so big files may
  take a moment." reads human; "Your secure, private processing is underway" doesn’t.
- A light touch of personality is welcome where it costs nothing: "right here in your browser",
  "find the troublemaker". One per screen, never in a way that hides the information.

## 7. Check before committing

Read every new or changed string against this list, then once more as the user with files in
hand:

1. Every sentence answers what/what to do/what happened/what next. Any that don't → cut.
2. Every claim (privacy, speed, limits) is guaranteed by the code today.
3. Search the draft for the table in § 2 and the shapes in § 3; more than one hit in a block →
   rewrite the block, don't swap words.
4. Em dashes: zero. Exclamation marks: at most one, on success. Quotes and apostrophes:
   typographic.
5. Read it aloud: does it sound like a person (good) or a log line or a brochure (rewrite)?
6. Same word for the same thing everywhere (§ 3, elegant variation).
7. Errors name the file and the next step.
8. Read the last sentence of each block: does it restate the block? → delete it.

No check makes a text human by itself. If after the checks it still reads like a brochure, the
problem is in step 1: there was nothing the user needed to know.
