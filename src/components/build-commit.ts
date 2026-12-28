import { execFileSync } from 'node:child_process';

const FULL_SHA = /^[0-9a-f]{40}$/;

/**
 * The commit the site is built from: Netlify's `COMMIT_REF` or GitHub Actions' `GITHUB_SHA` (its
 * checkout in a container may have no `.git`), else the checkout's HEAD. Undefined
 * when neither is a full commit id, so the about page never links to a commit that doesn't exist.
 */
export const pickCommit = (
  envCommit: string | undefined,
  gitHead: () => string,
): string | undefined => {
  if (envCommit !== undefined && FULL_SHA.test(envCommit)) return envCommit;
  try {
    const head = gitHead().trim();
    return FULL_SHA.test(head) ? head : undefined;
  } catch {
    return undefined;
  }
};

/** Read once at build time. */
export const BUILD_COMMIT = pickCommit(process.env['COMMIT_REF'] ?? process.env['GITHUB_SHA'], () =>
  execFileSync('git', ['rev-parse', 'HEAD'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }),
);
