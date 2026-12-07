package store

import (
	"context"
	"errors"
	"fmt"

	"cargoprener/backend/internal/domain"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// ListSupplierLogins lists every account linked to a supplier.
func (s *Store) ListSupplierLogins(ctx context.Context) ([]domain.SupplierLogin, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT supplier_id, id, email, contact_name, business_name
		FROM users
		WHERE role = 'supplier' AND supplier_id IS NOT NULL
		ORDER BY email
	`)
	if err != nil {
		return nil, fmt.Errorf("list supplier logins: %w", err)
	}
	defer rows.Close()
	items := make([]domain.SupplierLogin, 0)
	for rows.Next() {
		var item domain.SupplierLogin
		if err := rows.Scan(&item.SupplierID, &item.UserID, &item.Email, &item.ContactName, &item.BusinessName); err != nil {
			return nil, fmt.Errorf("scan supplier login: %w", err)
		}
		items = append(items, item)
	}
	return items, rows.Err()
}

// AssignSupplierLogin lets an existing account run a supplier's shop.
func (s *Store) AssignSupplierLogin(ctx context.Context, supplierID uuid.UUID, email string) (domain.SupplierLogin, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return domain.SupplierLogin{}, fmt.Errorf("begin assign login: %w", err)
	}
	defer tx.Rollback(ctx)

	var exists bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM suppliers WHERE id = $1)`, supplierID).Scan(&exists); err != nil {
		return domain.SupplierLogin{}, fmt.Errorf("find supplier: %w", err)
	}
	if !exists {
		return domain.SupplierLogin{}, domain.ErrNotFound
	}
	var login domain.SupplierLogin
	var role string
	var current *uuid.UUID
	err = tx.QueryRow(ctx, `
		SELECT id, email, contact_name, business_name, role, supplier_id
		FROM users WHERE lower(email) = lower($1)
		FOR UPDATE
	`, email).Scan(&login.UserID, &login.Email, &login.ContactName, &login.BusinessName, &role, &current)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.SupplierLogin{}, domain.ErrUserNotFound
	}
	if err != nil {
		return domain.SupplierLogin{}, fmt.Errorf("find account: %w", err)
	}
	if role == domain.RoleAdmin {
		return domain.SupplierLogin{}, domain.ErrLoginIsAdmin
	}
	if role == domain.RoleSupplier && current != nil && *current != supplierID {
		return domain.SupplierLogin{}, domain.ErrLoginOtherSupplier
	}
	if _, err := tx.Exec(ctx, `UPDATE users SET role = 'supplier', supplier_id = $2 WHERE id = $1`, login.UserID, supplierID); err != nil {
		return domain.SupplierLogin{}, fmt.Errorf("assign login: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.SupplierLogin{}, fmt.Errorf("commit assign login: %w", err)
	}
	login.SupplierID = supplierID
	return login, nil
}

// RemoveSupplierLogin turns a supplier login back into an ordinary business account.
func (s *Store) RemoveSupplierLogin(ctx context.Context, supplierID, userID uuid.UUID) error {
	tag, err := s.pool.Exec(ctx, `
		UPDATE users SET role = 'business', supplier_id = NULL
		WHERE id = $1 AND supplier_id = $2 AND role = 'supplier'
	`, userID, supplierID)
	if err != nil {
		return fmt.Errorf("remove login: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return nil
}
