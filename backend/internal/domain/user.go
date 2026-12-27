package domain

import (
	"errors"
	"time"

	"github.com/google/uuid"
)

const (
	RoleBusiness = "business"
	RoleAdmin    = "admin"
	RoleSupplier = "supplier"
)

var (
	ErrNotFound   = errors.New("not found")
	ErrEmailTaken = errors.New("email taken")
)

type User struct {
	ID           uuid.UUID
	BusinessName string
	ContactName  string
	Email        string
	PasswordHash string
	Region       string
	Role         string
	SupplierID   *uuid.UUID
	Description  string
	Phone        string
	CreatedAt    time.Time
	// PasswordChangedAt is nil until the first change. Sessions issued before
	// it are no longer valid.
	PasswordChangedAt *time.Time
}

// SessionValid reports whether a session issued at issuedAt still counts.
// Tokens carry whole seconds, so the comparison does too.
func (u User) SessionValid(issuedAt time.Time) bool {
	return u.PasswordChangedAt == nil || issuedAt.Unix() >= u.PasswordChangedAt.Unix()
}

type NewUser struct {
	BusinessName string
	ContactName  string
	Email        string
	PasswordHash string
	Region       string
	Role         string
}

type UserJSON struct {
	ID           uuid.UUID  `json:"id"`
	BusinessName string     `json:"businessName"`
	ContactName  string     `json:"contactName"`
	Email        string     `json:"email"`
	Region       string     `json:"region"`
	Role         string     `json:"role"`
	SupplierID   *uuid.UUID `json:"supplierId"`
	Description  string     `json:"description"`
	Phone        string     `json:"phone"`
	CreatedAt    time.Time  `json:"createdAt"`
}

func (u User) JSON() UserJSON {
	return UserJSON{
		ID:           u.ID,
		BusinessName: u.BusinessName,
		ContactName:  u.ContactName,
		Email:        u.Email,
		Region:       u.Region,
		Role:         u.Role,
		SupplierID:   u.SupplierID,
		Description:  u.Description,
		Phone:        u.Phone,
		CreatedAt:    u.CreatedAt,
	}
}
