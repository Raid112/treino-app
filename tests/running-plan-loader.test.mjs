import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
import { createRequire } from 'node:module';
const html = await readFile(path.join(repo, 'index.html'), 'utf8');
const liveScript = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
// Motor testado contra o bloco B2 arquivado (ver tests/fixtures/bloco-b2.js).
const blocoA = liveScript?.indexOf('const BLOCO_DES694 = {') ?? -1;
const blocoB = liveScript?.indexOf('// O teste histórico de 19–25/10') ?? -1;
const script = liveScript && blocoA >= 0 && blocoB >= 0
  ? liveScript.slice(0, blocoA) + createRequire(import.meta.url)('./fixtures/bloco-b2.js') + liveScript.slice(blocoB)
  : null;
assert.ok(script, 'index.html must contain its application script');
const cut = script.indexOf('// ========== CSV EXPORT ==========');
const dataLayer = script.slice(0, cut > 0 ? cut : script.length);
const store = new Map();
const sandbox = {
  localStorage: {
    getItem: key => store.has(key) ? store.get(key) : null,
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: key => store.delete(key)
  }
};
new Function('globalThis', dataLayer + ';globalThis.__x = {' +
  'loadApprovedRunningPlan, setApprovedRunningPlan, validateRunningPlanPayload, getApplicableRunningPlan, runTargetFor, renderRunSegmentsDetail, getRunPhaseAtElapsed, getRunTimerTargetSeconds, ' +
  'isStrengthDeloadWeek: week => !!WEEK_DATA[Number(week)]?.deload, ' +
  'getApprovedRunningPlan: () => APPROVED_RUNNING_PLAN' +
'};')(sandbox);

const validPlan = {
  schema_version: 1, status: 'pronto', natureza: 'alvo_prescrito',
  approval: { state: 'approved', reference: 'synthetic-test-only', approved_at: '2026-10-12T12:00:00-03:00' },
  source: { review_run_id: 'synthetic-test-only', prep_sha256: 'a'.repeat(64) },
  semana_iso: '2026-W42', bloco_id: 'B2-2026-09-28', semana_bloco: 3, fase: 'base',
  faixa_volume_aprovada_min: [150, 160],
  sessoes: [
    { dia_app: 'D1', papel: 'agachamento', zona: 'Z2', min: 30, fc_cap: 150 },
    { dia_app: 'D2', papel: 'terra', zona: 'Z3', min: 40, fc_cap: 162 },
    { dia_app: 'D4', papel: 'long_run', zona: 'Z2', min: 80, fc_cap: 150 }
  ],
  totais: { total_semanal_min: 150, total_z2_min: 110, total_z3_min: 40,
    total_intervalo_min: 0, agachamento_z2_min: 30, terra_z2_min: 0, long_run_z2_min: 80 },
  regra_long_run: 'total_z2_min - agachamento_z2_min - terra_z2_min',
  long_minimo_min: 30, long_minimo_excecao: null,
  excecao_deload: { aplica: false }
};

// In-memory synthetic fixture only: it is never written as corrida-plan.json or
// used to assert any real human approval in the source repository.
const week43BasePlan = {
  ...structuredClone(validPlan),
  semana_iso: '2026-W43', semana_bloco: 4, fase: 'base',
  faixa_volume_aprovada_min: [158.8, 166.1],
  sessoes: [
    { dia_app: 'D1', papel: 'agachamento', zona: 'Z2', min: 30, fc_cap: 150 },
    { dia_app: 'D2', papel: 'terra', zona: 'intervalado', min: 65.8, fc_cap: 162,
      segmentos: [
        { tipo: 'continuo', min: 15, zona: 'Z2', fc_cap: 150 },
        { tipo: 'intervalos', repeticoes: 4,
          forte: { min: 3, zona: 'intervalo', fc_cap: 162 },
          recuperacao: { min: 2, zona: 'Z2', fc_cap: 150 } },
        { tipo: 'continuo', min: 30.8, zona: 'Z2', fc_cap: 150 }
      ] },
    { dia_app: 'D4', papel: 'long_run', zona: 'Z2', min: 63, fc_cap: 150 }
  ],
  totais: { total_semanal_min: 158.8, total_z2_min: 146.8, total_z3_min: 0,
    total_intervalo_min: 12, agachamento_z2_min: 30, terra_z2_min: 53.8, long_run_z2_min: 63 },
  regra_long_run: 'total_z2_min - agachamento_z2_min - terra_z2_min'
};

