// Só para testar sem baixar a biblioteca de Bluetooth (ambientes sem acesso ao proxy do Go):
//   go test -modfile=go.noble.mod -tags noble ./...
// A Ponte de verdade (CI e releases) usa o go.mod com o Bluetooth.
module github.com/mpjbiologo/NeuroTab/ponte

go 1.22
