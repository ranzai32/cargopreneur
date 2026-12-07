package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"cargoprener/backend/internal/domain"

	"github.com/google/uuid"
)

// ShopProfileStore reads and saves what a supplier shows buyers about their
// shop: the description and how to contact them.
type ShopProfileStore interface {
	FindSupplier(ctx context.Context, id uuid.UUID, includeUnverified bool) (domain.Supplier, error)
	UpdateSupplierProfile(ctx context.Context, id uuid.UUID, profile domain.SupplierProfile) (domain.Supplier, error)
}

type ShopProfileHandler struct {
	store ShopProfileStore
}

// Get: GET /supplier/profile.
func (h ShopProfileHandler) Get(w http.ResponseWriter, r *http.Request) {
	supplierID, ok := ownedSupplier(w, r)
	if !ok {
		return
	}
	supplier, err := h.store.FindSupplier(r.Context(), supplierID, true)
	if h.writeError(w, err, "find supplier profile") {
		return
	}
	writeJSON(w, http.StatusOK, supplier.JSON())
}

// Update: PUT /supplier/profile.
func (h ShopProfileHandler) Update(w http.ResponseWriter, r *http.Request) {
	supplierID, ok := ownedSupplier(w, r)
	if !ok {
		return
	}
	var body domain.SupplierProfileBody
	if err := decodeJSON(w, r, &body); err != nil {
		return
	}
	profile, fieldErrors := domain.ParseSupplierProfile(body)
	if len(fieldErrors) > 0 {
		writeValidation(w, fieldErrors)
		return
	}
	supplier, err := h.store.UpdateSupplierProfile(r.Context(), supplierID, profile)
	if h.writeError(w, err, "update supplier profile") {
		return
	}
	writeJSON(w, http.StatusOK, supplier.JSON())
}

func (h ShopProfileHandler) writeError(w http.ResponseWriter, err error, action string) bool {
	switch {
	case err == nil:
		return false
	case errors.Is(err, domain.ErrNotFound):
		writeError(w, http.StatusNotFound, "Supplier not found", nil)
	default:
		slog.Error(action, "error", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong", nil)
	}
	return true
}
