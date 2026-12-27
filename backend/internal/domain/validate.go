package domain

import (
	"regexp"
	"strings"
)

const (
	minPasswordLength = 8
	maxPasswordLength = 72
	maxAboutLength    = 500
)

var emailPattern = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)

type RegisterInput struct {
	BusinessName string `json:"businessName"`
	ContactName  string `json:"contactName"`
	Email        string `json:"email"`
	Password     string `json:"password"`
	Region       string `json:"region"`
}

type LoginInput struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (in *RegisterInput) Normalize() {
	in.BusinessName = strings.TrimSpace(in.BusinessName)
	in.ContactName = strings.TrimSpace(in.ContactName)
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))
	in.Region = strings.TrimSpace(in.Region)
}

type ProfileInput struct {
	BusinessName string `json:"businessName"`
	ContactName  string `json:"contactName"`
	Email        string `json:"email"`
	Region       string `json:"region"`
	// Left out means "keep what is saved"; an empty string clears it.
	Description *string `json:"description"`
	Phone       *string `json:"phone"`
}

type PasswordInput struct {
	CurrentPassword string `json:"currentPassword"`
	NewPassword     string `json:"newPassword"`
}

func (in PasswordInput) Validate() map[string]string {
	errs := map[string]string{}
	if in.CurrentPassword == "" {
		errs["currentPassword"] = "Enter your current password"
	}
	if message := passwordError(in.NewPassword); message != "" {
		errs["newPassword"] = message
	} else if in.NewPassword == in.CurrentPassword {
		errs["newPassword"] = "Choose a password you are not using now"
	}
	return errs
}

func passwordError(password string) string {
	switch {
	case password == "":
		return "Password is required"
	case len(password) < minPasswordLength:
		return "Password must be at least 8 characters"
	case len(password) > maxPasswordLength:
		return "Password must be at most 72 characters"
	default:
		return ""
	}
}

func (in *LoginInput) Normalize() {
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))
}

func (in *ProfileInput) Normalize() {
	in.BusinessName = strings.TrimSpace(in.BusinessName)
	in.ContactName = strings.TrimSpace(in.ContactName)
	in.Email = strings.ToLower(strings.TrimSpace(in.Email))
	in.Region = strings.TrimSpace(in.Region)
	in.Description = trimmed(in.Description)
	in.Phone = trimmed(in.Phone)
}

func trimmed(value *string) *string {
	if value == nil {
		return nil
	}
	next := strings.TrimSpace(*value)
	return &next
}

func (in ProfileInput) Validate() map[string]string {
	errs := map[string]string{}
	if in.BusinessName == "" {
		errs["businessName"] = "Business name is required"
	}
	if in.ContactName == "" {
		errs["contactName"] = "Contact name is required"
	}
	if in.Email == "" {
		errs["email"] = "Email is required"
	} else if !emailPattern.MatchString(in.Email) {
		errs["email"] = "Enter a valid email address"
	}
	if in.Region == "" {
		errs["region"] = "Region is required"
	}
	if in.Description != nil && len([]rune(*in.Description)) > maxAboutLength {
		errs["description"] = "Use at most 500 characters"
	}
	if in.Phone != nil && *in.Phone != "" && !contactPhonePattern.MatchString(*in.Phone) {
		errs["phone"] = "Enter a phone number, e.g. +7 701 123 4567"
	}
	return errs
}

func (in RegisterInput) Validate() map[string]string {
	errs := map[string]string{}
	if in.BusinessName == "" {
		errs["businessName"] = "Business name is required"
	}
	if in.ContactName == "" {
		errs["contactName"] = "Contact name is required"
	}
	if in.Email == "" {
		errs["email"] = "Email is required"
	} else if !emailPattern.MatchString(in.Email) {
		errs["email"] = "Enter a valid email address"
	}
	if message := passwordError(in.Password); message != "" {
		errs["password"] = message
	}
	if in.Region == "" {
		errs["region"] = "Region is required"
	}
	return errs
}

func (in LoginInput) Validate() map[string]string {
	errs := map[string]string{}
	if in.Email == "" {
		errs["email"] = "Email is required"
	}
	if in.Password == "" {
		errs["password"] = "Password is required"
	}
	return errs
}