const { loadApprovedRunningPlan, setApprovedRunningPlan, validateRunningPlanPayload,
  getApplicableRunningPlan, isStrengthDeloadWeek, getApprovedRunningPlan } = sandbox.__x;

test('preserves approved flexible sessions, fractional minutes and segment zones/caps', () => {
  const plan = structuredClone(week43BasePlan);
  plan.sessoes[0].min = 31.5;
  plan.sessoes[0].fc_cap = 145;
  plan.sessoes[1].fc_cap = 170;
  plan.sessoes[1].segmentos[0].zona = 'Z3';
  plan.sessoes[1].segmentos[0].fc_cap = 165;
  plan.sessoes[1].segmentos[1].forte.fc_cap = 170;
  plan.sessoes[1].segmentos[1].recuperacao.fc_cap = 145;
  plan.sessoes[2].min = 20;
  plan.totais = { total_semanal_min: 117.3, total_z2_min: 90.3, total_z3_min: 15,
    total_intervalo_min: 12, agachamento_z2_min: 31.5, terra_z2_min: 38.8, long_run_z2_min: 20 };
  assert.deepEqual(validateRunningPlanPayload(plan), { ok: true, errors: [] });
  assert.equal(setApprovedRunningPlan(plan), true);
  const day1 = sandbox.__x.runTargetFor({ day: 1, run: 'base' }, {}, 4, new Date(2026, 9, 21, 12));
  assert.equal(day1.min, 31.5);
  const day2 = sandbox.__x.runTargetFor({ day: 2, run: 'quality' }, {}, 4, new Date(2026, 9, 21, 12));
  const rendered = sandbox.__x.renderRunSegmentsDetail(day2);
  assert.match(rendered, /15min Z3/);
  assert.match(rendered, /FC ≤ 165/);
  assert.doesNotMatch(rendered, /não passe de 162/);
});

test('approved long run overrides a legacy 5K test week', () => {
  const plan = structuredClone(validPlan);
  plan.semana_bloco = 6;
  plan.semana_iso = '2026-W45';
  assert.equal(setApprovedRunningPlan(plan), true);
  const target = sandbox.__x.runTargetFor({ day: 4, run: 'longa' },
    { specialRun: '5k_test' }, 6, new Date(2026, 10, 4, 12));
  assert.equal(target.min, 80);
  assert.equal(target.source, 'review-aprovada');
});

test('accepts optional final easy recovery and FC cap on undated options', () => {
  const plan = structuredClone(validPlan);
  plan.schema_version = 2;
  plan.semana_iso = '2026-W51';
  plan.semana_bloco = 6;
  plan.plan_mode = 'undated';
  plan.session_selection = 'user_choice_per_workout';
  plan.dates = null;
  plan.slots = null;
  plan.opcoes = [
    { id: 'A', duracao_segundos: 2940, aquecimento_segundos: 300, repeticoes: 16,
      forte_segundos: 20, recuperacao_leve_segundos: 120, final_leve_segundos: 400,
      fc_cap: 162, esforco: 'forte controlado; sem sprint', recuperacao_pode_caminhar: true },
    { id: 'B', duracao_segundos: 2940, aquecimento_segundos: 300, repeticoes: 17,
      forte_segundos: 20, recuperacao_leve_segundos: 120, final_leve_segundos: 260,
      fc_cap: 162, esforco: 'forte controlado; sem sprint', recuperacao_pode_caminhar: true },
    { id: 'C', duracao_segundos: 2940, aquecimento_segundos: 300, repeticoes: 20,
      forte_segundos: 20, recuperacao_leve_segundos: 100, final_leve_segundos: 240,
      fc_cap: 162, esforco: 'forte controlado; sem sprint', recuperacao_pode_caminhar: true }
  ];
  plan.total_duracao_segundos = 8820;
  delete plan.sessoes;
  delete plan.totais;
  assert.deepEqual(validateRunningPlanPayload(plan), { ok: true, errors: [] });
  assert.equal(setApprovedRunningPlan(plan), true);
  const selected = sandbox.__x.runTargetFor({ day: 1, run: 'base' }, {}, 6, new Date(2026, 11, 15, 12), 'A');
  assert.equal(sandbox.__x.getRunTimerTargetSeconds(selected), 2940);
  assert.equal(sandbox.__x.getRunPhaseAtElapsed(selected.selectedOption, 2540).phase, 'recuperacao_final');
  assert.equal(sandbox.__x.getRunPhaseAtElapsed(selected.selectedOption, 2939).remainingSeconds, 1);
  assert.equal(sandbox.__x.getRunPhaseAtElapsed(selected.selectedOption, 2940).phase, 'concluido');
  assert.match(sandbox.__x.renderRunSegmentsDetail(selected), /FC máxima: ≤ 162 bpm/);
  assert.match(sandbox.__x.renderRunSegmentsDetail(selected), /400s recuperação leve final/);
  const invalidFinal = structuredClone(plan);
  invalidFinal.opcoes[0].final_leve_segundos = 0;
  assert.equal(validateRunningPlanPayload(invalidFinal).ok, false);
  const invalidCap = structuredClone(plan);
  invalidCap.opcoes[0].fc_cap = 163;
  assert.equal(validateRunningPlanPayload(invalidCap).ok, false);

  const legacy = structuredClone(plan);
  for (const option of legacy.opcoes) {
    delete option.final_leve_segundos;
    delete option.fc_cap;
    option.duracao_segundos = option.aquecimento_segundos
      + option.repeticoes * (option.forte_segundos + option.recuperacao_leve_segundos);
  }
  legacy.total_duracao_segundos = legacy.opcoes.reduce((sum, option) => sum + option.duracao_segundos, 0);
  assert.equal(validateRunningPlanPayload(legacy).ok, true, 'optional fields remain backward-compatible');
});

