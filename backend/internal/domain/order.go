package domain

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
)

const (
	OrderOpen      = "open"
	OrderConfirmed = "confirmed"
	OrderPaid      = "paid"
	OrderCompleted = "completed"
	OrderCancelled = "cancelled"

	PaymentUnpaid = "unpaid"
	PaymentPaid   = "paid"

	DeliveryPending   = "pending"
	DeliveryShipped   = "shipped"
	DeliveryDelivered = "delivered"

	ReceiptPending  = "pending"
	ReceiptReceived = "received"
)

var (
	ErrProductUnavailable   = errors.New("product unavailable")
	ErrOrderClosed          = errors.New("order closed")
	ErrAlreadyJoined        = errors.New("already joined")
	ErrNotReadyForPayment   = errors.New("order not ready for payment")
	ErrNotParticipant       = errors.New("not a participant")
	ErrAlreadyPaid          = errors.New("already paid")
	ErrUnknownDelivery      = errors.New("unknown delivery method")
	ErrAddressLimit         = errors.New("address limit reached")
	ErrOrderNotCancellable  = errors.New("order not cancellable")
	ErrShipmentNotUpdatable = errors.New("shipment cannot be updated")
	ErrReceiptNotAllowed    = errors.New("receipt cannot be confirmed")
	ErrDisputeNotAllowed    = errors.New("dispute not allowed")
	ErrDisputeOpen          = errors.New("dispute already open")
	ErrDisputeClosed        = errors.New("dispute already resolved")
	ErrProductInUse         = errors.New("product in use")
	// ErrQuantityLocked: someone already paid, so amounts can't change.
	ErrQuantityLocked = errors.New("quantity locked after payment")
)

// BelowMinimumError: in a confirmed order, the change would drop the pool
// under the supplier minimum. Least is the smallest quantity allowed.
type BelowMinimumError struct {
	Least int
}

func (e BelowMinimumError) Error() string {
	return fmt.Sprintf("quantity would drop the order below its minimum; least allowed is %d", e.Least)
}

type Order struct {
	ID                 uuid.UUID
	ProductID          uuid.UUID
	Status             string
	MOQ                int
	Deadline           time.Time
	CreatedAt          time.Time
	CollectedQty       int
	ParticipantCount   int
	YourQuantity       *int
	YourPaymentStatus  *string
	YourDeliveryStatus *string
	YourDeliveryMethod *string
	YourShippingFee    *float64
	YourReceiptStatus  *string
	YourRefundedAmount *float64
	YourAmountPaid     *float64
	YourAutoReceived   *bool
	// The viewer's own delivery address and dates, never another buyer's.
	YourShippingAddress *string
	YourPaidAt          *time.Time
	YourShippedAt       *time.Time
	YourDeliveredAt     *time.Time
	YourReceivedAt      *time.Time
	AllPaid             bool
	Participants        []Participation
	Disputes            []Dispute
	Product             Product
}

type Participation struct {
	ID uuid.UUID
	// UserID is internal: it is never sent to clients.
	UserID          uuid.UUID
	Quantity        int
	ShippingAddress string
	DeliveryMethod  string
	ShippingFee     float64
	PaymentStatus   string
	DeliveryStatus  string
	ReceiptStatus   string
	RefundedAmount  float64
	AutoReceived    bool
	BuyerName       string
	BuyerContact    string
	BuyerEmail      string
	BuyerPhone      string
	BuyerAbout      string
}

type ParticipationJSON struct {
	ID              uuid.UUID `json:"id"`
	Quantity        int       `json:"quantity"`
	ShippingAddress string    `json:"shippingAddress"`
	DeliveryMethod  string    `json:"deliveryMethod"`
	ShippingFee     float64   `json:"shippingFee"`
	PaymentStatus   string    `json:"paymentStatus"`
	DeliveryStatus  string    `json:"deliveryStatus"`
	ReceiptStatus   string    `json:"receiptStatus"`
	RefundedAmount  float64   `json:"refundedAmount"`
	AutoReceived    bool      `json:"autoReceived"`
	BuyerName       string    `json:"buyerName"`
	BuyerContact    string    `json:"buyerContact"`
	BuyerEmail      string    `json:"buyerEmail"`
	BuyerPhone      string    `json:"buyerPhone"`
	BuyerAbout      string    `json:"buyerAbout"`
}

