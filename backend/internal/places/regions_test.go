package places

import (
	"net/http"
	"net/http/httptest"
	"slices"
	"testing"
)

func TestRegionsSuggest(t *testing.T) {
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if r.URL.Query().Get("featureType") != "settlement" || r.URL.Query().Get("q") != "grand rapids" {
			t.Errorf("query = %s", r.URL.RawQuery)
		}
		_, _ = w.Write([]byte(`[
			{"addresstype":"city","name":"Grand Rapids","address":{"state":"Michigan","country":"United States"}},
			{"addresstype":"town","name":"Grand Rapids","address":{"state":"Michigan","country":"United States"}},
			{"addresstype":"city","name":"Almaty","address":{"country":"Kazakhstan"}},
			{"addresstype":"state","name":"Almaty Region","address":{"state":"Almaty Region","country":"Kazakhstan"}},
			{"addresstype":"suburb","name":"Newark","address":{"state":"England","country":"United Kingdom"}},
			{"addresstype":"city","name":" ","address":{"country":"Nowhere"}}
		]`))
	}))
	defer server.Close()

	regions := &Regions{OSM: OSM{Endpoint: server.URL}}
	want := []string{"Grand Rapids, Michigan, United States", "Almaty, Kazakhstan"}
	for _, query := range []string{"Grand Rapids", "  grand   RAPIDS "} {
		items, err := regions.Suggest(t.Context(), query)
		if err != nil || !slices.Equal(items, want) {
			t.Fatalf("items=%#v err=%v", items, err)
		}
	}
	if calls != 1 {
		t.Fatalf("calls = %d, want the second answer from the cache", calls)
	}
}

func TestRegionsShortQuerySkipsOSM(t *testing.T) {
	items, err := (&Regions{}).Suggest(t.Context(), " ab ")
	if err != nil || len(items) != 0 {
		t.Fatalf("items=%#v err=%v", items, err)
	}
}