test('loads only a valid approved plan and stores it for the active consumer', async () => {
  const ok = await loadApprovedRunningPlan(async url => {
    assert.equal(url, './corrida-plan.json');
    return { ok: true, json: async () => structuredClone(validPlan) };
  });
  assert.equal(ok, true);
  assert.equal(getApprovedRunningPlan().semana_iso, '2026-W42');
});

test('W43 accepts a running base phase while the strength week is deload', () => {
  assert.equal(isStrengthDeloadWeek(4), true, 'W4 must remain deload for strength');
  assert.deepEqual(validateRunningPlanPayload(week43BasePlan), { ok: true, errors: [] });
  assert.equal(setApprovedRunningPlan(week43BasePlan), true);
  assert.equal(getApplicableRunningPlan(4, new Date(2026, 9, 21, 12))?.fase, 'base');
  assert.equal(getApplicableRunningPlan(4, new Date(2026, 9, 21, 12))?.semana_iso, '2026-W43');
  assert.equal(getApplicableRunningPlan(4, new Date(2026, 9, 21, 12))?.sessoes[1].segmentos.length, 3);
});

test('enforces approval and structural consistency without enforcing sports policy', () => {
  const missingApproval = structuredClone(week43BasePlan);
  missingApproval.approval.state = 'pending';
  assert.equal(setApprovedRunningPlan(missingApproval), false);

  const outsideRange = structuredClone(week43BasePlan);
  outsideRange.faixa_volume_aprovada_min = [160, 161];
  assert.equal(setApprovedRunningPlan(outsideRange), true);

  const wrongHeartRateCap = structuredClone(week43BasePlan);
  wrongHeartRateCap.sessoes[1].fc_cap = 0;
  assert.equal(setApprovedRunningPlan(wrongHeartRateCap), false);

  const wrongRecoveryZone = structuredClone(week43BasePlan);
  wrongRecoveryZone.sessoes[1].segmentos[1].recuperacao.zona = '<invalid>';
  assert.equal(setApprovedRunningPlan(wrongRecoveryZone), false);

  const wrongDuration = structuredClone(week43BasePlan);
  wrongDuration.sessoes[1].segmentos[0].min += 1;
  assert.equal(setApprovedRunningPlan(wrongDuration), false);
  assert.doesNotThrow(() => validateRunningPlanPayload({ ...validPlan, sessoes: [null] }));
});

test('unavailable or invalid fetch clears any previously cached in-memory approval', async () => {
  assert.equal(setApprovedRunningPlan(validPlan), true);
  assert.equal(await loadApprovedRunningPlan(async () => ({ ok: false, status: 503 })), false);
  assert.equal(getApprovedRunningPlan(), null);

  assert.equal(setApprovedRunningPlan(validPlan), true);
  assert.equal(await loadApprovedRunningPlan(async () => { throw new Error('offline'); }), false);
  assert.equal(getApprovedRunningPlan(), null);

  assert.equal(await loadApprovedRunningPlan(async () => ({ ok: true, json: async () => ({ status: 'pendente' }) })), false);
  assert.equal(getApprovedRunningPlan(), null);
});
