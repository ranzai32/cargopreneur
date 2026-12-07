package domain

import (
	"encoding/json"
	"errors"
	"testing"
	"time"
)

var gloveTiers = []PriceTier{{MinQty: 50, UnitPrice: 9}, {MinQty: 100, UnitPrice: 8}, {MinQty: 200, UnitPrice: 7}}

func TestUnitPriceAtUsesHighestReachedTier(t *testing.T) {
	cases := []struct {
		collected int
		want      float64
		found     bool
	}{
		{10, 0, false},
		{50, 9, true},
		{99, 9, true},
		{100, 8, true},
		{250, 7, true},
	}
	for _, tc := range cases {
		got, found := UnitPriceAt(tc.collected, gloveTiers)
		if got != tc.want || found != tc.found {
			t.Fatalf("UnitPriceAt(%d) = %v, %v; want %v, %v", tc.collected, got, found, tc.want, tc.found)
		}
	}
}

func TestPaidAmount(t *testing.T) {
	if got := PaidAmount(PaymentUnpaid, 10, 55, gloveTiers, 0); got != 0 {
		t.Fatalf("unpaid = %v", got)
	}
	// 10 boxes at the 50+ price ($9) plus a $32.50 freight fee.
	if got := PaidAmount(PaymentPaid, 10, 55, gloveTiers, 32.5); got != 122.5 {
		t.Fatalf("paid = %v", got)
	}
	// The pool reached 120, so everyone pays the 100+ price.
	if got := PaidAmount(PaymentPaid, 45, 120, gloveTiers, 0); got != 360 {
		t.Fatalf("pooled = %v", got)
	}
}

func TestRefundFor(t *testing.T) {
	amount := func(v float64) *float64 { return &v }
	cases := []struct {
		name       string
		resolution DisputeResolution
		refundable float64
		paid       bool
		want       float64
		err        error
	}{
		{"supplier decision refunds nothing", DisputeResolution{Decision: DecisionSupplier}, 100, true, 0, nil},
		{"buyer with no amount gets everything left", DisputeResolution{Decision: DecisionBuyer}, 122.5, true, 122.5, nil},
		{"buyer partial refund", DisputeResolution{Decision: DecisionBuyer, RefundAmount: amount(40)}, 122.5, true, 40, nil},
		{"buyer explicit zero", DisputeResolution{Decision: DecisionBuyer, RefundAmount: amount(0)}, 122.5, true, 0, nil},
		{"refund up to the cent", DisputeResolution{Decision: DecisionBuyer, RefundAmount: amount(122.5)}, 122.5, true, 122.5, nil},
		{"more than paid", DisputeResolution{Decision: DecisionBuyer, RefundAmount: amount(122.51)}, 122.5, true, 0, ErrRefundTooLarge},
		{"unpaid buyer, no amount", DisputeResolution{Decision: DecisionBuyer}, 0, false, 0, nil},
		{"unpaid buyer, amount", DisputeResolution{Decision: DecisionBuyer, RefundAmount: amount(5)}, 0, false, 0, ErrRefundNotPaid},
		{"already fully refunded", DisputeResolution{Decision: DecisionBuyer}, 0, true, 0, nil},
	}
	for _, tc := range cases {
		got, err := RefundFor(tc.resolution, tc.refundable, tc.paid)
		if !errors.Is(err, tc.err) || got != tc.want {
			t.Fatalf("%s: got %v, %v; want %v, %v", tc.name, got, err, tc.want, tc.err)
		}
	}
}

func TestRefundableNeverNegative(t *testing.T) {
	detail := DisputeDetail{PaidAmount: 100, RefundedAmount: 100.01}
	if got := detail.Refundable(); got != 0 {
		t.Fatalf("refundable = %v", got)
	}
	detail = DisputeDetail{PaidAmount: 122.5, RefundedAmount: 40}
	if got := detail.Refundable(); got != 82.5 {
		t.Fatalf("refundable = %v", got)
	}
}

func TestParseDisputeResolution(t *testing.T) {
	parse := func(decision, refund string) (DisputeResolution, map[string]string) {
		body := ResolveDisputeBody{Decision: decision}
		if refund != "" {
			body.RefundAmount = json.RawMessage(refund)
		}
		return ParseDisputeResolution(body)
	}
	got, errs := parse("buyer", "12.345")
	if errs != nil || got.RefundAmount == nil || *got.RefundAmount != 12.35 {
		t.Fatalf("rounded = %#v %#v", got, errs)
	}
	if got, errs := parse("buyer", "null"); errs != nil || got.RefundAmount != nil {
		t.Fatalf("null = %#v %#v", got, errs)
	}
	if _, errs := parse("buyer", `"12"`); errs["refundAmount"] == "" {
		t.Fatalf("string amount accepted: %#v", errs)
	}
	if _, errs := parse("supplier", "1"); errs["refundAmount"] != "A decision for the supplier has no refund" {
		t.Fatalf("supplier refund = %#v", errs)
	}
	if got, errs := parse("supplier", "0"); errs != nil || got.Decision != DecisionSupplier {
		t.Fatalf("supplier zero = %#v %#v", got, errs)
	}
}

func TestParseOpenDispute(t *testing.T) {
	photo := "/uploads/0123456789abcdef0123456789abcdef.webp"
	got, errs := ParseOpenDispute(OpenDisputeBody{Category: "short", Reason: " Ten boxes missing ", Photos: []string{photo, " "}})
	if errs != nil || got.Category != DisputeShort || got.Reason != "Ten boxes missing" || len(got.Photos) != 1 {
		t.Fatalf("got %#v %#v", got, errs)
	}
	_, errs = ParseOpenDispute(OpenDisputeBody{Category: "nope", Reason: "", Photos: []string{"/uploads/../etc/passwd"}})
	if errs["category"] == "" || errs["reason"] != "Describe the problem" || errs["photos"] == "" {
		t.Fatalf("errs = %#v", errs)
	}
}

func TestAutoReceiptDue(t *testing.T) {
	delivered := time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC)
	if AutoReceiptDue(delivered, delivered.Add(6*24*time.Hour)) {
		t.Fatal("due after 6 days")
	}
	if !AutoReceiptDue(delivered, delivered.Add(7*24*time.Hour)) {
		t.Fatal("not due after 7 days")
	}
	if AutoReceiptDue(time.Time{}, delivered) {
		t.Fatal("due without a delivery date")
	}
}
