// Clima completo (0.9.3.9): Lua e Sol calculados aqui e alertas oficiais (CAP da Defesa Civil, INMET).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moonPhase, upcomingPhases, nextPhase, moonSVG, hm, windDir, uvLevel, aqiLevel } from '../../src/lib/astro.js';
import { parseCap, feedItems, affects, consolidate, parseInmet, inPolygon, inCircle, parsePolygon, decode, notifyText, norm } from '../../src/lib/civil-alerts.js';
import { WX_FIELDS } from '../../src/lib/weather.js';

const near = (a, b, minutes = 6) => assert.ok(Math.abs(a - b) <= minutes * 60e3, `${new Date(a).toISOString()} ≈ ${new Date(b).toISOString()}`);

test('fases da Lua batem com as efemérides (dezembro de 2026)', () => {
  const from = new Date('2026-11-30T12:00:00Z');
  const ph = upcomingPhases(from);
  assert.deepEqual(ph.map((p) => p.id), ['last-quarter', 'new', 'first-quarter', 'full']);
  near(ph[0].date, Date.parse('2026-12-01T06:08Z'));
  near(ph[1].date, Date.parse('2026-12-09T00:51Z'));
  near(ph[2].date, Date.parse('2026-12-17T05:42Z'));
  near(ph[3].date, Date.parse('2026-12-24T01:28Z'));
  near(nextPhase(0.5, new Date('2026-12-24T02:00Z')), Date.parse('2027-01-22T12:17Z'), 15);
  const m = moonPhase(new Date('2026-12-24T01:28Z'));
  assert.equal(m.id, 'full');
  assert.ok(m.illum > 0.99);
  assert.equal(moonPhase(new Date('2026-12-09T01:00Z')).id, 'new');
  assert.match(moonSVG(0.3, { south: true }), /^<svg [^>]+><circle /);
});

test('Sol, vento, UV e ar', () => {
  assert.equal(hm(48540), '13h29');
  assert.deepEqual([0, 44, 90, 180, 270, 359].map(windDir), ['N', 'NE', 'L', 'S', 'O', 'N']);
  assert.deepEqual(uvLevel(7.2), ['alto', 'warn']);
  assert.deepEqual(aqiLevel(28), ['razoável', 'ok']);
  for (const f of ['sunrise', 'sunset', 'daylight_duration', 'uv_index_max', 'precipitation_sum', 'hourly=temperature_2m', 'forecast_hours=48']) assert.ok(WX_FIELDS.includes(f), f);
});

const CAP = (id, { poly = '-20.2,-44.7 -20.2,-44.4 -19.9,-44.4 -19.9,-44.7 -20.2,-44.7', sev = 'Severe', expires = '2099-01-01T00:00:00-03:00', msgType = 'Alert', refs = '', area = 'Itaúna - MG' } = {}) => `<?xml version="1.0"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><identifier>${id}</identifier><sender>defesacivil@mdr.gov.br</sender><sent>2026-12-01T10:00:00-03:00</sent>
<status>Actual</status><msgType>${msgType}</msgType><scope>Public</scope>${refs ? `<references>${refs}</references>` : ''}
<info><language>pt-BR</language><category>Met</category><event>Chuvas intensas</event><urgency>Immediate</urgency><severity>${sev}</severity><certainty>Likely</certainty>
<effective>2026-12-01T10:00:00-03:00</effective><expires>${expires}</expires><senderName>Defesa Civil de MG</senderName>
<headline>Alerta de chuvas fortes &amp; ventos</headline><description><![CDATA[Chuva de 50 mm/h.<br>Risco de alagamento.]]></description><instruction>Evite áreas alagadas. Em emergência, ligue 199.</instruction>
<web>https://idap.mdr.gov.br/alerta/${id}</web><area><areaDesc>${area}</areaDesc>${poly ? `<polygon>${poly}</polygon>` : ''}<geocode><valueName>IBGE</valueName><value>3133808</value></geocode></area></info></alert>`;

const ITAUNA = { name: 'Itaúna', region: 'Minas Gerais, BR', lat: -20.07, lon: -44.57 };

