package httpapi

import (
	"context"
	"net/http"
	"sync"
	"testing"
	"time"

	"cargoprener/backend/internal/auth"
	"cargoprener/backend/internal/domain"

	"github.com/google/uuid"
)

// fakeDisputes records what the handler passed and returns canned results.
type fakeDisputes struct {
	mu         sync.Mutex
	err        error
	opened     *domain.NewDispute
	openedBy   uuid.UUID
	withdrawBy uuid.UUID
	respondFor uuid.UUID
	response   *domain.DisputeResponse
	resolution *domain.DisputeResolution
	filter     *domain.DisputeFilter
}

func (f *fakeDisputes) OpenDispute(_ context.Context, orderID, userID uuid.UUID, input domain.NewDispute) (domain.Order, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.err != nil {
		return domain.Order{}, f.err
	}
	f.opened, f.openedBy = &input, userID
	return domain.Order{ID: orderID, Status: domain.OrderPaid, Disputes: []domain.Dispute{{
		ID: uuid.New(), OrderID: orderID, OpenedBy: userID, Category: input.Category, Reason: input.Reason,
		Photos: input.Photos, Status: domain.DisputeOpen, CreatedAt: time.Now(),
	}}}, nil
}

func (f *fakeDisputes) WithdrawDispute(_ context.Context, disputeID, userID uuid.UUID) (domain.Order, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.err != nil {
		return domain.Order{}, f.err
	}
	f.withdrawBy = userID
	return domain.Order{ID: uuid.New(), Status: domain.OrderPaid}, nil
}

func (f *fakeDisputes) RespondToDispute(_ context.Context, disputeID, supplierID uuid.UUID, input domain.DisputeResponse) (domain.DisputeDetail, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.err != nil {
		return domain.DisputeDetail{}, f.err
	}
	f.respondFor, f.response = supplierID, &input
	return domain.DisputeDetail{Dispute: domain.Dispute{ID: disputeID, Status: domain.DisputeOpen, SupplierResponse: input.Response}}, nil
}

func (f *fakeDisputes) ResolveDispute(_ context.Context, disputeID uuid.UUID, resolution domain.DisputeResolution) (domain.DisputeDetail, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.err != nil {
		return domain.DisputeDetail{}, f.err
	}
	f.resolution = &resolution
	refund := 0.0
	if resolution.RefundAmount != nil {
		refund = *resolution.RefundAmount
	}
	return domain.DisputeDetail{
		Dispute:       domain.Dispute{ID: disputeID, Status: domain.DisputeResolved, Decision: resolution.Decision, RefundAmount: refund, Outcome: resolution.Outcome},
		PaymentStatus: domain.PaymentPaid, PaidAmount: 120, RefundedAmount: refund,
	}, nil
}

func (f *fakeDisputes) ListDisputes(_ context.Context, filter domain.DisputeFilter) ([]domain.DisputeDetail, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.filter = &filter
	return []domain.DisputeDetail{{
		Dispute:     domain.Dispute{ID: uuid.New(), Status: domain.DisputeOpen, Category: domain.DisputeDamaged},
		ProductName: "Gloves", PaymentStatus: domain.PaymentPaid, PaidAmount: 99.5, RefundedAmount: 10,
	}}, nil
}

func (f *fakeDisputes) PostDisputeMessage(_ context.Context, disputeID uuid.UUID, author domain.User, input domain.DisputeResponse) (domain.DisputeDetail, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.err != nil {
		return domain.DisputeDetail{}, f.err
	}
	f.response = &input
	f.withdrawBy = author.ID
	return domain.DisputeDetail{Dispute: domain.Dispute{ID: disputeID, Status: domain.DisputeOpen, Messages: []domain.DisputeMessage{{
		ID: uuid.New(), AuthorRole: author.Role, AuthorName: author.BusinessName, Body: input.Response, Photos: input.Photos, CreatedAt: time.Now(),
	}}}}, nil
}

func disputeRouter(store DisputeStore, users *fakeUsers) (http.Handler, *auth.Tokens) {
	tokens := auth.NewTokens("test-secret-value", time.Hour)
	return NewRouter(RouterConfig{
		Users:      users,
		Pinger:     users,
		Passwords:  auth.NewTestHasher(),
		Tokens:     tokens,
		CORSOrigin: "http://localhost:5173",
		Limiter:    NewRateLimiter(100, time.Minute),
		Disputes:   store,
		Notifier:   domain.NopNotifier{},
	}), tokens
}

