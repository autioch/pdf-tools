# Choices for the maintainer

Decisions the work after the feature set depends on, each with options and a recommendation.
The goal set by the maintainer: a portfolio project first; money only where it costs no trust
and no reputation. Facts behind these: [state.md](state.md) and [audit.md](audit.md). Once a
choice is made it moves to [decisions.md](decisions.md) and leaves this file.

The test for every option: would a sceptical visitor who reads the Privacy page and the code
find anything that contradicts it? If yes, the option is out, whatever it earns.

## Order

Positioning (D25) decides the name and domain (D26). Both feed the brief (D7), then the existing
chain: fresh-eyes review (X3), name and copy (T3, T1), redesign (X1). Money (D27), feedback
(D28) and numbers (D29) don't depend on the design and can be settled in parallel. The launch
(D30) comes last: one announcement, once the name, design and the trust fixes in
[audit.md](audit.md) are live. Refactoring and speed aren't a phase: `npm run tidy` is at 0 and
budgets hold; T5 goes with X1.

## D25 Positioning

BentoPDF does the same in the browser with 100+ tools, and dozens of closed sites make the same
claim, so "runs in your browser" alone isn't a difference ([competitors.md](competitors.md)).

- **A. The careful one** (recommended): fewer tools, each checked with qpdf and pdf.js; a
  privacy promise the visitor can verify (CSP, offline test, no analytics at all, MIT);
  accessible output (tags kept); claims only the code guarantees (D21). Fits a portfolio: it
  shows judgment, not volume. Add-on: a self-hosting guide for organizations that want their
  own copy under MIT with no outside hosts (Q17).
- **B. Feature race**: compete on the number of tools. Contradicts the closed feature set and
  the scope rules in [decisions.md](decisions.md).
- **C. No positioning**: a personal tool that happens to be public. Then D30 is moot.

## D26 Name and domain

Feeds D7 and T3. A domain change after launch breaks links, search ranking, installed apps and
their offline caches, so this is the one choice that should be final before D30.

- **A. Own name on `jakub.page`** (recommended): e.g. `<name>.jakub.page`. Ties the work to its
  author, which is the point of a portfolio; no cost; personal trust ("a person made this").
- **B. Own name and own domain**: easier to remember and share; a yearly fee, a trademark search
  and one more account to secure (S11).
- **C. Keep "PDF Tools"**: generic, can't be found by name, and close to many other sites.

## D27 Money

What fits the promise and what doesn't:

| Option                                        | Trust | Expected income | Verdict                       |
| --------------------------------------------- | ----- | --------------- | ----------------------------- |
| Nothing                                       | full  | none            | the baseline                  |
| A donation link on About (plain link, no JS)  | full  | small, irregular | recommended, after the launch |
| A company sponsor's name on About             | some  | unpredictable   | only one that fits the values |
| Paid "pro" version or features                | low   | small           | out: About says no paid version, and it splits the tool |
| Ads, affiliate links, selling data            | none  | small           | out                           |
| Indirect: work, consulting, talks             | full  | the real value  | what a portfolio is for       |

Recommendation: the site's value is indirect (D25 A makes it a showcase). One donation link,
GitHub Sponsors or similar, on About and the README only: never in the tool, never a prompt or a
counter. Before turning it on, check with an accountant how donations to a private person are
taxed in Poland. The Privacy page then says what the donation platform sees (only those who
click).

## D28 Feedback

- **A. GitHub issues plus an email address** (recommended): the address is also the contact
  that S10 requires, so one alias does both. Issues get a template that warns against attaching
  private files (Q14).
- **B. A form on the site**: sends data off the page, needs `connect-src` loosened or a server.
  Out.
- **C. GitHub Discussions**: one more place to watch; issues are enough at this size.

## D29 Numbers

Knowing whether anyone uses the site, without watching them:

- **A. No analytics in the page, ever** (recommended, codified in [decisions.md](decisions.md)
  once chosen). No script, no pixel, no event counting, self-hosted or not: it would contradict
  the Privacy page and the CSP's purpose.
- **B. Search Console**: verified once by DNS, no code on the site; shows how people find it.
  Recommended; it adds nothing to what the visitor's browser does.
- **C. Netlify's server-side analytics**: counts from the request logs Netlify keeps anyway, no
  script, no cookie; a paid add-on. Optional. If used, the Privacy page says so.
- **D. Proxies**: GitHub stars, issues, links from other sites. Free, and enough for a
  portfolio.

## D30 Launch

After D25, D26, X1 and the trust fixes (S8, S10, S11, S12, Q14, Q16). One post, written by the
maintainer, on the places where sceptical readers are: Hacker News (Show HN), Reddit
(r/privacy, r/opensource, r/pdf), AlternativeTo as an alternative to the upload-based sites, and
Polish communities. The post leads with how to verify the claim, not with the claim. Product
Hunt and paid promotion don't fit the audience.

## D31 Languages

- **A. English only** (recommended): one set of copy and tests; Polish readers of tech
  communities read English.
- **B. English and Polish**: doubles every visitor-facing text and its E2E checks, and the
  pages need routes per language. Worth it only if feedback asks for it.

## No separate specification

The specification exists in pieces that are tested: `public/llms.txt` (what it does),
`/not-supported/` (what it doesn't), `/how-it-works/` (how), [decisions.md](decisions.md) (why)
and the E2E specs (that it works). A further document would drift from them.
