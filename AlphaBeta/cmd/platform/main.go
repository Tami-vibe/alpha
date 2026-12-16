package main

import (
	"alphabeta.xyz/foundation/platform"
	"bufio"
	"fmt"
	"log"
	"os"
	"strings"
)

func main() {
	if len(os.Args) == 2 && os.Args[1] == "hash-password" {
		line, err := bufio.NewReader(os.Stdin).ReadString('\n')
		if err != nil && len(line) == 0 {
			log.Fatal("expected password on stdin")
		}
		hash, err := platform.HashPassword(strings.TrimRight(line, "\r\n"))
		if err != nil {
			log.Fatal(err)
		}
		fmt.Println(hash)
		return
	}
	if len(os.Args) == 3 && os.Args[1] == "migrate-users" {
		count, err := platform.MigrateGatewayUsers(os.Args[2])
		if err != nil {
			log.Fatal(err)
		}
		fmt.Printf("migrated %d account(s)\n", count)
		return
	}
	if len(os.Args) != 3 {
		log.Fatal("usage: alphabeta <gateway|projects|generator|renderer|editor> <config.json>")
	}
	log.Fatal(platform.Serve(os.Args[1], os.Args[2]))
}
