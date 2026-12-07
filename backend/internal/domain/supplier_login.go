package domain

import (
	"errors"
	"net/mail"
	"strings"

	"github.com/google/uuid"
)

var (
	ErrUserNotFound       = errors.New("no account with this email")
	ErrLoginIsAdmin       = errors.New("account is an admin")
	ErrLoginOtherSupplier = errors.New("account manages another supplier")
)

// SupplierLogin is an account that can sign in and run a supplier's shop.
type SupplierLogin struct {
	SupplierID   uuid.UUID
	UserID       uuid.UUID
	Email        string
	ContactName  string
	BusinessName string
}

type SupplierLoginJSON struct {
	SupplierID   uuid.UUID `json:"supplierId"`
	UserID       uuid.UUID `json:"userId"`
	Email        string    `json:"email"`
	ContactName  string    `json:"contactName"`
	BusinessName string    `json:"businessName"`
}

type AssignLoginBody struct {
	Email string `json:"email"`
}

func (l SupplierLogin) JSON() SupplierLoginJSON {
	return SupplierLoginJSON{SupplierID: l.SupplierID, UserID: l.UserID, Email: l.Email, ContactName: l.ContactName, BusinessName: l.BusinessName}
}

func ParseLoginEmail(raw string) (string, map[string]string) {
	email := strings.ToLower(strings.TrimSpace(raw))
	if email == "" {
		return "", map[string]string{"email": "Enter the account's email"}
	}
	if _, err := mail.ParseAddress(email); err != nil || !strings.Contains(email, "@") {
		return "", map[string]string{"email": "Enter a valid email address"}
	}
	return email, nil
}
