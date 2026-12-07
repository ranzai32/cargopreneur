export type ApiSupplier = {
  id: string
  name: string
  description?: string
  region: string
  isVerified: boolean
  productCount?: number
  rating?: number
  reviewCount?: number
  disputesResolved?: number
  disputesLost?: number
}

export type ApiPriceTier = {
  minQty: number
  unitPrice: number
}

export type ApiProduct = {
  id: string
  name: string
  description: string
  category: string
  tags: string[]
  unit: string
  retailPrice: number
  imageUrl: string | null
  rating: number
  reviewCount: number
  supplier: {
    id: string
    name: string
    region: string
    isVerified: boolean
  }
  priceTiers: ApiPriceTier[]
  createdAt: string
}

export type ApiUser = {
  id: string
  businessName: string
  contactName: string
  email: string
  region: string
  role: 'business' | 'admin' | 'supplier'
  supplierId: string | null
  createdAt: string
}

export type DeliveryStatus = 'pending' | 'shipped' | 'delivered'
export type ReceiptStatus = 'pending' | 'received'
export type DeliveryMethod = 'pickup' | 'freight' | 'express'

export type ApiParticipation = {
  id: string
  quantity: number
  shippingAddress: string
  deliveryMethod: string
  shippingFee: number
  paymentStatus: 'unpaid' | 'paid'
  deliveryStatus: DeliveryStatus
  receiptStatus: ReceiptStatus
  refundedAmount?: number
  autoReceived?: boolean
}

export type ApiReview = {
  id: string
  author: string
  rating: number
  body: string
  createdAt: string
}

export type DisputeDecision = 'buyer' | 'supplier'

export type DisputeCategory = 'damaged' | 'short' | 'wrong_item' | 'not_delivered' | 'other'
export type DisputeStatus = 'open' | 'resolved' | 'withdrawn'

export type ApiDispute = {
  id: string
  orderId: string
  openedBy: string
  businessName: string
  category: DisputeCategory
  reason: string
  photos: string[]
  status: DisputeStatus
  supplierResponse: string
  supplierPhotos: string[]
  supplierRespondedAt: string | null
  decision: DisputeDecision | ''
  refundAmount: number
  outcome: string
  createdAt: string
  resolvedAt: string | null
}

/** A dispute with what an admin or supplier needs to judge it. */
export type DisputeDetail = ApiDispute & {
  productName: string
  productUnit: string
  orderStatus: ApiOrder['status']
  supplierId: string
  supplierName: string
  quantity: number
  paymentStatus: 'unpaid' | 'paid' | ''
  deliveryStatus: DeliveryStatus | ''
  receiptStatus: ReceiptStatus | ''
  deliveryMethod: string
  shippingFee: number
  paidAmount: number
  refundedAmount: number
  refundable: number
}

export type AdminDispute = DisputeDetail

export type OpenDisputeInput = { category: DisputeCategory; reason: string; photos: string[] }
export type ResolveDisputeInput = { decision: DisputeDecision; outcome: string; refundAmount?: number | null }

export type ApiOrder = {
  id: string
  status: 'open' | 'confirmed' | 'paid' | 'completed' | 'cancelled'
  moq: number
  deadline: string
  createdAt: string
  collectedQty: number
  participantCount: number
  yourQuantity: number | null
  yourPaymentStatus: 'unpaid' | 'paid' | null
  yourDeliveryStatus: DeliveryStatus | null
  yourDeliveryMethod: DeliveryMethod | null
  yourShippingFee: number | null
  yourReceiptStatus: ReceiptStatus | null
  yourRefundedAmount?: number | null
  allPaid: boolean
  participants: ApiParticipation[]
  disputes: ApiDispute[]
  product: ApiProduct
}

export type NotificationKind =
  | 'order_created'
  | 'order_confirmed'
  | 'order_cancelled'
  | 'payment_received'
  | 'shipment_sent'
  | 'shipment_delivered'
  | 'dispute_opened'
  | 'dispute_resolved'
  | 'dispute_responded'
  | 'dispute_withdrawn'
  | 'receipt_auto_confirmed'

export type ApiNotification = {
  id: string
  kind: NotificationKind
  orderId: string
  productName: string
  createdAt: string
  read: boolean
}

export type ProductPage = {
  items: ApiProduct[]
  total: number
  page: number
  pageSize: number
}

export type ProductFilters = {
  q?: string
  category?: string
  supplierId?: string
  sort?: 'newest' | 'name' | 'price_asc' | 'price_desc' | 'rating'
  page?: number
  pageSize?: number
}

export type FieldErrors = Record<string, string>
