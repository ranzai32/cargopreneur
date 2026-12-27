package httpapi

import (
	"log/slog"
	"net/http"
	"time"

	"cargoprener/backend/internal/auth"
	"cargoprener/backend/internal/domain"
	"cargoprener/backend/internal/places"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
)

type RouterConfig struct {
	Users         UserStore
	Pinger        Pinger
	Passwords     *auth.Hasher
	Tokens        *auth.Tokens
	CookieSecure  bool
	CORSOrigin    string
	Limiter       *RateLimiter
	Catalog       CatalogStore
	Orders        OrderStore
	Notifier      domain.Notifier
	Notifications NotificationStore
	UploadDir     string
	Supplier      SupplierAPI
	Addresses     AddressBook
	Disputes      DisputeStore
	Logins        SupplierLogins
	Profiles      ShopProfileStore
}

func NewRouter(cfg RouterConfig) http.Handler {
	authHandler := AuthHandler{
		users:     cfg.Users,
		passwords: cfg.Passwords,
		tokens:    cfg.Tokens,
		secure:    cfg.CookieSecure,
	}

	router := chi.NewRouter()
	router.Use(middleware.RequestID)
	router.Use(middleware.RealIP)
	router.Use(middleware.Recoverer)
	router.Use(logRequests)
	router.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{cfg.CORSOrigin},
		AllowedMethods:   []string{http.MethodGet, http.MethodPost, http.MethodPut, http.MethodDelete, http.MethodOptions},
		AllowedHeaders:   []string{"Accept", "Content-Type"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	router.Get("/health", healthHandler(cfg.Pinger))
	router.Get("/uploads/{name}", func(w http.ResponseWriter, r *http.Request) {
		serveUpload(cfg.UploadDir, w, r)
	})
	router.With(requireAuth(cfg.Users, cfg.Tokens)).Get("/addresses", addressHandler(places.OSM{}))
	// Public because the sign-up form needs it. It has its own limit so that
	// typing a city does not use up the sign-up and log-in attempts.
	router.With(rateLimit(NewRateLimiter(60, time.Minute))).Get("/regions", addressHandler(&places.Regions{}))
	if cfg.Addresses != nil {
		book := AddressHandler{book: cfg.Addresses}
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Get("/me/addresses", book.List)
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Post("/me/addresses", book.Create)
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Post("/me/addresses/{id}", book.Update)
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Delete("/me/addresses/{id}", book.Delete)
	}
	router.Route("/auth", func(r chi.Router) {
		r.With(rateLimit(cfg.Limiter)).Post("/register", authHandler.Register)
		r.With(rateLimit(cfg.Limiter)).Post("/login", authHandler.Login)
		r.Post("/logout", authHandler.Logout)
		r.With(requireAuth(cfg.Users, cfg.Tokens)).Get("/me", authHandler.Me)
		r.With(requireAuth(cfg.Users, cfg.Tokens)).Post("/me", authHandler.UpdateMe)
		r.With(rateLimit(cfg.Limiter), requireAuth(cfg.Users, cfg.Tokens)).Post("/me/password", authHandler.ChangePassword)
	})

	if cfg.Catalog != nil {
		catalog := CatalogHandler{catalog: cfg.Catalog, users: cfg.Users, tokens: cfg.Tokens}
		router.Get("/products", catalog.ListProducts)
		router.Get("/products/{id}", catalog.GetProduct)
		router.Get("/suppliers", catalog.ListSuppliers)
		router.Get("/suppliers/{id}", catalog.GetSupplier)
		router.Get("/categories", catalog.ListCategories)
	}

	notifier := cfg.Notifier
	if notifier == nil {
		notifier = domain.NopNotifier{}
	}

	if cfg.Notifications != nil {
		notifications := NotificationHandler{store: cfg.Notifications}
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Get("/notifications", notifications.List)
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Post("/notifications/read", notifications.MarkRead)
	}

	disputes := DisputeHandler{store: cfg.Disputes, notifier: notifier}

	if cfg.Supplier != nil {
		supplier := SupplierHandler{api: cfg.Supplier, notifier: notifier, uploadDir: cfg.UploadDir}
		router.Get("/products/{id}/reviews", supplier.ProductReviews)
		router.Get("/suppliers/{id}/reviews", supplier.SupplierReviews)
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Post("/products/{id}/reviews", supplier.WriteProductReview)
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Post("/suppliers/{id}/reviews", supplier.WriteSupplierReview)
	}
	if cfg.Supplier != nil || cfg.Disputes != nil || cfg.Profiles != nil {
		supplier := SupplierHandler{api: cfg.Supplier, notifier: notifier, uploadDir: cfg.UploadDir}
		router.Route("/supplier", func(r chi.Router) {
			r.Use(requireAuth(cfg.Users, cfg.Tokens))
			r.Use(RequireRole(domain.RoleSupplier))
			if cfg.Supplier != nil {
				r.Get("/products", supplier.ListProducts)
				r.Post("/products", supplier.CreateProduct)
				r.Put("/products/{id}", supplier.UpdateProduct)
				r.Delete("/products/{id}", supplier.DeleteProduct)
				r.Post("/uploads", supplier.Upload)
				r.Get("/orders", supplier.ListOrders)
				r.Post("/participations/{id}/ship", supplier.Ship)
				r.Post("/participations/{id}/deliver", supplier.Deliver)
			}
			if cfg.Profiles != nil {
				profiles := ShopProfileHandler{store: cfg.Profiles}
				r.Get("/profile", profiles.Get)
				r.Put("/profile", profiles.Update)
			}
			if cfg.Disputes != nil {
				r.Get("/disputes", disputes.SupplierList)
				r.Post("/disputes/{id}/respond", disputes.Respond)
			}
		})
	}

	if cfg.Orders != nil {
		orders := OrderHandler{orders: cfg.Orders, users: cfg.Users, tokens: cfg.Tokens, notifier: notifier}
		router.Get("/orders", orders.List)
		router.Get("/orders/{id}", orders.Get)
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Post("/orders", orders.Create)
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Post("/orders/{id}/join", orders.Join)
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Put("/orders/{id}/participation", orders.ChangeQuantity)
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Post("/orders/{id}/pay", orders.Pay)
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Post("/orders/{id}/receive", orders.Receive)
	}
	if cfg.Catalog != nil || cfg.Orders != nil || cfg.Disputes != nil || cfg.Logins != nil {
		admin := AdminHandler{catalog: cfg.Catalog, orders: cfg.Orders, notifier: notifier}
		router.Route("/admin", func(r chi.Router) {
			r.Use(requireAuth(cfg.Users, cfg.Tokens))
			r.Use(RequireRole(domain.RoleAdmin))
			if cfg.Catalog != nil {
				r.Get("/suppliers", admin.ListSuppliers)
				r.Post("/suppliers", admin.CreateSupplier)
				r.Post("/suppliers/{id}/verify", admin.VerifySupplier)
				r.Post("/products", admin.CreateProduct)
				r.Post("/uploads", func(w http.ResponseWriter, r *http.Request) {
					url, status, message := saveUpload(cfg.UploadDir, w, r)
					if message != "" {
						writeError(w, status, message, nil)
						return
					}
					writeJSON(w, status, map[string]string{"url": url})
				})
			}
			if cfg.Logins != nil {
				logins := SupplierLoginHandler{store: cfg.Logins}
				r.Get("/supplier-logins", logins.List)
				r.Post("/suppliers/{id}/logins", logins.Assign)
				r.Delete("/suppliers/{id}/logins/{userId}", logins.Remove)
			}
			if cfg.Disputes != nil {
				r.Get("/disputes", disputes.AdminList)
				r.Post("/disputes/{id}/resolve", disputes.Resolve)
			}
			if cfg.Orders != nil {
				r.Get("/orders", admin.ListOrders)
				r.Post("/orders/{id}/cancel", admin.CancelOrder)
				r.Post("/participations/{id}/ship", admin.ShipParticipation)
				r.Post("/participations/{id}/deliver", admin.DeliverParticipation)
			}
		})
	}

	if cfg.Disputes != nil {
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Post("/orders/{id}/disputes", disputes.Open)
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Post("/disputes/{id}/withdraw", disputes.Withdraw)
		router.With(requireAuth(cfg.Users, cfg.Tokens)).Post("/disputes/{id}/messages", disputes.Message)
	}
	// Any signed-in user can upload a photo, e.g. evidence for a dispute.
	router.With(requireAuth(cfg.Users, cfg.Tokens)).Post("/me/uploads", func(w http.ResponseWriter, r *http.Request) {
		url, status, message := saveUpload(cfg.UploadDir, w, r)
		if message != "" {
			writeError(w, status, message, nil)
			return
		}
		writeJSON(w, status, map[string]string{"url": url})
	})

	return router
}

func healthHandler(pinger Pinger) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if err := pinger.Ping(r.Context()); err != nil {
			slog.Error("database ping", "error", err)
			writeError(w, http.StatusServiceUnavailable, "Database unavailable", nil)
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	}
}
