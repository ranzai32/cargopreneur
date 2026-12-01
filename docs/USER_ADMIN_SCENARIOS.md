# Test scenarios: buyer and admin

Step-by-step scenarios for checking CargoPrener by hand, one section per role. Each scenario lists what you need first, the exact steps on screen, and what you should see. Fill in the results table at the end as you go.

For automated checks and the regression tests for the fixed issues, see [TEST_CASES.md](TEST_CASES.md).

## Before you start

1. Start the app: `docker compose up -d --build`, then open http://localhost:8081. Do a hard refresh (`Ctrl+F5`) the first time.
2. Use **two different browsers** (or one normal and one incognito window) so you can be two people at once, e.g. Buyer A and Buyer B, or Buyer and Admin.
3. Accounts:

| Who | How |
| --- | --- |
| **Admin** | `ADMIN_EMAIL` / `ADMIN_PASSWORD` from the root `.env` file |
| **Buyer A, Buyer B** | Register them yourself in scenario B-01 (e.g. `buyer.a@test.local`, `buyer.b@test.local`) |
| **Supplier** (needed for shipping and disputes) | Register a third account, then do scenario A-02 and the SQL link step in A-03 |

4. Payments are simulated. No card is ever asked for or charged.

Priority: **P1** = must work (core money/order flow), **P2** = important, **P3** = nice to check.

---

## Part 1: Buyer (business user)

### B-01 Register a new business account (P1)
**Before:** signed out.
1. Click **Log in** in the top bar → **Create an account**.
2. Fill **Business name**, **Your name**, **Email**, **Password** (8+ characters) and **City and region**.
3. Click **Create account**.

**Expected:** you are signed in. The top bar shows your account, not **Log in**. **My account** shows the details you entered.

### B-02 Registration validation (P2)
**Before:** signed out, on **Create an account**.
1. Click **Create account** with every field empty.
2. Enter the email `abc` and a 5-character password, then submit.
3. Try an email that is already registered.

**Expected:**
1. Messages: "Business name is required", "Region is required", etc.
2. "Enter a valid email address" and "Password must be at least 8 characters".
3. An error saying the account could not be created. No second account exists.

### B-03 Log in, stay logged in, log out (P1)
1. Log out (**My account** → **Log out**).
2. **Log in** with a wrong password.
3. Log in with the right password.
4. Press `F5`.
5. Log out.

**Expected:**
2. An error message; still signed out.
3. Signed in.
4. Still signed in after the reload.
5. Signed out. Opening `/account` now says "Sign in to see your account."

### B-04 Edit profile (P3)
1. **My account** → **Edit profile**.
2. Change **Region**, then **Save**.
3. Repeat with **Business name** empty.

**Expected:** the new region shows on the account page. An empty name shows "Business name is required" and nothing is saved.

### B-05 Browse and search the catalog (P2)
1. Click **Catalog**.
2. Click a category tile, e.g. **Cleaning**.
3. Change the sort to price.
4. Go back to **All categories**, search for `gloves`, then for `zzzz`.

**Expected:**
- Category tiles show product counts.
- The category page lists only that category, and sorting reorders the cards.
- `gloves` finds matching products; `zzzz` shows "No products match that search."
- Cards without a photo show a grey box with the category name. That's normal; see TEST_CASES.md → IMG.

### B-06 Product page and supplier page (P2)
1. Open any product from the catalog.
2. Press `F5`.
3. Click the supplier's name.
4. Press `F5`.

**Expected:**
- The product page shows the name, description, **Wholesale tiers** (e.g. "50+ box at $9.00"), rating and the buttons **Create an order** and **See open orders**.
- The supplier page lists the supplier's products and rating.
- Both pages reload normally, with no blank screen and no raw JSON.

### B-07 Start a pooled order (P1)
**Before:** signed in as Buyer A. Pick a product whose lowest wholesale tier you know (e.g. 50).
1. On the product page, click **Create an order**.
2. Look at the form.
3. Set **Deadline** two weeks ahead and **Your quantity** to 10 (below the minimum).
4. Click **Create order**.

**Expected:**
- The form has **Supplier**, **Product**, **Deadline** and **Your quantity**.
- **Supplier minimum** is plain text (e.g. "50 boxes"), not an editable field.
- After creating, the order page shows status **Open**, 10 / 50 collected and "The minimum is 50 boxes."
- The bell gets "Your order for … was created."

