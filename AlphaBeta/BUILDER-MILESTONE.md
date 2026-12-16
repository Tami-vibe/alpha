# Automotive builder milestone

The short prompt “Create a website for Rossi Autocarrozzeria in Milano.” generated a four-page Italian Automotive project. The dashboard, editor and preview use the same saved project. The published site serves revision 7, which restores the original generated composition. Revision 6 retains the acceptance edits.

## Open the project

Project root is `/Users/panda/Alpha Digital site/AlphaBeta`. The local gateway listens on port 8480. The public link opens without a login. Sign in to the dashboard as the local owner to use the editor.

| View | Verified local URL |
|---|---|
| Project in dashboard | http://app.alphabeta.localhost:8480/#project-fed8a336092b6c0af78c68732a707d0c1da34410a1d8f0d2 |
| Visual editor | http://app.alphabeta.localhost:8480/editor/fed8a336092b6c0af78c68732a707d0c1da34410a1d8f0d2 |
| Saved preview | http://app.alphabeta.localhost:8480/preview/fed8a336092b6c0af78c68732a707d0c1da34410a1d8f0d2/ |
| Published website | http://alphabeta.localhost:8480/s/fed8a336092b6c0af78c68732a707d0c1da34410a1d8f0d2/ |

If the stack has stopped, start it in Terminal and keep that window open.

```sh
cd "/Users/panda/Alpha Digital site/AlphaBeta" && python3 scripts/dev.py up
```

In a second Terminal window, open the published site.

```sh
open -a "Google Chrome" "http://alphabeta.localhost:8480/s/fed8a336092b6c0af78c68732a707d0c1da34410a1d8f0d2/"
```

## Homepage inventory

| Section | Rossi content and behavior | Editing |
|---|---|---|
| Header | Business name, city, service directory, quote form, mobile menu | Business fields, page names, visibility |
| Hero | Three original Pandino workshop photos, business name and caption, timed and manual slide changes | Heading, section label, all images and captions, original/split/centered |
| Workshop overview | Explains how to compare interventions before committing, with an illustrative workshop photo | Heading, label, body, image and alternative text |
| Services | Four labeled examples covering sheet metal, paint, dents and glass. Each opens its own detail view and carries the selected service into the quote form | Card name, summary, description, detail image, add/remove, four arrangements |
| Process | Three steps for describing the problem, preparing information and assessing the proposed work | Individual titles and descriptions, add/remove steps, row or stack |
| Gallery | Six visible images, expanding to twelve. The page identifies them as illustrations | Heading, description, images, alternative text, original or two-column |
| Location and service area | Shows Milano and indicates that the address and service area need confirmation | Business details and section copy |
| FAQ | Three working disclosures about estimates, photos and comparing proposals | Questions and answers, add/remove items, original or stacked |
| Reviews | States that verified testimonials have yet to be added | Heading, label and availability message |
| Quote and closing CTA | An invitation to prepare the vehicle details opens the quote form | Heading, body, button label and an existing destination |
| Footer | Business identity, location and availability of contact and opening information | Business fields and visibility |
| Consent | Visitor can accept or decline and retain that choice in the browser | Visibility; preference handling belongs to the recipe |

The home document has nine ordered content sections and three shared elements. The other page types are the service directory, reusable service detail and quote form. The process and FAQ address customer concerns. The overview and service descriptions explain the practical value without inventing qualifications. The existing reference project retains its separate coordinate-backed map, regional links, populated demo reviews and original ten-section homepage.

## Reuse and service boundaries

Pandino’s `Italian Auto Repair Website Template 01/src/pages/Home.tsx` supplied the composition. Its `buildAlphaShowroom.ts` and built `public/alpha` site provided the visual reference. The carrozzeria template’s service catalog supplied the bodywork categories. Generated descriptions are suggestions and avoid Pandino’s demo claims about turnaround times, warranties, insurance or ratings.

XX’s `internal/engine/assembler.go`, templates and `recipes/collection.go` supplied the section, variant and list concepts. The section catalog below records the source collections reviewed. AlphaBeta reuses its Go editor replay, React renderer, editor iframe, existing photos, fonts and components. The new section registry is shared by Go edit validation, the renderer and the editor. It limits alternatives to compositions supported by the active recipe.

