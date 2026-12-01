# Clima completo e alertas oficiais (0.9.3.9)

| Arquivo | O que faz |
|---|---|
| `src/lib/weather.js` | `getWeather`: uma consulta ao Open-Meteo com agora, 48 h (`forecast_hours=48`) e 14 dias (`WX_FIELDS`); cache de 30 min em `nt_wx_*` (caches antigos sem hora a hora são ignorados). `getAirQuality`: Open-Meteo Air Quality (permissão opcional `airquality`), cache `nt_wx_aq_*`. |
| `src/lib/astro.js` | Lua sem serviço: `moonPhase` (idade, % iluminada, nome), `nextPhase`/`upcomingPhases` com os termos principais de Meeus (erro de poucos minutos), `moonSVG` (espelhada no hemisfério sul). Também `hm`, `goldenHours`, `windDir`, `uvLevel`, `aqiLevel`. |
| `src/lib/civil-alerts.js` | Alertas oficiais. **Defesa Civil (IDAP)**: feed nacional CAP 1.2 em `idapfile.mdr.gov.br/idap/api/rss/cap` (Atom/RSS com CAP embutido ou por link); `parseCap`, `affects` (polígono, círculo ou nome da cidade quando não há geometria), `consolidate` (tira cancelados, atualizados e vencidos). **INMET**: `apiprevmet3.inmet.gov.br/avisos/ativos` (JSON `{ hoje, futuro }`, leitura defensiva: municípios + UF ou polígono). Lê XML com regex porque roda também no service worker (sem DOMParser). |
| `src/widgets/weather-views.js` | Telas compartilhadas: agora, alertas, gráfico hora a hora (SVG), semana, Sol, Lua, qualidade do ar. `env.compact` = widget. |
| `src/widgets/weather.js` / `src/weather.html` + `weather-page.js` | Widget (⤢ abre a tela cheia) e a página (`#alertas` rola até os alertas; é para onde a notificação leva). |
| `src/background.js` | Alarme `civilalerts` a cada 15 min: se ligado e com permissão, atualiza `nt_civil_alerts` e notifica cada alerta novo uma vez, a partir do nível escolhido (`settings.weatherAlerts`). |

## Regras
- Alertas desligados por padrão; pedem a permissão `civilalerts` (os dois sites). Nada sobre a pessoa é enviado: a lista é nacional.
- O feed da IDAP guarda ~12 h; a NeuroTab só vê o que sai enquanto o navegador está aberto. Por isso a tela diz que não substitui o SMS 40199.
- Se um feed falhar, os alertas dele que ainda valem ficam guardados até vencer.
- O formato do INMET não é documentado: ao mudar, ajustar `parseInmet` e o teste `tests/unit/weather-full.test.js`.

## Texto sobre o papel de parede (`src/newtab/wall-contrast.js`)
Desenha a imagem atual (fundo fixo ou camada ativa dos slides) numa grade pequena como `cover`, mede a luminância atrás de `#hero`, `#pager` e das áreas do Modo Clean (média + percentil 75, descontando o "escurecer") e põe `wall-light` (letra escura) ou `wall-dark` (letra clara). `settings.wallText`: `auto` | `light` | `dark`.

## Dock do Modo Clean (`src/newtab/clean-dock.js`, `src/options-dock.js`, `src/clean-dock.css`)
`settings.clean.dock` (`sanitizeDock`, `dockItems` em `src/lib/clean.js`): grupos na ordem escolhida (`groups`), ocultos (`hidden`), um grupo solto (`flat`), posição, alinhamento, esconder sozinha, tamanho, espaço, fundo, opacidade, borda, ímã, nomes e leque/grade. A mesma função desenha a prévia nas Configurações. Desde a 0.9.3.10, `dock.normal` mostra a mesma dock no modo normal (`#ntDock`, classes `has-sdock`/`sdock-*` no body para reservar espaço). O ímã usa `offsetLeft/offsetTop` (posição sem transform): medir o retângulo já aumentado fazia os ícones tremerem.
