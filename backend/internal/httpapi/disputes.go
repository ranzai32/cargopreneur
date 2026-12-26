package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"cargoprener/backend/internal/domain"

	"github.com/google/uuid"
)

// DisputeStore is the dispute workflow: a buyer opens or withdraws a dispute,
// the supplier answers it once, and an admin decides it, optionally with a
// refund.
type DisputeStore interface {
	OpenDispute(ctx context.Context, orderID, userID uuid.UUID, input domain.NewDispute) (domain.Order, error)
	WithdrawDispute(ctx context.Context, disputeID, userID uuid.UUID) (domain.Order, error)
	RespondToDispute(ctx context.Context, disputeID, supplierID uuid.UUID, input domain.DisputeResponse) (domain.DisputeDetail, error)
	ResolveDispute(ctx context.Context, disputeID uuid.UUID, resolution domain.DisputeResolution) (domain.DisputeDetail, error)
	ListDisputes(ctx context.Context, filter domain.DisputeFilter) ([]domain.DisputeDetail, error)
	PostDisputeMessage(ctx context.Context, disputeID uuid.UUID, author domain.User, input domain.DisputeResponse) (domain.DisputeDetail, error)
}

type DisputeHandler struct {
	store    DisputeStore
	notifier domain.Notifier
}

// Open: POST /orders/{id}/disputes, by a buyer in the order.
func (h DisputeHandler) Open(w http.ResponseWriter, r *http.Request) {
	user, ok := userFrom(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "Authentication required", nil)
		return
	}
	orderID, ok := pathID(w, r)
	if !ok {
		return
	}
	var body domain.OpenDisputeBody
	if err := decodeJSON(w, r, &body); err != nil {
		return
	}
	input, fieldErrors := domain.ParseOpenDispute(body)
	if len(fieldErrors) > 0 {
		writeValidation(w, fieldErrors)
		return
	}
	ctx := domain.WithNoticeLog(r.Context())
	order, err := h.store.OpenDispute(ctx, orderID, user.ID, input)
	dispatchNotices(ctx, h.notifier)
	if h.writeDisputeError(w, err, "Order not found", "open dispute") {
		return
	}
	writeJSON(w, http.StatusCreated, order.PublicJSON(&user.ID))
}

// Withdraw: POST /disputes/{id}/withdraw, by the buyer who opened it.
func (h DisputeHandler) Withdraw(w http.ResponseWriter, r *http.Request) {
	user, ok := userFrom(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "Authentication required", nil)
		return
	}
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	ctx := domain.WithNoticeLog(r.Context())
	order, err := h.store.WithdrawDispute(ctx, id, user.ID)
	dispatchNotices(ctx, h.notifier)
	if h.writeDisputeError(w, err, "Dispute not found", "withdraw dispute") {
		return
	}
	writeJSON(w, http.StatusOK, order.PublicJSON(&user.ID))
}

// Message: POST /disputes/{id}/messages, a reply by the buyer who opened the
// dispute, the supplier, or an admin, while it is open.
func (h DisputeHandler) Message(w http.ResponseWriter, r *http.Request) {
	user, ok := userFrom(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "Authentication required", nil)
		return
	}
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var body domain.DisputeMessageBody
	if err := decodeJSON(w, r, &body); err != nil {
		return
	}
	input, fieldErrors := domain.ParseDisputeMessage(body)
	if len(fieldErrors) > 0 {
		writeValidation(w, fieldErrors)
		return
	}
	ctx := domain.WithNoticeLog(r.Context())
	detail, err := h.store.PostDisputeMessage(ctx, id, user, input)
	dispatchNotices(ctx, h.notifier)
	if h.writeDisputeError(w, err, "Dispute not found", "post dispute message") {
		return
	}
	writeJSON(w, http.StatusCreated, detail.JSON())
}

// SupplierList: GET /supplier/disputes, disputes on the supplier's orders.
func (h DisputeHandler) SupplierList(w http.ResponseWriter, r *http.Request) {
	supplierID, ok := ownedSupplier(w, r)
	if !ok {
		return
	}
	h.list(w, r, domain.DisputeFilter{SupplierID: &supplierID})
}

