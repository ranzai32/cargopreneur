// End-to-end API checks against the local Docker stack.
//
//   docker compose up -d --build
//   node e2e/api-e2e.mjs
//
// Every run creates its own users, supplier and product (unique emails per run),
// so it can be repeated without resetting the database. It needs Node 18+,
// the admin credentials in the root .env, and `docker compose` on PATH (one step
// links a test user to the new supplier with SQL, since no endpoint does that).

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const base = process.env.E2E_BASE_URL ?? 'http://localhost:8081'
// The site proxies the API under /api (see frontend/nginx.conf).
const apiBase = base + (process.env.E2E_API_PATH ?? '/api')
const env = Object.fromEntries(
  readFileSync(path.join(root, '.env'), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]),
)

const run = Date.now().toString(36)
const password = `E2e-pass-${run}`
const results = []
let failed = 0

function check(id, name, ok, detail = '') {
  results.push({ id, name, ok })
  if (!ok) failed += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${!ok && detail ? `\n      ${detail}` : ''}`)
}

class Client {
  constructor(label) {
    this.label = label
    this.cookie = ''
  }

  async call(method, url, body, headers = {}, retried = false) {
    const isPage = (headers.Accept ?? '').includes('text/html')
    const response = await fetch((isPage ? base : apiBase) + url, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(this.cookie ? { Cookie: this.cookie } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'manual',
    })
    // Login and register allow 10 requests per minute per IP. Wait it out once.
    if (response.status === 429 && !retried) {
      console.log('      (auth rate limit hit, waiting 61s)')
      await new Promise((resolve) => setTimeout(resolve, 61_000))
      return this.call(method, url, body, headers, true)
    }
    const setCookie = response.headers.get('set-cookie')
    if (setCookie) this.cookie = setCookie.split(';')[0]
    const type = response.headers.get('content-type') ?? ''
    const data = type.includes('json') ? await response.json().catch(() => null) : await response.text()
    return { status: response.status, type, data }
  }

  get(url, headers) { return this.call('GET', url, undefined, headers) }
  post(url, body) { return this.call('POST', url, body ?? {}) }
  put(url, body) { return this.call('PUT', url, body) }
}

async function register(label) {
  const client = new Client(label)
  const email = `${label}-${run}@e2e.local`
  const res = await client.post('/auth/register', {
    businessName: `E2E ${label} ${run}`,
    contactName: `E2E ${label}`,
    email,
    password,
    region: 'Almaty',
  })
  return { client, email, res }
}

function deadline(days) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function sql(statement) {
  return execFileSync('docker', ['compose', 'exec', '-T', 'postgres', 'psql', '-U', env.POSTGRES_USER ?? 'cargoprener', '-d', env.POSTGRES_DB ?? 'cargoprener', '-tAc', statement], { cwd: root, encoding: 'utf8' }).trim()
}

async function main() {
  console.log(`E2E run ${run} against ${base}\n`)

  // ---- Smoke ------------------------------------------------------------
  const anon = new Client('anon')
  const health = await anon.get('/health')
  check('SMK-01', 'Health endpoint reports ok', health.status === 200 && health.data?.status === 'ok', JSON.stringify(health))
  const home = await anon.get('/', { Accept: 'text/html' })
  check('SMK-02', 'Home page serves the SPA', home.status === 200 && home.type.includes('text/html'))
  const catalog = await anon.get('/products?pageSize=5')
  check('SMK-03', 'Public catalog lists products', catalog.status === 200 && Array.isArray(catalog.data?.items) && catalog.data.items.length > 0)

  // ---- Auth -------------------------------------------------------------
  const admin = new Client('admin')
  const adminLogin = await admin.post('/auth/login', { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD })
  check('AUTH-01', 'Admin logs in with the .env credentials', adminLogin.status === 200 && adminLogin.data?.role === 'admin', JSON.stringify(adminLogin.data))
  const badLogin = await new Client('bad').post('/auth/login', { email: env.ADMIN_EMAIL, password: 'wrong-password' })
  check('AUTH-02', 'Wrong password is rejected', badLogin.status === 401, `status ${badLogin.status}`)

  const buyerA = await register('buyer-a')
  const buyerB = await register('buyer-b')
  const supplierUser = await register('supplier')
  check('AUTH-03', 'New businesses can register', [buyerA, buyerB, supplierUser].every((item) => item.res.status === 201 || item.res.status === 200), JSON.stringify([buyerA.res.status, buyerB.res.status, supplierUser.res.status]))
  const me = await buyerA.client.get('/auth/me')
  check('AUTH-04', 'Session cookie identifies the user', me.status === 200 && me.data?.email === buyerA.email)
  const dup = await new Client('dup').post('/auth/register', { businessName: 'Dup', contactName: 'Dup', email: buyerA.email, password, region: 'Almaty' })
  check('AUTH-05', 'Duplicate email cannot register', dup.status >= 400 && dup.status < 500, `status ${dup.status}`)

  // ---- Admin + supplier setup ----------------------------------------------
  const supplier = await admin.post('/admin/suppliers', { name: `E2E Supplier ${run}`, description: 'Created by the e2e script.', region: 'Almaty' })
  check('ADM-01', 'Admin creates a supplier', supplier.status === 201 && supplier.data?.id, JSON.stringify(supplier.data))
  const verify = await admin.post(`/admin/suppliers/${supplier.data.id}/verify`)
  check('ADM-02', 'Admin verifies the supplier', verify.status === 200 && verify.data?.isVerified === true, JSON.stringify(verify.data))
  const forbidden = await buyerA.client.get('/admin/disputes')
  check('ADM-03', 'A business user cannot open admin endpoints', forbidden.status === 403, `status ${forbidden.status}`)

  sql(`UPDATE users SET role = 'supplier', supplier_id = '${supplier.data.id}' WHERE email = '${supplierUser.email}'`)
  const sup = new Client('supplier')
  const supLogin = await sup.post('/auth/login', { email: supplierUser.email, password })
  check('SUP-01', 'Linked supplier account logs in with the supplier role', supLogin.status === 200 && supLogin.data?.role === 'supplier', JSON.stringify(supLogin.data))

  const productBody = {
    name: `E2E Gloves ${run}`,
    description: 'Nitrile gloves, box of 100.',
    category: 'Workshop supplies',
    tags: ['gloves', 'e2e'],
    unit: 'box',
    retailPrice: 12,
    priceTiers: [
      { minQty: 50, unitPrice: 9 },
      { minQty: 100, unitPrice: 8 },
      { minQty: 200, unitPrice: 7 },
    ],
  }
  const created = await sup.post('/supplier/products', productBody)
  const productId = created.data?.id
  check('SUP-02', 'Supplier creates a product with three price tiers', created.status === 201 && created.data?.priceTiers?.length === 3, JSON.stringify(created.data))

  // ---- FIX 1: supplier minimum comes from the supplier, not the buyer ---------
  const order = await buyerA.client.post('/orders', { productId, moq: 1, deadline: deadline(14), quantity: 10 })
  const orderId = order.data?.id
  check('FIX1-01', 'Buyer-sent moq is ignored; order minimum = lowest tier (50)', order.status === 201 && order.data?.moq === 50, JSON.stringify({ status: order.status, moq: order.data?.moq }))
  check('FIX1-02', 'Order below the supplier minimum stays open', order.data?.status === 'open', order.data?.status)
  const order2 = await buyerB.client.post('/orders', { productId, moq: 100000, deadline: deadline(14), quantity: 60 })
  check('FIX1-03', 'Huge buyer-sent moq is ignored too; 60 >= 50 confirms at once', order2.status === 201 && order2.data?.moq === 50 && order2.data?.status === 'confirmed', JSON.stringify({ moq: order2.data?.moq, status: order2.data?.status }))
  const noMoq = await buyerB.client.post('/orders', { productId, deadline: deadline(14), quantity: 5 })
  check('FIX1-04', 'Order can be created without sending moq at all', noMoq.status === 201 && noMoq.data?.moq === 50, JSON.stringify({ status: noMoq.status, errors: noMoq.data?.fieldErrors }))
  const invalidOrder = await buyerA.client.post('/orders', { productId: 'nope', deadline: 'tomorrow', quantity: 0 })
  const fields = invalidOrder.data?.fieldErrors ?? {}
  check('FIX1-05', 'Validation errors no longer mention moq', invalidOrder.status === 422 && !('moq' in fields) && fields.quantity && fields.deadline && fields.productId, JSON.stringify(fields))
  const anonOrder = await anon.post('/orders', { productId, deadline: deadline(14), quantity: 5 })
  check('ORD-01', 'Signed-out users cannot create orders', anonOrder.status === 401, `status ${anonOrder.status}`)

  const join = await buyerB.client.post(`/orders/${orderId}/join`, { quantity: 45 })
  check('ORD-02', 'Second buyer joins; 10 + 45 reaches 50 and confirms the order', join.status === 200 && join.data?.collectedQty === 55 && join.data?.status === 'confirmed', JSON.stringify({ status: join.data?.status, collected: join.data?.collectedQty }))
  const rejoin = await buyerB.client.post(`/orders/${noMoq.data?.id}/join`, { quantity: 1 })
  check('ORD-03', 'The same buyer cannot join an open order twice', rejoin.status === 409, `status ${rejoin.status}`)
  const closed = await buyerA.client.post(`/orders/${order2.data?.id}/join`, { quantity: 1 })
  check('ORD-04', 'Nobody can join an order that is already confirmed', closed.status === 400, `status ${closed.status}`)

  // ---- FIX 2: product update ---------------------------------------------------
  const update = await sup.put(`/supplier/products/${productId}`, { ...productBody, name: `E2E Gloves v2 ${run}`, priceTiers: [{ minQty: 50, unitPrice: 8.5 }, ...productBody.priceTiers.slice(1)] })
  check('FIX2-01', 'Supplier updates a product (name + first tier price)', update.status === 200 && update.data?.name === `E2E Gloves v2 ${run}`, JSON.stringify({ status: update.status, data: update.data }))
  check('FIX2-02', 'All three price tiers survive the update', update.data?.priceTiers?.length === 3 && update.data.priceTiers[0].unitPrice === 8.5, JSON.stringify(update.data?.priceTiers))
  const emptyTags = await sup.put(`/supplier/products/${productId}`, { ...productBody, tags: [] })
  check('FIX2-03', 'Update with no tags does not crash', emptyTags.status === 200, `status ${emptyTags.status} ${JSON.stringify(emptyTags.data)}`)
  const badUpdate = await sup.put(`/supplier/products/${productId}`, { ...productBody, priceTiers: [] })
  check('FIX2-04', 'Invalid update returns a readable validation error, not a crash', badUpdate.status === 422 && badUpdate.data?.fieldErrors?.priceTiers, JSON.stringify(badUpdate.data))
  const publicProduct = await anon.get(`/products/${productId}`)
  check('FIX2-05', 'Public product card shows the updated product', publicProduct.status === 200 && Array.isArray(publicProduct.data?.priceTiers), `status ${publicProduct.status}`)

  // ---- Product photos -------------------------------------------------------------
  const noPhoto = await anon.get(`/products/${productId}`)
  check('IMG-01', 'A product without a photo has imageUrl null (the UI shows the category placeholder)', noPhoto.data?.imageUrl === null, JSON.stringify(noPhoto.data?.imageUrl))
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  const upload = async (bytes, type, name) => {
    const form = new FormData()
    form.append('file', new Blob([bytes], { type }), name)
    const res = await fetch(`${apiBase}/supplier/uploads`, { method: 'POST', headers: { Cookie: sup.cookie }, body: form })
    return { status: res.status, data: await res.json().catch(() => null) }
  }
  const uploaded = await upload(png, 'image/png', 'photo.png')
  check('IMG-02', 'Supplier uploads a PNG photo', uploaded.status === 201 && /^\/uploads\/[0-9a-f]{32}\.png$/.test(uploaded.data?.url ?? ''), JSON.stringify(uploaded))
  const notImage = await upload(Buffer.from('just text'), 'text/plain', 'notes.txt')
  check('IMG-03', 'A non-image file is rejected', notImage.status === 422 || notImage.status === 400, JSON.stringify(notImage))
  const withPhoto = await sup.put(`/supplier/products/${productId}`, { ...productBody, imageUrl: uploaded.data?.url })
  check('IMG-04', 'Supplier attaches the photo; the product returns its imageUrl', withPhoto.status === 200 && withPhoto.data?.imageUrl === uploaded.data?.url, JSON.stringify(withPhoto.data?.imageUrl))
  const served = await fetch(`${apiBase}${uploaded.data?.url}`)
  check('IMG-05', 'The photo is served through the site at /api/uploads/...', served.status === 200 && (served.headers.get('content-type') ?? '').startsWith('image/png'), `status ${served.status} ${served.headers.get('content-type')}`)
  const listed = await anon.get(`/products?q=${encodeURIComponent(run)}&pageSize=5`)
  check('IMG-06', 'The catalog list includes the photo', listed.data?.items?.some((item) => item.id === productId && item.imageUrl === uploaded.data?.url), JSON.stringify(listed.data?.items?.map((item) => item.imageUrl)))
  const foreign = await sup.put(`/supplier/products/${productId}`, { ...productBody, imageUrl: 'https://example.com/cat.png' })
  check('IMG-07', 'An outside image URL is rejected', foreign.status === 422 && foreign.data?.fieldErrors?.imageUrl, JSON.stringify(foreign.data))
  const removed = await sup.put(`/supplier/products/${productId}`, { ...productBody })
  check('IMG-08', 'Saving without imageUrl removes the photo', removed.status === 200 && removed.data?.imageUrl === null, JSON.stringify(removed.data?.imageUrl))
  await sup.put(`/supplier/products/${productId}`, { ...productBody, imageUrl: uploaded.data?.url })

  const pages = ['/supplier', '/supplier/orders', `/orders/${orderId}`, '/orders', '/admin/disputes', `/suppliers/${supplier.data.id}`, `/catalog/${productId}`]
  for (const page of pages) {
    const res = await anon.get(page, { Accept: 'text/html,application/xhtml+xml' })
    check('FIX2-06', `Reloading ${page} serves the app, not API JSON`, res.status === 200 && res.type.includes('text/html'), `status ${res.status} type ${res.type}`)
  }
  const apiStillWorks = await sup.get('/supplier/products')
  check('FIX2-07', 'API calls under /api reach the API', apiStillWorks.status === 200 && Array.isArray(apiStillWorks.data))
  check('FIX2-08', 'Page URL /admin/disputes and API URL /api/admin/disputes no longer collide', (await anon.get('/admin/disputes', { Accept: 'text/html' })).type.includes('text/html') && (await admin.get('/admin/disputes')).type.includes('json'))

  // ---- Payment and delivery ------------------------------------------------------
  const payA = await buyerA.client.post(`/orders/${orderId}/pay`, { shippingAddress: 'Abay Ave 1, Almaty', deliveryMethod: 'pickup' })
  check('PAY-01', 'Buyer A pays with pickup', payA.status === 200 && payA.data?.yourPaymentStatus === 'paid', JSON.stringify({ status: payA.status, data: payA.data?.message ?? payA.data?.yourPaymentStatus }))
  const payBadMethod = await buyerB.client.post(`/orders/${orderId}/pay`, { shippingAddress: 'Abay Ave 2', deliveryMethod: 'teleport' })
  check('PAY-02', 'Unknown delivery method is rejected', payBadMethod.status === 422, `status ${payBadMethod.status}`)
  const payB = await buyerB.client.post(`/orders/${orderId}/pay`, { shippingAddress: 'Abay Ave 2, Almaty', deliveryMethod: 'freight' })
  check('PAY-03', 'Buyer B pays; the order becomes paid', payB.status === 200 && payB.data?.status === 'paid', JSON.stringify({ status: payB.status, order: payB.data?.status }))

  const supOrders = await sup.get('/supplier/orders')
  const supOrder = Array.isArray(supOrders.data) ? supOrders.data.find((item) => item.id === orderId) : null
  check('DEL-01', 'Supplier sees the order with both participants', supOrder?.participants?.length === 2, JSON.stringify(supOrders.data).slice(0, 300))
  const partA = supOrder?.participants?.find((p) => p.quantity === 10)
  const ship = await sup.post(`/supplier/participations/${partA?.id}/ship`)
  const deliver = await sup.post(`/supplier/participations/${partA?.id}/deliver`)
  check('DEL-02', 'Supplier ships and delivers buyer A', ship.status === 200 && deliver.status === 200, `ship ${ship.status} deliver ${deliver.status}`)
  const receive = await buyerA.client.post(`/orders/${orderId}/receive`)
  check('DEL-03', 'Buyer A confirms receipt', receive.status === 200 && receive.data?.yourReceiptStatus === 'received', JSON.stringify({ status: receive.status, receipt: receive.data?.yourReceiptStatus }))

  // ---- FIX 3: resolve a dispute in the buyer's favour -----------------------------
  const opened = await buyerB.client.post(`/orders/${orderId}/disputes`, { reason: 'Half of the boxes arrived damaged' })
  const dispute = opened.data?.disputes?.find((item) => item.status === 'open')
  check('DSP-01', 'Buyer B opens a dispute', opened.status === 201 && dispute, JSON.stringify(opened.data?.disputes ?? opened.data))
  const outsider = await (await register('outsider')).client.post(`/orders/${orderId}/disputes`, { reason: 'I am not in this order' })
  check('DSP-02', 'Someone outside the order cannot open a dispute', outsider.status === 403, `status ${outsider.status}`)
  const noDecision = await admin.post(`/admin/disputes/${dispute?.id}/resolve`, { outcome: 'No decision given' })
  check('FIX3-01', 'Resolving without a decision is rejected', noDecision.status === 422 && noDecision.data?.fieldErrors?.decision, JSON.stringify(noDecision.data))
  const badDecision = await admin.post(`/admin/disputes/${dispute?.id}/resolve`, { decision: 'nobody' })
  check('FIX3-02', 'Unknown decision value is rejected', badDecision.status === 422, `status ${badDecision.status}`)
  const byBuyer = await buyerB.client.post(`/admin/disputes/${dispute?.id}/resolve`, { decision: 'buyer' })
  check('FIX3-03', 'A buyer cannot resolve their own dispute', byBuyer.status === 403, `status ${byBuyer.status}`)
  const resolved = await admin.post(`/admin/disputes/${dispute?.id}/resolve`, { decision: 'buyer', outcome: 'Refund for damaged boxes' })
  check('FIX3-04', "Admin resolves the dispute in the buyer's favour", resolved.status === 200 && resolved.data?.status === 'resolved' && resolved.data?.decision === 'buyer', JSON.stringify(resolved.data))
  const buyerView = await buyerB.client.get(`/orders/${orderId}`)
  const seen = buyerView.data?.disputes?.find((item) => item.id === dispute?.id)
  check('FIX3-05', 'Buyer sees the decision on their order', seen?.decision === 'buyer' && seen?.outcome === 'Refund for damaged boxes', JSON.stringify(seen))
  const again = await admin.post(`/admin/disputes/${dispute?.id}/resolve`, { decision: 'supplier' })
  check('FIX3-06', 'A resolved dispute cannot be re-decided', again.status === 400, `status ${again.status}`)
  const list = await admin.get('/admin/disputes')
  check('FIX3-07', 'Admin dispute list shows the decision', Array.isArray(list.data) && list.data.some((item) => item.id === dispute?.id && item.decision === 'buyer'))
  const notices = await buyerB.client.get('/notifications')
  const items = Array.isArray(notices.data) ? notices.data : notices.data?.items ?? []
  check('FIX3-08', 'Buyer gets a "dispute resolved" notification', items.some((item) => item.kind === 'dispute_resolved'), JSON.stringify(notices.data).slice(0, 300))

  const second = await buyerA.client.post(`/orders/${orderId}/disputes`, { reason: 'Wrong colour delivered to us' })
  const secondDispute = second.data?.disputes?.find((item) => item.status === 'open')
  const forSupplier = await admin.post(`/admin/disputes/${secondDispute?.id}/resolve`, { decision: 'supplier' })
  check('FIX3-09', "Admin can also resolve for the supplier, with no note", forSupplier.status === 200 && forSupplier.data?.decision === 'supplier' && forSupplier.data?.outcome === '', JSON.stringify(forSupplier.data))

  console.log(`\n${results.length - failed}/${results.length} checks passed`)
  process.exitCode = failed ? 1 : 0
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