### B-08 Order form validation (P2)
1. Open **Create an order**.
2. Set **Your quantity** to 0, then submit.
3. Set **Deadline** to yesterday, then submit.
4. While signed out, open http://localhost:8081/orders/new.

**Expected:**
2. "Enter the quantity you need".
3. "Choose a deadline that has not passed".
4. "Sign in before you start an order." with **Log in** / **Create an account**.

### B-09 Join someone else's order and reach the minimum (P1)
**Before:** Buyer A's order from B-07 (10 / 50). Buyer B is signed in in the other browser.
1. Buyer B: **Open orders** → open Buyer A's order.
2. Enter quantity 0 → **Join this order**.
3. Enter 45 → **Join this order**.
4. Try to join again.

**Expected:**
2. Error "Enter a quantity of at least 1".
3. "You joined this order." The bar shows 55 / 50 and the status becomes **Confirmed**: "The minimum is reached. This order is confirmed."
4. Not possible: joining is closed / already joined.

Buyer A gets "Your order for … reached its minimum. You can pay now."

### B-10 Order list filters (P3)
1. **Open orders** → switch **Order status** between **Open**, **Confirmed**, **Cancelled** and **All**.

**Expected:** only orders with that status are listed. An empty list shows "No orders in this list."

### B-11 Checkout is locked before the minimum (P2)
**Before:** an order that is still **Open** and that you've joined.
1. Open http://localhost:8081/orders/ORDER-ID/checkout. Replace ORDER-ID with the order's id from its page address.

**Expected:** "Checkout opens after you join and the pool reaches its minimum." You can't pay.

### B-12 Save addresses and pay (P1)
**Before:** a **Confirmed** order (from B-09), signed in as Buyer A.
1. On the order page, click **Continue to checkout**.
2. Under **Delivery**, add an address: type a street. Suggestions appear from OpenStreetMap. Click **Save address**.
3. Add a second address, then **Edit** it, then **Remove** it.
4. Switch the **Delivery method** between **Warehouse pickup**, **Standard freight** and **Express freight**.
5. Choose **Warehouse pickup** → **Place order**.

**Expected:**
- Saved addresses stay listed, and edit and remove work.
- The **Total** changes with the delivery method; pickup adds no delivery fee.
- The note "Simulated payment. No card is charged." is shown.
- After **Place order**: "Processing your order", then "Payment recorded".
- The order page shows payment as paid. The bell gets "Payment received for …".

### B-13 Second buyer pays; order becomes Paid (P1)
1. Buyer B: checkout on the same order with **Standard freight** → **Place order**.
2. Open the order page with either buyer.

**Expected:** "Everyone has paid. The supplier is shipping." Opening checkout again shows "This order is already paid."

### B-14 Confirm receipt (P1)
**Before:** B-13 is done.
1. Buyer A, on the order page, before the supplier does anything: look at the **Delivery** section.
2. Supplier: **My shop** → **Orders** → **Ship**, then **Order delivered** for Buyer A.
3. Buyer A: reload the order page → **Order received**.

**Expected:**
1. "Order received opens after the supplier marks the order delivered." There's no button yet.
2. Buyer A's bell gets "Your … shipment is on its way." and then "… was delivered."
3. "You confirmed that the order was received." Once every participant is delivered and confirmed: "Both sides confirmed. This order is complete."

### B-15 Open a dispute (P1)
**Before:** Buyer B is a participant in a **Confirmed**, **Paid** or **Completed** order.
1. Buyer B: order page → **Disputes** → type `bad` → **Open a dispute**.
2. Type `Half of the boxes arrived damaged` → **Open a dispute**.
3. Try to open a second dispute.

**Expected:**
1. "Use at least 8 characters".
2. "The dispute was opened. An admin will review it." The dispute appears as **Open** with your reason.
3. Not allowed while the first is open ("You already have an open dispute on this order").

### B-16 See the admin's decision on your dispute (P1)
**Before:** the admin did A-10 on Buyer B's dispute.
1. Buyer B: open the bell.
2. Open the order page and press `F5`.

**Expected:**
- The bell shows "Your dispute on the … order was resolved."
- The dispute reads "Resolved in the buyer's favour" (or "…supplier's favour"), with "Note: …" if the admin wrote one.

