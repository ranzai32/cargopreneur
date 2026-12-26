package places

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

type Suggester interface {
	Suggest(ctx context.Context, query string) ([]string, error)
}

// OSM suggests full addresses.
type OSM struct {
	Client   *http.Client
	Endpoint string
}

type osmPlace struct {
	DisplayName string `json:"display_name"`
	Name        string `json:"name"`
	AddressType string `json:"addresstype"`
	Address     struct {
		State   string `json:"state"`
		Country string `json:"country"`
	} `json:"address"`
}

const osmMaxWait = 5 * time.Second

var errOSMBusy = errors.New("openstreetmap queue is full")

var (
	osmMu   sync.Mutex
	osmNext time.Time
)

func (o OSM) Suggest(ctx context.Context, query string) ([]string, error) {
	query = strings.TrimSpace(query)
	if len([]rune(query)) < 3 {
		return []string{}, nil
	}
	payload, err := o.search(ctx, url.Values{"q": {query}, "limit": {"6"}})
	if err != nil {
		return nil, err
	}
	return osmLabels(payload), nil
}

func (o OSM) search(ctx context.Context, params url.Values) ([]osmPlace, error) {
	if err := waitOSM(ctx); err != nil {
		return nil, err
	}
	client := o.Client
	if client == nil {
		client = &http.Client{Timeout: 4 * time.Second}
	}
	endpoint := o.Endpoint
	if endpoint == "" {
		endpoint = "https://nominatim.openstreetmap.org/search"
	}
	parsed, err := url.Parse(endpoint)
	if err != nil {
		return nil, err
	}
	params.Set("format", "jsonv2")
	parsed.RawQuery = params.Encode()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, parsed.String(), nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "CargoPrener/1.0 (educational group-buy demo)")
	req.Header.Set("Accept", "application/json")
	res, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("openstreetmap status %d", res.StatusCode)
	}
	var payload []osmPlace
	if err := json.NewDecoder(res.Body).Decode(&payload); err != nil {
		return nil, err
	}
	return payload, nil
}

func osmLabels(payload []osmPlace) []string {
	seen := map[string]struct{}{}
	items := make([]string, 0, len(payload))
	for _, item := range payload {
		label := strings.TrimSpace(item.DisplayName)
		if label == "" {
			continue
		}
		if _, ok := seen[label]; ok {
			continue
		}
		seen[label] = struct{}{}
		items = append(items, label)
	}
	return items
}

// waitOSM spaces requests a second apart, as the Nominatim usage policy asks.
// Each caller reserves its own slot; when the queue is too long it gives up.
func waitOSM(ctx context.Context) error {
	osmMu.Lock()
	now := time.Now()
	slot := osmNext
	if slot.Before(now) {
		slot = now
	}
	wait := slot.Sub(now)
	if wait > osmMaxWait {
		osmMu.Unlock()
		return errOSMBusy
	}
	osmNext = slot.Add(time.Second)
	osmMu.Unlock()
	if wait == 0 {
		return nil
	}
	timer := time.NewTimer(wait)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-timer.C:
		return nil
	}
}
