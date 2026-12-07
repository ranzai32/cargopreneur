package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"cargoprener/backend/internal/domain"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

// SupplierLogins lets admins choose which accounts run a supplier's shop.
type SupplierLogins interface {
	ListSupplierLogins(ctx context.Context) ([]domain.SupplierLogin, error)
	AssignSupplierLogin(ctx context.Context, supplierID uuid.UUID, email string) (domain.SupplierLogin, error)
	RemoveSupplierLogin(ctx context.Context, supplierID, userID uuid.UUID) error
}

type SupplierLoginHandler struct {
	store SupplierLogins
}

// List: GET /admin/supplier-logins.
func (h SupplierLoginHandler) List(w http.ResponseWriter, r *http.Request) {
	items, err := h.store.ListSupplierLogins(r.Context())
	if err != nil {
		slog.Error("list supplier logins", "error", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong", nil)
		return
	}
	encoded := make([]domain.SupplierLoginJSON, 0, len(items))
	for _, item := range items {
		encoded = append(encoded, item.JSON())
	}
	writeJSON(w, http.StatusOK, encoded)
}

// Assign: POST /admin/suppliers/{id}/logins {"email": "..."}.
func (h SupplierLoginHandler) Assign(w http.ResponseWriter, r *http.Request) {
	supplierID, ok := pathID(w, r)
	if !ok {
		return
	}
	var body domain.AssignLoginBody
	if err := decodeJSON(w, r, &body); err != nil {
		return
	}
	email, fieldErrors := domain.ParseLoginEmail(body.Email)
	if len(fieldErrors) > 0 {
		writeValidation(w, fieldErrors)
		return
	}
	login, err := h.store.AssignSupplierLogin(r.Context(), supplierID, email)
	switch {
	case errors.Is(err, domain.ErrNotFound):
		writeError(w, http.StatusNotFound, "Supplier not found", nil)
	case errors.Is(err, domain.ErrUserNotFound):
		message := "No account uses this email. Ask them to sign up first, then add them here."
		writeError(w, http.StatusNotFound, message, map[string]string{"email": message})
	case errors.Is(err, domain.ErrLoginIsAdmin):
		message := "This is an admin account and can't run a shop."
		writeError(w, http.StatusConflict, message, map[string]string{"email": message})
	case errors.Is(err, domain.ErrLoginOtherSupplier):
		message := "This account already runs another supplier. Remove it there first."
		writeError(w, http.StatusConflict, message, map[string]string{"email": message})
	case err != nil:
		slog.Error("assign supplier login", "error", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong", nil)
	default:
		writeJSON(w, http.StatusOK, login.JSON())
	}
}

// Remove: DELETE /admin/suppliers/{id}/logins/{userId}.
func (h SupplierLoginHandler) Remove(w http.ResponseWriter, r *http.Request) {
	supplierID, ok := pathID(w, r)
	if !ok {
		return
	}
	userID, err := uuid.Parse(chi.URLParam(r, "userId"))
	if err != nil {
		writeError(w, http.StatusBadRequest, "Invalid id", nil)
		return
	}
	err = h.store.RemoveSupplierLogin(r.Context(), supplierID, userID)
	if errors.Is(err, domain.ErrNotFound) {
		writeError(w, http.StatusNotFound, "This account does not run this supplier", nil)
		return
	}
	if err != nil {
		slog.Error("remove supplier login", "error", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong", nil)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
