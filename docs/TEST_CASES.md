# CargoPrener test cases

Three layers:

1. **Automated API end-to-end checks:** [`e2e/api-e2e.mjs`](../e2e/api-e2e.mjs), 61 checks against the running Docker stack.
2. **Backend unit/handler tests:** `go test ./...` in `backend/`, with no database needed.
3. **Manual user test cases:** below, for checking the screens by hand.

Step-by-step scenarios per role (buyer and admin), with a results sheet, are in [USER_ADMIN_SCENARIOS.md](USER_ADMIN_SCENARIOS.md).

Last run: 2026-12-01, local Docker stack. **61/61 e2e checks passed**, `go test ./...` passed, and `tsc -b` passed. The browser checks for FIX-1, FIX-2, FIX-3 and FIX-4 were done in the in-app browser (see "Results").

## How to run

```powershell
docker compose up -d --build
node e2e/api-e2e.mjs
```

```powershell
cd backend
go test ./...
```

Each e2e run creates its own users (`*-<run>@e2e.local`), supplier and product, so you can rerun it without resetting the database. Login and register allow 10 requests per minute per IP. If you run the script twice in a row, it pauses about a minute when it hits that limit.

Test accounts for manual testing:

| Role | How to get one |
| --- | --- |
| Admin | `ADMIN_EMAIL` / `ADMIN_PASSWORD` from the root `.env` |
| Buyer (business) | Register on `/register` |
| Supplier | Register, have an admin create a supplier on `/admin/suppliers`, then link it: `docker compose exec postgres psql -U cargoprener -d cargoprener -c "UPDATE users SET role='supplier', supplier_id=(SELECT id FROM suppliers WHERE name='<supplier>') WHERE email='<email>';"`, then log in again |

---

## 1. Regression tests for the fixed issues

### FIX-1: The buyer must not set the supplier minimum (MOQ)

**Before:** "Supplier minimum" was an input on *Start a pooled order*, and the API accepted any `moq` the buyer sent.
**Now:** the minimum is the smallest `minQty` among the product's price tiers. The page shows it read-only, and the API ignores a `moq` field.

| ID | Steps | Expected | Automated |
| --- | --- | --- | --- |
| FIX1-01 | Buyer creates an order for a product with tiers 50/100/200, sending `moq: 1`, quantity 10 | Order `moq` = 50 | e2e ✅ |
| FIX1-02 | Same order | Status `open` (10 < 50) | e2e ✅ |
| FIX1-03 | Buyer sends `moq: 100000`, quantity 60 | `moq` = 50, status `confirmed` | e2e ✅ |
| FIX1-04 | Create an order without any `moq` field | 201 Created, `moq` = 50 | e2e ✅ |
| FIX1-05 | Send invalid fields | 422; errors for productId/deadline/quantity only, none for moq | e2e ✅ |
| FIX1-UI-1 | Buyer opens `/orders/new?product=<id>` | No editable minimum field. "Supplier minimum" shows "50 boxes". Form fields: supplier, product, deadline, quantity | browser ✅ |
| FIX1-UI-2 | Switch to another product in the dropdown | Supplier minimum updates to that product's lowest tier | manual |
| FIX1-UI-3 | Open the created order page | "The minimum is 50 boxes" | browser ✅ |
| FIX1-UI-4 | Supplier changes the lowest tier, then a buyer starts a new order | New orders use the new minimum; existing orders keep theirs | manual |

### FIX-2: "Updating the product card crashes everything"

Three causes were fixed:
- (a) Reloading pages such as `/supplier`, `/orders/:id` and `/admin/*` returned API output instead of the site.
- (b) The browser cache could hand a page's HTML to an API call on the same URL, which made the whole app go blank (`Cannot read properties of null (reading 'length')`). The API now lives under `/api/`.
- (c) Saving a product in the edit form deleted every price tier except the first. Also, failed saves showed no message.

