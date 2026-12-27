package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"cargoprener/backend/internal/auth"
	"cargoprener/backend/internal/domain"

	"github.com/google/uuid"
)

type UserStore interface {
	UserLookup
	CreateUser(ctx context.Context, input domain.NewUser) (domain.User, error)
	FindUserByEmail(ctx context.Context, email string) (domain.User, error)
	UpdateUser(ctx context.Context, id uuid.UUID, input domain.ProfileInput) (domain.User, error)
	UpdatePassword(ctx context.Context, id uuid.UUID, hash string, changedAt time.Time) error
}

type Pinger interface {
	Ping(ctx context.Context) error
}

type AuthHandler struct {
	users     UserStore
	passwords *auth.Hasher
	tokens    *auth.Tokens
	secure    bool
}

func (h AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var input domain.RegisterInput
	if err := decodeJSON(w, r, &input); err != nil {
		return
	}
	input.Normalize()
	if fieldErrors := input.Validate(); len(fieldErrors) > 0 {
		writeValidation(w, fieldErrors)
		return
	}

	hash, err := h.passwords.Hash(input.Password)
	if err != nil {
		slog.Error("hash password", "error", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong", nil)
		return
	}
	user, err := h.users.CreateUser(r.Context(), domain.NewUser{
		BusinessName: input.BusinessName,
		ContactName:  input.ContactName,
		Email:        input.Email,
		PasswordHash: hash,
		Region:       input.Region,
		Role:         domain.RoleBusiness,
	})
	if errors.Is(err, domain.ErrEmailTaken) {
		writeError(w, http.StatusConflict, "Email is already registered", map[string]string{
			"email": "An account with this email already exists",
		})
		return
	}
	if err != nil {
		slog.Error("create user", "error", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong", nil)
		return
	}
	if !h.startSession(w, user.ID) {
		return
	}
	writeJSON(w, http.StatusCreated, user.JSON())
}

func (h AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var input domain.LoginInput
	if err := decodeJSON(w, r, &input); err != nil {
		return
	}
	input.Normalize()
	if fieldErrors := input.Validate(); len(fieldErrors) > 0 {
		writeValidation(w, fieldErrors)
		return
	}

	user, err := h.users.FindUserByEmail(r.Context(), input.Email)
	if errors.Is(err, domain.ErrNotFound) {
		_ = h.passwords.Compare("", input.Password)
		writeError(w, http.StatusUnauthorized, "Invalid email or password", nil)
		return
	}
	if err != nil {
		slog.Error("find user", "error", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong", nil)
		return
	}
	if err := h.passwords.Compare(user.PasswordHash, input.Password); err != nil {
		writeError(w, http.StatusUnauthorized, "Invalid email or password", nil)
		return
	}
	if !h.startSession(w, user.ID) {
		return
	}
	writeJSON(w, http.StatusOK, user.JSON())
}

func (h AuthHandler) Logout(w http.ResponseWriter, r *http.Request) {
	clearSessionCookie(w, h.secure)
	w.WriteHeader(http.StatusNoContent)
}

func (h AuthHandler) Me(w http.ResponseWriter, r *http.Request) {
	user, ok := userFrom(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "Authentication required", nil)
		return
	}
	writeJSON(w, http.StatusOK, user.JSON())
}

func (h AuthHandler) UpdateMe(w http.ResponseWriter, r *http.Request) {
	current, ok := userFrom(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "Authentication required", nil)
		return
	}
	var input domain.ProfileInput
	if err := decodeJSON(w, r, &input); err != nil {
		return
	}
	input.Normalize()
	if fieldErrors := input.Validate(); len(fieldErrors) > 0 {
		writeValidation(w, fieldErrors)
		return
	}

	user, err := h.users.UpdateUser(r.Context(), current.ID, input)
	if errors.Is(err, domain.ErrEmailTaken) {
		writeError(w, http.StatusConflict, "Email is already registered", map[string]string{
			"email": "An account with this email already exists",
		})
		return
	}
	if errors.Is(err, domain.ErrNotFound) {
		writeError(w, http.StatusUnauthorized, "Authentication required", nil)
		return
	}
	if err != nil {
		slog.Error("update user", "error", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong", nil)
		return
	}
	writeJSON(w, http.StatusOK, user.JSON())
}

// ChangePassword needs the current password. Every other session of the account
// stops working; this one gets a new cookie.
func (h AuthHandler) ChangePassword(w http.ResponseWriter, r *http.Request) {
	current, ok := userFrom(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "Authentication required", nil)
		return
	}
	var input domain.PasswordInput
	if err := decodeJSON(w, r, &input); err != nil {
		return
	}
	if fieldErrors := input.Validate(); len(fieldErrors) > 0 {
		writeValidation(w, fieldErrors)
		return
	}
	// The signed-in user in the context carries no password hash, so load it.
	stored, err := h.users.FindUserByID(r.Context(), current.ID)
	if err != nil {
		slog.Error("load user", "error", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong", nil)
		return
	}
	if err := h.passwords.Compare(stored.PasswordHash, input.CurrentPassword); err != nil {
		writeValidation(w, map[string]string{"currentPassword": "This is not your current password"})
		return
	}
	hash, err := h.passwords.Hash(input.NewPassword)
	if err != nil {
		slog.Error("hash password", "error", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong", nil)
		return
	}
	if err := h.users.UpdatePassword(r.Context(), current.ID, hash, time.Now()); err != nil {
		slog.Error("update password", "error", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong", nil)
		return
	}
	if !h.startSession(w, current.ID) {
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h AuthHandler) startSession(w http.ResponseWriter, userID uuid.UUID) bool {
	token, err := h.tokens.Issue(userID)
	if err != nil {
		slog.Error("issue token", "error", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong", nil)
		return false
	}
	setSessionCookie(w, token, h.secure, h.tokens.TTL())
	return true
}
