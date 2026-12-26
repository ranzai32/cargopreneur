import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { exampleCategories, exampleProducts, exampleSuppliers, initialExampleOrders } from '../data/exampleCatalog'
import type { AdminDispute, OpenDisputeInput, ResolveDisputeInput, ApiNotification, ApiOrder, ApiProduct, ApiSupplier, ApiUser, FieldErrors, NotificationKind, ProductFilters, ProductPage } from '../types/catalog'
import { ApiError, api, exampleMode } from './api'
import { deliveryChoice } from './delivery'
import type { ProfileInput } from './api'
import { filterProducts } from './catalog'

const userKey = 'cargoprener-user'
const orderKey = 'cargoprener-orders'
const noticeKey = 'cargoprener-notifications'

type ExampleNotification = ApiNotification & { userId: string }

type RegisterInput = {
  businessName: string
  contactName: string
  email: string
  password: string
  region: string
}

type SupplierInput = {
  name: string
  description: string
  region: string
}

type ProductInput = {
  supplierId: string
  name: string
  description: string
  category: string
  tags: string[]
  unit: string
  retailPrice: number
  imageUrl?: string
  priceTiers: Array<{ minQty: number; unitPrice: number }>
}

type AppState = {
  ready: boolean
  exampleMode: boolean
  user: ApiUser | null
  login: (email: string, password: string) => Promise<ApiUser>
  register: (input: RegisterInput) => Promise<void>
  logout: () => Promise<void>
  updateProfile: (input: ProfileInput) => Promise<void>
  loadProducts: (filters: ProductFilters) => Promise<ProductPage>
  loadProduct: (id: string) => Promise<ApiProduct>
  loadCategories: () => Promise<Array<{ name: string; count: number }>>
  loadOrders: (status?: string) => Promise<ApiOrder[]>
  loadOrder: (id: string) => Promise<ApiOrder>
  createOrder: (input: { productId: string; deadline: string; quantity: number }) => Promise<ApiOrder>
  joinOrder: (id: string, quantity: number) => Promise<ApiOrder>
  pay: (id: string, input: { shippingAddress: string; deliveryMethod: string }) => Promise<ApiOrder>
  receiveOrder: (id: string) => Promise<ApiOrder>
  loadAdminSuppliers: () => Promise<ApiSupplier[]>
  createSupplier: (input: SupplierInput) => Promise<ApiSupplier>
  verifySupplier: (id: string) => Promise<ApiSupplier>
  createProduct: (input: ProductInput) => Promise<ApiProduct>
  loadAdminOrders: () => Promise<ApiOrder[]>
  cancelOrder: (id: string) => Promise<ApiOrder>
  openDispute: (orderId: string, input: OpenDisputeInput) => Promise<ApiOrder>
  withdrawDispute: (id: string) => Promise<ApiOrder>
  loadAdminDisputes: () => Promise<AdminDispute[]>
  resolveDispute: (id: string, input: ResolveDisputeInput) => Promise<AdminDispute>
  shipParticipation: (id: string) => Promise<ApiOrder>
  deliverParticipation: (id: string) => Promise<ApiOrder>
  loadNotifications: () => Promise<ApiNotification[]>
  markNotificationsRead: () => Promise<void>
}