test('CAP 1.2: leitura, área (polígono, círculo e nome) e consolidação', () => {
  const a = parseCap(CAP('a1'));
  assert.equal(a.id, 'a1');
  assert.equal(a.severity, 'Severe');
  assert.equal(a.headline, 'Alerta de chuvas fortes & ventos');
  assert.equal(a.description, 'Chuva de 50 mm/h.\nRisco de alagamento.');
  assert.equal(a.areas[0].polygons[0].length, 5);
  assert.equal(affects(a, ITAUNA), true);
  assert.equal(affects(a, { name: 'Belo Horizonte', lat: -19.92, lon: -43.94 }), false);
  assert.equal(affects(parseCap(CAP('a2', { poly: '' })), ITAUNA), true, 'sem polígono: pelo nome da cidade');
  assert.equal(affects(parseCap(CAP('a3', { poly: '', area: 'Itaúna do Sul - PR' })), ITAUNA), false);
  assert.equal(inCircle([-20.07, -44.57], '-20.0,-44.5 15'), true);
  assert.equal(inPolygon([0, 0], parsePolygon('-1,-1 -1,1 1,1 1,-1')), true);
  assert.equal(decode('Defesa &#x43;ivil &amp; 199'), 'Defesa Civil & 199');
  assert.equal(norm('São João del-Rei'), 'sao joao del rei');
  const list = consolidate([
    a,
    parseCap(CAP('old', { expires: '2020-01-01T00:00:00Z' })),
    parseCap(CAP('x1', { sev: 'Minor' })),
    parseCap(CAP('c1', { msgType: 'Cancel', refs: 'defesacivil@mdr.gov.br,x1,2026-12-01T10:00:00-03:00' })),
    parseCap(CAP('e1', { sev: 'Extreme' })),
  ]);
  assert.deepEqual(list.map((x) => x.id), ['e1', 'a1']);
  assert.match(notifyText(list[0]).message, /^Extremo · Alerta de chuvas fortes/);
});

test('feeds: Atom com CAP embutido e RSS só com link', () => {
  const atom = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>A</title><content type="text/xml">${CAP('in1')}</content></entry><entry><title>B</title><link href="https://idapfile.mdr.gov.br/idap/api/cap/b.xml"/></entry></feed>`;
  const it = feedItems(atom);
  assert.equal(it.length, 2);
  assert.equal(parseCap(it[0].cap).id, 'in1');
  assert.equal(it[1].link, 'https://idapfile.mdr.gov.br/idap/api/cap/b.xml');
  const rss = `<rss><channel><item><title>Aviso</title><link>https://exemplo/cap/9.xml</link><description>&lt;alert&gt;&lt;identifier&gt;r9&lt;/identifier&gt;&lt;/alert&gt;</description></item></channel></rss>`;
  assert.equal(parseCap(feedItems(rss)[0].cap)?.id, 'r9');
});

test('INMET: pela lista de municípios + estado, ou pelo polígono; ignora vencidos', () => {
  const json = { hoje: [
    { id: 51, descricao: 'Tempestade', severidade: 'Perigo', inicio: '2026-12-01 10:00:00', fim: '2099-12-02 10:00:00', municipios: 'Divinópolis, Itaúna, Pará de Minas', estados: 'MG', riscos: 'Queda de árvores', instrucoes: 'Desligue aparelhos' },
    { id: 52, descricao: 'Chuvas', severidade: 'Perigo potencial', inicio: '2026-12-01', fim: '2099-12-02 10:00:00', municipios: 'Itaúna', estados: 'PR' },
    { id: 53, descricao: 'Vendaval', severidade: 'Grande Perigo', inicio: '2020-01-01', fim: '2020-01-02 00:00:00', municipios: 'Itaúna', estados: 'MG' },
  ], futuro: [{ id: 54, descricao: 'Onda de calor', severidade: 'Grande Perigo', fim: '2099-01-01 00:00:00', poligono: '-21,-45 -21,-44 -19,-44 -19,-45', municipios: '', estados: '' }] };
  const r = parseInmet(json, ITAUNA, Date.parse('2026-12-01T12:00Z'));
  assert.deepEqual(r.map((x) => [x.id, x.severity]), [['inmet-51', 'Severe'], ['inmet-54', 'Extreme']]);
  assert.equal(r[0].web, 'https://alertas2.inmet.gov.br/51');
});

test('clima do relógio: escolhas do que mostrar (0.9.3.13)', async () => {
  const { DEFAULT_SETTINGS, HERO_WX_DEFAULT, sanitizeHeroWx } = await import('../../src/lib/store.js');
  assert.deepEqual(DEFAULT_SETTINGS.heroWx, HERO_WX_DEFAULT);
  const s = sanitizeHeroWx({ moon: true, temp: 'sim', hack: true });
  assert.equal(s.moon, true);
  assert.equal(s.temp, true, 'valor inválido volta ao padrão');
  assert.equal('hack' in s, false);
  assert.deepEqual(sanitizeHeroWx(undefined), HERO_WX_DEFAULT);
  assert.equal(DEFAULT_SETTINGS.heroWx.temp, true);
  assert.equal(DEFAULT_SETTINGS.heroWx.others, true);
});
