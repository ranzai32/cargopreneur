package demo

import (
	"os"
	"path/filepath"
	"regexp"
	"testing"

	"cargoprener/backend/migrations"
)

func TestEveryCatalogPhotoExists(t *testing.T) {
	sql, err := migrations.Files.ReadFile("0017_demo_catalog.up.sql")
	if err != nil {
		t.Fatal(err)
	}
	used := map[string]bool{}
	for _, match := range regexp.MustCompile(`/uploads/([0-9a-f]{32}\.jpg)`).FindAllStringSubmatch(string(sql), -1) {
		used[match[1]] = true
	}
	dir := t.TempDir()
	if err := CopyPhotos(dir); err != nil {
		t.Fatal(err)
	}
	copied, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	if len(copied) != len(used) {
		t.Fatalf("%d photos copied, %d used by the catalog", len(copied), len(used))
	}
	for _, entry := range copied {
		if !used[entry.Name()] {
			t.Fatalf("%s is not used by the catalog", entry.Name())
		}
	}
}

func TestCopyPhotosKeepsExistingFiles(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, UploadName("pens.jpg"))
	if err := os.WriteFile(path, []byte("mine"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := CopyPhotos(dir); err != nil {
		t.Fatal(err)
	}
	if got, _ := os.ReadFile(path); string(got) != "mine" {
		t.Fatal("an existing photo was overwritten")
	}
}
