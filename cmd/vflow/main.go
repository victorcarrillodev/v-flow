package main

import (
	"os"

	"github.com/victorcarrillodev/v-flow/cmd/vflow/cli"
)

var (
	version   = "0.1.0-dev"
	commit    = "none"
	buildDate = "unknown"
)

func main() {
	cmd := cli.NewRootCommand(cli.BuildInfo{
		Version:   version,
		Commit:    commit,
		BuildDate: buildDate,
	})
	if err := cmd.Execute(); err != nil {
		os.Exit(1)
	}
}