The gateway serves the customer origin on 8480. Projects on 8481 owns SQLite, ownership, edit replay, history and publication. Generation on 8482 composes a document from the prompt. Rendering on 8483 owns the trusted recipe bundle and exports. The editor on 8484 serves the editing application and registry. Existing documents load their stored sections. Generation adds the new sections only to new projects.

## Verification

| Check | Result | Evidence |
|---|---|---|
| Generation | PASS | Submitted the exact prompt in the dashboard. Confirmed the name, city, four service cards, populated home sections, and unconfirmed phone, legal name and coordinates. |
| Pandino visual fidelity | PASS | The original project matched the Pandino build on desktop header and hero geometry, heading metrics, section anchors and three image filenames. Rossi retained the 712 px desktop hero, Outfit, blue accent and all three slides. |
| Editor | PASS | Selected every shared and home section. Changed hero and card text, hero and service photos, FAQ, section order, layout, palette and display font. Verified undo, save, reload, preview and restore. Validated a JPEG upload in a separate unsaved draft. |
| Layouts | PASS | Chrome rendered each of the thirteen layout choices across the hero, services, gallery, FAQ and process. The Go test restored each section’s original arrangement. |
| Responsive behavior | PASS | Checked 1440, 768 and 390 px, document overflow, heading bounds, mobile menu, mobile editor panel navigation, and selected-section settings. |
| Interactions | PASS | All four service details opened. The selected service reached the form. Required fields validated and a complete request saved locally. Gallery expanded to twelve decodable images, FAQ opened and carousel advanced. |
| Lifecycle and security | PASS | Go tests covered wrong-owner rejection, original revision immutability, concurrent edit conflicts, rollback, origin checks and tampered sessions. Chrome verified anonymous project API rejection and restored publication. |
| Failure isolation | PASS | Stopped the actual local generator and editor together. Generation and editor requests returned 503. Chrome still displayed the project dashboard and published Rossi homepage. All five services were restarted. |
| Export paths | PASS | Both live downloads returned ZIP files. Focused Go checks verified bodywork links and captions, the FAQ/process/booking fallbacks and the generated document in the HTML output. |
| Build | PASS | Go build, ten Go tests, go vet, TypeScript typecheck, Vite production build, JavaScript syntax checks and Google Chrome 158.0.8127.88. Vite reported a bundle-size advisory. |

## Screenshots

The before images show the previous builder’s Garage Aurora project. That version rejected the short Rossi prompt. The after images show the new Rossi project. The full-page capture shows the original saved composition after restoration.

| View | Before | After |
|---|---|---|
| Website | [Earlier generated site](evidence/automotive-builder/website-before.png) | [Rossi desktop](evidence/automotive-builder/website-after.png) · [Full homepage](evidence/automotive-builder/homepage-full.png) · [Mobile](evidence/automotive-builder/website-mobile.png) |
| Editor | [Earlier editor](evidence/automotive-builder/editor-before.png) | [Rossi desktop editor](evidence/automotive-builder/editor-after.png) · [Mobile properties](evidence/automotive-builder/editor-mobile.png) |

[Services and process](evidence/automotive-builder/services-process.png) · [Reference project](evidence/automotive-builder/pandino-reference.png)

## Limits

- The quote form saves the visitor’s request in that browser session. Delivery to a workshop requires a separate integration.
- The Rossi project has no confirmed street address, opening schedule, phone number, legal identity, credentials or reviews. Location uses the city alone. Review text can be edited, but the product has no verification or review-import workflow.
- Navigation, form validation and consent behavior are recipe-defined. The builder exposes supported preset layouts, media, content and a limited set of internal button destinations. It has no free-form action scripting, map-coordinate editor or consent-policy authoring tool.
- The product uses the existing local owner login over loopback HTTP. This acceptance covered local ownership and concurrency controls. Production identity, HTTPS deployment and a production security review are separate work.
- The export checks cover the existing delivery paths and generated content. A full WordPress installation/import review is outside this milestone.

## Exact files

Modified source and test files, relative to the project root.

