// Package demo carries the photos of the seeded catalog, so the pictures work
// on a fresh database without anyone uploading them.
package demo

import (
	"crypto/md5"
	"embed"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

//go:embed photos/*.jpg
var photos embed.FS

// UploadName is the name a photo gets in the upload folder. It has the same
// shape as an uploaded photo, so suppliers can edit seeded products as usual.
// Migration 0017 refers to these names.
func UploadName(photo string) string {
	sum := md5.Sum([]byte("cargoprener-demo/" + strings.TrimSuffix(photo, ".jpg")))
	return hex.EncodeToString(sum[:]) + ".jpg"
}

// CopyPhotos puts the seeded photos into the upload folder. Photos that are
// already there are left alone.
func CopyPhotos(dir string) error {
	entries, err := photos.ReadDir("photos")
	if err != nil {
		return err
	}
	for _, entry := range entries {
		data, err := photos.ReadFile("photos/" + entry.Name())
		if err != nil {
			return err
		}
		if err := writeNew(dir, UploadName(entry.Name()), data); err != nil {
			return fmt.Errorf("copy %s: %w", entry.Name(), err)
		}
	}
	return nil
}

// writeNew writes to a temporary file first, so a crash cannot leave half a
// photo that later starts would skip.
func writeNew(dir, name string, data []byte) error {
	target := filepath.Join(dir, name)
	if _, err := os.Stat(target); err == nil {
		return nil
	} else if !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	temp := target + ".tmp"
	if err := os.WriteFile(temp, data, 0o644); err != nil {
		return err
	}
	return os.Rename(temp, target)
}
