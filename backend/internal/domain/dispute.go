package domain

import (
	"bytes"
	"encoding/json"
	"errors"
	"math"
	"strings"
	"time"

	"github.com/google/uuid"
)

const (
	DisputeOpen      = "open"
	DisputeResolved  = "resolved"
	DisputeWithdrawn = "withdrawn"

	// Who a resolved dispute was decided for.
	DecisionBuyer    = "buyer"
	DecisionSupplier = "supplier"

	// What the buyer says went wrong.
	DisputeDamaged      = "damaged"
	DisputeShort        = "short"
	DisputeWrongItem    = "wrong_item"
	DisputeNotDelivered = "not_delivered"
	DisputeOther        = "other"

	MaxDisputePhotos = 4

	minDisputeLength  = 8
	maxDisputeLength  = 500
	minResponseLength = 2
	maxResponseLength = 1000
)

// AutoReceiptAfter is how long after delivery a buyer has to confirm receipt
// or open a dispute. After that, receipt is confirmed for them.
const AutoReceiptAfter = 7 * 24 * time.Hour

var (
	ErrDisputeAnswered = errors.New("dispute already answered")
	ErrNotDisputeOwner = errors.New("not the dispute owner")
	ErrRefundTooLarge  = errors.New("refund larger than paid")
	ErrRefundNotPaid   = errors.New("refund on unpaid participation")
)

var disputeCategories = map[string]bool{
	DisputeDamaged:      true,
	DisputeShort:        true,
	DisputeWrongItem:    true,
	DisputeNotDelivered: true,
	DisputeOther:        true,
}

type Dispute struct {
	ID                  uuid.UUID
	OrderID             uuid.UUID
	ParticipationID     *uuid.UUID
	OpenedBy            uuid.UUID
	BusinessName        string
	Category            string
	Reason              string
	Photos              []string
	Status              string
	SupplierResponse    string
	SupplierPhotos      []string
	SupplierRespondedAt *time.Time
	Decision            string
	RefundAmount        float64
	Outcome             string
	CreatedAt           time.Time
	ResolvedAt          *time.Time
	Messages            []DisputeMessage
}

// DisputeMessage is one post in a dispute's conversation.
type DisputeMessage struct {
	ID         uuid.UUID
	AuthorRole string
	AuthorName string
	Body       string
	Photos     []string
	CreatedAt  time.Time
}

type DisputeMessageJSON struct {
	ID         uuid.UUID `json:"id"`
	AuthorRole string    `json:"authorRole"`
	AuthorName string    `json:"authorName"`
	Body       string    `json:"body"`
	Photos     []string  `json:"photos"`
	CreatedAt  time.Time `json:"createdAt"`
}

type DisputeJSON struct {
	ID                  uuid.UUID            `json:"id"`
	OrderID             uuid.UUID            `json:"orderId"`
	OpenedBy            uuid.UUID            `json:"openedBy"`
	BusinessName        string               `json:"businessName"`
	Category            string               `json:"category"`
	Reason              string               `json:"reason"`
	Photos              []string             `json:"photos"`
	Status              string               `json:"status"`
	SupplierResponse    string               `json:"supplierResponse"`
	SupplierPhotos      []string             `json:"supplierPhotos"`
	SupplierRespondedAt *time.Time           `json:"supplierRespondedAt"`
	Decision            string               `json:"decision"`
	RefundAmount        float64              `json:"refundAmount"`
	Outcome             string               `json:"outcome"`
	CreatedAt           time.Time            `json:"createdAt"`
	ResolvedAt          *time.Time           `json:"resolvedAt"`
	Messages            []DisputeMessageJSON `json:"messages"`
}

// DisputeDetail is a dispute with what an admin or supplier needs to judge it:
// the product, the supplier, and the disputing buyer's participation.
type DisputeDetail struct {
	Dispute
	ProductName    string
	ProductUnit    string
	OrderStatus    string
	SupplierID     uuid.UUID
	SupplierName   string
	Quantity       int
	PaymentStatus  string
	DeliveryStatus string
	ReceiptStatus  string
	DeliveryMethod string
	ShippingFee    float64
	PaidAmount     float64
	RefundedAmount float64
}

// AdminDispute is the older name for DisputeDetail.
type AdminDispute = DisputeDetail

type DisputeDetailJSON struct {
	DisputeJSON
	ProductName    string  `json:"productName"`
	ProductUnit    string  `json:"productUnit"`
	OrderStatus    string  `json:"orderStatus"`
	SupplierID     string  `json:"supplierId"`
	SupplierName   string  `json:"supplierName"`
	Quantity       int     `json:"quantity"`
	PaymentStatus  string  `json:"paymentStatus"`
	DeliveryStatus string  `json:"deliveryStatus"`
	ReceiptStatus  string  `json:"receiptStatus"`
	DeliveryMethod string  `json:"deliveryMethod"`
	ShippingFee    float64 `json:"shippingFee"`
	PaidAmount     float64 `json:"paidAmount"`
	RefundedAmount float64 `json:"refundedAmount"`
	Refundable     float64 `json:"refundable"`
}

type AdminDisputeJSON = DisputeDetailJSON

