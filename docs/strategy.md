# Choices for the maintainer

Decisions the work after the feature set depends on, each with options and a recommendation.
The goal set by the maintainer: a portfolio project first; money only where it costs no trust
and no reputation. Facts behind these: [state.md](state.md) and [audit.md](audit.md). Once a
choice is made it moves to [decisions.md](decisions.md) and leaves this file.

The test for every option: would a sceptical visitor who reads the Privacy page and the code
find anything that contradicts it? If yes, the option is out, whatever it earns.

## Order

Positioning (D25), the domain (D26), money (D27), numbers (D29) and languages (D31) are decided
([decisions.md](decisions.md)). The second version of the interface is built on its own branch
while `main` takes only fixes (D37), to the layout and look the maintainer set (D38): the open
design questions and the name, the build (X1), a test with people (X7), the logo and name on
the site (X8, T1), then it replaces the first version (X11). The copy (C1) and launch material
(L1) follow; the launch (D30) comes last: one announcement, once all that and the trust fixes in
[audit.md](audit.md) are live. Refactoring and speed aren't a phase: `npm run tidy` is at 0 and
budgets hold; T5 goes with X1.

## D30 Launch

After X1 and the trust fixes (S8, S10, S11, S12, Q14, Q16). One post, written by the
maintainer, on the places where sceptical readers are: Hacker News (Show HN), Reddit
(r/privacy, r/opensource, r/pdf), AlternativeTo as an alternative to the upload-based sites, and
Polish communities. The post leads with how to verify the claim, not with the claim. Product
Hunt and paid promotion don't fit the audience.

## Specification

What the product does: [product-spec.md](product-spec.md), with no word on how the page looks.
`public/llms.txt` is its short form for machines; `/not-supported/`, `/how-it-works/`,
[decisions.md](decisions.md) and the E2E specs hold the details and prove them. A change to what
the product does updates the specification in the same PR.