- `automotive/src/components/CookieBanner.tsx`
- `automotive/src/components/FAQAccordion.tsx`
- `automotive/src/components/Footer.tsx`
- `automotive/src/components/GallerySection.tsx`
- `automotive/src/components/HeroSection.tsx`
- `automotive/src/components/Nav.tsx`
- `automotive/src/components/ProcessSection.tsx`
- `automotive/src/components/ServicesGrid.tsx`
- `automotive/src/lib/document.ts`
- `automotive/src/lib/sectionLayouts.css`
- `automotive/src/lib/sectionLayouts.ts`
- `automotive/src/pages/Estimate.tsx`
- `automotive/src/pages/Home.tsx`
- `automotive/src/pages/ServiceDetail.tsx`
- `automotive/src/pages/Services.tsx`
- `platform/document.go`
- `platform/editor.go`
- `platform/foundation_test.go`
- `platform/gateway.go`
- `platform/prompt.go`
- `platform/ui/app.css`
- `platform/ui/app.js`
- `platform/ui/editor.css`
- `platform/ui/editor.html`
- `platform/ui/editor.js`
- `platform/wordpress.go`
- `scripts/builder-smoke.mjs`
- `scripts/chrome-smoke.mjs`
- `scripts/editor-roundtrip.mjs`
- `scripts/package-smoke.mjs`

Created files.

- `platform/ui/sections.json`
- `BUILDER-MILESTONE.md`
- `evidence/automotive-builder/editor-after.png`
- `evidence/automotive-builder/editor-before.png`
- `evidence/automotive-builder/editor-mobile.png`
- `evidence/automotive-builder/homepage-full.png`
- `evidence/automotive-builder/pandino-reference.png`
- `evidence/automotive-builder/services-process.png`
- `evidence/automotive-builder/website-after.png`
- `evidence/automotive-builder/website-before.png`
- `evidence/automotive-builder/website-mobile.png`

Local build outputs, browser smoke captures and the Rossi QA project live under the existing ignored runtime directories.

## XX catalog inspected

The following source variants come from the active catalog, cinematic collection and floating header in `recipes/recipe.go` and `recipes/cinematic.go`. Template families for concerns, trust, pricing, promotion, legal content and error pages were also checked against the requested homepage scope.

| Family | Source layout variants |
|---|---|
| header | classic, centered, split-cta, floating-nav, editorial-masthead, transparent-overlay, minimal-floating, cinematic |
| hero | classic, clean, bento, cinematic-bleed, asymmetric-editorial, immersive-video, centered-workshop, cinematic |
| social_proof | kpi-row, logo-strip, review-preview, oversized-metrics, trust-editorial, testimonial-ribbon, cinematic |
| value_prop | image-left, image-right, split-benefits, open-benefits, media-narrative, asymmetric-story, cinematic |
| features | icon-row, image-cards, bento-grid, horizontal-rail, editorial-showcase, modular-mosaic, cinematic |
| bento | image-cards, clean-grid, editorial-dark, magazine-mosaic, asymmetric-tiles, immersive-grid, cinematic |
| about | text-image, split-story, image-gallery, documentary-story, founder-editorial, visual-timeline, cinematic |
| process | steps-row, icon-steps, timeline, vertical-journey, horizontal-milestones, step-story, cinematic |
| services | service-grid, featured-service, image-cards, editorial-cards, alternating-showcase, service-mosaic, cinematic |
| gallery | image-grid, masonry, before-after, immersive-bleed, editorial-collage, before-after-showcase, cinematic |
| testimonials | featured-review, review-grid, video-quote, oversized-quote, customer-story, review-wall, cinematic |
| team | team-grid, featured-profile, profile-carousel, editorial-portraits, featured-expert, cinematic-team, cinematic |
| faq | accordion, image-faq, minimal-list, two-column-editorial, topic-navigation, minimal-disclosure, concierge-cards, cinematic |
| contact | form-image, split-contact, map-details, conversion-landing, editorial-contact, location-showcase, cinematic |
| blog | article-grid, featured-article, editorial-list, magazine-front, featured-stories, asymmetric-editorial, cinematic |
| footer | multi-column, minimal, dark-editorial, editorial-mega, brand-statement, minimal-dark, cinematic |
| pricing | standard |
