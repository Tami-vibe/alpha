package platform

import (
	"bytes"
	"context"
	"image"
	"image/jpeg"
	"image/png"
	"net/url"
	"slices"
	"sync"

	"golang.org/x/image/draw"
	_ "golang.org/x/image/webp"
)

func scanMedia(ctx context.Context, d *radarDraft) error {
	s := d.Scan
	var choices []photoSource
	add := func(p photoSource) {
		if p.URL != "" && len(choices) < 32 && !slices.ContainsFunc(choices, func(x photoSource) bool { return x.URL == p.URL }) {
			choices = append(choices, p)
		}
	}
	add(s.Logo)
	for _, im := range s.AgreementPhotos {
		add(im)
	}
	for _, p := range s.Pages {
		if p.Kind == "home" {
			for _, img := range p.Images[:min(6, len(p.Images))] {
				add(img)
			}
		}
	}
	for _, p := range s.Pages {
		if p.Kind == "partners" || p.Kind == "about" {
			for _, img := range p.Images[:min(6, len(p.Images))] {
				add(img)
			}
		}
	}
	for _, p := range s.Pages {
		if p.Kind == "service" && len(p.Images) > 0 {
			add(p.Images[0])
		}
	}
	for _, p := range s.Pages {
		if p.Kind == "home" {
			for _, img := range p.Images {
				add(img)
			}
		}
	}
	var used int
	for i := 0; i < len(choices); i += 3 {
		batch := choices[i:min(i+3, len(choices))]
		out := make([]radarPhoto, len(batch))
		var wg sync.WaitGroup
		for j, p := range batch {
			wg.Go(func() {
				u, _ := url.Parse(p.URL)
				data, _, err := fetchSource(ctx, u, 5<<20)
				if err != nil && ctx.Err() == nil {
					data, _, err = fetchSource(ctx, u, 5<<20)
				}
				if err == nil {
					out[j] = scaledScanPhoto(data, p.Alt, p.URL == s.Logo.URL)
				}
			})
		}
		wg.Wait()
		for j, p := range out {
			if len(p.Data) == 0 || used+len(p.Data) > 4<<20 {
				s.Skipped = append(s.Skipped, batch[j].URL)
				continue
			}
			used += len(p.Data)
			s.PhotoURLs = append(s.PhotoURLs, batch[j].URL)
			d.Photos = append(d.Photos, p)
		}
	}
	if len(choices) > 0 && len(d.Photos) == 0 {
		return problem(422, "Could not import the source images. Please retry.")
	}
	return nil
}
func scaledScanPhoto(data []byte, alt string, logo bool) radarPhoto {
	cfg, _, e := image.DecodeConfig(bytes.NewReader(data))
	if e != nil || cfg.Width <= 0 || cfg.Height <= 0 || int64(cfg.Width)*int64(cfg.Height) > 24000000 {
		return radarPhoto{}
	}
	src, _, e := image.Decode(bytes.NewReader(data))
	if e != nil {
		return radarPhoto{}
	}
	maxSide := 1100
	if logo {
		maxSide = 460
	}
	side := max(cfg.Width, cfg.Height)
	width, height := cfg.Width, cfg.Height
	if side > maxSide {
		width = max(1, cfg.Width*maxSide/side)
		height = max(1, cfg.Height*maxSide/side)
	}
	dst := image.NewRGBA(image.Rect(0, 0, width, height))
	draw.ApproxBiLinear.Scale(dst, dst.Bounds(), src, src.Bounds(), draw.Src, nil)
	var buf bytes.Buffer
	mime := "image/jpeg"
	if logo {
		mime = "image/png"
		e = png.Encode(&buf, dst)
	} else {
		e = jpeg.Encode(&buf, dst, &jpeg.Options{Quality: 78})
	}
	if e != nil {
		return radarPhoto{}
	}
	return radarPhoto{alt, mime, buf.Bytes()}
}
