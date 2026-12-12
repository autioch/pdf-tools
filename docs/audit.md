# Audit against standards

The project checked against public checklists that fit a static, client-only web app that
handles private files. Each gap names its `BACKLOG.md` item; "n/a" says why a check doesn't
apply. The state these checks start from: [state.md](state.md).

## HTTP headers (Mozilla HTTP Observatory, OWASP Secure Headers)

Met: a strict CSP without `'unsafe-inline'` or `'unsafe-eval'`, `frame-ancestors 'none'`,
`object-src 'none'`, `base-uri 'self'`, `form-action 'none'`, HSTS for two years with
subdomains, `nosniff`, `Referrer-Policy: no-referrer`, a Permissions-Policy, COOP, COEP and
CORP. No HSTS preload, by choice ([decisions.md](decisions.md)).

Gaps:

- `worker-src` allows `blob:`. Our workers load from `/_astro/`, and tesseract.js is set up not
  to use a `blob:` worker (`src/lib/ocr/recognizer.ts`), so nothing seems to need it. Every
  allowance the CSP doesn't need weakens the promise: **S8**.
- No Trusted Types. The code never writes HTML from strings (`CLAUDE.md` § Conventions);
  `require-trusted-types-for 'script'` would make the browser enforce that: **S9**.
- The headers are tested against `dist/` with `scripts/serve-dist.mjs`, never against
  production. A Netlify setting or a change to the build could serve different headers without
  any check failing: **Q16**.

## Application security (OWASP ASVS 5.0, level 1)

Most of ASVS is about accounts, sessions, APIs and server-side storage, which the site doesn't
have: n/a. What applies to a page that parses untrusted files:

- Untrusted input is parsed off the main thread, by maintained libraries, with size limits
  (D8), active content removed (D9) and file types detected by content. Met.
- No user-controlled HTML (`textContent` and templates only). Met; S9 would enforce it.
- No secrets in the client, no client-side storage of user data. Met.
- Dependencies are tracked and scanned ([supply-chain.md](supply-chain.md)). Met.
- Fuzzing of the PDF parsing isn't done; the libraries do the parsing, and the corpus covers
  real-world files. Accepted.

## Repository and supply chain (OpenSSF Scorecard)

Met by the setup in [supply-chain.md](supply-chain.md): branch protection, CI on every PR,
SAST (CodeQL), pinned dependencies and actions, read-only tokens, Dependabot, a security policy,
a licence, active upkeep. Scorecard's "Code-Review" check fails by design: one maintainer merges
their own PRs. Signed releases and packaging: n/a, nothing is released as a package.

Gap: the score isn't measured or shown. A Scorecard workflow and badge is cheap evidence for a
sceptical reader and for the portfolio: **Q15** (needs a new allowed action, maintainer).

## Community health (GitHub community profile, 57%)

- Issue template: missing. Visitors filing a bug about a PDF will attach the PDF, and their
  private file then sits in a public issue. A template that says not to, and asks for a
  shareable sample instead, belongs to the same promise: **Q14**.
- Repository description, homepage and topics: stale or missing; they wait for the name (T1).
- Contributing guide and code of conduct: n/a for a one-person project that doesn't seek
  contributors; `CLAUDE.md` serves as the contributing guide.

## Privacy law (GDPR art. 13, Polish law on electronic services)

The site processes personal data in one place: Netlify's request logs (IP address, user agent,
time). The site's owner is the controller of that data and Netlify the processor. The Privacy
page says what Netlify receives but leaves out what article 13 requires: who the controller is
and how to contact them, the purpose and legal basis (legitimate interest, art. 6(1)(f)), how
long Netlify keeps the logs, the transfer to the US and its basis (Netlify lists itself under the
EU-US Data Privacy Framework), and the visitor's rights, including a complaint to the Polish
supervisory authority (UODO): **S10**. Whether Netlify's data processing terms cover the free
plan is for the maintainer to confirm in the account (S10).

The Polish act on providing services by electronic means (art. 8) requires a provider of an
online service to publish terms of use; a free tool without accounts is likely covered. A short
page also states that the output comes without warranty: the MIT licence covers the code, not
the use of the site: **S12**.

Cookie consent (ePrivacy): n/a, the site stores nothing on the device except the offline copy
of its own files, which is strictly necessary for a feature the visitor uses.

## Accessibility (WCAG 2.2 AA, European Accessibility Act)

The EAA covers e-commerce and listed services, and exempts micro-enterprises: n/a. WCAG 2.2 AA
is the standard the site holds itself to. Met by automated checks: axe on every page and state,
Lighthouse accessibility 1, keyboard flow and focus in the E2E specs.

Gap: automated tools catch only part of WCAG. No pass with a real screen reader is recorded
(NVDA with Firefox, VoiceOver with Safari on iOS). It belongs after the redesign changes the
markup: **Q13**.

## Installable app and offline (web.dev PWA checklist)

Met: manifest with icons, service worker, works offline, install flow tested
(`e2e/install.spec.ts`, `e2e/offline.spec.ts`). Why the domain is fixed (D26): an installed app and its offline
cache belong to the origin, so moving to another domain later leaves installed copies behind.

## Operations

Not visible from the repository, so the maintainer checks them: **S11**.

- Two-factor authentication on GitHub, Netlify and the domain registrar. Each of those accounts
  can change what the site serves, so each is part of the promise.
- `jakub.page` renews automatically, with a working payment method.
- Netlify: who can deploy; whether deploy previews build pull requests from forks; no snippet
  injection or analytics turned on in the site settings.
- If the project stops being maintained, the static site keeps working; the risk is
  dependencies with known holes. Dependabot keeps opening PRs, and nothing merges unattended.
