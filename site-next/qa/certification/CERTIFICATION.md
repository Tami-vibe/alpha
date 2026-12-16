# QA certification batch — PARTIAL PASS, NOT CERTIFIED

## Root cause and fix

jsdom 31 omits Range.prototype.getClientRects (verified undefined); Chrome provides it (verified function). The application uses it legitimately to measure rendered text protection. Only tests/controller.test.ts changed: deterministic DOMRect geometry mock, assertion that measurement executes, and assertion that the measured rectangle plus safety padding is actually cleared. All prior assertions preserved. No production design or animation changes.

## Results

- npm test: 13 PASS, 0 FAIL. Includes reduced-motion burst suppression, decoration removal, cursor cleanup, drag/click distinction and full destroy cleanup.
- site-next TypeScript check: PASS.
- Real Chrome reduced-motion emulation enabled via DevTools command and matchMedia confirmed true in every case below.
- 48/48 direct-route captures: fonts loaded, native Range API present, no opacity-zero heading/data-reveal/data-fade copy, no document horizontal overflow, no broken completed img elements.
- Full-page screenshots saved at all three sizes, including footer links. These were overview-reviewed along with footer crops. This is not a full readable-text/clipping certification of every individual section.
- Browser preference was emulated on a dedicated test tab only; normal-motion rendering was measured in the preceding batch.

## Coverage

| Route | 1440×900 | 768×1024 | 390×844 |
|---|---|---|---|
| / | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |
| /capabilities/ | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |
| /technology/ | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |
| /approach/ | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |
| /company/ | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |
| /institutions/ | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |
| /data-security/ | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |
| /accessibility/ | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |
| /colophon/ | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |
| /privacy/ | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |
| /cookies/ | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |
| /products/ | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |
| /investors/ | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |
| /contact/ | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |
| /brand-identity/ | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |
| /experiments/cinematic-hero/ | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow | PASS reduced-motion visibility/overflow |

/engineering/ is a redirect alias, verified in the preceding audit, not an additional rendered page. Slashless redirects are not separately repeated in this batch. All configured unique Vite page entries included: Home, 14 secondary/editorial pages, cinematic study.

## Remaining defects / verification blockers

1. Long-page full captures show blank black footer-art regions; short pages show the wordmark. initializeFooter uses IntersectionObserver, so offscreen capture is not sufficient to establish an application defect. Attempt to focus/visit footer timed out. Must scroll and recapture footer artwork in the next batch. Do not redesign or remove the reserved region based on these captures.
2. Reduced-motion visibility checks pass, but frame-to-frame verification of every canvas/experimental animation is incomplete. Cannot certify all motion accessibility yet.
3. Full-page overviews show deliberate large study/identity bands and legal placeholder whitespace. No new design changes made. Detailed readable-scale clipping and hierarchy review remains incomplete, especially long Home/Colophon/Brand Identity pages.
4. Contact still has the existing explicit disconnected-service notice; Privacy/Cookies still contain placeholder legal content. These remain release-readiness limitations, not newly introduced CSS defects.
5. Final viewport reset and test-tab cleanup must be confirmed after browser runtime reset on the timed-out footer action.

## Next bounded batch

Visit actual footer regions; verify renderer mounts and capture. Review long pages in readable viewport segments at all widths; identify clipping with bounding boxes and text ranges. Verify canvas frame stability and reduced-motion controls on interactive studies. Reset browser overrides and close test tabs. No redesign authorized.
