# Encomendas (0.9.8.1)

Widget 📦 Encomendas: vários rastreios de uma vez, com apelido, etapas, histórico e avisos.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `src/lib/parcels/detect.js` | Acha códigos em qualquer texto (`findCodes`) e na fala (`codesFromSpeech`); reconhece a transportadora pelo formato; links do 17TRACK (`trackUrl`) |
| `src/lib/parcels/model.js` | Registro da encomenda, preferências (`settings.parcels`), etapas, o que pede ação, `mergeResult`, arquivo, abas |
| `src/lib/parcels/providers.js` | Pedidos e leitura das respostas do 17TRACK (API v2.2) e do Ship24 (puro, testado com respostas gravadas) |
| `src/lib/parcels/run.js` | A rodada de consulta (`syncParcels`) com a busca de rede injetada; `testKey` |
| `src/lib/parcels/service.js` | Lado do service worker: fila única para toda mudança, avisos (navegador, Ponte, celular) |
| `src/widgets/parcels.js` | O widget; só lê `nt_parcels` e manda mensagens `parcels:*` |
| `src/options-parcels.js` | Configurações → Nova aba → Encomendas |

## Reconhecimento

| Formato | Transportadora |
|---|---|
| `AA123456789BR` (UPU S10, com dígito verificador) | Correios |
| `AA123456789CN` e outros países | Correio do país (China Post, USPS, Royal Mail…) |
| `SPXBR…`, `BR` + 12 a 14 dígitos | Shopee (SPX) |
| `LP` + 12 a 18 dígitos | Cainiao (AliExpress) |
| `YT` + 16 dígitos | YunExpress |
| `JT` + 12 a 14 dígitos | J&T Express |
| `MEL…` | Mercado Envios |
| 14 dígitos com "Jadlog" na mesma linha | Jadlog (sem a palavra, poderia ser um CNPJ) |
| Um código só, digitado (8 a 34 letras e números) | Outra transportadora |

O resto da linha vira o apelido ("Tênis — código de rastreio: …" → "Tênis").

## Serviços

Sem chave, nada sai: o botão 🔗 abre o site do 17TRACK com todos os códigos (`#nums=`), só no clique.

Com a chave da pessoa (guardada em `nt_datahub_keys`, como as das Fontes de dados):

- **17TRACK:** `register` gasta 1 da cota por código; depois `gettrackinfo` (lotes de 40) não gasta. `getquota` a cada 6 h.
- **Ship24:** `trackers/track` cria o tracker (conta 1 envio do mês); depois `trackers/{id}/results` não conta.
- **Os dois:** o principal primeiro; código não reconhecido ou cota esgotada passam para o outro na mesma rodada.
- Alarme `parcels` a cada 30 min; cada encomenda a caminho é consultada no máximo a cada `every` horas (2 a 12).
- A primeira consulta de uma encomenda não avisa (seria só o histórico antigo).

Permissões opcionais `parcels17` e `parcelsShip24`, pedidas ao ligar a atualização ou em "Testar".
