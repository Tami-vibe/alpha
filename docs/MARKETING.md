# Pulse marketing: notes and launch checklist

**Who this is for:** the Alpha Digital marketing team.

**Goal:** help car-service businesses (and later other sectors) get more clients. We reach them by showing them their own data, and only through legal channels.

> This is a working checklist, not legal advice. Every **Legal** item needs sign-off from a privacy lawyer before launch.

## 1. Before launch (blocking)

- [ ] **Legal:** add approved text to the **Privacy Policy** (`/privacy/`) and the **Cookie Policy** (`/cookies/`). Both pages are placeholders today.
- [ ] **Legal:** write a legitimate-interest assessment (GDPR art. 6(1)(f)) for publishing business listings. Sole traders are people, so their name and phone number are personal data.
- [ ] **Legal:** decide how we give the art. 14 GDPR notice to listed businesses. We got their data from open sources, not from them.
- [ ] **Legal:** keep a record of processing (GDPR art. 30) that covers listings, claims, analytics and email marketing.
- [ ] **Tech:** connect the contact form to a form service, hosted in the EU, with a data processing agreement (DPA). Until then the form says "Not sent", so claims can't arrive.
- [ ] **Tech:** set up Matomo (see §3). Set `VITE_MATOMO_URL` and `VITE_MATOMO_SITE_ID` at build time.
- [ ] **Tech:** if we run ads, add each pixel loader to `MARKETING_TAGS` in `site-next/src/shared/tracking.ts`. The cookie banner only appears once at least one pixel is listed.

### Roadside help: share location with a tow truck (planned feature)

Location is highly protected personal data in the EU. Build it only this way:

- [ ] **Phase 1, no server:** a "Send my location to the tow truck" button. It opens WhatsApp or SMS with a map link, and the user sends it themselves. We store nothing.
- [ ] **Always visible:** "In danger? Call 112". Pulse is not an emergency service. Say so in the terms.
- [ ] **Phase 2, live sharing.** This needs:
  - a server;
  - signed-up tow companies;
  - a lawyer's sign-off;
  - the rules below.
- [ ] **Ask at the moment of need.** Ask only when the user taps "Share my location". Never ask when the page opens, and never use a pre-ticked box.
- [ ] **Share with the chosen tow company only, and only during the job.** Sharing stops at pickup, or after about 2 hours.
- [ ] **Keep the last known location** while the job is open, so the driver finds the car if the signal drops. Delete it when the job closes. Keep only what invoicing law requires.
- [ ] **Never reuse the emergency location for marketing.** Offers need their own unticked opt-in box.
- [ ] **Marketing value comes from anonymous, grouped demand maps only.** For example, "breakdowns near Savona on the A10". No person may be identifiable.
- [ ] **Legal:** run a data protection impact assessment (DPIA, GDPR art. 35) before Phase 2. Sign a data processing agreement (DPA) with each tow company.
- [ ] **Note:** a website cannot keep tracking once the page is closed. That would need a mobile app, and a new legal review.

## 2. Cookie and tracking rules (Italy)

These come from the Garante's *Linee guida cookie e altri strumenti di tracciamento*, 10 June 2021 (in force since 9 January 2022). The code already follows them:

| Rule | Where it is done |
|---|---|
| Marketing cookies and pixels only after a clear **Accept** | `MARKETING_TAGS` only run after Accept (`tracking.ts`) |
| **Reject** is as easy as Accept. Closing with × counts as Reject | Two equal buttons, and × = Reject |
| Scrolling or browsing is **not** consent | No implied consent anywhere |
| Don't ask again for 6 months after a choice | The choice is stored for 182 days |
| Users can change their choice at any time | A "Cookie settings" button next to every Cookie Policy link |
| Anonymous analytics count as technical cookies, so no banner is needed | Matomo runs cookieless, with no user ID and no data combined from other sources |

- [ ] Keep proof of each consent choice (date and choice). Today it is stored only in the visitor's browser. Add server-side logging when the first pixel goes live.

## 3. Usage counts (Matomo)

**Setup:**
- Self-host Matomo, or use Matomo Cloud with EU hosting (sign the DPA).
- In Matomo settings: IP anonymisation of **2 bytes**, a data retention limit (for example 13 months), and no User-ID.
- Tracking runs in cookieless mode (`disableCookies`).

**Events we send:**
- Category: `Pulse businesses`.
- The name field is always the **area + service**, for example "Liguria · Mechanics & electrical repair".
- We **never** send a business name, a person, or an email address.