| ID | Steps | Expected | Automated |
| --- | --- | --- | --- |
| FIX2-01 | Supplier updates a product's name and first-tier price | 200; new name returned | e2e ✅ |
| FIX2-02 | Same update | All 3 tiers still present; first tier has the new price | e2e ✅ |
| FIX2-03 | Update with an empty tag list | 200, no crash | e2e ✅ |
| FIX2-04 | Update with no price tiers | 422 with `priceTiers` error | e2e ✅ |
| FIX2-05 | Open the public product after the update | 200; updated data | e2e ✅ |
| FIX2-06 | Open each page by URL (reload): `/supplier`, `/supplier/orders`, `/orders`, `/orders/:id`, `/admin/disputes`, `/suppliers/:id`, `/catalog/:id` | Site HTML, never JSON | e2e ✅ |
| FIX2-07 | API call `/api/supplier/products` | JSON list | e2e ✅ |
| FIX2-08 | Page `/admin/disputes` vs API `/api/admin/disputes` | HTML vs JSON; no collision | e2e ✅ |
| FIX2-UI-1 | Supplier on `/supplier` clicks **Edit**, changes the name, clicks **Save product** | "… was updated." Product keeps all 3 tiers | browser ✅ |
| FIX2-UI-2 | Clear the Name field and save | Red message at the top of the form plus the field error; page stays usable | manual |
| FIX2-UI-3 | After saving, press F5 on `/supplier`, then on `/admin/disputes` as admin | Page reloads normally, no blank screen | browser ✅ (admin page) |
| FIX2-UI-4 | Upload a photo while editing, then save | Photo appears in the catalog card | manual |

### FIX-3: An admin can close a dispute in the buyer's favour

**Before:** an admin could only type a free-text "outcome", with no decision.
**Now:** **Resolve for the buyer** / **Resolve for the supplier**, plus an optional note. The decision is stored and shown to the admin and the buyer.

| ID | Steps | Expected | Automated |
| --- | --- | --- | --- |
| FIX3-01 | Admin resolves without a decision | 422, "Choose who the dispute is resolved for" | e2e ✅ |
| FIX3-02 | Decision `nobody` | 422 | e2e ✅ |
| FIX3-03 | A buyer calls the resolve endpoint | 403 | e2e ✅ |
| FIX3-04 | Admin resolves for the buyer with a note | 200; `status: resolved`, `decision: buyer` | e2e ✅ |
| FIX3-05 | Buyer opens their order | Dispute shows `decision: buyer` and the note | e2e ✅ |
| FIX3-06 | Resolve the same dispute again | 400, "already resolved" | e2e ✅ |
| FIX3-07 | Admin dispute list | Shows the decision | e2e ✅ |
| FIX3-08 | Buyer notifications | Contains `dispute_resolved` | e2e ✅ |
| FIX3-09 | Resolve another dispute for the supplier, with no note | 200; `decision: supplier`, empty note | e2e ✅ |
| FIX3-UI-1 | Admin opens `/admin/disputes` with an open dispute | Two buttons; note field labelled "Note (optional)" | browser ✅ |
| FIX3-UI-2 | Type a note, click **Resolve for the buyer** | Card turns into "Resolved in the buyer's favour" with "Note: …" | browser ✅ |
| FIX3-UI-3 | Buyer opens the order page | Dispute line shows "Resolved in the buyer's favour" and the note | browser ✅ |
| FIX3-UI-4 | Buyer's notification bell | Shows "Your dispute … was resolved." | manual |

### FIX-4: Site unreachable at localhost:8081 after `docker compose up`

| ID | Steps | Expected | Automated |
| --- | --- | --- | --- |
| FIX4-01 | `docker compose down`, then `docker compose up --build` | All three containers stay `Up` (`docker compose ps -a`); the site opens | manual |
| FIX4-02 | `docker compose restart api` while the site is open | Site keeps working after the API comes back | ✅ (e2e ran through the site after each API restart) |

### IMG: Product photos

