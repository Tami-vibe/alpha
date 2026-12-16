package recipes

import "embed"

//go:embed automotive.json
var files embed.FS

//go:embed automotive-layout.css
var AutomotiveLayout string

//go:embed automotive-controls.js
var AutomotiveControls string

//go:embed legacy-controls.js
var LegacyControls string

//go:embed inventory-photos.txt
var InventoryCredits string

//go:embed request-form.js
var RequestForm string

const ChiavariTemplate = "auto/repair/chiavari-builder@1"

var registry = map[string]string{"auto/repair/alpha@1": "automotive.json", ChiavariTemplate: "automotive.json"}

// Resolve chooses the only registered recipe for a prompt without an explicit
// recipe. The generator checks business eligibility before a project is written.
func Resolve(key, prompt string) (string, bool) {
	if key == "" && prompt != "" {
		key = "auto/repair/alpha@1"
	}
	_, ok := registry[key]
	return key, ok
}

func Load(key string) ([]byte, bool) {
	name, ok := registry[key]
	if !ok {
		return nil, false
	}
	data, err := files.ReadFile(name)
	return data, err == nil
}