func linkSupplier(users *fakeUsers, user domain.User, supplierID uuid.UUID) {
	users.mu.Lock()
	defer users.mu.Unlock()
	user.SupplierID = &supplierID
	users.byID[user.ID] = user
	users.byEmail[user.Email] = user
}

const evidencePhoto = "/uploads/0123456789abcdef0123456789abcdef.jpg"

func TestOpenDisputeValidatesAndPassesInput(t *testing.T) {
	store := &fakeDisputes{}
	users := newFakeUsers()
	router, tokens := disputeRouter(store, users)
	buyer, cookie := signedIn(t, users, tokens, domain.RoleBusiness, "dispute-buyer@harbor.example")
	path := "/orders/" + uuid.NewString() + "/disputes"

	request(t, router, http.MethodPost, path, map[string]any{"reason": "Boxes were torn"}, nil, http.StatusUnauthorized)

	bad, _ := request(t, router, http.MethodPost, path, map[string]any{
		"category": "lost_in_space", "reason": "bad", "photos": []string{"https://example.com/x.jpg"},
	}, cookie, http.StatusUnprocessableEntity)
	fields := bad["fieldErrors"].(map[string]any)
	if fields["category"] != "Choose what went wrong" || fields["reason"] != "Use at least 8 characters" || fields["photos"] != "Upload JPEG, PNG, or WebP photos" {
		t.Fatalf("fields = %#v", fields)
	}
	tooMany, _ := request(t, router, http.MethodPost, path, map[string]any{
		"category": "damaged", "reason": "Boxes were torn", "photos": []string{evidencePhoto, evidencePhoto, evidencePhoto, evidencePhoto, evidencePhoto},
	}, cookie, http.StatusUnprocessableEntity)
	if tooMany["fieldErrors"].(map[string]any)["photos"] != "Add at most 4 photos" {
		t.Fatalf("too many = %#v", tooMany)
	}

	opened, _ := request(t, router, http.MethodPost, path, map[string]any{
		"category": "damaged", "reason": "  Boxes were torn  ", "photos": []string{evidencePhoto},
	}, cookie, http.StatusCreated)
	if store.openedBy != buyer.ID || store.opened.Category != domain.DisputeDamaged || store.opened.Reason != "Boxes were torn" || len(store.opened.Photos) != 1 {
		t.Fatalf("store got %#v by %s", store.opened, store.openedBy)
	}
	dispute := opened["disputes"].([]any)[0].(map[string]any)
	if dispute["category"] != "damaged" || dispute["photos"].([]any)[0] != evidencePhoto || dispute["supplierResponse"] != "" {
		t.Fatalf("dispute = %#v", dispute)
	}

	// No category defaults to "other".
	request(t, router, http.MethodPost, path, map[string]any{"reason": "Something else went wrong"}, cookie, http.StatusCreated)
	if store.opened.Category != domain.DisputeOther {
		t.Fatalf("default category = %q", store.opened.Category)
	}
}

func TestDisputeErrorsMapToStatuses(t *testing.T) {
	cases := []struct {
		err     error
		status  int
		message string
	}{
		{domain.ErrNotFound, http.StatusNotFound, "Order not found"},
		{domain.ErrDisputeNotAllowed, http.StatusBadRequest, "You can open a dispute after the supplier marks your order delivered"},
		{domain.ErrNotParticipant, http.StatusForbidden, "You are not part of this order"},
		{domain.ErrDisputeOpen, http.StatusConflict, "You already have an open dispute on this order"},
	}
	for _, tc := range cases {
		store := &fakeDisputes{err: tc.err}
		users := newFakeUsers()
		router, tokens := disputeRouter(store, users)
		_, cookie := signedIn(t, users, tokens, domain.RoleBusiness, "errors@harbor.example")
		body, _ := request(t, router, http.MethodPost, "/orders/"+uuid.NewString()+"/disputes", map[string]any{"category": "short", "reason": "Ten boxes missing"}, cookie, tc.status)
		if body["message"] != tc.message {
			t.Fatalf("%v: message = %#v", tc.err, body["message"])
		}
	}
}