const AppStateContext = createContext<AppState | null>(null)

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<ApiUser | null>(null)
  const [orders, setOrders] = useState<ApiOrder[]>(() => {
    if (!exampleMode) return initialExampleOrders()
    return readJson<ApiOrder[]>(orderKey) ?? initialExampleOrders()
  })
  const [suppliers, setSuppliers] = useState<ApiSupplier[]>(() => [
    ...exampleSuppliers,
    {
      id: '66666666-6666-4666-8666-666666666666',
      name: 'QuickLot Imports',
      description: 'Awaiting review.',
      region: 'Newark, NJ',
      isVerified: false,
      productCount: 0,
    },
  ])

  const [notices, setNotices] = useState<ExampleNotification[]>(() => (
    exampleMode ? readJson<ExampleNotification[]>(noticeKey) ?? [] : []
  ))

  useEffect(() => {
    if (exampleMode) {
      setUser(readJson<ApiUser>(userKey))
      const savedOrders = readJson<ApiOrder[]>(orderKey)
      if (savedOrders) setOrders(savedOrders)
      setReady(true)
      return
    }
    api.me().then(setUser).catch(() => setUser(null)).finally(() => setReady(true))
  }, [])

  useEffect(() => {
    if (!exampleMode || !ready) return
    sessionStorage.setItem(orderKey, JSON.stringify(orders))
  }, [orders, ready])

  useEffect(() => {
    if (!exampleMode || !ready) return
    sessionStorage.setItem(noticeKey, JSON.stringify(notices))
  }, [notices, ready])

  function addExampleNotice(userId: string, kind: NotificationKind, order: ApiOrder) {
    setNotices((current) => [
      {
        id: crypto.randomUUID(),
        userId,
        kind,
        orderId: order.id,
        productName: order.product.name,
        createdAt: new Date().toISOString(),
        read: false,
      },
      ...current,
    ])
  }

  const value = useMemo<AppState>(() => ({
    ready,
    exampleMode,
    user,
    async login(email, password) {
      if (exampleMode) {
        const next = mockUser(email)
        sessionStorage.setItem(userKey, JSON.stringify(next))
        setUser(next)
        return next
      }
      const next = await api.login({ email, password })
      setUser(next)
      return next
    },
    async register(input) {
      if (exampleMode) {
        const next = {
          ...mockUser(input.email),
          businessName: input.businessName,
          contactName: input.contactName,
          region: input.region,
        }
        sessionStorage.setItem(userKey, JSON.stringify(next))
        setUser(next)
        return
      }
      setUser(await api.register(input))
    },
    async logout() {
      if (!exampleMode) await api.logout().catch(() => undefined)
      sessionStorage.removeItem(userKey)
      setUser(null)
    },
    async updateProfile(input) {
      if (!user) throw new ApiError(401, 'Authentication required')
      if (!exampleMode) {
        setUser(await api.updateMe(input))
        return
      }
      const next = { ...user, ...input, email: input.email.trim().toLowerCase() }
      sessionStorage.setItem(userKey, JSON.stringify(next))
      setUser(next)
    },
    async loadProducts(filters) {
      if (exampleMode) return filterProducts(exampleProducts, filters)
      return api.products(filters)
    },
    async loadProduct(id) {
      if (exampleMode) {
        const found = exampleProducts.find((item) => item.id === id)
        if (!found) throw new ApiError(404, 'Product not found')
        return found
      }
      return api.product(id)
    },
    async loadCategories() {
      if (exampleMode) return exampleCategories()
      return api.categories()
    },
    async loadOrders(status) {
      const source = exampleMode ? orders : await api.orders(status)
      if (!status || status === 'all') return source
      return source.filter((item) => item.status === status)
    },
    async loadOrder(id) {
      if (exampleMode) {
        const found = orders.find((item) => item.id === id)
        if (!found) throw new ApiError(404, 'Order not found')
        return found
      }
      return api.order(id)
    },
    async createOrder(input) {
      if (!user) throw new ApiError(401, 'Authentication required')
      if (!exampleMode) return api.createOrder(input)
      const product = exampleProducts.find((item) => item.id === input.productId)
      if (!product) throw new ApiError(400, 'Choose a product', { productId: 'Choose a product from the catalog' })
      const moq = product.priceTiers.length > 0 ? Math.min(...product.priceTiers.map((tier) => tier.minQty)) : 1
      const created: ApiOrder = {
        id: crypto.randomUUID(),
        status: input.quantity >= moq ? 'confirmed' : 'open',
        moq,
        deadline: new Date(`${input.deadline}T23:59:59`).toISOString(),
        createdAt: new Date().toISOString(),
        collectedQty: input.quantity,
        participantCount: 1,
        yourQuantity: input.quantity,
        yourPaymentStatus: 'unpaid',
        yourDeliveryStatus: 'pending',
        yourDeliveryMethod: null,
        yourShippingFee: null,
        yourReceiptStatus: 'pending',
        allPaid: false,
        disputes: [],
        participants: [
          {
            id: crypto.randomUUID(),
            quantity: input.quantity,
            shippingAddress: '',
            deliveryMethod: '',
            shippingFee: 0,
            paymentStatus: 'unpaid',
            deliveryStatus: 'pending',
            receiptStatus: 'pending',
          },
        ],
        product,
      }
      setOrders((current) => [created, ...current])
      addExampleNotice(user.id, 'order_created', created)
      if (created.status === 'confirmed') addExampleNotice(user.id, 'order_confirmed', created)
      return created
    },
    async joinOrder(id, quantity) {
      if (!user) throw new ApiError(401, 'Authentication required')
      if (!exampleMode) return api.joinOrder(id, quantity)
      const current = orders.find((item) => item.id === id)
      if (!current) throw new ApiError(404, 'Order not found')
      if (current.status !== 'open') throw new ApiError(400, 'This order is no longer open')
      if (current.yourQuantity) {
        throw new ApiError(409, 'You already joined this order', { quantity: 'You already joined this order' })
      }
      const collectedQty = current.collectedQty + quantity
      const updated: ApiOrder = {
        ...current,
        collectedQty,
        participantCount: current.participantCount + 1,
        yourQuantity: quantity,
        yourPaymentStatus: 'unpaid',
        yourDeliveryStatus: 'pending',
        yourDeliveryMethod: null,
        yourShippingFee: null,
        yourReceiptStatus: 'pending',
        allPaid: false,
        participants: [
          ...(current.participants ?? []),
          {
            id: crypto.randomUUID(),
            quantity,
            shippingAddress: '',
            deliveryMethod: '',
            shippingFee: 0,
            paymentStatus: 'unpaid',
            deliveryStatus: 'pending',
            receiptStatus: 'pending',
          },
        ],
        status: collectedQty >= current.moq ? 'confirmed' : 'open',
      }
      setOrders((items) => items.map((item) => (item.id === id ? updated : item)))
      if (updated.status === 'confirmed') addExampleNotice(user.id, 'order_confirmed', updated)
      return updated
    },
    async pay(id, input) {
      if (!user) throw new ApiError(401, 'Authentication required')
      const address = input.shippingAddress.trim()
      const choice = deliveryChoice(input.deliveryMethod, 1)
      const fieldErrors: Record<string, string> = {}
      if (!address) fieldErrors.shippingAddress = 'Enter a shipping address'
      if (!choice) fieldErrors.deliveryMethod = 'Choose a delivery method'
      if (Object.keys(fieldErrors).length > 0) {
        throw new ApiError(422, 'Check the highlighted fields', fieldErrors)
      }
      if (!exampleMode) return api.pay(id, { shippingAddress: address, deliveryMethod: input.deliveryMethod })
      const current = orders.find((item) => item.id === id)
      if (!current) throw new ApiError(404, 'Order not found')
      if (current.status !== 'confirmed') throw new ApiError(400, 'This order is not ready for payment')
      if (!current.yourQuantity) throw new ApiError(403, 'You are not part of this order')
      if (current.yourPaymentStatus === 'paid') throw new ApiError(409, 'This order is already paid')
      const priced = deliveryChoice(input.deliveryMethod, current.yourQuantity)
      if (!priced) throw new ApiError(422, 'Check the highlighted fields', { deliveryMethod: 'Choose a delivery method' })
      const allPaid = current.participantCount <= 1
      let marked = false
      const participants = (current.participants ?? []).map((part) => {
        if (marked || part.paymentStatus === 'paid' || part.quantity !== current.yourQuantity) return part
        marked = true
        return {
          ...part,
          paymentStatus: 'paid' as const,
          shippingAddress: address,
          deliveryMethod: priced.id,
          shippingFee: priced.price,
          deliveryStatus: 'pending' as const,
          receiptStatus: 'pending' as const,
        }
      })
      const updated: ApiOrder = {
        ...current,
        yourPaymentStatus: 'paid',
        yourDeliveryStatus: 'pending',
        yourDeliveryMethod: priced.id,
        yourShippingFee: priced.price,
        yourShippingAddress: address,
        yourPaidAt: new Date().toISOString(),
        yourReceiptStatus: 'pending',
        allPaid,
        participants,
        status: allPaid ? 'paid' : 'confirmed',
      }
      setOrders((items) => items.map((item) => (item.id === id ? updated : item)))
      addExampleNotice(user.id, 'payment_received', updated)
      return updated
    },
    async loadAdminSuppliers() {
      if (user?.role !== 'admin') throw new ApiError(403, 'You do not have access to this')
      if (!exampleMode) return api.adminSuppliers()
      return [...suppliers].sort((a, b) => a.name.localeCompare(b.name))
    },
    async createSupplier(input) {
      if (user?.role !== 'admin') throw new ApiError(403, 'You do not have access to this')
      if (!exampleMode) return api.createSupplier(input)
      const created: ApiSupplier = {
        id: crypto.randomUUID(),
        name: input.name.trim(),
        description: input.description.trim(),
        region: input.region.trim(),
        isVerified: false,
        productCount: 0,
      }
      setSuppliers((current) => [...current, created])
      return created
    },
    async verifySupplier(id) {
      if (user?.role !== 'admin') throw new ApiError(403, 'You do not have access to this')
      if (!exampleMode) return api.verifySupplier(id)
      const found = suppliers.find((item) => item.id === id)
      if (!found) throw new ApiError(404, 'Supplier not found')
      const updated = { ...found, isVerified: true }
      setSuppliers((current) => current.map((item) => (item.id === id ? updated : item)))
      return updated
    },
    async createProduct(input) {
      if (user?.role !== 'admin') throw new ApiError(403, 'You do not have access to this')
      if (!exampleMode) return api.createProduct(input)
      const supplier = suppliers.find((item) => item.id === input.supplierId)
      if (!supplier) throw new ApiError(422, 'Check the highlighted fields', { supplierId: 'Choose a supplier' })
      setSuppliers((current) => current.map((item) => (
        item.id === supplier.id ? { ...item, productCount: (item.productCount ?? 0) + 1 } : item
      )))
      return {
        id: crypto.randomUUID(),
        name: input.name.trim(),
        description: input.description.trim(),
        category: input.category.trim(),
        tags: input.tags,
        unit: input.unit.trim(),
        retailPrice: input.retailPrice,
        imageUrl: input.imageUrl ?? null,
        rating: 0,
        reviewCount: 0,
        supplier: {
          id: supplier.id,
          name: supplier.name,
          region: supplier.region,
          isVerified: supplier.isVerified,
        },
        priceTiers: [...input.priceTiers].sort((left, right) => left.minQty - right.minQty),
        createdAt: new Date().toISOString(),
      }
    },
    async loadAdminOrders() {
      if (user?.role !== 'admin') throw new ApiError(403, 'You do not have access to this')
      if (!exampleMode) return api.adminOrders()
      return orders
    },
    async cancelOrder(id) {
      if (user?.role !== 'admin') throw new ApiError(403, 'You do not have access to this')
      if (!exampleMode) return api.cancelOrder(id)
      const current = orders.find((item) => item.id === id)
      if (!current) throw new ApiError(404, 'Order not found')
      if (current.status !== 'open' && current.status !== 'confirmed') {
        throw new ApiError(400, 'This order can no longer be cancelled')
      }
      const updated: ApiOrder = { ...current, status: 'cancelled' }
      setOrders((items) => items.map((item) => (item.id === id ? updated : item)))
      return updated
    },
    async openDispute(orderId, input) {
      if (!user) throw new ApiError(401, 'Authentication required')
      const trimmed = input.reason.trim()
      if (trimmed.length < 8) {
        throw new ApiError(422, 'Check the highlighted fields', { reason: 'Use at least 8 characters' })
      }
      if (trimmed.length > 500) {
        throw new ApiError(422, 'Check the highlighted fields', { reason: 'Use at most 500 characters' })
      }
      if (!exampleMode) return api.openDispute(orderId, { ...input, reason: trimmed })
      const current = orders.find((item) => item.id === orderId)
      if (!current) throw new ApiError(404, 'Order not found')
      if (!current.yourQuantity) throw new ApiError(403, 'You are not part of this order')
      if (current.yourDeliveryStatus !== 'delivered' || (current.status !== 'paid' && current.status !== 'completed')) {
        throw new ApiError(400, 'You can open a dispute after the supplier marks your order delivered')
      }
      if ((current.disputes ?? []).some((item) => item.status === 'open' && item.openedBy === user.id)) {
        throw new ApiError(409, 'You already have an open dispute on this order')
      }
      const updated: ApiOrder = {
        ...current,
        disputes: [
          ...(current.disputes ?? []),
          {
            id: crypto.randomUUID(),
            orderId,
            openedBy: user.id,
            businessName: user.businessName,
            category: input.category,
            reason: trimmed,
            photos: input.photos,
            status: 'open',
            supplierResponse: '',
            supplierPhotos: [],
            supplierRespondedAt: null,
            decision: '',
            refundAmount: 0,
            outcome: '',
            createdAt: new Date().toISOString(),
            resolvedAt: null,
          },
        ],
      }
      setOrders((items) => items.map((item) => (item.id === orderId ? updated : item)))
      addExampleNotice(user.id, 'dispute_opened', updated)
      return updated
    },
    async withdrawDispute(id) {
      if (!user) throw new ApiError(401, 'Authentication required')
      if (!exampleMode) return api.withdrawDispute(id)
      const current = orders.find((item) => (item.disputes ?? []).some((dispute) => dispute.id === id))
      if (!current) throw new ApiError(404, 'Dispute not found')
      const updated: ApiOrder = {
        ...current,
        disputes: (current.disputes ?? []).map((dispute) => (
          dispute.id === id ? { ...dispute, status: 'withdrawn' as const, resolvedAt: new Date().toISOString() } : dispute
        )),
      }
      setOrders((items) => items.map((item) => (item.id === current.id ? updated : item)))
      return updated
    },
    async loadAdminDisputes() {
      if (user?.role !== 'admin') throw new ApiError(403, 'You do not have access to this')
      if (!exampleMode) return api.adminDisputes()
      return orders.flatMap((order) => (order.disputes ?? []).map((dispute) => exampleDetail(order, dispute)))
    },
    async resolveDispute(id, input) {
      if (user?.role !== 'admin') throw new ApiError(403, 'You do not have access to this')
      const trimmed = input.outcome.trim()
      const decision = input.decision
      if (!exampleMode) return api.resolveDispute(id, { ...input, outcome: trimmed })
      const current = orders.find((item) => (item.disputes ?? []).some((dispute) => dispute.id === id))
      if (!current) throw new ApiError(404, 'Dispute not found')
      const existing = (current.disputes ?? []).find((dispute) => dispute.id === id)
      if (!existing || existing.status !== 'open') throw new ApiError(400, 'This dispute is already resolved')
      const resolved: AdminDispute = {
        ...exampleDetail(current, existing),
        status: 'resolved',
        decision,
        refundAmount: decision === 'buyer' ? input.refundAmount ?? 0 : 0,
        outcome: trimmed,
        resolvedAt: new Date().toISOString(),
      }
      const updated: ApiOrder = {
        ...current,
        disputes: (current.disputes ?? []).map((dispute) => (dispute.id === id ? resolved : dispute)),
      }
      setOrders((items) => items.map((item) => (item.id === current.id ? updated : item)))
      return resolved
    },
    async receiveOrder(id) {
      if (!user) throw new ApiError(401, 'Authentication required')
      if (!exampleMode) return api.receiveOrder(id)
      const current = orders.find((item) => item.id === id)
      if (!current) throw new ApiError(404, 'Order not found')
      if (!current.yourQuantity) throw new ApiError(403, 'You are not part of this order')
      if (current.yourPaymentStatus !== 'paid' || current.yourDeliveryStatus !== 'delivered' || current.yourReceiptStatus === 'received') {
        throw new ApiError(400, 'Confirm receipt after the supplier marks the order delivered')
      }
      if (current.status !== 'paid' && current.status !== 'completed') {
        throw new ApiError(400, 'Confirm receipt after the supplier marks the order delivered')
      }
      let marked = false
      const participants = (current.participants ?? []).map((part) => {
        if (marked || part.paymentStatus !== 'paid' || part.quantity !== current.yourQuantity) return part
        marked = true
        return { ...part, receiptStatus: 'received' as const }
      })
      const completed = participants.every((part) => part.deliveryStatus === 'delivered' && part.receiptStatus === 'received')
      const updated: ApiOrder = {
        ...current,
        participants,
        yourReceiptStatus: 'received',
        yourReceivedAt: new Date().toISOString(),
        status: completed ? 'completed' : current.status,
      }
      setOrders((items) => items.map((item) => (item.id === id ? updated : item)))
      return updated
    },
    async shipParticipation(id) {
      if (user?.role !== 'admin') throw new ApiError(403, 'You do not have access to this')
      if (!exampleMode) return api.shipParticipation(id)
      const updated = advanceExampleDelivery(orders, id, 'shipped')
      setOrders((items) => items.map((item) => (item.id === updated.id ? updated : item)))
      return updated
    },
    async deliverParticipation(id) {
      if (user?.role !== 'admin') throw new ApiError(403, 'You do not have access to this')
      if (!exampleMode) return api.deliverParticipation(id)
      const updated = advanceExampleDelivery(orders, id, 'delivered')
      setOrders((items) => items.map((item) => (item.id === updated.id ? updated : item)))
      return updated
    },
    async loadNotifications() {
      if (!user) return []
      if (!exampleMode) return api.notifications()
      return notices.filter((item) => item.userId === user.id)
    },
    async markNotificationsRead() {
      if (!user) return
      if (!exampleMode) return api.readNotifications()
      setNotices((current) => current.map((item) => (item.userId === user.id ? { ...item, read: true } : item)))
    },
  }), [notices, orders, ready, suppliers, user])

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
}