type DisputeFilter struct {
	SupplierID *uuid.UUID
}

type NewDispute struct {
	Category string
	Reason   string
	Photos   []string
}

type DisputeResponse struct {
	Response string
	Photos   []string
}

type DisputeResolution struct {
	Decision string
	Outcome  string
	// RefundAmount is nil when the admin did not name an amount. For a buyer
	// decision on a paid participation that means a full refund.
	RefundAmount *float64
}

type OpenDisputeBody struct {
	Category string   `json:"category"`
	Reason   string   `json:"reason"`
	Photos   []string `json:"photos"`
}

type RespondDisputeBody struct {
	Response string   `json:"response"`
	Photos   []string `json:"photos"`
}

type ResolveDisputeBody struct {
	Decision     string          `json:"decision"`
	Outcome      string          `json:"outcome"`
	RefundAmount json.RawMessage `json:"refundAmount"`
}

func (d Dispute) JSON() DisputeJSON {
	return DisputeJSON{
		ID:                  d.ID,
		OrderID:             d.OrderID,
		OpenedBy:            d.OpenedBy,
		BusinessName:        d.BusinessName,
		Category:            orDefault(d.Category, DisputeOther),
		Reason:              d.Reason,
		Photos:              nonNil(d.Photos),
		Status:              d.Status,
		SupplierResponse:    d.SupplierResponse,
		SupplierPhotos:      nonNil(d.SupplierPhotos),
		SupplierRespondedAt: utcPointer(d.SupplierRespondedAt),
		Decision:            d.Decision,
		RefundAmount:        d.RefundAmount,
		Outcome:             d.Outcome,
		CreatedAt:           d.CreatedAt.UTC(),
		ResolvedAt:          utcPointer(d.ResolvedAt),
		Messages:            messagesJSON(d.Messages),
	}
}

func messagesJSON(messages []DisputeMessage) []DisputeMessageJSON {
	encoded := make([]DisputeMessageJSON, 0, len(messages))
	for _, message := range messages {
		encoded = append(encoded, DisputeMessageJSON{
			ID:         message.ID,
			AuthorRole: message.AuthorRole,
			AuthorName: message.AuthorName,
			Body:       message.Body,
			Photos:     nonNil(message.Photos),
			CreatedAt:  message.CreatedAt.UTC(),
		})
	}
	return encoded
}

func (d DisputeDetail) JSON() DisputeDetailJSON {
	supplierID := ""
	if d.SupplierID != uuid.Nil {
		supplierID = d.SupplierID.String()
	}
	return DisputeDetailJSON{
		DisputeJSON:    d.Dispute.JSON(),
		ProductName:    d.ProductName,
		ProductUnit:    d.ProductUnit,
		OrderStatus:    d.OrderStatus,
		SupplierID:     supplierID,
		SupplierName:   d.SupplierName,
		Quantity:       d.Quantity,
		PaymentStatus:  d.PaymentStatus,
		DeliveryStatus: d.DeliveryStatus,
		ReceiptStatus:  d.ReceiptStatus,
		DeliveryMethod: d.DeliveryMethod,
		ShippingFee:    d.ShippingFee,
		PaidAmount:     d.PaidAmount,
		RefundedAmount: d.RefundedAmount,
		Refundable:     d.Refundable(),
	}
}

// Refundable is what can still be refunded on the disputing participation.
func (d DisputeDetail) Refundable() float64 {
	return math.Max(0, roundMoney(d.PaidAmount-d.RefundedAmount))
}

// DisputeAllowed reports whether a buyer can open a dispute: only once the
// supplier has marked that buyer's own shipment delivered. Until then there is
// nothing to judge, and the buyer can contact the supplier directly.
func DisputeAllowed(orderStatus, deliveryStatus string) bool {
	if deliveryStatus != DeliveryDelivered {
		return false
	}
	return orderStatus == OrderPaid || orderStatus == OrderCompleted
}

// ParseDisputeReason checks the reason text on its own. Kept for callers that
// only have a reason.
func ParseDisputeReason(raw string) (string, map[string]string) {
	reason := strings.TrimSpace(raw)
	if reason == "" {
		return "", map[string]string{"reason": "Describe the problem"}
	}
	if len([]rune(reason)) < minDisputeLength {
		return "", map[string]string{"reason": "Use at least 8 characters"}
	}
	if len([]rune(reason)) > maxDisputeLength {
		return "", map[string]string{"reason": "Use at most 500 characters"}
	}
	return reason, nil
}

func ParseOpenDispute(body OpenDisputeBody) (NewDispute, map[string]string) {
	errs := map[string]string{}
	input := NewDispute{Category: strings.TrimSpace(body.Category)}
	if input.Category == "" {
		input.Category = DisputeOther
	}
	if !disputeCategories[input.Category] {
		errs["category"] = "Choose what went wrong"
	}
	reason, reasonErrs := ParseDisputeReason(body.Reason)
	for key, message := range reasonErrs {
		errs[key] = message
	}
	input.Reason = reason
	photos, message := parseDisputePhotos(body.Photos)
	if message != "" {
		errs["photos"] = message
	}
	input.Photos = photos
	if len(errs) > 0 {
		return NewDispute{}, errs
	}
	return input, nil
}

