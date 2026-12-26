package domain

import "testing"

func TestDisputeAllowedOnlyAfterDelivery(t *testing.T) {
	cases := []struct {
		order, delivery string
		want            bool
	}{
		{OrderOpen, DeliveryPending, false},
		{OrderConfirmed, DeliveryPending, false},
		{OrderPaid, DeliveryPending, false},
		{OrderPaid, DeliveryShipped, false},
		{OrderPaid, "", false},
		{OrderPaid, DeliveryDelivered, true},
		{OrderCompleted, DeliveryDelivered, true},
		{OrderCancelled, DeliveryDelivered, false},
	}
	for _, tc := range cases {
		if got := DisputeAllowed(tc.order, tc.delivery); got != tc.want {
			t.Errorf("DisputeAllowed(%q, %q) = %v, want %v", tc.order, tc.delivery, got, tc.want)
		}
	}
}
