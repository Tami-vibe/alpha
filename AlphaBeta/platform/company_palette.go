package platform

import (
	"fmt"
	"maps"
	"math"
	"strconv"
)

// Adapted from XX/internal/engine/palette.go. AlphaBeta stores the original
// sRGB hex color and also exposes a near-white 0 swatch before XX's 100–900.
type brandRGB [3]float64

func linear(v float64) float64 {
	if v <= .04045 {
		return v / 12.92
	}
	return math.Pow((v+.055)/1.055, 2.4)
}
func (rgb brandRGB) luminance() float64 {
	return .2126*linear(rgb[0]) + .7152*linear(rgb[1]) + .0722*linear(rgb[2])
}
func (rgb brandRGB) lab() [3]float64 {
	r, g, b := linear(rgb[0]), linear(rgb[1]), linear(rgb[2])
	x := math.Cbrt(.4122214708*r + .5363325363*g + .0514459929*b)
	y := math.Cbrt(.2119034982*r + .6806995451*g + .1073969566*b)
	z := math.Cbrt(.0883024619*r + .2817188376*g + .6299787005*b)
	return [3]float64{.2104542553*x + .793617785*y - .0040720468*z, 1.9779984951*x - 2.428592205*y + .4505937099*z, .0259040371*x + .7827717662*y - .808675766*z}
}
func labRGB(l, a, b float64) brandRGB {
	x, y, z := l+.3963377774*a+.2158037573*b, l-.1055613458*a-.0638541728*b, l-.0894841775*a-1.291485548*b
	x, y, z = x*x*x, y*y*y, z*z*z
	rgb := brandRGB{4.0767416621*x - 3.3077115913*y + .2309699292*z, -1.2684380046*x + 2.6097574011*y - .3413193965*z, -.0041960863*x - .7034186147*y + 1.707614701*z}
	for i, v := range rgb {
		if v <= .0031308 {
			rgb[i] = 12.92 * v
		} else {
			rgb[i] = 1.055*math.Pow(v, 1/2.4) - .055
		}
	}
	return rgb
}

func hexRGB(value string) brandRGB {
	n, _ := strconv.ParseUint(value[1:], 16, 24)
	return brandRGB{float64(n>>16) / 255, float64(n>>8&255) / 255, float64(n&255) / 255}
}

func (rgb brandRGB) hex() string {
	return fmt.Sprintf("#%02x%02x%02x", int(math.Round(255*rgb[0])), int(math.Round(255*rgb[1])), int(math.Round(255*rgb[2])))
}

func brandShades(accent brandRGB) [10]brandRGB {
	base := accent.lab()
	var palette [10]brandRGB
	for i, mix := range [...]float64{.97, .92, .75, .5, .25, 0, .16, .32, .55, .8} {
		if i == 5 {
			palette[i] = accent
			continue
		}
		// Near-white and near-black accents use the full remaining lightness range,
		// so their outer shades stay distinct instead of repeating the accent.
		target, factor := math.Max(.985, base[0]), 1-mix
		if target-base[0] < .03 {
			target = 1
		}
		if i > 5 {
			target, factor = math.Min(.12, base[0]), 1-.7*mix
			if base[0]-target < .03 {
				target = 0
			}
		}
		light := base[0] + (target-base[0])*mix
		low, high := 0.0, factor
		for n := 0; n < 24; n++ {
			chroma := (low + high) / 2
			rgb := labRGB(light, base[1]*chroma, base[2]*chroma)
			if min(rgb[0], rgb[1], rgb[2]) >= 0 && max(rgb[0], rgb[1], rgb[2]) <= 1 {
				low = chroma
			} else {
				high = chroma
			}
		}
		rgb := labRGB(light, base[1]*low, base[2]*low)
		for k, v := range rgb {
			rgb[k] = math.Round(255*min(1, max(0, v))) / 255
		}
		palette[i] = rgb
	}
	return palette
}

func contrastRatio(a, b float64) float64 { return (max(a, b) + .05) / (min(a, b) + .05) }

