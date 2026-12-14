# Contributing

Thanks for looking. This is a one-person project, so a short note on what helps.

## Bugs

[Open an issue](https://github.com/autioch/pdf-tools/issues/new/choose) with the browser, what
you did and what happened. Don’t attach your own files: issues are public. If a file triggers
the bug, say what kind of file it is (a scan, a form, a file from a given program) or find a public
one that does the same.

A security problem, such as anything that could send a file off the device or get around the
CSP, goes through a [private advisory](https://github.com/autioch/pdf-tools/security/advisories/new),
not an issue ([`SECURITY.md`](SECURITY.md)).

## Ideas

The set of tools is complete. The site organizes PDFs and doesn’t write on them, and it converts
only to images and text. Before asking for a tool, check
[what it doesn’t do, and why](https://pdf.jakub.page/not-supported/). An idea that makes an
existing job better is welcome as an issue; please open one before writing code, so neither of
us spends time on a change that won’t be merged.

## Pull requests

- One change per pull request, discussed in an issue first unless it’s a small fix.
- Run `npm run verify` before pushing; CI runs it again with end-to-end tests in Chromium,
  Firefox and WebKit, and Lighthouse.
- Conventions and architecture: [`CLAUDE.md`](CLAUDE.md). Decisions and their reasons:
  [`docs/decisions.md`](docs/decisions.md).
- A change that would let anything leave the device, load code from another site or loosen the
  CSP in [`netlify.toml`](netlify.toml) won’t be merged.
- A change visitors can see adds a line to [`CHANGELOG.md`](CHANGELOG.md).

By contributing you agree that your work is released under the [MIT license](LICENSE).
