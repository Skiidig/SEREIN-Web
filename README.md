# SEREIN

An independent fictional boutique hospitality design concept by ASTAWORKS, set in an imagined retreat near Ubud, Bali.

[Visit the live SEREIN showcase](https://serein-alpha.vercel.app)

SEREIN explores how the pace of a place can carry through to its website. Tropical modernist architecture, dappled light and a palette of linen, teak and deep green inform the photography, type and spacing. Cormorant Garamond and Lato pair expressive headlines with practical, readable controls.

## Explore the concept

- Follow the retreat story and compare the Garden Suite with the Pool Residence.
- Explore a dedicated page for each fictional accommodation.
- Use the stay planner to review a sample itinerary and illustrative IDR subtotal. Dates follow the property calendar in Asia/Makassar.
- Navigate via keyboard or touch. The interface respects the system’s reduced-motion preference.

![SEREIN’s stay planner with Garden Suite and Pool Residence choices](docs/screenshots/stay-planner.png)

![SEREIN’s Good to Know section with stay policies and an expandable question list](docs/screenshots/stay-policies.png)

## Stack

Astro generates five static routes. TypeScript handles the stay rules and interactions, and custom CSS sets the layout, typography and motion. Vitest covers the business rules. Playwright exercises the public routes and interactions in Chromium, Firefox and WebKit.

## Run locally

Use Node.js 24 with npm. A complete local build requires separately authorized copies of eight pinned image files, which are excluded from the source export. [Asset filenames, sources and staging requirements](ASSETS.md)

```sh
npm ci
npm run assets:stage -- "/path/to/authorized-images"
npm run dev
```

For a local production preview, run `npm run build` and then `npm run preview`. The build verifies the exact image files before compiling the site.

```sh
npx playwright install chromium firefox webkit
npm run verify
```

## Privacy and fictional property

SEREIN is a fictional property. The website gives an illustrative rate and itinerary. It offers no live availability, reservation, payment or hospitality service. The planner keeps dates, guest counts and optional preferences in the page. It requests no name or contact details and uses no analytics or tracking. The live showcase keeps search indexing disabled.

## Source and brand usage

ASTAWORKS has approved public viewing of this source snapshot. No additional reuse rights are granted for the SEREIN brand, design, generated imagery or other proprietary creative assets. Included third-party materials retain their respective terms. See [third-party notices](THIRD-PARTY-NOTICES.md).

## Image credits and notices

The property imagery and Ubud-inspired landscape are generated illustrations. The coffee photograph is by **Cup of Couple** on Pexels. The Sydney tree-shadow photograph is by **Dominic Kurniawan Suryaputra** on Unsplash. [Asset attribution and provenance](ASSETS.md) · [Third-party notices](THIRD-PARTY-NOTICES.md)
