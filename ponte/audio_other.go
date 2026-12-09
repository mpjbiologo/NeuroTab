//go:build !windows

package main

import "errors"

func openAudio() (audioSource, error) {
	return nil, errors.New("ouvir o som do computador pela Ponte ainda é só no Windows; use o microfone ou uma aba do navegador")
}