// Start one shade darker on light surfaces. Keep looking if the measured
// color fails XX's light-ink floor or the contrast of this particular surface.
func companyIconInk(p [10]brandRGB, selected int, surface brandRGB) string {
	y := surface.luminance()
	if contrastRatio(0, y) >= contrastRatio(1, y) {
		for i := min(9, selected+1); i <= 9; i++ {
			ink := p[i].luminance()
			if ink <= .14 && contrastRatio(ink, y) >= 4.5 {
				return p[i].hex()
			}
		}
		return "#000000"
	}
	// These are XX's .301 night luminance floor, rounded to sRGB bytes.
	var vivid string
	switch p[5].hex() {
	case "#ff0000":
		vivid = "#ff5e5e"
	case "#2463eb":
		vivid = "#5f92ff"
	}
	if vivid != "" && contrastRatio(hexRGB(vivid).luminance(), y) >= 4.5 {
		return vivid
	}
	for i := min(5, selected); i >= 0; i-- {
		ink := p[i].luminance()
		if ink >= .30 && contrastRatio(ink, y) >= 4.5 {
			return p[i].hex()
		}
	}
	return "#ffffff"
}

// The shade nearest to start that reaches ratio on every surface, stepping
// away from the first surface's lightness, then black or white.
func accentInk(p [10]brandRGB, start int, ratio float64, surfaces ...brandRGB) string {
	y := surfaces[0].luminance()
	step, last := 1, "#000000"
	if contrastRatio(0, y) < contrastRatio(1, y) {
		step, last = -1, "#ffffff"
	}
next:
	for i := start; i >= 0 && i <= 9; i += step {
		for _, surface := range surfaces {
			if contrastRatio(p[i].luminance(), surface.luminance()) < ratio {
				continue next
			}
		}
		return p[i].hex()
	}
	return last
}

func (s *Website) deriveCompanyPalette() {
	if !color.MatchString(s.Theme["color-accent"]) {
		return
	}
	s.Theme = maps.Clone(s.Theme)
	p := brandShades(hexRGB(s.Theme["color-accent"]))
	themeColor := func(key, fallback string) brandRGB {
		if color.MatchString(s.Theme[key]) {
			return hexRGB(s.Theme[key])
		}
		return hexRGB(fallback)
	}
	surface := themeColor("color-surface", "#ffffff")
	for key, fill := range map[string]brandRGB{"ab-on-accent": p[5], "ab-on-accent-hover": p[6]} {
		s.Theme[key] = "#000000"
		if y := fill.luminance(); contrastRatio(1, y) > contrastRatio(0, y) {
			s.Theme[key] = "#ffffff"
		}
	}
	// Accent washes (kit and editorial tints) mix up to 10% accent into the surface.
	wash := surface
	for i := range wash {
		wash[i] += .1 * (p[5][i] - surface[i])
	}
	s.Theme["ab-accent-ink"] = accentInk(p, 5, 4.5, surface, themeColor("color-bg", "#ffffff"), hexRGB(wash.hex()))
	// Dark bands: ink-coloured sections in light themes and fixed night surfaces.
	bands := []brandRGB{hexRGB("#19212c"), hexRGB("#11282b")}
	if ink := themeColor("color-ink", "#2e343f"); ink.luminance() < .18 {
		bands = append(bands, ink)
	}
	s.Theme["ab-accent-ink-inverse"] = accentInk(p, 5, 4.5, bands...)
	for i := range p {
		s.Theme[fmt.Sprintf("ab-icon-%d", i*100)] = accentInk(p, i, 3, surface)
	}
	if !s.globalDesign() {
		return
	}
	for i, shade := range p {
		s.Theme[fmt.Sprintf("ab-palette-%d", i*100)] = shade.hex()
	}
	selected := 5
	if n, err := strconv.Atoi(s.Theme["companyShade"]); err == nil && n >= 0 && n <= 900 {
		selected = n / 100
	}
	s.Theme["ab-fact-light-ink"] = companyIconInk(p, selected, surface)
	s.Theme["ab-fact-dark-ink"] = companyIconInk(p, selected, hexRGB("#19212c"))
	// Conservative backing for a white overlay over black photography.
	alpha := .73
	switch s.Theme["companyOpacity"] {
	case "soft":
		alpha = .65
	case "strong":
		alpha = .9
	}
	s.Theme["ab-fact-overlay-ink"] = companyIconInk(p, selected, brandRGB{alpha, alpha, alpha})
}
