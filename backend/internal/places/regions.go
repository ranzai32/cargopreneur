package places

import (
	"context"
	"net/url"
	"strings"
	"sync"
)

const regionCacheSize = 1000

// Regions suggests cities, towns and villages as "City, State, Country".
// Answers are cached because the same few cities are searched repeatedly.
type Regions struct {
	OSM OSM

	mu    sync.Mutex
	cache map[string][]string
}

func (r *Regions) Suggest(ctx context.Context, query string) ([]string, error) {
	query = strings.ToLower(strings.Join(strings.Fields(query), " "))
	if length := len([]rune(query)); length < 3 || length > 200 {
		return []string{}, nil
	}
	r.mu.Lock()
	items, ok := r.cache[query]
	r.mu.Unlock()
	if ok {
		return items, nil
	}
	payload, err := r.OSM.search(ctx, url.Values{
		"q":               {query},
		"limit":           {"10"},
		"addressdetails":  {"1"},
		"featureType":     {"settlement"},
		"accept-language": {"en"},
	})
	if err != nil {
		return nil, err
	}
	items = regionLabels(payload)
	r.mu.Lock()
	if r.cache == nil || len(r.cache) >= regionCacheSize {
		r.cache = map[string][]string{}
	}
	r.cache[query] = items
	r.mu.Unlock()
	return items, nil
}

func regionLabels(payload []osmPlace) []string {
	seen := map[string]struct{}{}
	items := make([]string, 0, len(payload))
	for _, place := range payload {
		switch place.AddressType {
		// Some large cities, such as Tokyo, are mapped as a province.
		case "city", "town", "village", "hamlet", "municipality", "province":
		default:
			continue
		}
		name := strings.TrimSpace(place.Name)
		if name == "" {
			continue
		}
		parts := []string{name}
		if state := strings.TrimSpace(place.Address.State); state != "" && state != name {
			parts = append(parts, state)
		}
		if country := strings.TrimSpace(place.Address.Country); country != "" && country != name {
			parts = append(parts, country)
		}
		label := strings.Join(parts, ", ")
		if _, ok := seen[label]; ok {
			continue
		}
		seen[label] = struct{}{}
		items = append(items, label)
	}
	return items
}
