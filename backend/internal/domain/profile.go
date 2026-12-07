package domain

import (
	"regexp"
	"strings"
)

var (
	contactEmailPattern = regexp.MustCompile(`^[^@\s]+@[^@\s]+\.[^@\s]+$`)
	contactPhonePattern = regexp.MustCompile(`^\+?[0-9 ()\-]{6,24}$`)
)

// SupplierProfileBody is what a supplier edits about their own shop.
type SupplierProfileBody struct {
	Description  string `json:"description"`
	ContactEmail string `json:"contactEmail"`
	ContactPhone string `json:"contactPhone"`
}

type SupplierProfile struct {
	Description  string
	ContactEmail string
	ContactPhone string
}

func ParseSupplierProfile(body SupplierProfileBody) (SupplierProfile, map[string]string) {
	errs := map[string]string{}
	profile := SupplierProfile{
		Description:  strings.TrimSpace(body.Description),
		ContactEmail: strings.TrimSpace(body.ContactEmail),
		ContactPhone: strings.TrimSpace(body.ContactPhone),
	}
	if len([]rune(profile.Description)) > 1000 {
		errs["description"] = "Use at most 1000 characters"
	}
	if profile.ContactEmail != "" && !contactEmailPattern.MatchString(profile.ContactEmail) {
		errs["contactEmail"] = "Enter a valid email address"
	}
	if profile.ContactPhone != "" && !contactPhonePattern.MatchString(profile.ContactPhone) {
		errs["contactPhone"] = "Enter a phone number, e.g. +7 701 123 4567"
	}
	if len(errs) > 0 {
		return SupplierProfile{}, errs
	}
	return profile, nil
}

// DisputeMessageBody is a reply in a dispute's conversation.
type DisputeMessageBody struct {
	Message string   `json:"message"`
	Photos  []string `json:"photos"`
}

func ParseDisputeMessage(body DisputeMessageBody) (DisputeResponse, map[string]string) {
	parsed, errs := ParseDisputeResponse(RespondDisputeBody{Response: body.Message, Photos: body.Photos})
	if message, ok := errs["response"]; ok {
		delete(errs, "response")
		errs["message"] = strings.Replace(message, "response", "message", 1)
	}
	if len(errs) > 0 {
		return DisputeResponse{}, errs
	}
	return parsed, nil
}
