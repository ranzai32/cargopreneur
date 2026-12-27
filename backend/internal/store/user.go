package store

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"cargoprener/backend/internal/domain"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Store struct {
	pool *pgxpool.Pool
}

func New(ctx context.Context, databaseURL string) (*Store, error) {
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		return nil, fmt.Errorf("connect database: %w", err)
	}
	return &Store{pool: pool}, nil
}

func (s *Store) Close() {
	s.pool.Close()
}

func (s *Store) Ping(ctx context.Context) error {
	return s.pool.Ping(ctx)
}

func (s *Store) CreateUser(ctx context.Context, input domain.NewUser) (domain.User, error) {
	role := input.Role
	if role == "" {
		role = domain.RoleBusiness
	}
	row := s.pool.QueryRow(ctx, `
		INSERT INTO users (business_name, contact_name, email, password_hash, region, role)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, business_name, contact_name, email, password_hash, region, role, supplier_id, description, phone, created_at, password_changed_at
	`, input.BusinessName, input.ContactName, input.Email, input.PasswordHash, input.Region, role)

	user, err := scanUser(row)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return domain.User{}, domain.ErrEmailTaken
		}
		return domain.User{}, fmt.Errorf("insert user: %w", err)
	}
	return user, nil
}

func (s *Store) FindUserByEmail(ctx context.Context, email string) (domain.User, error) {
	row := s.pool.QueryRow(ctx, `
		SELECT id, business_name, contact_name, email, password_hash, region, role, supplier_id, description, phone, created_at, password_changed_at
		FROM users
		WHERE email = $1
	`, email)
	user, err := scanUser(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, domain.ErrNotFound
	}
	if err != nil {
		return domain.User{}, fmt.Errorf("find user by email: %w", err)
	}
	return user, nil
}

func (s *Store) FindUserByID(ctx context.Context, id uuid.UUID) (domain.User, error) {
	row := s.pool.QueryRow(ctx, `
		SELECT id, business_name, contact_name, email, password_hash, region, role, supplier_id, description, phone, created_at, password_changed_at
		FROM users
		WHERE id = $1
	`, id)
	user, err := scanUser(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, domain.ErrNotFound
	}
	if err != nil {
		return domain.User{}, fmt.Errorf("find user by id: %w", err)
	}
	return user, nil
}

func (s *Store) UpdateUser(ctx context.Context, id uuid.UUID, input domain.ProfileInput) (domain.User, error) {
	row := s.pool.QueryRow(ctx, `
		UPDATE users
		SET business_name = $2, contact_name = $3, email = $4, region = $5,
		    description = COALESCE($6, description), phone = COALESCE($7, phone)
		WHERE id = $1
		RETURNING id, business_name, contact_name, email, password_hash, region, role, supplier_id, description, phone, created_at, password_changed_at
	`, id, input.BusinessName, input.ContactName, input.Email, input.Region, input.Description, input.Phone)
	user, err := scanUser(row)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.User{}, domain.ErrNotFound
	}
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return domain.User{}, domain.ErrEmailTaken
		}
		return domain.User{}, fmt.Errorf("update user: %w", err)
	}
	return user, nil
}

// UpdatePassword saves a new password hash. changedAt comes from the same clock
// that dates session tokens, so older sessions can be told apart.
func (s *Store) UpdatePassword(ctx context.Context, id uuid.UUID, hash string, changedAt time.Time) error {
	tag, err := s.pool.Exec(ctx, `
		UPDATE users SET password_hash = $2, password_changed_at = $3 WHERE id = $1
	`, id, hash, changedAt)
	if err != nil {
		return fmt.Errorf("update password: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (s *Store) EnsureAdmin(ctx context.Context, email, password string, hash func(string) (string, error)) error {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" || password == "" {
		return nil
	}
	_, err := s.FindUserByEmail(ctx, email)
	if err == nil {
		_, err = s.pool.Exec(ctx, `UPDATE users SET role = $1 WHERE email = $2 AND role <> $1`, domain.RoleAdmin, email)
		if err != nil {
			return fmt.Errorf("promote admin: %w", err)
		}
		return nil
	}
	if !errors.Is(err, domain.ErrNotFound) {
		return err
	}
	passwordHash, err := hash(password)
	if err != nil {
		return err
	}
	_, err = s.CreateUser(ctx, domain.NewUser{
		BusinessName: "CargoPrener",
		ContactName:  "Admin",
		Email:        email,
		PasswordHash: passwordHash,
		Region:       "Platform",
		Role:         domain.RoleAdmin,
	})
	return err
}

func scanUser(row pgx.Row) (domain.User, error) {
	var user domain.User
	err := row.Scan(
		&user.ID,
		&user.BusinessName,
		&user.ContactName,
		&user.Email,
		&user.PasswordHash,
		&user.Region,
		&user.Role,
		&user.SupplierID,
		&user.Description,
		&user.Phone,
		&user.CreatedAt,
		&user.PasswordChangedAt,
	)
	return user, err
}
