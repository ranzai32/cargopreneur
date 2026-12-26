package store

import (
	"context"
	"errors"
	"fmt"
	"time"

	"cargoprener/backend/internal/domain"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

const disputeColumns = `
	d.id, d.order_id, d.participation_id, d.opened_by, u.business_name, d.category, d.reason, d.photos,
	d.status, d.supplier_response, d.supplier_photos, d.supplier_responded_at,
	d.decision, d.refund_amount::float8, d.outcome, d.created_at, d.resolved_at`

const disputeDetailSQL = `
	SELECT ` + disputeColumns + `,
	       pr.id, pr.name, pr.unit, o.status, s.id, s.name,
	       COALESCE(p.quantity, 0), COALESCE(p.payment_status, ''), COALESCE(p.delivery_status, ''),
	       COALESCE(p.receipt_status, ''), COALESCE(p.delivery_method, ''),
	       COALESCE(p.shipping_fee, 0)::float8, COALESCE(p.refunded_amount, 0)::float8, p.amount_paid::float8,
	       COALESCE((SELECT SUM(op.quantity) FROM order_participations op WHERE op.order_id = o.id), 0)::int
	FROM disputes d
	JOIN users u ON u.id = d.opened_by
	JOIN orders o ON o.id = d.order_id
	JOIN products pr ON pr.id = o.product_id
	JOIN suppliers s ON s.id = pr.supplier_id
	LEFT JOIN order_participations p ON p.id = d.participation_id
	WHERE %s
	ORDER BY CASE WHEN d.status = 'open' THEN 0 ELSE 1 END, d.created_at DESC, d.id DESC
`

// attachDisputes adds the viewer's own disputes to each order. Other buyers'
// complaints are private: admins and suppliers read them from their own lists.
func attachDisputes(ctx context.Context, db orderDB, orders []domain.Order, viewerID *uuid.UUID) ([]domain.Order, error) {
	index := make(map[uuid.UUID]int, len(orders))
	ids := make([]uuid.UUID, len(orders))
	for i := range orders {
		ids[i] = orders[i].ID
		index[orders[i].ID] = i
		orders[i].Disputes = []domain.Dispute{}
	}
	if len(ids) == 0 || viewerID == nil {
		return orders, nil
	}
	rows, err := db.Query(ctx, `
		SELECT `+disputeColumns+`
		FROM disputes d
		JOIN users u ON u.id = d.opened_by
		WHERE d.order_id = ANY($1) AND d.opened_by = $2
		ORDER BY d.created_at ASC, d.id ASC
	`, ids, *viewerID)
	if err != nil {
		return nil, fmt.Errorf("list disputes: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		dispute, err := scanDispute(rows)
		if err != nil {
			return nil, err
		}
		if slot, ok := index[dispute.OrderID]; ok {
			orders[slot].Disputes = append(orders[slot].Disputes, dispute)
		}
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list disputes: %w", err)
	}
	rows.Close()
	for i := range orders {
		if err := attachMessages(ctx, db, orders[i].Disputes); err != nil {
			return nil, err
		}
	}
	return orders, nil
}

func (s *Store) OpenDispute(ctx context.Context, orderID, userID uuid.UUID, input domain.NewDispute) (domain.Order, error) {
	var order domain.Order
	var denied error
	err := s.withOrderTx(ctx, func(tx pgx.Tx) ([]domain.Notice, error) {
		head, err := lockOrder(ctx, tx, orderID)
		if err != nil {
			return nil, err
		}
		collected, userIDs, err := participationSummary(ctx, tx, orderID)
		if err != nil {
			return nil, err
		}
		notices, err := settleHead(ctx, tx, &head, collected, userIDs, time.Now().UTC())
		if err != nil {
			return nil, err
		}
		var participationID uuid.UUID
		var deliveryStatus string
		err = tx.QueryRow(ctx, `
			SELECT id, delivery_status FROM order_participations
			WHERE order_id = $1 AND user_id = $2
			FOR UPDATE
		`, orderID, userID).Scan(&participationID, &deliveryStatus)
		if errors.Is(err, pgx.ErrNoRows) {
			denied = domain.ErrNotParticipant
			return notices, nil
		}
		if err != nil {
			return nil, fmt.Errorf("find participation: %w", err)
		}
		if !domain.DisputeAllowed(head.Status, deliveryStatus) {
			denied = domain.ErrDisputeNotAllowed
			return notices, nil
		}
		var open bool
		if err := tx.QueryRow(ctx, `
			SELECT EXISTS (SELECT 1 FROM disputes WHERE order_id = $1 AND opened_by = $2 AND status = 'open')
		`, orderID, userID).Scan(&open); err != nil {
			return nil, fmt.Errorf("check open dispute: %w", err)
		}
		if open {
			denied = domain.ErrDisputeOpen
			return notices, nil
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO disputes (order_id, participation_id, opened_by, category, reason, photos)
			VALUES ($1, $2, $3, $4, $5, $6)
		`, orderID, participationID, userID, input.Category, input.Reason, nonNilStrings(input.Photos)); err != nil {
			return nil, fmt.Errorf("insert dispute: %w", err)
		}
		recipients, err := supplierAndAdminIDs(ctx, tx, orderID)
		if err != nil {
			return nil, err
		}
		notices = append(notices, domain.Notice{Kind: domain.NoticeDisputeOpened, OrderID: orderID, UserIDs: recipients})
		order, err = loadOrderFor(ctx, tx, orderID, &userID)
		return notices, err
	})
	if err != nil {
		return domain.Order{}, err
	}
	if denied != nil {
		return domain.Order{}, denied
	}
	return order, nil
}

func (s *Store) WithdrawDispute(ctx context.Context, disputeID, userID uuid.UUID) (domain.Order, error) {
	var order domain.Order
	var denied error
	err := s.withOrderTx(ctx, func(tx pgx.Tx) ([]domain.Notice, error) {
		head, err := lockDispute(ctx, tx, disputeID)
		if err != nil {
			return nil, err
		}
		if head.OpenedBy != userID {
			denied = domain.ErrNotDisputeOwner
			return nil, nil
		}
		if head.Status != domain.DisputeOpen {
			denied = domain.ErrDisputeClosed
			return nil, nil
		}
		if _, err := tx.Exec(ctx, `
			UPDATE disputes SET status = $2, resolved_at = now() WHERE id = $1
		`, disputeID, domain.DisputeWithdrawn); err != nil {
			return nil, fmt.Errorf("withdraw dispute: %w", err)
		}
		if err := completeIfPaid(ctx, tx, head.OrderID); err != nil {
			return nil, err
		}
		recipients, err := supplierAndAdminIDs(ctx, tx, head.OrderID)
		if err != nil {
			return nil, err
		}
		order, err = loadOrderFor(ctx, tx, head.OrderID, &userID)
		return []domain.Notice{{Kind: domain.NoticeDisputeWithdrawn, OrderID: head.OrderID, UserIDs: recipients}}, err
	})
	if err != nil {
		return domain.Order{}, err
	}
	if denied != nil {
		return domain.Order{}, denied
	}
	return order, nil
}

func (s *Store) RespondToDispute(ctx context.Context, disputeID, supplierID uuid.UUID, input domain.DisputeResponse) (domain.DisputeDetail, error) {
	var detail domain.DisputeDetail
	var denied error
	err := s.withOrderTx(ctx, func(tx pgx.Tx) ([]domain.Notice, error) {
		head, err := lockDispute(ctx, tx, disputeID)
		if err != nil {
			return nil, err
		}
		if head.SupplierID != supplierID {
			return nil, domain.ErrNotFound
		}
		if head.Status != domain.DisputeOpen {
			denied = domain.ErrDisputeClosed
			return nil, nil
		}
		if head.Responded {
			denied = domain.ErrDisputeAnswered
			return nil, nil
		}
		if _, err := tx.Exec(ctx, `
			UPDATE disputes
			SET supplier_response = $2, supplier_photos = $3, supplier_responded_at = now()
			WHERE id = $1
		`, disputeID, input.Response, nonNilStrings(input.Photos)); err != nil {
			return nil, fmt.Errorf("respond to dispute: %w", err)
		}
		admins, err := adminIDs(ctx, tx)
		if err != nil {
			return nil, err
		}
		detail, err = loadDisputeDetail(ctx, tx, disputeID)
		return []domain.Notice{{
			Kind:    domain.NoticeDisputeResponded,
			OrderID: head.OrderID,
			UserIDs: append([]uuid.UUID{head.OpenedBy}, admins...),
		}}, err
	})
	if err != nil {
		return domain.DisputeDetail{}, err
	}
	if denied != nil {
		return domain.DisputeDetail{}, denied
	}
	return detail, nil
}

func (s *Store) ResolveDispute(ctx context.Context, disputeID uuid.UUID, resolution domain.DisputeResolution) (domain.DisputeDetail, error) {
	var detail domain.DisputeDetail
	var denied error
	err := s.withOrderTx(ctx, func(tx pgx.Tx) ([]domain.Notice, error) {
		head, err := lockDispute(ctx, tx, disputeID)
		if err != nil {
			return nil, err
		}
		if head.Status != domain.DisputeOpen {
			denied = domain.ErrDisputeClosed
			return nil, nil
		}
		if head.ParticipationID != nil {
			if _, err := tx.Exec(ctx, `SELECT 1 FROM order_participations WHERE id = $1 FOR UPDATE`, *head.ParticipationID); err != nil {
				return nil, fmt.Errorf("lock participation: %w", err)
			}
		}
		current, err := loadDisputeDetail(ctx, tx, disputeID)
		if err != nil {
			return nil, err
		}
		refund, err := domain.RefundFor(resolution, current.Refundable(), current.PaymentStatus == domain.PaymentPaid)
		if err != nil {
			denied = err
			return nil, nil
		}
		if _, err := tx.Exec(ctx, `
			UPDATE disputes
			SET status = $2, decision = $3, outcome = $4, refund_amount = $5, resolved_at = now()
			WHERE id = $1
		`, disputeID, domain.DisputeResolved, resolution.Decision, resolution.Outcome, refund); err != nil {
			return nil, fmt.Errorf("resolve dispute: %w", err)
		}
		if refund > 0 && head.ParticipationID != nil {
			if _, err := tx.Exec(ctx, `
				UPDATE order_participations
				SET refunded_amount = refunded_amount + $2, refunded_at = now()
				WHERE id = $1
			`, *head.ParticipationID, refund); err != nil {
				return nil, fmt.Errorf("record refund: %w", err)
			}
		}
		if err := completeIfPaid(ctx, tx, head.OrderID); err != nil {
			return nil, err
		}
		suppliers, err := supplierUserIDs(ctx, tx, head.OrderID)
		if err != nil {
			return nil, err
		}
		detail, err = loadDisputeDetail(ctx, tx, disputeID)
		return []domain.Notice{{
			Kind:    domain.NoticeDisputeResolved,
			OrderID: head.OrderID,
			UserIDs: append([]uuid.UUID{head.OpenedBy}, suppliers...),
		}}, err
	})
	if err != nil {
		return domain.DisputeDetail{}, err
	}
	if denied != nil {
		return domain.DisputeDetail{}, denied
	}
	return detail, nil
}

// ListDisputes lists every dispute for admins, or one supplier's disputes when
// the filter names a supplier.
func (s *Store) ListDisputes(ctx context.Context, filter domain.DisputeFilter) ([]domain.DisputeDetail, error) {
	where := "true"
	args := []any{}
	if filter.SupplierID != nil {
		where = "pr.supplier_id = $1"
		args = append(args, *filter.SupplierID)
	}
	return queryDisputeDetails(ctx, s.pool, fmt.Sprintf(disputeDetailSQL, where), args...)
}

// AutoConfirmReceipts confirms receipt for buyers who neither confirmed nor
// disputed within domain.AutoReceiptAfter of delivery. It returns how many
// participations it confirmed.
func (s *Store) AutoConfirmReceipts(ctx context.Context, now time.Time) (int, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT p.id, p.order_id, p.user_id
		FROM order_participations p
		JOIN orders o ON o.id = p.order_id
		WHERE p.payment_status = 'paid'
		  AND p.delivery_status = 'delivered'
		  AND p.receipt_status = 'pending'
		  AND p.delivered_at <= $1
		  AND o.status IN ('paid', 'completed')
		  AND NOT EXISTS (
		      SELECT 1 FROM disputes d
		      WHERE d.order_id = p.order_id AND d.opened_by = p.user_id AND d.status = 'open'
		  )
	`, now.Add(-domain.AutoReceiptAfter))
	if err != nil {
		return 0, fmt.Errorf("find overdue receipts: %w", err)
	}
	type due struct{ id, orderID, userID uuid.UUID }
	var items []due
	for rows.Next() {
		var item due
		if err := rows.Scan(&item.id, &item.orderID, &item.userID); err != nil {
			rows.Close()
			return 0, fmt.Errorf("scan overdue receipt: %w", err)
		}
		items = append(items, item)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return 0, fmt.Errorf("find overdue receipts: %w", err)
	}

	confirmed := 0
	for _, item := range items {
		noticeCtx := domain.WithNoticeLog(ctx)
		err := s.withOrderTx(noticeCtx, func(tx pgx.Tx) ([]domain.Notice, error) {
			if _, err := lockOrder(ctx, tx, item.orderID); err != nil {
				return nil, err
			}
			tag, err := tx.Exec(ctx, `
				UPDATE order_participations
				SET receipt_status = $2, received_at = $3, receipt_auto_confirmed = true
				WHERE id = $1 AND receipt_status = 'pending' AND delivery_status = 'delivered'
			`, item.id, domain.ReceiptReceived, now)
			if err != nil {
				return nil, fmt.Errorf("auto confirm receipt: %w", err)
			}
			if tag.RowsAffected() == 0 {
				return nil, nil
			}
			confirmed++
			if err := completeWhenBothSidesConfirm(ctx, tx, item.orderID); err != nil {
				return nil, err
			}
			return []domain.Notice{{Kind: domain.NoticeReceiptAutoConfirmed, OrderID: item.orderID, UserIDs: []uuid.UUID{item.userID}}}, nil
		})
		if err != nil {
			return confirmed, err
		}
		for _, notice := range domain.TakeNotices(noticeCtx) {
			if err := s.Notify(ctx, notice); err != nil {
				return confirmed, err
			}
		}
	}
	return confirmed, nil
}

type disputeHead struct {
	ID              uuid.UUID
	OrderID         uuid.UUID
	ParticipationID *uuid.UUID
	OpenedBy        uuid.UUID
	Status          string
	Responded       bool
	SupplierID      uuid.UUID
}

func lockDispute(ctx context.Context, db orderDB, id uuid.UUID) (disputeHead, error) {
	var head disputeHead
	err := db.QueryRow(ctx, `
		SELECT d.id, d.order_id, d.participation_id, d.opened_by, d.status,
		       d.supplier_responded_at IS NOT NULL, pr.supplier_id
		FROM disputes d
		JOIN orders o ON o.id = d.order_id
		JOIN products pr ON pr.id = o.product_id
		WHERE d.id = $1
		FOR UPDATE OF d
	`, id).Scan(&head.ID, &head.OrderID, &head.ParticipationID, &head.OpenedBy, &head.Status, &head.Responded, &head.SupplierID)
	if errors.Is(err, pgx.ErrNoRows) {
		return disputeHead{}, domain.ErrNotFound
	}
	if err != nil {
		return disputeHead{}, fmt.Errorf("lock dispute: %w", err)
	}
	return head, nil
}

func loadDisputeDetail(ctx context.Context, db orderDB, id uuid.UUID) (domain.DisputeDetail, error) {
	items, err := queryDisputeDetails(ctx, db, fmt.Sprintf(disputeDetailSQL, "d.id = $1"), id)
	if err != nil {
		return domain.DisputeDetail{}, err
	}
	if len(items) == 0 {
		return domain.DisputeDetail{}, domain.ErrNotFound
	}
	return items[0], nil
}

func queryDisputeDetails(ctx context.Context, db orderDB, sql string, args ...any) ([]domain.DisputeDetail, error) {
	rows, err := db.Query(ctx, sql, args...)
	if err != nil {
		return nil, fmt.Errorf("list disputes: %w", err)
	}
	type pending struct {
		detail     domain.DisputeDetail
		productID  uuid.UUID
		collected  int
		amountPaid *float64
	}
	var found []pending
	for rows.Next() {
		var item pending
		d := &item.detail
		err := rows.Scan(
			&d.ID, &d.OrderID, &d.ParticipationID, &d.OpenedBy, &d.BusinessName, &d.Category, &d.Reason, &d.Photos,
			&d.Status, &d.SupplierResponse, &d.SupplierPhotos, &d.SupplierRespondedAt,
			&d.Decision, &d.RefundAmount, &d.Outcome, &d.CreatedAt, &d.ResolvedAt,
			&item.productID, &d.ProductName, &d.ProductUnit, &d.OrderStatus, &d.SupplierID, &d.SupplierName,
			&d.Quantity, &d.PaymentStatus, &d.DeliveryStatus, &d.ReceiptStatus, &d.DeliveryMethod,
			&d.ShippingFee, &d.RefundedAmount, &item.amountPaid, &item.collected,
		)
		if err != nil {
			rows.Close()
			return nil, fmt.Errorf("scan dispute: %w", err)
		}
		found = append(found, item)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list disputes: %w", err)
	}
	productIDs := make([]uuid.UUID, 0, len(found))
	for _, item := range found {
		productIDs = append(productIDs, item.productID)
	}
	tiers, err := loadPriceTiers(ctx, db, productIDs)
	if err != nil {
		return nil, err
	}
	items := make([]domain.DisputeDetail, 0, len(found))
	for _, item := range found {
		d := item.detail
		if item.amountPaid != nil && d.PaymentStatus == domain.PaymentPaid {
			d.PaidAmount = *item.amountPaid
		} else {
			d.PaidAmount = domain.PaidAmount(d.PaymentStatus, d.Quantity, item.collected, tiers[item.productID], d.ShippingFee)
		}
		items = append(items, d)
	}
	disputes := make([]domain.Dispute, len(items))
	for i := range items {
		disputes[i] = items[i].Dispute
	}
	if err := attachMessages(ctx, db, disputes); err != nil {
		return nil, err
	}
	for i := range items {
		items[i].Messages = disputes[i].Messages
	}
	return items, nil
}

// PostDisputeMessage adds a reply to an open dispute. The buyer who opened
// it, the supplier's logins and admins can post; everyone else gets
// ErrNotFound. The other sides are notified.
func (s *Store) PostDisputeMessage(ctx context.Context, disputeID uuid.UUID, author domain.User, input domain.DisputeResponse) (domain.DisputeDetail, error) {
	var detail domain.DisputeDetail
	var denied error
	err := s.withOrderTx(ctx, func(tx pgx.Tx) ([]domain.Notice, error) {
		head, err := lockDispute(ctx, tx, disputeID)
		if err != nil {
			return nil, err
		}
		role := ""
		switch {
		case author.Role == domain.RoleAdmin:
			role = domain.RoleAdmin
		case author.Role == domain.RoleSupplier && author.SupplierID != nil && *author.SupplierID == head.SupplierID:
			role = domain.RoleSupplier
		case author.ID == head.OpenedBy:
			role = "buyer"
		default:
			return nil, domain.ErrNotFound
		}
		if head.Status != domain.DisputeOpen {
			denied = domain.ErrDisputeClosed
			return nil, nil
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO dispute_messages (dispute_id, author_id, author_role, body, photos)
			VALUES ($1, $2, $3, $4, $5)
		`, disputeID, author.ID, role, input.Response, nonNilStrings(input.Photos)); err != nil {
			return nil, fmt.Errorf("insert dispute message: %w", err)
		}
		suppliers, err := supplierUserIDs(ctx, tx, head.OrderID)
		if err != nil {
			return nil, err
		}
		admins, err := adminIDs(ctx, tx)
		if err != nil {
			return nil, err
		}
		var recipients []uuid.UUID
		switch role {
		case "buyer":
			recipients = append(suppliers, admins...)
		case domain.RoleSupplier:
			recipients = append([]uuid.UUID{head.OpenedBy}, admins...)
		default:
			recipients = append([]uuid.UUID{head.OpenedBy}, suppliers...)
		}
		detail, err = loadDisputeDetail(ctx, tx, disputeID)
		return []domain.Notice{{Kind: domain.NoticeDisputeMessage, OrderID: head.OrderID, UserIDs: withoutID(recipients, author.ID)}}, err
	})
	if err != nil {
		return domain.DisputeDetail{}, err
	}
	if denied != nil {
		return domain.DisputeDetail{}, denied
	}
	return detail, nil
}

func attachMessages(ctx context.Context, db orderDB, disputes []domain.Dispute) error {
	if len(disputes) == 0 {
		return nil
	}
	ids := make([]uuid.UUID, len(disputes))
	index := make(map[uuid.UUID]int, len(disputes))
	for i := range disputes {
		ids[i] = disputes[i].ID
		index[disputes[i].ID] = i
		disputes[i].Messages = []domain.DisputeMessage{}
	}
	rows, err := db.Query(ctx, `
		SELECT m.id, m.dispute_id, m.author_role,
		       CASE WHEN m.author_role = 'supplier' THEN COALESCE(s.name, u.business_name)
		            WHEN m.author_role = 'admin' THEN 'CargoPrener admin'
		            ELSE u.business_name END,
		       m.body, m.photos, m.created_at
		FROM dispute_messages m
		JOIN users u ON u.id = m.author_id
		LEFT JOIN suppliers s ON s.id = u.supplier_id
		WHERE m.dispute_id = ANY($1)
		ORDER BY m.created_at ASC, m.id ASC
	`, ids)
	if err != nil {
		return fmt.Errorf("list dispute messages: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var message domain.DisputeMessage
		var disputeID uuid.UUID
		if err := rows.Scan(&message.ID, &disputeID, &message.AuthorRole, &message.AuthorName, &message.Body, &message.Photos, &message.CreatedAt); err != nil {
			return fmt.Errorf("scan dispute message: %w", err)
		}
		if slot, ok := index[disputeID]; ok {
			disputes[slot].Messages = append(disputes[slot].Messages, message)
		}
	}
	return rows.Err()
}

func withoutID(ids []uuid.UUID, skip uuid.UUID) []uuid.UUID {
	kept := make([]uuid.UUID, 0, len(ids))
	for _, id := range ids {
		if id != skip {
			kept = append(kept, id)
		}
	}
	return kept
}

func scanDispute(row rowScanner) (domain.Dispute, error) {
	var d domain.Dispute
	err := row.Scan(
		&d.ID, &d.OrderID, &d.ParticipationID, &d.OpenedBy, &d.BusinessName, &d.Category, &d.Reason, &d.Photos,
		&d.Status, &d.SupplierResponse, &d.SupplierPhotos, &d.SupplierRespondedAt,
		&d.Decision, &d.RefundAmount, &d.Outcome, &d.CreatedAt, &d.ResolvedAt,
	)
	if err != nil {
		return domain.Dispute{}, fmt.Errorf("scan dispute: %w", err)
	}
	return d, nil
}

// completeIfPaid completes a paid order whose deliveries were all confirmed
// and that was only waiting for a dispute to close.
func completeIfPaid(ctx context.Context, db orderDB, orderID uuid.UUID) error {
	var status string
	if err := db.QueryRow(ctx, `SELECT status FROM orders WHERE id = $1`, orderID).Scan(&status); err != nil {
		return fmt.Errorf("read order status: %w", err)
	}
	if status != domain.OrderPaid {
		return nil
	}
	return completeWhenBothSidesConfirm(ctx, db, orderID)
}

func loadOrderFor(ctx context.Context, db orderDB, orderID uuid.UUID, viewerID *uuid.UUID) (domain.Order, error) {
	loaded, err := selectOrders(ctx, db, "", viewerID, &orderID, nil)
	if err != nil {
		return domain.Order{}, err
	}
	if len(loaded) == 0 {
		return domain.Order{}, domain.ErrNotFound
	}
	return loaded[0], nil
}

func supplierUserIDs(ctx context.Context, db orderDB, orderID uuid.UUID) ([]uuid.UUID, error) {
	return queryIDs(ctx, db, `
		SELECT u.id
		FROM orders o
		JOIN products pr ON pr.id = o.product_id
		JOIN users u ON u.supplier_id = pr.supplier_id AND u.role = 'supplier'
		WHERE o.id = $1
	`, orderID)
}

func adminIDs(ctx context.Context, db orderDB) ([]uuid.UUID, error) {
	return queryIDs(ctx, db, `SELECT id FROM users WHERE role = 'admin'`)
}

func supplierAndAdminIDs(ctx context.Context, db orderDB, orderID uuid.UUID) ([]uuid.UUID, error) {
	suppliers, err := supplierUserIDs(ctx, db, orderID)
	if err != nil {
		return nil, err
	}
	admins, err := adminIDs(ctx, db)
	if err != nil {
		return nil, err
	}
	return append(suppliers, admins...), nil
}

func queryIDs(ctx context.Context, db orderDB, sql string, args ...any) ([]uuid.UUID, error) {
	rows, err := db.Query(ctx, sql, args...)
	if err != nil {
		return nil, fmt.Errorf("find recipients: %w", err)
	}
	defer rows.Close()
	ids := make([]uuid.UUID, 0)
	for rows.Next() {
		var id uuid.UUID
		if err := rows.Scan(&id); err != nil {
			return nil, fmt.Errorf("scan recipient: %w", err)
		}
		ids = append(ids, id)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("find recipients: %w", err)
	}
	return ids, nil
}

func nonNilStrings(items []string) []string {
	if items == nil {
		return []string{}
	}
	return items
}