func TestWithdrawDispute(t *testing.T) {
	store := &fakeDisputes{}
	users := newFakeUsers()
	router, tokens := disputeRouter(store, users)
	buyer, cookie := signedIn(t, users, tokens, domain.RoleBusiness, "withdraw@harbor.example")
	path := "/disputes/" + uuid.NewString() + "/withdraw"

	request(t, router, http.MethodPost, path, nil, nil, http.StatusUnauthorized)
	request(t, router, http.MethodPost, path, nil, cookie, http.StatusOK)
	if store.withdrawBy != buyer.ID {
		t.Fatalf("withdrawn by %s", store.withdrawBy)
	}

	store.err = domain.ErrNotDisputeOwner
	notOwner, _ := request(t, router, http.MethodPost, path, nil, cookie, http.StatusForbidden)
	if notOwner["message"] != "Only the business that opened this dispute can withdraw it" {
		t.Fatalf("not owner = %#v", notOwner)
	}
	store.err = domain.ErrDisputeClosed
	closed, _ := request(t, router, http.MethodPost, path, nil, cookie, http.StatusBadRequest)
	if closed["message"] != "This dispute is already closed" {
		t.Fatalf("closed = %#v", closed)
	}
}

func TestSupplierListsAndRespondsToOwnDisputes(t *testing.T) {
	store := &fakeDisputes{}
	users := newFakeUsers()
	router, tokens := disputeRouter(store, users)
	supplierID := uuid.New()
	supplierUser, supplierCookie := signedIn(t, users, tokens, domain.RoleSupplier, "shop@harbor.example")
	linkSupplier(users, supplierUser, supplierID)
	_, buyerCookie := signedIn(t, users, tokens, domain.RoleBusiness, "not-a-supplier@harbor.example")

	request(t, router, http.MethodGet, "/supplier/disputes", nil, buyerCookie, http.StatusForbidden)
	list, _ := requestList(t, router, "/supplier/disputes", supplierCookie, http.StatusOK)
	if len(list) != 1 || store.filter == nil || store.filter.SupplierID == nil || *store.filter.SupplierID != supplierID {
		t.Fatalf("list = %#v filter = %#v", list, store.filter)
	}
	item := list[0].(map[string]any)
	if item["refundable"] != 89.5 || item["productName"] != "Gloves" {
		t.Fatalf("detail = %#v", item)
	}

	path := "/supplier/disputes/" + uuid.NewString() + "/respond"
	request(t, router, http.MethodPost, path, map[string]any{"response": "Replacement sent"}, buyerCookie, http.StatusForbidden)
	empty, _ := request(t, router, http.MethodPost, path, map[string]any{"response": " "}, supplierCookie, http.StatusUnprocessableEntity)
	if empty["fieldErrors"].(map[string]any)["response"] != "Write your response" {
		t.Fatalf("empty = %#v", empty)
	}
	answered, _ := request(t, router, http.MethodPost, path, map[string]any{"response": "We shipped replacements today", "photos": []string{evidencePhoto}}, supplierCookie, http.StatusOK)
	if answered["supplierResponse"] != "We shipped replacements today" || store.respondFor != supplierID || len(store.response.Photos) != 1 {
		t.Fatalf("answered = %#v", answered)
	}
	store.err = domain.ErrDisputeAnswered
	again, _ := request(t, router, http.MethodPost, path, map[string]any{"response": "Second answer"}, supplierCookie, http.StatusConflict)
	if again["message"] != "You already responded to this dispute" {
		t.Fatalf("again = %#v", again)
	}
	store.err = domain.ErrNotFound
	request(t, router, http.MethodPost, path, map[string]any{"response": "Not my dispute"}, supplierCookie, http.StatusNotFound)
}