**Is the grey box with "Cleaning" correct?** Yes. None of the demo products in the database comes with a photo (`image_url` is empty for all 13 seeded products). When a product has no photo, the catalog card shows a grey box with the product's **category** ("Cleaning", "Workshop supplies", …) as a placeholder. Photos appear once a supplier (on `/supplier`) or an admin (on `/admin/products`) uploads one.

The supplier form now shows a preview, an "Uploading photo…" state, a "Remove photo" link, and an error for files that aren't images. Before, a failed upload was silently ignored.

| ID | Steps | Expected | Automated |
| --- | --- | --- | --- |
| IMG-01 | Open a product that has no photo | API `imageUrl: null`; the catalog card shows a grey box with the category name | e2e ✅, browser ✅ |
| IMG-02 | Supplier uploads a PNG | 201; URL like `/uploads/<32 hex>.png` | e2e ✅ |
| IMG-03 | Upload a `.txt` file | Rejected; form shows "Upload a JPEG, PNG, or WebP photo" and keeps the old photo | e2e ✅, browser ✅ |
| IMG-04 | Save the product with the uploaded photo | Product returns that `imageUrl` | e2e ✅ |
| IMG-05 | Open `/api/uploads/<file>` | 200, `image/png` | e2e ✅ |
| IMG-06 | Catalog list | The product's card has the photo | e2e ✅, browser ✅ |
| IMG-07 | Save with an outside link (`https://example.com/cat.png`) | 422, `imageUrl` error | e2e ✅ |
| IMG-08 | Click **Remove photo** and save | `imageUrl` becomes null; placeholder returns | e2e ✅ |
| IMG-UI-1 | Supplier: **Edit** a product that has a photo | Preview of the current photo and a "Remove photo" link | browser ✅ |
| IMG-UI-2 | Supplier: choose a JPEG, then **Save product** | "Uploading photo…" while it uploads, then a preview; after saving, the photo shows on `/catalog`, the product page, the supplier page, the create-order page and the order page | manual (product page and catalog checked ✅) |
| IMG-UI-3 | Upload a file over 5 MB | Error message; old photo kept | manual |
| IMG-UI-4 | Admin: `/admin/products` → new product with a photo | Preview in the form; photo in the catalog | manual |
| IMG-UI-5 | Restart the stack (`docker compose down` then `up`) | Photos are still there (kept in the `uploads` volume). `docker compose down -v` deletes them | manual |

---

## 2. End-to-end scenarios (full user journeys)

All of these run in `e2e/api-e2e.mjs` and passed.

| ID | Scenario | Checks |
| --- | --- | --- |
| SMK | Health, home page, public catalog | SMK-01..03 |
| AUTH | Admin login; wrong password rejected; register 3 businesses; session cookie; duplicate email rejected | AUTH-01..05 |
| ADM | Admin creates and verifies a supplier; a business user cannot reach admin endpoints | ADM-01..03 |
| SUP | Linked supplier logs in; creates a product with 3 tiers | SUP-01..02 |
| IMG | Photo upload, serving, catalog, rejection of bad files and outside links, removal | IMG-01..08 |
| ORD | Signed-out users can't order; second buyer joins and the order confirms at the minimum; no double join; no joining a confirmed order | ORD-01..04 |
| PAY | Buyer A pays (pickup); unknown delivery method rejected; buyer B pays (freight) and the order becomes `paid` | PAY-01..03 |
| DEL | Supplier sees both participants; ships and delivers; buyer confirms receipt | DEL-01..03 |
| DSP | Buyer opens a dispute; outsider blocked; admin resolves (FIX3-*) | DSP-01..02 + FIX3 |

**Golden path to repeat by hand in the browser** (about 10 minutes):

