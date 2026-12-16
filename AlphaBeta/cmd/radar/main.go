package main

import (
	"flag"
	"log"

	"alphabeta.xyz/foundation/platform"
)

func main() {
	dir := flag.String("state", ".local/radar", "private Radar state directory")
	listen := flag.String("listen", "127.0.0.1:8098", "listen address")
	initialize := flag.Bool("init", false, "initialize local pilot accounts and exit")
	flag.Parse()
	if *initialize {
		if err := platform.InitRadar(*dir); err != nil {
			log.Fatal(err)
		}
		log.Printf("Pilot accounts created in %s/accounts.txt", *dir)
		return
	}
	if err := platform.ServeRadar(*dir, *listen); err != nil {
		log.Fatal(err)
	}
}