func TestAdminResolvesWithRefund(t *testing.T) {
	store := &fakeDisputes{}
	users := newFakeUsers()
	router, tokens := disputeRouter(store, users)
	_, admin := signedIn(t, users, tokens, domain.RoleAdmin, "admin-disputes@harbor.example")
	_, buyer := signedIn(t, users, tokens, domain.RoleBusiness, "buyer-disputes@harbor.example")
	path := "/admin/disputes/" + uuid.NewString() + "/resolve"

	request(t, router, http.MethodGet, "/admin/disputes", nil, buyer, http.StatusForbidden)
	requestList(t, router, "/admin/disputes", admin, http.StatusOK)
	if store.filter == nil || store.filter.SupplierID != nil {
		t.Fatalf("admin filter = %#v", store.filter)
	}

	request(t, router, http.MethodPost, path, map[string]any{"decision": "buyer"}, buyer, http.StatusForbidden)
	noDecision, _ := request(t, router, http.MethodPost, path, map[string]any{"outcome": "x"}, admin, http.StatusUnprocessableEntity)
	if noDecision["fieldErrors"].(map[string]any)["decision"] != "Choose who the dispute is resolved for" {
		t.Fatalf("no decision = %#v", noDecision)
	}
	negative, _ := request(t, router, http.MethodPost, path, map[string]any{"decision": "buyer", "refundAmount": -5}, admin, http.StatusUnprocessableEntity)
	if negative["fieldErrors"].(map[string]any)["refundAmount"] != "Enter a refund of 0 or more" {
		t.Fatalf("negative = %#v", negative)
	}
	supplierRefund, _ := request(t, router, http.MethodPost, path, map[string]any{"decision": "supplier", "refundAmount": 5}, admin, http.StatusUnprocessableEntity)
	if supplierRefund["fieldErrors"].(map[string]any)["refundAmount"] != "A decision for the supplier has no refund" {
		t.Fatalf("supplier refund = %#v", supplierRefund)
	}

	partial, _ := request(t, router, http.MethodPost, path, map[string]any{"decision": "buyer", "refundAmount": 40.456, "outcome": " Half the boxes "}, admin, http.StatusOK)
	if *store.resolution.RefundAmount != 40.46 || store.resolution.Outcome != "Half the boxes" || partial["refundAmount"] != 40.46 || partial["refundable"] != 79.54 {
		t.Fatalf("partial = %#v resolution = %#v", partial, store.resolution)
	}
	request(t, router, http.MethodPost, path, map[string]any{"decision": "buyer"}, admin, http.StatusOK)
	if store.resolution.RefundAmount != nil {
		t.Fatalf("full refund should leave the amount to the store, got %v", *store.resolution.RefundAmount)
	}

	store.err = domain.ErrRefundTooLarge
	tooLarge, _ := request(t, router, http.MethodPost, path, map[string]any{"decision": "buyer", "refundAmount": 1000}, admin, http.StatusUnprocessableEntity)
	if tooLarge["fieldErrors"].(map[string]any)["refundAmount"] != "The refund is more than this business paid" {
		t.Fatalf("too large = %#v", tooLarge)
	}
	store.err = domain.ErrDisputeClosed
	closed, _ := request(t, router, http.MethodPost, path, map[string]any{"decision": "supplier"}, admin, http.StatusBadRequest)
	if closed["message"] != "This dispute is already closed" {
		t.Fatalf("closed = %#v", closed)
	}
}

func TestAnySignedInUserCanUploadEvidence(t *testing.T) {
	users := newFakeUsers()
	router, _ := disputeRouter(&fakeDisputes{}, users)
	request(t, router, http.MethodPost, "/me/uploads", nil, nil, http.StatusUnauthorized)
}

func TestDisputeMessages(t *testing.T) {
	store := &fakeDisputes{}
	users := newFakeUsers()
	router, tokens := disputeRouter(store, users)
	buyer, cookie := signedIn(t, users, tokens, domain.RoleBusiness, "reply@harbor.example")
	path := "/disputes/" + uuid.NewString() + "/messages"

	request(t, router, http.MethodPost, path, map[string]any{"message": "Hello"}, nil, http.StatusUnauthorized)
	empty, _ := request(t, router, http.MethodPost, path, map[string]any{"message": " "}, cookie, http.StatusUnprocessableEntity)
	if empty["fieldErrors"].(map[string]any)["message"] != "Write your message" {
		t.Fatalf("empty = %#v", empty)
	}
	posted, _ := request(t, router, http.MethodPost, path, map[string]any{"message": "  Replacements never came  ", "photos": []string{evidencePhoto}}, cookie, http.StatusCreated)
	messages := posted["messages"].([]any)
	if len(messages) != 1 || messages[0].(map[string]any)["body"] != "Replacements never came" || store.withdrawBy != buyer.ID {
		t.Fatalf("posted = %#v", posted)
	}
	store.err = domain.ErrNotFound
	request(t, router, http.MethodPost, path, map[string]any{"message": "Not my dispute"}, cookie, http.StatusNotFound)
	store.err = domain.ErrDisputeClosed
	closed, _ := request(t, router, http.MethodPost, path, map[string]any{"message": "Too late now"}, cookie, http.StatusBadRequest)
	if closed["message"] != "This dispute is already closed" {
		t.Fatalf("closed = %#v", closed)
	}
}
