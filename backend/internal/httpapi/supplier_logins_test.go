package httpapi

import (
	"context"
	"net/http"
	"testing"
	"time"

	"cargoprener/backend/internal/auth"
	"cargoprener/backend/internal/domain"

	"github.com/google/uuid"
)

type fakeLogins struct {
	err      error
	assigned string
	removed  uuid.UUID
}

func (f *fakeLogins) ListSupplierLogins(context.Context) ([]domain.SupplierLogin, error) {
	return []domain.SupplierLogin{{SupplierID: uuid.New(), UserID: uuid.New(), Email: "shop@harbor.example"}}, nil
}

func (f *fakeLogins) AssignSupplierLogin(_ context.Context, supplierID uuid.UUID, email string) (domain.SupplierLogin, error) {
	if f.err != nil {
		return domain.SupplierLogin{}, f.err
	}
	f.assigned = email
	return domain.SupplierLogin{SupplierID: supplierID, UserID: uuid.New(), Email: email}, nil
}

func (f *fakeLogins) RemoveSupplierLogin(_ context.Context, _, userID uuid.UUID) error {
	if f.err != nil {
		return f.err
	}
	f.removed = userID
	return nil
}

func TestAdminAssignsSupplierLogins(t *testing.T) {
	store := &fakeLogins{}
	users := newFakeUsers()
	tokens := auth.NewTokens("test-secret-value", time.Hour)
	router := NewRouter(RouterConfig{
		Users: users, Pinger: users, Passwords: auth.NewTestHasher(), Tokens: tokens,
		CORSOrigin: "http://localhost:5173", Limiter: NewRateLimiter(100, time.Minute), Logins: store,
	})
	_, admin := signedIn(t, users, tokens, domain.RoleAdmin, "admin-logins@harbor.example")
	_, buyer := signedIn(t, users, tokens, domain.RoleBusiness, "buyer-logins@harbor.example")
	path := "/admin/suppliers/" + uuid.NewString() + "/logins"

	request(t, router, http.MethodPost, path, map[string]any{"email": "a@b.example"}, buyer, http.StatusForbidden)
	requestList(t, router, "/admin/supplier-logins", admin, http.StatusOK)

	bad, _ := request(t, router, http.MethodPost, path, map[string]any{"email": "nope"}, admin, http.StatusUnprocessableEntity)
	if bad["fieldErrors"].(map[string]any)["email"] != "Enter a valid email address" {
		t.Fatalf("bad = %#v", bad)
	}
	ok, _ := request(t, router, http.MethodPost, path, map[string]any{"email": "  Shop@Harbor.Example "}, admin, http.StatusOK)
	if store.assigned != "shop@harbor.example" || ok["email"] != "shop@harbor.example" {
		t.Fatalf("assigned %q, body %#v", store.assigned, ok)
	}

	cases := map[error]int{
		domain.ErrUserNotFound:       http.StatusNotFound,
		domain.ErrLoginIsAdmin:       http.StatusConflict,
		domain.ErrLoginOtherSupplier: http.StatusConflict,
		domain.ErrNotFound:           http.StatusNotFound,
	}
	for err, status := range cases {
		store.err = err
		request(t, router, http.MethodPost, path, map[string]any{"email": "x@y.example"}, admin, status)
	}

	store.err = nil
	userID := uuid.New()
	request(t, router, http.MethodDelete, path+"/"+userID.String(), nil, admin, http.StatusNoContent)
	if store.removed != userID {
		t.Fatalf("removed %s", store.removed)
	}
}