| Action | Fires when |
|---|---|
| `list_open` | Someone opens a business list from a "Type of service" row |
| `map_open` | Someone switches the list to the map |
| `map_fullscreen` | Someone opens the map in full screen |
| `directions` | Someone taps Directions (opens Google Maps) |
| `call` / `email` / `website` | Someone taps a business's contact link |
| `claim` | Someone taps "Is this your business? Claim it" |
| `map_filter` | Someone adds or removes a service type on the map |
| `map_opportunity` | Someone opens the Opportunity view |
| `comune_search` | Someone jumps to a comune on the map (the comune typed is **not** sent) |
| `near_me` | Someone uses Near me (their location is **never** sent or stored) |
| `insights_open` | Someone opens Area insights for a business |

**Map counts report:** in Matomo, go to Behaviour → Events, filter Category = `Pulse businesses`, and group by Action and Name. This shows map opens and Directions taps per area and service. These numbers are the sales story: *"X drivers asked for directions to mechanics in your area this month."*

## 4. "Claim your business" process

1. The owner taps **Claim it** on a listing. The contact form opens already filled in: topic "Claim a Pulse listing", the listing ID, and the business name.
2. **Check ownership by hand before changing anything.** Use one of these:
   - phone the number on the listing;
   - email an address on the business's own website domain;
   - match the VAT number they give against EU VIES.
3. Fix the listing in the source data, and record who asked and when.
4. Add the owner to the email list **only if they ticked** "Send me Pulse updates". That box is unticked by default and is separate from the claim.
5. Removal requests: remove the listing within 30 days and keep a suppression list, so it doesn't come back at the next data refresh.

## 5. Outreach rules (what we may and may not do)

**Allowed:**
- **Email people who opted in**, through the claim form or the updates box. Every email has an unsubscribe link (GDPR art. 21).
- **Soft opt-in (Codice Privacy art. 130(4)):** we may email paying customers about similar services if they got an opt-out when they gave us their email, and in every message after that.
- **Phone calls to businesses,** but only after checking each number against the **Registro Pubblico delle Opposizioni**, Italy's do-not-call register. Since 2022 it covers mobile numbers too.
- **Content, ads and events** that bring businesses to us: SEO, LinkedIn posts, trade associations (CNA, Confartigianato), and free data reports.

**Not allowed:**
- **Cold marketing emails** to addresses we found on websites, Overture or OpenStreetMap. Codice Privacy art. 130 requires consent first. The Garante does not treat a publicly listed address as consent. We only do cold emailing if a lawyer confirms it is legal for a specific case.
- Buying email lists.
- Using listing data (phones, emails) for marketing without the steps above.

## 6. Hooks that come from our own data

- **"Not found online"** gaps on each listing (no website, email or phone). This is the offer: *we help you get found.*
- **"Where drivers have the fewest garages"** (cars per mechanic by comune). This is the offer for new or expanding workshops.
- **Directions and call counts** per area (§3). This is proof that drivers search here.
- **Free area report** in exchange for an email address, with an unticked opt-in box. Lead-magnet idea for later.

## 7. Data sources we can quote in marketing

Quote figures only as published on the Pulse page, with their source line:
- **Vehicles:** ACI Autoritratto.
- **Registered businesses:** Registro Imprese / Camera di Commercio.
- **Places:** Overture Maps, with OpenStreetMap as a cross-check.
- **VAT checks:** EU VIES.

Never round figures up or invent growth rates.

## 8. Insurance partner network (planned)

**Idea:** insurance agents and brokers join Pulse as partners, next to the car service providers. Pulse is a market-data and partner network, **not** a regulator (only IVASS is one, by law).

**What partners get:**
- Area insights: registered cars, used-car sales (each one needs a new policy) and road accidents.
- A local network of body shops, tow trucks and car glass shops for their customers' claims.
- Visibility to drivers in their area.

**What partners give:** anonymous price data, under a signed contract.

