//go:build !windows

package main

import "errors"

// A bandeja (ícone perto do relógio) é só do Windows por enquanto (0.9.7.9, fase 1).
const traySupported = false

func runTray(*resident)            {}
func spawnResidentAt(string) error { return errors.New("a bandeja ainda é só do Windows") }
func openURL(string)               {}
func setAutostart(bool) error      { return errors.New("a bandeja ainda é só do Windows") }
func autostartOn() bool            { return false }