type OrderJSON struct {
	ID                  uuid.UUID           `json:"id"`
	Status              string              `json:"status"`
	MOQ                 int                 `json:"moq"`
	Deadline            time.Time           `json:"deadline"`
	CreatedAt           time.Time           `json:"createdAt"`
	CollectedQty        int                 `json:"collectedQty"`
	ParticipantCount    int                 `json:"participantCount"`
	YourQuantity        *int                `json:"yourQuantity"`
	YourPaymentStatus   *string             `json:"yourPaymentStatus"`
	YourDeliveryStatus  *string             `json:"yourDeliveryStatus"`
	YourDeliveryMethod  *string             `json:"yourDeliveryMethod"`
	YourShippingFee     *float64            `json:"yourShippingFee"`
	YourReceiptStatus   *string             `json:"yourReceiptStatus"`
	YourRefundedAmount  *float64            `json:"yourRefundedAmount"`
	YourAmountPaid      *float64            `json:"yourAmountPaid"`
	YourAutoReceived    *bool               `json:"yourAutoReceived"`
	YourShippingAddress *string             `json:"yourShippingAddress"`
	YourPaidAt          *time.Time          `json:"yourPaidAt"`
	YourShippedAt       *time.Time          `json:"yourShippedAt"`
	YourDeliveredAt     *time.Time          `json:"yourDeliveredAt"`
	YourReceivedAt      *time.Time          `json:"yourReceivedAt"`
	AllPaid             bool                `json:"allPaid"`
	Participants        []ParticipationJSON `json:"participants"`
	CoBuyers            []CoBuyerJSON       `json:"coBuyers"`
	Disputes            []DisputeJSON       `json:"disputes"`
	Product             ProductJSON         `json:"product"`
}

type NewOrder struct {
	ProductID         uuid.UUID
	CreatorID         uuid.UUID
	MOQ               int
	Deadline          time.Time
	Quantity          int
	IncludeUnverified bool
}

// CreateOrderBody is what a buyer sends to start a pool. The minimum order
// quantity is not part of it: the supplier sets that through the product's
// price tiers, so any "moq" field in the request is ignored.
type CreateOrderBody struct {
	ProductID string          `json:"productId"`
	Deadline  string          `json:"deadline"`
	Quantity  json.RawMessage `json:"quantity"`
}

type JoinOrderBody struct {
	Quantity json.RawMessage `json:"quantity"`
}

type PayOrderBody struct {
	ShippingAddress string `json:"shippingAddress"`
	DeliveryMethod  string `json:"deliveryMethod"`
}

func (o Order) JSON() OrderJSON {
	participants := make([]ParticipationJSON, 0, len(o.Participants))
	for _, part := range o.Participants {
		participants = append(participants, part.JSON())
	}
	disputes := make([]DisputeJSON, 0, len(o.Disputes))
	for _, dispute := range o.Disputes {
		disputes = append(disputes, dispute.JSON())
	}
	return OrderJSON{
		ID:                  o.ID,
		Status:              o.Status,
		MOQ:                 o.MOQ,
		Deadline:            o.Deadline.UTC(),
		CreatedAt:           o.CreatedAt.UTC(),
		CollectedQty:        o.CollectedQty,
		ParticipantCount:    o.ParticipantCount,
		YourQuantity:        o.YourQuantity,
		YourPaymentStatus:   o.YourPaymentStatus,
		YourDeliveryStatus:  o.YourDeliveryStatus,
		YourDeliveryMethod:  o.YourDeliveryMethod,
		YourShippingFee:     o.YourShippingFee,
		YourReceiptStatus:   o.YourReceiptStatus,
		YourRefundedAmount:  o.YourRefundedAmount,
		YourAmountPaid:      o.YourAmountPaid,
		YourAutoReceived:    o.YourAutoReceived,
		YourShippingAddress: o.YourShippingAddress,
		YourPaidAt:          o.YourPaidAt,
		YourShippedAt:       o.YourShippedAt,
		YourDeliveredAt:     o.YourDeliveredAt,
		YourReceivedAt:      o.YourReceivedAt,
		AllPaid:             o.AllPaid,
		Participants:        participants,
		CoBuyers:            []CoBuyerJSON{},
		Disputes:            disputes,
		Product:             o.Product.JSON(),
	}
}

func (p Participation) JSON() ParticipationJSON {
	return ParticipationJSON{
		ID:              p.ID,
		Quantity:        p.Quantity,
		ShippingAddress: p.ShippingAddress,
		DeliveryMethod:  p.DeliveryMethod,
		ShippingFee:     p.ShippingFee,
		PaymentStatus:   p.PaymentStatus,
		DeliveryStatus:  p.DeliveryStatus,
		ReceiptStatus:   p.ReceiptStatus,
		RefundedAmount:  p.RefundedAmount,
		AutoReceived:    p.AutoReceived,
		BuyerName:       p.BuyerName,
		BuyerContact:    p.BuyerContact,
		BuyerEmail:      p.BuyerEmail,
		BuyerPhone:      p.BuyerPhone,
		BuyerAbout:      p.BuyerAbout,
	}
}

// PublicJSON is the order as buyers and visitors see it: without the other
// participants, whose addresses and contact details are private. Suppliers
// and admins get the full JSON from their own endpoints.
func (o Order) PublicJSON(viewerID *uuid.UUID) OrderJSON {
	encoded := o.JSON()
	encoded.Participants = []ParticipationJSON{}
	if viewerID == nil || o.YourQuantity == nil {
		return encoded
	}
	// Businesses in the same order can reach each other: name, contact,
	// email, phone and description, never the delivery address.
	for _, part := range o.Participants {
		if part.UserID == *viewerID {
			continue
		}
		encoded.CoBuyers = append(encoded.CoBuyers, CoBuyerJSON{
			BusinessName: part.BuyerName,
			ContactName:  part.BuyerContact,
			Email:        part.BuyerEmail,
			Phone:        part.BuyerPhone,
			Description:  part.BuyerAbout,
			Quantity:     part.Quantity,
		})
	}
	return encoded
}

