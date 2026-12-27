import type { SupplierLogin, AdminDispute, DisputeDetail, OpenDisputeInput, ResolveDisputeInput, ApiNotification, ApiOrder, ApiProduct, ApiReview, ApiSupplier, ApiUser, FieldErrors, ProductFilters, ProductPage } from '../types/catalog'

export const apiBase = resolveApiBase(import.meta.env.VITE_API_URL ?? 'http://localhost:8080')

// nginx serves the API under /api on the site's own address (see nginx.conf).
// A build configured with just the site's address, e.g. VITE_API_URL=http://203.0.113.5,
// would send API calls to page routes and get HTML back, so add /api for it.
function resolveApiBase(configured: string) {
  if (typeof window === 'undefined') return configured
  try {
    const url = new URL(configured, window.location.origin)
    if (url.origin === window.location.origin && (url.pathname === '' || url.pathname === '/')) {
      return '/api'
    }
  } catch {
    return configured
  }
  return configured.replace(/\/+$/, '')
}

export const exampleMode = import.meta.env.VITE_USE_MOCKS !== 'false'

export type ProfileInput = Pick<ApiUser, 'businessName' | 'contactName' | 'email' | 'region' | 'description' | 'phone'>

export type SavedAddress = {
  id: string
  label: string
  line: string
  updatedAt: string
}

export class ApiError extends Error {
  status: number
  fieldErrors?: FieldErrors

