package domain

import (
	"strings"
	"time"

	"github.com/google/uuid"
)

const (
	DisputeOpen     = "open"
	DisputeResolved = "resolved"

	// Who a resolved dispute was decided for.
	DecisionBuyer    = "buyer"
	DecisionSupplier = "supplier"

	minDisputeLength = 8
	maxDisputeLength = 500
)

type Dispute struct {
	ID           uuid.UUID
	OrderID      uuid.UUID
	OpenedBy     uuid.UUID
	BusinessName string
	Reason       string
	Status       string
	Outcome      string
	Decision     string
	CreatedAt    time.Time
	ResolvedAt   *time.Time
}

type DisputeJSON struct {
	ID           uuid.UUID  `json:"id"`
	OrderID      uuid.UUID  `json:"orderId"`
	OpenedBy     uuid.UUID  `json:"openedBy"`
	BusinessName string     `json:"businessName"`
	Reason       string     `json:"reason"`
	Status       string     `json:"status"`
	Outcome      string     `json:"outcome"`
	Decision     string     `json:"decision"`
	CreatedAt    time.Time  `json:"createdAt"`
	ResolvedAt   *time.Time `json:"resolvedAt"`
}

type AdminDispute struct {
	Dispute
	ProductName string
	OrderStatus string
}

type AdminDisputeJSON struct {
	DisputeJSON
	ProductName string `json:"productName"`
	OrderStatus string `json:"orderStatus"`
}

type OpenDisputeBody struct {
	Reason string `json:"reason"`
}

type ResolveDisputeBody struct {
	Decision string `json:"decision"`
	Outcome  string `json:"outcome"`
}

func (d Dispute) JSON() DisputeJSON {
	resolved := d.ResolvedAt
	if resolved != nil {
		utc := resolved.UTC()
		resolved = &utc
	}
	return DisputeJSON{
		ID:           d.ID,
		OrderID:      d.OrderID,
		OpenedBy:     d.OpenedBy,
		BusinessName: d.BusinessName,
		Reason:       d.Reason,
		Status:       d.Status,
		Outcome:      d.Outcome,
		Decision:     d.Decision,
		CreatedAt:    d.CreatedAt.UTC(),
		ResolvedAt:   resolved,
	}
}

func (d AdminDispute) JSON() AdminDisputeJSON {
	return AdminDisputeJSON{
		DisputeJSON: d.Dispute.JSON(),
		ProductName: d.ProductName,
		OrderStatus: d.OrderStatus,
	}
}

func DisputeAllowed(status string) bool {
	switch status {
	case OrderConfirmed, OrderPaid, OrderCompleted:
		return true
	default:
		return false
	}
}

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

// ParseDisputeResolution checks an admin's ruling: who the dispute is decided
// for (the buyer who opened it, or the supplier) and an optional note.
func ParseDisputeResolution(body ResolveDisputeBody) (string, string, map[string]string) {
	errs := map[string]string{}
	decision := strings.TrimSpace(body.Decision)
	if decision != DecisionBuyer && decision != DecisionSupplier {
		errs["decision"] = "Choose who the dispute is resolved for"
	}
	outcome := strings.TrimSpace(body.Outcome)
	if len([]rune(outcome)) > maxDisputeLength {
		errs["outcome"] = "Use at most 500 characters"
	}
	if len(errs) > 0 {
		return "", "", errs
	}
	return decision, outcome, nil
}
