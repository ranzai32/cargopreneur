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
  contactEmail?: string
  contactPhone?: string
}

export type SupplierLogin = {
  supplierId: string
  userId: string
  email: string
  contactName: string
  businessName: string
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
  description?: string
  phone?: string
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
  buyerName?: string
  buyerContact?: string
  buyerEmail?: string
  buyerPhone?: string
  buyerAbout?: string
}

export type CoBuyer = {
  businessName: string
  contactName: string
  email: string
  phone?: string
  description?: string
  quantity: number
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
  messages?: DisputeMessage[]
}

export type DisputeMessage = {
  id: string
  authorRole: 'buyer' | 'supplier' | 'admin'
  authorName: string
  body: string
  photos: string[]
  createdAt: string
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
  yourAmountPaid?: number | null
  yourAutoReceived?: boolean | null
  /** Your own delivery address and dates; other buyers' are never sent. */
  yourShippingAddress?: string | null
  yourPaidAt?: string | null
  yourShippedAt?: string | null
  yourDeliveredAt?: string | null
  yourReceivedAt?: string | null
  allPaid: boolean
  participants: ApiParticipation[]
  /** Other businesses in the order; only sent to participants. */
  coBuyers?: CoBuyer[]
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
  | 'dispute_message'
  | 'supplier_order_created'
  | 'supplier_order_joined'
  | 'supplier_order_confirmed'
  | 'supplier_payment_received'
  | 'supplier_order_ready'
  | 'supplier_order_cancelled'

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
