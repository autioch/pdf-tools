# Supply-chain checks

What guards the code and packages the site is built from, and what to do when a check flags
something that isn't a real problem.

| Check                     | Where                                     | Fails when                                                     |
| ------------------------- | ----------------------------------------- | -------------------------------------------------------------- |
| Lockfile sources          | `npm run sources` (in `verify`)           | a package isn't from `https://registry.npmjs.org/` with sha512 |
| Registry signatures       | `npm audit signatures` (CI `verify` job)  | a package's registry signature or attestation doesn't verify   |
| Runtime advisories        | `npm audit --omit=dev --audit-level=high` | a shipped package has a high or critical advisory              |
| OSV-Scanner               | `security.yml`, PRs, main, weekly         | a PR adds a package version with a known vulnerability         |
| CodeQL (JS/TS, workflows) | `security.yml`, PRs, main, weekly         | a new high or critical finding (GitHub's default threshold)    |
| Pinned actions            | `npm run sources` (in `verify`)           | a workflow `uses:` a tag instead of a full commit SHA          |
| Dependabot                | `.github/dependabot.yml`, weekly          | opens PRs; it doesn't block anything                           |

Findings from OSV-Scanner and CodeQL show up under the repository's Security tab, Code scanning.

## Accepting a false positive

Only after reading the advisory or finding and confirming our code can't reach the problem.
Write down why, where the work lives, with a date to look again.

- **OSV-Scanner**: add the ID to `osv-scanner.toml` at the repository root (create it the first
  time) with a reason and an expiry, so it comes back:

  ```toml
  [[IgnoredVulns]]
  id = "GHSA-xxxx-xxxx-xxxx"
  ignoreUntil = 2027-03-01
  reason = "Only in the dev server's file watcher; never shipped or run in CI on untrusted input."
  ```

- **CodeQL**: dismiss the alert in Security > Code scanning as "False positive" or "Used in
  tests" with a comment saying why. For a pattern that keeps coming back, exclude the query or
  path in `.github/codeql.yml` with a comment instead.
- **npm audit signatures**: never skip or allow-list it. `EMISSINGSIGNATUREKEY` on a package that
  verifies locally is a stale key list from the registry's CDN (seen after npm's key rotation on
  2026-12-09); CI retries once after 30 s. If it fails twice, check
  `https://registry.npmjs.org/-/npm/v1/keys` before anything else.
- **npm audit** (runtime): don't silence it. Update or replace the package; if no fix exists and
  the code path is unreachable, record the decision in `docs/research.md` and add an `overrides`
  entry only once a fixed version exists.

## Adding a GitHub Action

Pin it to a full commit SHA with the version in a comment
(`uses: owner/action@<40-character sha> # v1.2.3`). Find the SHA of a tag with
`git ls-remote --tags https://github.com/owner/action`; for an annotated tag use the `^{}` line.
Dependabot keeps the pins current.