export function useAppState() {
  const value = useContext(AppStateContext)
  if (!value) throw new Error('App state is missing')
  return value
}

export function runsShop(user: ApiUser | null) {
  return user?.role === 'supplier' && user.supplierId !== null
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

export function fieldErrorsOf(error: unknown): FieldErrors {
  return isApiError(error) && error.fieldErrors ? error.fieldErrors : {}
}

function advanceExampleDelivery(orders: ApiOrder[], participationId: string, next: 'shipped' | 'delivered'): ApiOrder {
  const order = orders.find((item) => item.participants?.some((part) => part.id === participationId))
  if (!order) throw new ApiError(404, 'Participation not found')
  const part = order.participants.find((item) => item.id === participationId)
  if (!part) throw new ApiError(404, 'Participation not found')
  const payable = part.paymentStatus === 'paid' && (order.status === 'paid' || order.status === 'completed')
  const allowed = next === 'shipped' ? part.deliveryStatus === 'pending' : part.deliveryStatus === 'shipped'
  if (!payable || !allowed) throw new ApiError(400, 'This shipment cannot be updated')
  const participants = order.participants.map((item) => (
    item.id === participationId ? { ...item, deliveryStatus: next } : item
  ))
  const completed = participants.every((item) => item.deliveryStatus === 'delivered' && item.receiptStatus === 'received')
  const yours = order.yourQuantity != null && part.quantity === order.yourQuantity && order.yourPaymentStatus === 'paid'
  return {
    ...order,
    status: completed ? 'completed' : order.status,
    participants,
    yourDeliveryStatus: yours ? next : order.yourDeliveryStatus,
    ...(yours && { [next === 'shipped' ? 'yourShippedAt' : 'yourDeliveredAt']: new Date().toISOString() }),
  }
}

function mockUser(email: string): ApiUser {
  return {
    id: `local-${email.toLowerCase()}`,
    businessName: 'Your business',
    contactName: 'You',
    email: email.toLowerCase(),
    region: 'Local example',
    role: 'business',
    supplierId: null,
    createdAt: new Date().toISOString(),
  }
}

function readJson<T>(key: string): T | null {
  const raw = sessionStorage.getItem(key)
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

/** Demo-mode stand-in for the dispute details the API returns. */
function exampleDetail(order: ApiOrder, dispute: ApiOrder['disputes'][number]): AdminDispute {
  return {
    ...dispute,
    productName: order.product.name,
    productUnit: order.product.unit,
    orderStatus: order.status,
    supplierId: order.product.supplier.id,
    supplierName: order.product.supplier.name,
    quantity: order.yourQuantity ?? 0,
    paymentStatus: order.yourPaymentStatus ?? '',
    deliveryStatus: order.yourDeliveryStatus ?? '',
    receiptStatus: order.yourReceiptStatus ?? '',
    deliveryMethod: order.yourDeliveryMethod ?? '',
    shippingFee: order.yourShippingFee ?? 0,
    paidAmount: 0,
    refundedAmount: 0,
    refundable: 0,
  }
}