func ParseDisputeResponse(body RespondDisputeBody) (DisputeResponse, map[string]string) {
	errs := map[string]string{}
	response := strings.TrimSpace(body.Response)
	switch {
	case response == "":
		errs["response"] = "Write your response"
	case len([]rune(response)) < minResponseLength:
		errs["response"] = "Write your response"
	case len([]rune(response)) > maxResponseLength:
		errs["response"] = "Use at most 1000 characters"
	}
	photos, message := parseDisputePhotos(body.Photos)
	if message != "" {
		errs["photos"] = message
	}
	if len(errs) > 0 {
		return DisputeResponse{}, errs
	}
	return DisputeResponse{Response: response, Photos: photos}, nil
}

// ParseDisputeResolution checks an admin's ruling: who the dispute is decided
// for, an optional refund amount, and an optional note.
func ParseDisputeResolution(body ResolveDisputeBody) (DisputeResolution, map[string]string) {
	errs := map[string]string{}
	resolution := DisputeResolution{Decision: strings.TrimSpace(body.Decision)}
	if resolution.Decision != DecisionBuyer && resolution.Decision != DecisionSupplier {
		errs["decision"] = "Choose who the dispute is resolved for"
	}
	resolution.Outcome = strings.TrimSpace(body.Outcome)
	if len([]rune(resolution.Outcome)) > maxDisputeLength {
		errs["outcome"] = "Use at most 500 characters"
	}
	trimmed := bytes.TrimSpace(body.RefundAmount)
	if len(trimmed) > 0 && !bytes.Equal(trimmed, []byte("null")) {
		amount, ok := parseNonNegativeNumber(trimmed)
		switch {
		case !ok:
			errs["refundAmount"] = "Enter a refund of 0 or more"
		case resolution.Decision == DecisionSupplier && amount > 0:
			errs["refundAmount"] = "A decision for the supplier has no refund"
		default:
			rounded := roundMoney(amount)
			resolution.RefundAmount = &rounded
		}
	}
	if len(errs) > 0 {
		return DisputeResolution{}, errs
	}
	return resolution, nil
}

// RefundFor works out the refund a resolution grants, given what can still be
// refunded on the buyer's participation.
func RefundFor(resolution DisputeResolution, refundable float64, paid bool) (float64, error) {
	if resolution.Decision != DecisionBuyer {
		return 0, nil
	}
	if resolution.RefundAmount == nil {
		if !paid {
			return 0, nil
		}
		return roundMoney(refundable), nil
	}
	amount := *resolution.RefundAmount
	if amount == 0 {
		return 0, nil
	}
	if !paid {
		return 0, ErrRefundNotPaid
	}
	if amount > roundMoney(refundable)+0.004 {
		return 0, ErrRefundTooLarge
	}
	return roundMoney(amount), nil
}

// UnitPriceAt is the price per unit for an order that pooled `collected`
// units: the tier with the highest minimum the pool reached.
func UnitPriceAt(collected int, tiers []PriceTier) (float64, bool) {
	found := false
	best := PriceTier{}
	for _, tier := range tiers {
		if tier.MinQty > collected {
			continue
		}
		if !found || tier.MinQty > best.MinQty || (tier.MinQty == best.MinQty && tier.UnitPrice < best.UnitPrice) {
			best = tier
			found = true
		}
	}
	return best.UnitPrice, found
}

// PaidAmount is what a participant paid: their quantity at the pooled tier
// price, plus their delivery fee. Unpaid participations paid nothing.
func PaidAmount(paymentStatus string, quantity, collected int, tiers []PriceTier, shippingFee float64) float64 {
	if paymentStatus != PaymentPaid {
		return 0
	}
	unit, _ := UnitPriceAt(collected, tiers)
	return roundMoney(float64(quantity)*unit + shippingFee)
}

// AutoReceiptDue reports whether a delivered participation has waited long
// enough for receipt to be confirmed on the buyer's behalf.
func AutoReceiptDue(deliveredAt time.Time, now time.Time) bool {
	return !deliveredAt.IsZero() && !now.Before(deliveredAt.Add(AutoReceiptAfter))
}

func parseDisputePhotos(raw []string) ([]string, string) {
	photos := make([]string, 0, len(raw))
	for _, photo := range raw {
		photo = strings.TrimSpace(photo)
		if photo == "" {
			continue
		}
		if !uploadPath.MatchString(photo) {
			return nil, "Upload JPEG, PNG, or WebP photos"
		}
		photos = append(photos, photo)
	}
	if len(photos) > MaxDisputePhotos {
		return nil, "Add at most 4 photos"
	}
	return photos, ""
}

func roundMoney(value float64) float64 {
	return math.Round(value*100) / 100
}

func nonNil(items []string) []string {
	if items == nil {
		return []string{}
	}
	return items
}

func orDefault(value, fallback string) string {
	if value == "" {
		return fallback
	}
	return value
}

func utcPointer(value *time.Time) *time.Time {
	if value == nil {
		return nil
	}
	utc := value.UTC()
	return &utc
}
