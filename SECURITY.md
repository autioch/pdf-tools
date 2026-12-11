# Security

pdf.jakub.page runs entirely in the browser: files are read and processed on the visitor's
device and never sent anywhere. The Content Security Policy in `netlify.toml`
(`connect-src 'self'`) blocks requests to other hosts. A way to make the page send file
contents, names or anything about them off the device is a vulnerability, as is anything that
gets around the CSP or runs code from a file.

## Reporting a vulnerability

Report it privately through
[GitHub's security advisories](https://github.com/autioch/pdf-tools/security/advisories/new)
for this repository. Please don't open a public issue with the details.

If that page doesn't offer a way to report, open an issue that only asks for a private contact,
without describing the problem.

Reports in English or Polish are welcome. There is no bug bounty.

## Supported versions

Only the live site and the `main` branch get fixes.