### B-17 Write reviews (P3)
**Before:** signed in.
1. Product page → **Reviews** → choose stars, write text → **Save review**.
2. Do the same on the supplier's reviews page.

**Expected:** "Review saved." The review is listed and the rating/count on the product or supplier updates.

### B-18 Buyers can't open admin or supplier pages (P1)
1. Signed in as Buyer A, open http://localhost:8081/admin/suppliers, then `/admin/disputes`, then `/supplier`.

**Expected:** each page shows "You do not have access to this". No admin data is visible.

### B-19 Phone layout (P3)
1. Make the browser narrow (about 375px), or use a phone on the same network.
2. Go through the catalog, an order page and checkout, using the **Menu** button for navigation.

**Expected:** no sideways scrolling; buttons and fields are usable.

---

## Part 2: Admin

### A-01 Admin login and admin menu (P1)
1. **Log in** with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`.
2. Click **Admin** in the top bar.

**Expected:** the admin area opens on **Suppliers**, with tabs **Suppliers**, **Products**, **Orders** and **Disputes**.

### A-02 Add a supplier (P1)
1. **Suppliers** → **Add a supplier**: leave **Name** empty → **Add supplier**.
2. Fill **Name** `Test Supplier`, **Description** and **Region** → **Add supplier**.

**Expected:**
1. "Name is required" (and "Region is required" if that's empty).
2. "Supplier added." It appears in the list as **Not verified**.

### A-03 Verify a supplier and link a supplier login (P1)
1. Signed in as a buyer in the other browser, search the catalog for `Test Supplier`'s products. If there are none yet, do A-04 first.
2. Admin: click **Verify** on `Test Supplier`.
3. Buyer: reload the catalog.
4. Link a registered account so someone can run this shop:
   ```powershell
   docker compose exec postgres psql -U cargoprener -d cargoprener -c "UPDATE users SET role='supplier', supplier_id=(SELECT id FROM suppliers WHERE name='Test Supplier') WHERE email='supplier@test.local';"
   ```
   Then log in as that account.

**Expected:**
1. Before verification, the supplier's products are **not** in the public catalog.
2. "Supplier verified." The badge changes to **Verified**.
3. The products now appear.
4. The account sees **My shop** in the top bar.

### A-04 Add a product for a supplier (P1)
1. **Products** → click **Add product** with everything empty.
2. Add two price tiers with the same **Minimum quantity**, then submit.
3. Fill it in properly:
   - **Supplier** `Test Supplier`
   - **Name**, **Category** `Cleaning`, **Unit** `box`
   - **Retail price** 12
   - tiers 50 → 9, 100 → 8
   - a **Photo**
   
   Then **Add product**.

**Expected:**
1. "Choose a supplier", "Name is required", "Category is required", "Unit is required", etc.
2. "Each minimum quantity can only be used once".
3. The product is created, with a photo preview in the form. Once the supplier is verified, it shows in the catalog with the photo, and the order form shows **Supplier minimum: 50 boxes**.

### A-05 See every order (P2)
**Before:** buyers have created orders (B-07, B-09).
1. Open **Orders**.

**Expected:** every order is listed with its product, supplier, collected / minimum (e.g. "55 / 50 box") and each participant's paid/unpaid and delivery/receipt status.

### A-06 Cancel an open or confirmed order (P1)
**Before:** a fresh **Open** order created by Buyer A.
1. Admin: **Orders** → **Cancel** on that order.
2. Buyer A: reload the order page and open the bell.
3. Admin: look at a **Paid** or **Completed** order.

**Expected:**
1. The status changes to **Cancelled**.
2. The buyer sees the order as cancelled and gets "Your order for … was cancelled."
3. There's no **Cancel** button; paid and completed orders can't be cancelled here.

### A-07 Review open disputes (P1)
**Before:** Buyer B opened a dispute (B-15).
1. Open **Disputes**.
2. Press `F5`.

**Expected:**
- The dispute shows at the top, marked **Open**, with the product name (a link to the order), the buyer's business name, the order status and the reason.
- There's a **Note (optional)** box and two buttons: **Resolve for the buyer** and **Resolve for the supplier**.
- The page reloads normally, with no blank screen.

### A-08 Open the disputed order (P3)
1. On a dispute card, click the product name.

**Expected:** the order page opens, showing participants, payment/delivery status and the dispute.

### A-09 Resolve for the supplier without a note (P2)
**Before:** an open dispute.
1. Leave the note empty → **Resolve for the supplier**.

**Expected:** the card changes to **Resolved** and "Resolved in the supplier's favour", with no note line. The buyer's order page shows the same.

### A-10 Resolve for the buyer with a note (P1)
**Before:** an open dispute from Buyer B.
1. Type `Refund approved: damaged boxes` in **Note (optional)**.
2. Click **Resolve for the buyer**.
3. Press `F5`.

**Expected:**
- The card shows **Resolved**, "Resolved in the buyer's favour" and "Note: Refund approved: damaged boxes".
- After the reload it stays resolved and moves below any open disputes.
- Buyer B gets the notification and sees the decision (B-16).
- Payments are simulated, so no money moves. Any real refund would be handled outside the app.

### A-11 A resolved dispute can't be changed (P2)
1. Look at a resolved dispute.

**Expected:** no buttons and no note box. Only the decision and note are shown.

### A-12 Admin while signed out, and signing out (P2)
1. Admin: **My account** → **Log out**.
2. Open http://localhost:8081/admin/disputes.

**Expected:** "You do not have access to this", and no admin data is shown.

---

## Part 3: Full story (buyer + admin + supplier together)

Run this once at the end. It uses everything above in order and takes about 15 minutes.

| Step | Who | Action | Check |
| --- | --- | --- | --- |
| 1 | Admin | A-02, A-03: add `Test Supplier`, verify, link supplier login | Supplier **Verified** |
| 2 | Admin | A-04: add product, tiers 50/100, with photo | Product in catalog with photo |
| 3 | Buyer A | B-07: order 10 boxes | **Open**, 10 / 50, minimum shown read-only |
| 4 | Buyer B | B-09: join with 45 | **Confirmed**, 55 / 50 |
| 5 | Buyer A, B | B-12, B-13: both pay | "Everyone has paid" |
| 6 | Supplier | **My shop → Orders**: **Ship**, **Order delivered** for A | Buyer A notified twice |
| 7 | Buyer A | B-14: **Order received** | "You confirmed that the order was received." |
| 8 | Buyer B | B-15: open a dispute | Dispute **Open** |
| 9 | Admin | A-07, A-10: **Resolve for the buyer** with a note | "Resolved in the buyer's favour" |
| 10 | Buyer B | B-16: check bell and order page | Decision and note visible |

---

## Results

Tester: ____________  Date: ____________  Build/commit: ____________

| ID | Scenario | Priority | Pass / Fail | Notes |
| --- | --- | --- | --- | --- |
| B-01 | Register | P1 | | |
| B-02 | Registration validation | P2 | | |
| B-03 | Log in / out | P1 | | |
| B-04 | Edit profile | P3 | | |
| B-05 | Catalog browse & search | P2 | | |
| B-06 | Product & supplier pages | P2 | | |
| B-07 | Start a pooled order | P1 | | |
| B-08 | Order form validation | P2 | | |
| B-09 | Join & reach minimum | P1 | | |
| B-10 | Order list filters | P3 | | |
| B-11 | Checkout locked before minimum | P2 | | |
| B-12 | Addresses & pay | P1 | | |
| B-13 | Everyone paid | P1 | | |
| B-14 | Confirm receipt | P1 | | |
| B-15 | Open a dispute | P1 | | |
| B-16 | See the dispute decision | P1 | | |
| B-17 | Reviews | P3 | | |
| B-18 | No access to admin/supplier pages | P1 | | |
| B-19 | Phone layout | P3 | | |
| A-01 | Admin login & menu | P1 | | |
| A-02 | Add supplier | P1 | | |
| A-03 | Verify supplier & link login | P1 | | |
| A-04 | Add product | P1 | | |
| A-05 | See all orders | P2 | | |
| A-06 | Cancel an order | P1 | | |
| A-07 | Review open disputes | P1 | | |
| A-08 | Open disputed order | P3 | | |
| A-09 | Resolve for supplier, no note | P2 | | |
| A-10 | Resolve for buyer with note | P1 | | |
| A-11 | Resolved dispute is locked | P2 | | |
| A-12 | Admin signed out | P2 | | |
| Full | Full story | P1 | | |

If something fails, note the page address, what you clicked, what you saw, and any red error in the browser console (`F12` → Console).