  constructor(status: number, message: string, fieldErrors?: FieldErrors) {
    super(message)
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

export const api = {
  me: () => request<ApiUser>('/auth/me'),
  login: (body: { email: string; password: string }) =>
    request<ApiUser>('/auth/login', { method: 'POST', body }),
  register: (body: {
    businessName: string
    contactName: string
    email: string
    password: string
    region: string
  }) => request<ApiUser>('/auth/register', { method: 'POST', body }),
  logout: () => request<void>('/auth/logout', { method: 'POST' }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<void>('/auth/me/password', { method: 'POST', body }),
  updateMe: (body: ProfileInput) => request<ApiUser>('/auth/me', { method: 'POST', body }),
  products: (filters: ProductFilters) => request<ProductPage>(`/products${queryString(filters)}`),
  product: (id: string) => request<ApiProduct>(`/products/${id}`),
  supplier: (id: string) => request<ApiSupplier>(`/suppliers/${id}`),
  categories: () => request<Array<{ name: string; count: number }>>('/categories'),
  orders: (status?: string) => request<ApiOrder[]>(`/orders${status ? `?status=${status}` : ''}`),
  order: (id: string) => request<ApiOrder>(`/orders/${id}`),
  createOrder: (body: { productId: string; deadline: string; quantity: number }) =>
    request<ApiOrder>('/orders', { method: 'POST', body }),
  joinOrder: (id: string, quantity: number) =>
    request<ApiOrder>(`/orders/${id}/join`, { method: 'POST', body: { quantity } }),
  pay: (id: string, body: { shippingAddress: string; deliveryMethod: string }) =>
    request<ApiOrder>(`/orders/${id}/pay`, { method: 'POST', body }),
  receiveOrder: (id: string) => request<ApiOrder>(`/orders/${id}/receive`, { method: 'POST' }),
  addresses: (q: string) => request<{ items: string[] }>(`/addresses?q=${encodeURIComponent(q)}`),
  regions: (q: string) => request<{ items: string[] }>(`/regions?q=${encodeURIComponent(q)}`),
  savedAddresses: () => request<SavedAddress[]>('/me/addresses'),
  createAddress: (body: { label: string; line: string }) =>
    request<SavedAddress>('/me/addresses', { method: 'POST', body }),
  updateAddress: (id: string, body: { label: string; line: string }) =>
    request<SavedAddress>(`/me/addresses/${id}`, { method: 'POST', body }),
  deleteAddress: (id: string) => request<void>(`/me/addresses/${id}`, { method: 'DELETE' }),
  uploadPhoto: (file: File) => uploadFile('/admin/uploads', file),
  supplierUpload: (file: File) => uploadFile('/supplier/uploads', file),
  productReviews: (id: string) => request<ApiReview[]>(`/products/${id}/reviews`),
  supplierReviews: (id: string) => request<ApiReview[]>(`/suppliers/${id}/reviews`),
  writeProductReview: (id: string, body: { rating: number; body: string }) =>
    request<void>(`/products/${id}/reviews`, { method: 'POST', body }),
  writeSupplierReview: (id: string, body: { rating: number; body: string }) =>
    request<void>(`/suppliers/${id}/reviews`, { method: 'POST', body }),
  supplierProducts: () => request<ApiProduct[]>('/supplier/products'),
  createSupplierProduct: (body: SupplierProductBody) => request<ApiProduct>('/supplier/products', { method: 'POST', body }),
  updateSupplierProduct: (id: string, body: SupplierProductBody) => request<ApiProduct>(`/supplier/products/${id}`, { method: 'PUT', body }),
  deleteSupplierProduct: (id: string) => request<void>(`/supplier/products/${id}`, { method: 'DELETE' }),
  supplierOrders: () => request<ApiOrder[]>('/supplier/orders'),
  supplierShip: (id: string) => request<ApiOrder>(`/supplier/participations/${id}/ship`, { method: 'POST' }),
  supplierDeliver: (id: string) => request<ApiOrder>(`/supplier/participations/${id}/deliver`, { method: 'POST' }),
  adminSuppliers: () => request<ApiSupplier[]>('/admin/suppliers'),
  createSupplier: (body: { name: string; description: string; region: string }) =>
    request<ApiSupplier>('/admin/suppliers', { method: 'POST', body }),
  supplierLogins: () => request<SupplierLogin[]>('/admin/supplier-logins'),
  assignSupplierLogin: (supplierId: string, email: string) =>
    request<SupplierLogin>(`/admin/suppliers/${supplierId}/logins`, { method: 'POST', body: { email } }),
  removeSupplierLogin: (supplierId: string, userId: string) =>
    request<void>(`/admin/suppliers/${supplierId}/logins/${userId}`, { method: 'DELETE' }),
  verifySupplier: (id: string) => request<ApiSupplier>(`/admin/suppliers/${id}/verify`, { method: 'POST' }),
  createProduct: (body: {
    supplierId: string
    name: string
    description: string
    category: string
    tags: string[]
    unit: string
    retailPrice: number
    imageUrl?: string
    priceTiers: Array<{ minQty: number; unitPrice: number }>
  }) => request<ApiProduct>('/admin/products', { method: 'POST', body }),
  adminOrders: () => request<ApiOrder[]>('/admin/orders'),
  cancelOrder: (id: string) => request<ApiOrder>(`/admin/orders/${id}/cancel`, { method: 'POST' }),
  openDispute: (id: string, body: OpenDisputeInput) =>
    request<ApiOrder>(`/orders/${id}/disputes`, { method: 'POST', body }),
  withdrawDispute: (id: string) => request<ApiOrder>(`/disputes/${id}/withdraw`, { method: 'POST' }),
  supplierDisputes: () => request<DisputeDetail[]>('/supplier/disputes'),
  respondToDispute: (id: string, body: { response: string; photos: string[] }) =>
    request<DisputeDetail>(`/supplier/disputes/${id}/respond`, { method: 'POST', body }),
  adminDisputes: () => request<AdminDispute[]>('/admin/disputes'),
  resolveDispute: (id: string, body: ResolveDisputeInput) =>
    request<AdminDispute>(`/admin/disputes/${id}/resolve`, { method: 'POST', body }),
  changeQuantity: (id: string, quantity: number) =>
    request<ApiOrder>(`/orders/${id}/participation`, { method: 'PUT', body: { quantity } }),
  postDisputeMessage: (id: string, body: { message: string; photos: string[] }) =>
    request<DisputeDetail>(`/disputes/${id}/messages`, { method: 'POST', body }),
  supplierProfile: () => request<ApiSupplier>('/supplier/profile'),
  updateSupplierProfile: (body: { description: string; contactEmail: string; contactPhone: string }) =>
    request<ApiSupplier>('/supplier/profile', { method: 'PUT', body }),
  /** Photo upload for any signed-in user, e.g. dispute evidence. */
  uploadEvidence: (file: File) => uploadFile('/me/uploads', file),
  shipParticipation: (id: string) => request<ApiOrder>(`/admin/participations/${id}/ship`, { method: 'POST' }),
  deliverParticipation: (id: string) => request<ApiOrder>(`/admin/participations/${id}/deliver`, { method: 'POST' }),
  notifications: () => request<ApiNotification[]>('/notifications'),
  readNotifications: () => request<void>('/notifications/read', { method: 'POST' }),
}

type SupplierProductBody = {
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

async function uploadFile(path: string, file: File) {
  const body = new FormData()
  body.append('file', file)
  const response = await fetch(`${apiBase}${path}`, {
    method: 'POST',
    credentials: 'include',
    body,
  })
  const payload = (await response.json().catch(() => null)) as { url?: string; message?: string } | null
  if (!response.ok || !payload?.url) {
    throw new ApiError(response.status, payload?.message || 'Photo could not be uploaded')
  }
  return payload.url
}

const orderListeners = new Set<() => void>()

/** Calls back after this browser changes an order: joining, paying, confirming receipt. */
export function onOrdersChanged(listener: () => void) {
  orderListeners.add(listener)
  return () => {
    orderListeners.delete(listener)
  }
}

async function request<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const response = await fetch(`${apiBase}${path}`, {
    method: init?.method ?? 'GET',
    credentials: 'include',
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
  })
  if (response.status === 204) return undefined as T
  const isJson = (response.headers.get('content-type') ?? '').includes('application/json')
  if (response.ok && !isJson) {
    // A success without JSON means the request reached the web server instead of the API.
    throw new ApiError(502, 'The server sent an unexpected response. Try again.')
  }
  const payload = (await response.json().catch(() => null)) as {
    message?: string
    fieldErrors?: FieldErrors
  } | null
  if (!response.ok) {
    throw new ApiError(response.status, payload?.message || 'Request failed', payload?.fieldErrors)
  }
  if (init?.method && init.method !== 'GET' && /^\/(orders|disputes)\b/.test(path)) {
    orderListeners.forEach((listener) => listener())
  }
  return payload as T
}

function queryString(filters: ProductFilters) {
  const params = new URLSearchParams()
  if (filters.q) params.set('q', filters.q)
  if (filters.category) params.set('category', filters.category)
  if (filters.supplierId) params.set('supplierId', filters.supplierId)
  if (filters.sort) params.set('sort', filters.sort)
  if (filters.page) params.set('page', String(filters.page))
  if (filters.pageSize) params.set('pageSize', String(filters.pageSize))
  const value = params.toString()
  return value ? `?${value}` : ''
}
