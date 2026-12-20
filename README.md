# Print Studio

A local-first, bilingual print workspace for a Xerox shop. The dashboard opens with two services and four fictional job records for review. All editor inputs start empty.

## Run the frontend

Use Node.js 22.12 or newer and pnpm 11. Run `pnpm install`, then `pnpm dev` and open [the local dashboard](http://localhost:3000/dashboard). For the installable offline version, run `pnpm build` followed by `pnpm start`. Open it once online so the browser can cache its shell and dependencies. Chrome supports service workers on localhost or HTTPS.

The default preview runs MSW in your browser and starts with a demo owner signed in. Sign out in Settings to try the login screen. The demo username is **owner** and the initial password is **studio1234**. Demo settings, mock job records and the demo password verifier belong to this browser profile.

## Try the workflows

- **Aadhaar front & back** accepts two photos. Each keeps its proportions within its own slot. Rotate or swap sides, adjust margins and spacing, or select A4 for the actual-card-size option. Manual edge trimming has a full-photo reset.
- **Passport photo** crops a portrait to 35 × 45 mm. A 6 × 4 inch sheet holds eight upright copies in four columns and two rows. A4 supports up to 32. When the requested spacing is too large, the grid preserves photo size, fits the margins, then reduces the gap.
- **Download** produces a JPEG or PNG with 300 DPI metadata, or a PDF with a physical page size matching the selected paper. **Share image** uses the device share sheet, then clipboard or download as available. **Print** opens the browser print dialog. Use None for margins and 100% scale. The test grid has 5 mm spacing.
- **Settings** controls shop details, prices and defaults. Photos clear after each completed export by default. Turn off that option to make multiple outputs from the same sheet.
- The header switches between English and Tamil and between light and dark themes. History includes date and service filters.

## Data and temporary links

Original photos, resized images and crop state stay in browser memory. Preview and final output use the same millimetre-based Canvas renderer. The service worker caches app assets and empty page shells. The retry queue contains job metadata only. A queued record has a client-generated UUID for idempotency and expires after seven days.

The explicit temporary-link flow sends only the finished sheet after confirmation. In demo mode MSW simulates this endpoint. A preview link works in a second tab of the same browser profile while the originating tab stays open. For a copy that works on another device during frontend review, use Share image or Download.

## API integration for the next phase

Set `API_BASE_URL` to the future API origin before building. Next.js forwards same-origin `/api/*` requests to that origin. The real owner session and its cookie belong to that API. The frontend checks the session before protected routes, keeps editing available during outages and uses a separate storage namespace for the demo.

Schemas and enums live in `src/lib/api/contract.ts`. For the pagination and summary envelopes left open in the supplied contract, this frontend expects `{ jobs, nextCursor }` and `{ days, totals: { aadhaar, passport, revenue } }`. Date filter bounds use ISO timestamps. Prices can be null.

## Verification

- `pnpm lint` runs ESLint.
- `pnpm test` checks physical layouts, margins, gaps, containment, exact photo dimensions and A4 actual size.
- `pnpm build` checks types, builds the frontend and writes the offline cache manifest.
- `pnpm test:e2e` runs the production workflow tests in Chrome on port 3180. Build first. Set `PLAYWRIGHT_CHANNEL=msedge` to use Microsoft Edge.

The browser tests exercise different-aspect Aadhaar inputs, the passport crop, raster dimensions and resolution, PDF page size, native-share and print handoffs, offline export and reload, login, settings, Tamil, and the consent boundary for share links. Printer-driver scaling and the operating system’s share targets require a check on the shop’s device.
