package store

import (
	"context"
	"fmt"

	"cargoprener/backend/internal/domain"

	"github.com/google/uuid"
)

// UpdateSupplierProfile saves the description and contact details a supplier
// shows to buyers.
func (s *Store) UpdateSupplierProfile(ctx context.Context, id uuid.UUID, profile domain.SupplierProfile) (domain.Supplier, error) {
	tag, err := s.pool.Exec(ctx, `
		UPDATE suppliers SET description = $2, contact_email = $3, contact_phone = $4 WHERE id = $1
	`, id, profile.Description, profile.ContactEmail, profile.ContactPhone)
	if err != nil {
		return domain.Supplier{}, fmt.Errorf("update supplier profile: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.Supplier{}, domain.ErrNotFound
	}
	return s.FindSupplier(ctx, id, true)
}