1. Admin: `/admin/suppliers` → create a supplier → **Verify**.
2. Link a registered account to it (SQL above) and log in as the supplier. On `/supplier`, add a product with wholesale minimum 50.
3. Buyer A: `/catalog` → open the product → start an order with quantity 10. The order is open, 10 / 50.
4. Buyer B (another browser or incognito window): open the order → join with 45. The order becomes confirmed.
5. Each buyer: **Checkout** → address + delivery method → pay. The order becomes paid.
6. Supplier: `/supplier/orders` → **Ship**, then **Order delivered** for buyer A.
7. Buyer A: **Confirm received**.
8. Buyer B: open a dispute on the order page.
9. Admin: `/admin/disputes` → **Resolve for the buyer**.
10. Buyer B: sees "Resolved in the buyer's favour" and a notification.

---

## 3. Manual user test cases (UI)

| ID | Area | Steps | Expected |
| --- | --- | --- | --- |
| U-01 | Register | `/register` with valid data | Signed in, redirected, name in navbar |
| U-02 | Register validation | Empty fields / short password / bad email | Field errors, no account created |
| U-03 | Login / logout | Log in, reload the page, log out | Session survives the reload; logout returns to signed-out navbar |
| U-04 | Catalog search | `/catalog`: search "gloves", filter by category, sort by price | Results update; empty search shows an empty state |
| U-05 | Product card | Open a product | Photo (or the grey category placeholder if none), tiers, supplier link, reviews link; F5 works |
| U-06 | Supplier page | Click the supplier name | Supplier page with products and rating; F5 works |
| U-07 | Start order: signed out | `/orders/new` while signed out | Prompt to log in or register |
| U-08 | Start order: past deadline | Pick yesterday | "Choose a deadline that has not passed" |
| U-09 | Join order | Second account joins with quantity 0, then 5 | 0 is rejected; 5 updates the progress bar |
| U-10 | Checkout before minimum | Open checkout on an open order | Not allowed until the minimum is reached |
| U-11 | Saved addresses | Account → add, edit, delete an address; use it at checkout | Address list updates; checkout pre-fills |
| U-12 | Delivery fee | Switch pickup / freight / express at checkout | Total changes; pickup = 0 |
| U-13 | Receipt | Before the supplier marks delivered, then after | "Confirm received" only after delivery |
| U-14 | Dispute validation | Reason under 8 characters | "Use at least 8 characters" |
| U-15 | One open dispute | Open a second dispute while one is open | "You already have an open dispute" |
| U-16 | Reviews | Leave a product review and a supplier review | Shown on the reviews pages; rating updates |
| U-17 | Notifications | Trigger order confirmed / dispute resolved | Bell shows a count; opening marks them read |
| U-18 | Access control | Buyer opens `/admin/orders` and `/supplier` | "You do not have access to this" |
| U-19 | Admin cancel | Admin cancels an open order | Order cancelled; participants notified |
| U-20 | Mobile layout | Phone width (375px): catalog, order, checkout, admin | No horizontal scrolling; buttons usable |

---

## Results from 2026-12-01

- `node e2e/api-e2e.mjs`: **61/61 passed** (run `mx4v2sxo`), including the 8 photo checks.
- `go test ./...`: all packages passed.
- `npx tsc -b` (frontend type check): passed.
- In-app browser, signed in as e2e test users:
  - **FIX1-UI-1:** create-order page has no editable minimum; it shows "50 boxes".
  - **FIX1-UI-3:** order page shows "The minimum is 50 boxes".
  - **FIX2-UI-1:** edit and save from `/supplier` kept all 3 tiers; "… was updated." shown.
  - **FIX3-UI-1/2:** two resolve buttons; resolving for the buyer shows "Resolved in the buyer's favour" and the note.
  - **FIX3-UI-3:** buyer's order page shows each dispute's decision.
  - **IMG:** an uploaded photo loads on the product page and the catalog card; products without one show the category placeholder. The supplier form shows the preview and rejects a `.txt` file with a message.
  - **Bug found during this run, now fixed:** `/admin/disputes` went blank because the browser cache served the page HTML to the API call on the same URL. Moving the API under `/api/` fixed it; the page then loaded and worked.
