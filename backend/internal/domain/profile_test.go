package domain

import "testing"

func TestParseSupplierProfile(t *testing.T) {
	got, errs := ParseSupplierProfile(SupplierProfileBody{Description: " Gloves ", ContactEmail: " sales@shop.kz ", ContactPhone: "+7 (701) 123-45-67"})
	if errs != nil || got.ContactEmail != "sales@shop.kz" || got.Description != "Gloves" {
		t.Fatalf("got %#v %#v", got, errs)
	}
	if _, errs := ParseSupplierProfile(SupplierProfileBody{}); errs != nil {
		t.Fatalf("empty contact should be allowed: %#v", errs)
	}
	_, errs = ParseSupplierProfile(SupplierProfileBody{ContactEmail: "sales.shop.kz", ContactPhone: "call me"})
	if errs["contactEmail"] == "" || errs["contactPhone"] == "" {
		t.Fatalf("errs = %#v", errs)
	}
}

func TestParseDisputeMessage(t *testing.T) {
	if _, errs := ParseDisputeMessage(DisputeMessageBody{Message: ""}); errs["message"] != "Write your message" {
		t.Fatalf("errs = %#v", errs)
	}
	got, errs := ParseDisputeMessage(DisputeMessageBody{Message: " ok then "})
	if errs != nil || got.Response != "ok then" {
		t.Fatalf("got %#v %#v", got, errs)
	}
}