// CoBuyerJSON is another business in the same order, as a participant sees it.
type CoBuyerJSON struct {
	BusinessName string `json:"businessName"`
	ContactName  string `json:"contactName"`
	Email        string `json:"email"`
	Phone        string `json:"phone"`
	Description  string `json:"description"`
	Quantity     int    `json:"quantity"`
}

func ReceiptAllowed(orderStatus, paymentStatus, deliveryStatus, receiptStatus string) bool {
	if paymentStatus != PaymentPaid || deliveryStatus != DeliveryDelivered || receiptStatus == ReceiptReceived {
		return false
	}
	return orderStatus == OrderPaid || orderStatus == OrderCompleted
}

func ShipmentUpdateAllowed(orderStatus, paymentStatus, currentDelivery, next string) bool {
	if paymentStatus != PaymentPaid {
		return false
	}
	if orderStatus != OrderPaid && orderStatus != OrderCompleted {
		return false
	}
	if currentDelivery == "" {
		currentDelivery = DeliveryPending
	}
	switch next {
	case DeliveryShipped:
		return currentDelivery == DeliveryPending
	case DeliveryDelivered:
		return currentDelivery == DeliveryShipped
	default:
		return false
	}
}

func ParseOrderStatus(raw string) (string, string) {
	switch strings.TrimSpace(raw) {
	case "", "all":
		return "", ""
	case OrderOpen, OrderConfirmed, OrderCancelled:
		return strings.TrimSpace(raw), ""
	default:
		return "", "Use open, confirmed, cancelled, or all"
	}
}

func ParseCreateOrder(body CreateOrderBody, now time.Time) (NewOrder, map[string]string) {
	errs := map[string]string{}
	var input NewOrder
	productID, err := uuid.Parse(strings.TrimSpace(body.ProductID))
	if err != nil {
		errs["productId"] = "Must be a valid id"
	} else {
		input.ProductID = productID
	}
	deadline, message := parseDeadline(body.Deadline, now)
	if message != "" {
		errs["deadline"] = message
	} else {
		input.Deadline = deadline
	}
	quantity, ok := parsePositiveInt(body.Quantity)
	if !ok {
		errs["quantity"] = "Enter the quantity you need"
	} else {
		input.Quantity = quantity
	}
	if len(errs) > 0 {
		return NewOrder{}, errs
	}
	return input, nil
}

func ParseJoinOrder(body JoinOrderBody) (int, map[string]string) {
	quantity, ok := parsePositiveInt(body.Quantity)
	if !ok {
		return 0, map[string]string{"quantity": "Enter a quantity of at least 1"}
	}
	return quantity, nil
}

func ParsePayOrder(body PayOrderBody) (string, string, map[string]string) {
	errs := map[string]string{}
	address := strings.TrimSpace(body.ShippingAddress)
	if address == "" {
		errs["shippingAddress"] = "Enter a shipping address"
	}
	method := strings.TrimSpace(body.DeliveryMethod)
	if _, ok := DeliveryFee(method, 1); !ok {
		errs["deliveryMethod"] = "Choose a delivery method"
	}
	if len(errs) > 0 {
		return "", "", errs
	}
	return address, method, nil
}

func NextOrderStatus(status string, deadline time.Time, collected, moq int, now time.Time) (string, bool) {
	if status != OrderOpen || !now.After(deadline) {
		return status, false
	}
	if collected >= moq {
		return OrderConfirmed, true
	}
	return OrderCancelled, true
}

func parseDeadline(raw string, now time.Time) (time.Time, string) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return time.Time{}, "Choose a deadline"
	}
	if deadline, err := time.Parse(time.RFC3339, raw); err == nil {
		return acceptDeadline(deadline, now)
	}
	if len(raw) == 10 {
		if day, err := time.Parse("2006-01-02", raw); err == nil {
			deadline := time.Date(day.Year(), day.Month(), day.Day(), 23, 59, 59, 0, time.UTC)
			return acceptDeadline(deadline, now)
		}
	}
	return time.Time{}, "Enter a valid date"
}

func acceptDeadline(deadline, now time.Time) (time.Time, string) {
	if deadline.Before(now) {
		return time.Time{}, "Choose a deadline that has not passed"
	}
	return deadline, ""
}

func parsePositiveInt(raw json.RawMessage) (int, bool) {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return 0, false
	}
	if trimmed[0] == '-' || bytes.ContainsAny(trimmed, ".eE+") {
		return 0, false
	}
	value, err := strconv.Atoi(string(trimmed))
	if err != nil || value < 1 {
		return 0, false
	}
	return value, true
}