// Respond: POST /supplier/disputes/{id}/respond, once per dispute.
func (h DisputeHandler) Respond(w http.ResponseWriter, r *http.Request) {
	supplierID, ok := ownedSupplier(w, r)
	if !ok {
		return
	}
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var body domain.RespondDisputeBody
	if err := decodeJSON(w, r, &body); err != nil {
		return
	}
	input, fieldErrors := domain.ParseDisputeResponse(body)
	if len(fieldErrors) > 0 {
		writeValidation(w, fieldErrors)
		return
	}
	ctx := domain.WithNoticeLog(r.Context())
	detail, err := h.store.RespondToDispute(ctx, id, supplierID, input)
	dispatchNotices(ctx, h.notifier)
	if h.writeDisputeError(w, err, "Dispute not found", "respond to dispute") {
		return
	}
	writeJSON(w, http.StatusOK, detail.JSON())
}

// AdminList: GET /admin/disputes.
func (h DisputeHandler) AdminList(w http.ResponseWriter, r *http.Request) {
	h.list(w, r, domain.DisputeFilter{})
}

// Resolve: POST /admin/disputes/{id}/resolve.
func (h DisputeHandler) Resolve(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var body domain.ResolveDisputeBody
	if err := decodeJSON(w, r, &body); err != nil {
		return
	}
	resolution, fieldErrors := domain.ParseDisputeResolution(body)
	if len(fieldErrors) > 0 {
		writeValidation(w, fieldErrors)
		return
	}
	ctx := domain.WithNoticeLog(r.Context())
	detail, err := h.store.ResolveDispute(ctx, id, resolution)
	dispatchNotices(ctx, h.notifier)
	if h.writeDisputeError(w, err, "Dispute not found", "resolve dispute") {
		return
	}
	writeJSON(w, http.StatusOK, detail.JSON())
}

func (h DisputeHandler) list(w http.ResponseWriter, r *http.Request, filter domain.DisputeFilter) {
	items, err := h.store.ListDisputes(r.Context(), filter)
	if err != nil {
		slog.Error("list disputes", "error", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong", nil)
		return
	}
	encoded := make([]domain.DisputeDetailJSON, 0, len(items))
	for _, item := range items {
		encoded = append(encoded, item.JSON())
	}
	writeJSON(w, http.StatusOK, encoded)
}

// writeDisputeError writes the response for a dispute error and reports
// whether there was one.
func (h DisputeHandler) writeDisputeError(w http.ResponseWriter, err error, notFound, action string) bool {
	switch {
	case err == nil:
		return false
	case errors.Is(err, domain.ErrNotFound):
		writeError(w, http.StatusNotFound, notFound, nil)
	case errors.Is(err, domain.ErrDisputeNotAllowed):
		writeError(w, http.StatusBadRequest, "You can open a dispute after the supplier marks your order delivered", nil)
	case errors.Is(err, domain.ErrNotParticipant):
		writeError(w, http.StatusForbidden, "You are not part of this order", nil)
	case errors.Is(err, domain.ErrNotDisputeOwner):
		writeError(w, http.StatusForbidden, "Only the business that opened this dispute can withdraw it", nil)
	case errors.Is(err, domain.ErrDisputeOpen):
		writeError(w, http.StatusConflict, "You already have an open dispute on this order", nil)
	case errors.Is(err, domain.ErrDisputeClosed):
		writeError(w, http.StatusBadRequest, "This dispute is already closed", nil)
	case errors.Is(err, domain.ErrDisputeAnswered):
		writeError(w, http.StatusConflict, "You already responded to this dispute", nil)
	case errors.Is(err, domain.ErrRefundTooLarge):
		message := "The refund is more than this business paid"
		writeError(w, http.StatusUnprocessableEntity, message, map[string]string{"refundAmount": message})
	case errors.Is(err, domain.ErrRefundNotPaid):
		message := "This business has not paid, so there is nothing to refund"
		writeError(w, http.StatusUnprocessableEntity, message, map[string]string{"refundAmount": message})
	default:
		slog.Error(action, "error", err)
		writeError(w, http.StatusInternalServerError, "Something went wrong", nil)
	}
	return true
}
