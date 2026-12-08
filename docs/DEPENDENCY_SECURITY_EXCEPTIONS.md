# Mobile dependency security exceptions

**Reviewed:** 8 December 2026  
**Scope:** Expo SDK 54 / React Native Android build and prebuild toolchain.  
**Policy:** no broad severity or package allowlist. Only the exact advisory IDs and dependency paths below are accepted by `scripts/check-mobile-audit.mjs`.

## Accepted high-severity build-time exceptions

### `image-size`

- Package: `image-size@1.2.1`
- Dependency path: `metro@0.83.3` → `image-size`
- Advisories: GHSA-5p2g-fcmc-qvqq and GHSA-w3rx-r6r6-pgpr.
- Impact described by the advisories: malformed JXL/HEIF or ICNS image data can cause an infinite loop / event-loop denial of service.
- Exposure: Metro uses this dependency while inspecting local assets during development/build. It is not imported by ALPINOSS app source and is not shipped as application runtime code. It must not be exposed to untrusted user-supplied files in a server/runtime path.
- Remediation status: no patched npm release was identified in the reviewed registry metadata; the advisory's stated `2.0.3` fix was not published in that review.
- Acceptance: narrow temporary build-tool exception only. The audit script accepts it only when the exact advisory pair and exact lockfile node path match.

### `tar`

- Package: `tar` nested only at `node_modules/expo/node_modules/tar`.
- Advisory: GHSA-25mm-r35j-6hgm.
- Exposure: isolated to Expo SDK 54 CLI prebuild tooling. The audit script describes this as not shipped in the Android app; the exception exists because tar 8 changes the extraction API used by prebuild.
- Acceptance: narrow temporary Expo prebuild-tool exception only. The audit script accepts it only when every affected node is exactly `node_modules/expo/node_modules/tar` and the advisory ID matches. Any other `tar` path or advisory remains a blocking finding.

## Patched PostCSS

- PostCSS is pinned to `8.5.33` through the `mobile/package.json` override.
- This addresses the reviewed PostCSS source-map path traversal / file disclosure advisories in the Expo Metro build toolchain.
- The exact lockfile must continue to resolve the patched version; the audit gate must fail on any other high/critical finding.

## Lower-severity build-tool warnings

The Expo SDK 54 toolchain has reported lower-severity advisories for transitive `deepmerge`, `glob` and `minimatch` packages. These are in the Expo/Metro configuration and build-time dependency graph, not ALPINOSS's production API or shipped mobile runtime. Automatic `npm audit fix --force` could change Expo SDK major versions and risk an unreviewed React Native migration. Do not use `--force`; upgrade Expo SDK and its aligned React Native packages as a deliberate migration with complete Android rebuild and device tests.

## Revalidation checklist

- [ ] Re-run the mobile dependency audit after each Expo/Metro upgrade.
- [ ] Confirm PostCSS remains pinned to `8.5.33` in `mobile/package.json` and resolves to `8.5.33` in `mobile/package-lock.json`.
- [ ] Confirm `image-size` remains only in Metro's build-time dependency path and the two exact advisories are still the only accepted pair.
- [ ] Confirm `tar` remains only at `node_modules/expo/node_modules/tar` and only GHSA-25mm-r35j-6hgm is accepted.
- [ ] Remove each exception as soon as its advisory is fixed or the dependency path is removed.
- [ ] If the app begins accepting/processing user-provided images in a Node runtime, reassess the `image-size` exception immediately.