- [ ] **Talk to 5 agents or brokers in Liguria.** Ask what they would pay for, and what data they can share.
- [ ] **Legal (insurance rules):** check whether comparing insurance prices for drivers counts as insurance distribution under the EU IDD and the Codice delle Assicurazioni Private. If it does, it needs registration with IVASS (RUI). Get written advice before showing any price to drivers.
- [ ] **Legal (competition):** competing agents must never see each other's current prices. Show only averages, only for past periods, and only when at least 10 policies stand behind a number.
- [ ] **Legal (GDPR):** sign a data processing agreement with each partner, receive anonymous data only, and never show one person's price.
- [ ] **Pilot** in one region before going national.
- [ ] **Tech:** build a partner portal (needs a server and logins). It is not built yet.
- [ ] **IVASS IPER price tables are not used in Pulse.** IVASS terms allow personal use only; publishing needs IVASS written permission.
- [ ] **Outreach rules from §5 apply to agents and brokers too:** no cold marketing emails without consent.

## 9. Requests to send at launch (USA data)

These are requests, not emails to businesses. They go to government offices or lawyers. Contact details are not listed where we have not checked them. Find the official contact on the agency's own website, never in a third-party directory. Note the date sent and the answer next to each item.

### Before public launch (blocking)

- [ ] **Legal review: City of Chicago Data Terms of Use.**
  - **To:** our lawyer.
  - **Ask:** can we accept the **indemnity clause**? It says users defend the City against claims that come from their use of the data.
  - **Why:** the Illinois verified tier uses Chicago licences. The required disclaimer is already shown in every Illinois list.
  - **Terms:** https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html
- [ ] **Licence confirmation: Texas Department of Insurance agency file** (data.texas.gov dataset `3yqc-fcdt`).
  - **To:** TDI, through the contact on the dataset page.
  - **Ask:** confirm we may republish agency names (business entities only) on a public commercial website.
  - **Why:** the dataset states no licence.
- [ ] **Legal review: personal names in US registers.**
  - **To:** our lawyer.
  - **Ask:** confirm our rule is enough: register names that read as a person are never shown, and owner names are never shown. This applies to the New York, Connecticut, Chicago and Texas lists.
- [ ] **Legal note: Washington State (RCW 42.56.070(8)).**
  - Licence lists may not be used to contact licensees for profit.
  - **Before adding Washington:** confirm that showing the list (no outreach) is allowed.

### To improve the data (when we launch or soon after)

- [ ] **Texas DMV: public-records request.**
  - **Ask:** current vehicle registrations **by body type and county** (cars, SUVs, pickups, vans, semi-truck tractors, buses, motorcycles), as New York publishes.
  - **Why:** the federal data mixes trucks, SUVs and pickups for Texas.
  - **Request through:** TxDMV's public information request page.
- [ ] **California Bureau of Automotive Repair (Department of Consumer Affairs).**
  - **Ask:** the current licensee file of registered automotive repair dealers, with address and licence status.
  - **Why:** the 2019 open file is out of date. DCA publishes monthly licensee files, but we could not open the BAR file.
- [ ] **Florida FDACS.**
  - **Ask:** public-records request for the list of registered **motor vehicle repair shops**, with address and registration status.
  - **Why:** registration is mandatory, but the state only offers a one-by-one lookup.
- [ ] **Michigan Secretary of State.**
  - **Ask:** FOIA request for the **Motor Vehicle Repair Facility** list, with address and status.
  - **Why:** the register is mandatory and public, but only searchable online.
- [ ] **Massachusetts.**
  - **Ask:** the annual list of registered auto body and glass shops, which state law requires the state to publish.
  - **Why:** we could not find it online.
- [ ] **New York DFS** (only if we add New York insurance agencies).
  - **Ask:** FOIL request for licensed insurance **agencies** (business entities only), property & casualty lines.
- [ ] **Texas Comptroller** (for Restaurant & Foodservice in Texas).
  - **Ask:** written permission to republish counts, names and addresses from the *Mixed Beverage Gross Receipts* open dataset (data.texas.gov `naix-2893`). The dataset has no stated licence.
  - **Why:** it lists every place licensed to serve drinks, updated monthly (Hidalgo County: 418 permits, Sept 2026). Sales amounts would not be shown.
- [ ] **Paid lists (decide before buying):**
  - Pennsylvania insurance licensee list ($350).
  - California CDI producer lists ($75 to over $4,000).
  - **Before buying:** check the use terms. Only business entities may be published.

### Every year (refresh, no request needed)

- [ ] Re-download the daily registers (NY DMV, CT DMV, Chicago, TDLR, TDI) at least **monthly**, and rebuild.
- [ ] Add new editions when they are published:
  - Census County Business Patterns 2024;
  - Census Nonemployer Statistics 2023;
  - NHTSA FARS 2024 final file (early 2027);
  - FHWA Highway Statistics 2025;
  - Census population, Vintage 2026.
