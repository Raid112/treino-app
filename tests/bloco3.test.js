// bloco3.test.js — bloco vigente (B3-2026-11-09) sobre o index.html real.
// Decisão do Caio em 09/11/2026: séries de 8 alternando com semanas de força,
// 2 exercícios por treino, sem superset, sem top set, sem teste 5K na S6.
//   node tests/bloco3.test.js
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const src = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const cut = src.indexOf('// ========== APP (Part 1 - Core + Home) ==========');
const _ls = new Map();
globalThis.localStorage = {
  getItem: k => (_ls.has(k) ? _ls.get(k) : null),
  setItem: (k, v) => _ls.set(k, String(v)),
  removeItem: k => _ls.delete(k)
};
const sandbox = {};
new Function('globalThis', src.slice(0, cut > 0 ? cut : src.length) + ';globalThis.__x = {' +
  'BLOCO_DES694, WEEK_DATA, DAY_DEFS, EXECUTION_PROFILES, Workout, Storage, getDietWeekPlan, runLabel, formatHistoryExercise, ' +
  'validateRunningPlanPayload, setApprovedRunningPlan, runTargetFor, getRunPhaseAtElapsed, formatRunSeconds, runTargetLabel, renderRunSegmentsDetail, getRunTimerTargetSeconds, getElapsedRunSeconds, getSuperMetaRpeConfig, isObservedRpeValid, isRpeWithinTarget};')(sandbox);
const { BLOCO_DES694: B, WEEK_DATA, DAY_DEFS, EXECUTION_PROFILES: EP, Workout, Storage, getDietWeekPlan, runLabel } = sandbox.__x;

let fail = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fail++; };

ok(B.id === 'B3-2026-11-09' && B.inicio === '2026-11-09' && B.validoAte === '2026-12-20' && B.semanas === 6,
   'bloco vigente = B3-2026-11-09, 6 semanas até 20/12');
ok(Object.keys(WEEK_DATA).length === 6, 'WEEK_DATA tem 6 semanas');

const esperado = {
  1: ['Hipertrofia', 4, 8, 70, 3, 8, 62.5], 2: ['Forca', 4, 5, 80, 3, 5, 72.5],
  3: ['Hipertrofia', 4, 8, 72.5, 3, 8, 65], 4: ['Hipertrofia', 3, 10, null, 3, 10, null],
  5: ['Hipertrofia', 3, 12, null, 2, 12, null], 6: ['Forca', 3, 3, 87.5, 2, 5, 72.5]
};
for (const [wk, [theme, ps, pr, pp, ss, sr, sp]] of Object.entries(esperado)) {
  const w = WEEK_DATA[wk];
  ok(w.theme === theme && w.p.s === ps && w.p.r === pr && w.p.pct === pp
     && w.sec.s === ss && w.sec.r === sr && w.sec.pct === sp,
     `S${wk} = ${theme} ${ps}×${pr} @${pp}% · secundário ${ss}×${sr} @${sp}%`);
  ok(!w.topSets && !w.forceLadder && !w.deload && !w.specialRun,
     `S${wk} sem top set, escadinha, deload ou teste 5K`);
  ok(!!EP[w.theme], `S${wk}: tema ${w.theme} existe em EXECUTION_PROFILES`);
}
const cfg = { oneRM: { squat: 150, bench: 110, deadlift: 200 }, oneRMHistory: [], currentWeek: 1, cycleId: `${B.id}:test` };
const s5ExpectedLoads = { squat:92.5, bench:67.5, deadlift:142.5 };
const s5SecondaryEstimates = { squat:85, bench:67.5, deadlift:127.5 };
for (const day of DAY_DEFS.map((_, i) => i + 1)) {
  const workout = Workout.generateWorkout({ ...cfg, currentWeek:5 }, day);
  for (const ex of workout.exercises) {
    ok(ex.planned.sets === (ex.type === 'primary' ? 3 : 2) && ex.planned.reps === 12,
      `S5 D${day} ${ex.lift} ${ex.type}: prescrição 3×12/2×12`);
    if (ex.type === 'primary') {
      ok(ex.planned.weight === s5ExpectedLoads[ex.lift]
        && !Object.hasOwn(ex.planned, 'percentage')
        && ex.actual.superMeta.rpeCap === 9 && ex.actual.superMeta.rpeMin === 8
        && ex.actual.superMeta.rpeRange === '8–9',
        `S5 ${ex.lift}: ${s5ExpectedLoads[ex.lift]}kg aprovado, sem %, RPE 8–9`);
    } else {
      ok(ex.planned.weight === s5SecondaryEstimates[ex.lift] && !Object.hasOwn(ex.planned, 'percentage')
        && /carga aprovada para S5/i.test(ex.planned.loadInstruction) && /ajuste normal permitido/i.test(ex.planned.loadInstruction),
        `S5 ${ex.lift} secundário: carga aprovada ajustável ${s5SecondaryEstimates[ex.lift]}kg`);
    }
  }
}
ok(Workout.rpeCap('Hipertrofia') === 8 && Workout.rpeCap('Hipertrofia', 9) === 9
  && WEEK_DATA[5].rpeMin === 8 && WEEK_DATA[5].rpeRange === '8–9',
  'só a S5 libera RPE 8–9; hipertrofia sem override continua no teto 8');
const rpeDisplay = sandbox.__x.getSuperMetaRpeConfig({rpeCap:9,rpeMin:8,rpeRange:'8–9'}, 'Hipertrofia');
ok(rpeDisplay.cap === 9 && rpeDisplay.min === 8 && rpeDisplay.range === '8–9'
  && [0,7,8,9,10].every(r => sandbox.__x.isObservedRpeValid(r))
  && !sandbox.__x.isObservedRpeValid(null) && !sandbox.__x.isObservedRpeValid('')
  && !sandbox.__x.isObservedRpeValid(-0.5) && !sandbox.__x.isObservedRpeValid(10.5)
  && sandbox.__x.isRpeWithinTarget(8, rpeDisplay)
  && sandbox.__x.isRpeWithinTarget(9, rpeDisplay)
  && !sandbox.__x.isRpeWithinTarget(7, rpeDisplay)
  && !sandbox.__x.isRpeWithinTarget(10, rpeDisplay),
  'S5 aceita registrar RPE observado 0–10 e distingue alvo 8–9');
ok(Workout.rpeCap('Hipertrofia', 99) === 8
  && Workout.rpeCap('Hipertrofia', -1) === 8,
  'override de RPE inválido não enfraquece teto conservador do tema');
ok(Object.values(WEEK_DATA).every(w => w.p.r > 1 && w.sec.r > 1), 'sem singles');

for (const [lift, level, expected] of [['squat','primary',102.5], ['squat','secondary',92.5], ['bench','primary',75], ['bench','secondary',67.5], ['deadlift','primary',137.5], ['deadlift','secondary',122.5]]) {
  ok(Workout.s4Load(cfg.oneRM[lift], level) === expected, `S4 ${lift} ${level}: ${expected}kg (S3 −5%, piso 2,5kg)`);
}
ok(Workout.s4Load(null, 'primary') === null && Workout.s4Load(0, 'secondary') === null, 'sem âncora válida não calcula zero');
let erros = 0, maxEx = 0;
for (let wk = 1; wk <= 6; wk++) for (let d = 1; d <= DAY_DEFS.length; d++) {
  try {
    const w = Workout.generateWorkout({ ...cfg, currentWeek: wk }, d, new Date(2026, 10, 9 + (wk - 1) * 7, 12));
    maxEx = Math.max(maxEx, w.exercises.length);
    for (const ex of w.exercises) {
      if (ex.actual.topSet) { console.error(`  top set em S${wk}D${d}`); erros++; }
      if (wk === 5) {
        const validPrimary = ex.type === 'primary' && Object.values(s5ExpectedLoads).includes(ex.planned.weight);
        const validSecondary = ex.type === 'secondary' && ex.planned.weight === s5SecondaryEstimates[ex.lift]
          && /carga aprovada para S5/i.test(ex.planned.loadInstruction);
        if ((!validPrimary && !validSecondary) || ex.planned.percentage !== undefined) { console.error(`  carga S5 inválida S${wk}D${d}`); erros++; }
      } else if (!(ex.planned.weight > 0) || ex.planned.weight % 2.5 !== 0) {
        console.error(`  carga inválida S${wk}D${d}`); erros++;
      }
      if (wk === 4 && (!ex.planned.loadInstruction || ex.actual.superMeta !== null)) { console.error(`  regra manual S4D${d}`); erros++; }
    }
  } catch (e) { console.error(`  S${wk}D${d}: ${e.message}`); erros++; }
}
ok(erros === 0, '36 combinações: cargas em passos de 2,5 kg');
ok(maxEx === 2, 'no máximo 2 exercícios de barra por treino');

for (const d of [1, 2, 3, 5]) {
  const s3 = Workout.generateWorkout({ ...cfg, currentWeek: 3 }, d);
  const s4 = Workout.generateWorkout({ ...cfg, currentWeek: 4 }, d);
  ok(JSON.stringify(s4.exercises.map(x => x.lift)) === JSON.stringify(s3.exercises.map(x => x.lift))
    && s4.exercises.every(x => x.planned.sets === 3 && x.planned.reps === 10
      && /RPE 7–8/.test(x.planned.loadInstruction) && /8 repetições/.test(x.planned.loadInstruction)
      && /5%/.test(x.planned.loadInstruction) && x.planned.weight < s3.exercises.find(y => y.lift === x.lift).planned.weight), `S4 D${d}: mesmos exercícios, 3×10 e redução frente à S3`);
}

{
  const { formatHistoryExercise } = sandbox.__x;
  const old = [{ date:'2026-11-25', week:3, dayNum:1, cycleId:cfg.cycleId, completed:true,
    exercises:[{lift:'squat', planned:{sets:4, reps:8, weight:100}, actual:{weight:100, setsCompleted:4}}] }];
  localStorage.setItem('wu_history', JSON.stringify(old));
  const before = localStorage.getItem('wu_history');
  const s4 = Workout.generateWorkout({ ...cfg, currentWeek:4 }, 1);
  ok(localStorage.getItem('wu_history') === before, 'gerar S4 não altera histórico anterior');
  const s5 = Workout.generateWorkout({ ...cfg, currentWeek:5 }, 1);
  ok(localStorage.getItem('wu_history') === before && s5.exercises[0].planned.weight === 92.5,
    'gerar S5 usa carga aprovada sem alterar dados/histórico anterior');
  ok(/carga não registrada/.test(formatHistoryExercise({name:'Teste',planned:{reps:10,weight:null},actual:{weight:null}})), 'histórico sem carga informa ausência em vez de nullkg');
}
const s1d1 = Workout.generateWorkout({ ...cfg, currentWeek: 1 }, 1, new Date(2026, 10, 9, 12));
ok(s1d1.exercises[0].lift === 'squat' && s1d1.exercises[0].planned.sets === 4
   && s1d1.exercises[0].planned.reps === 8 && s1d1.exercises[0].planned.weight === 105,
   'S1 D1: agacho 4×8 @70% de 150 = 105 kg');
const s6d4 = Workout.generateWorkout({ ...cfg, currentWeek: 6 }, 4, new Date(2026, 11, 14, 12));
ok(s6d4.running && s6d4.running.target.zone !== '5K Teste', 'S6 D4 é Long Run normal (teste 5K suspenso)');

for (let wk = 1; wk <= 6; wk++) {
  const d = getDietWeekPlan(wk);
  ok(d.totalCalories === 1600 && d.version === 'v9e', `dieta S${wk} = 1.600 kcal (v9e)`);
}

// Plano de corrida publicado (corrida-plan.json) vale no app real e chega nos treinos.
{
  const { validateRunningPlanPayload, setApprovedRunningPlan, runTargetLabel } = sandbox.__x;
  const plan = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'corrida-plan.json'), 'utf8'));
  const res = validateRunningPlanPayload(plan);
  ok(res.ok, 'corrida-plan.json publicado é válido ' + JSON.stringify(res.errors));
  ok(plan.bloco_id === B.id, 'corrida-plan.json é do bloco vigente');
  if (plan.semana_iso === '2026-W49') {
    ok(setApprovedRunningPlan(plan), 'plano W49 aceito pelo consumidor');
    const dia = new Date(2026, 11, 1, 12);
    for (const [d, sec, strong, recovery] of [[1,1980,30,90], [2,2260,20,120], [4,2400,30,120]]) {
      const target = Workout.generateWorkout({ ...cfg, currentWeek: 4 }, d, dia).running.target;
      const seg = target.segments[1];
      const detail = sandbox.__x.renderRunSegmentsDetail(target);
      ok(Math.round(sandbox.__x.getRunTimerTargetSeconds(target)) === sec && seg.repeticoes === 14
        && Math.round(seg.forte.min * 60) === strong && Math.round(seg.recuperacao.min * 60) === recovery
        && seg.recuperacao.zona === 'leve_ou_descanso' && detail.includes('leve ou descanso')
        && detail.includes(`${strong}s`), `W49 D${d}: timer e segmentos em segundos`);
    }
    const bad = structuredClone(plan);
    bad.totais.total_recuperacao_leve_ou_descanso_min++;
    ok(!validateRunningPlanPayload(bad).ok, 'W49 rejeita total de recuperação divergente');
  }
  if (plan.semana_iso === '2026-W46') {
    ok(setApprovedRunningPlan(plan), 'plano W46 aceito pelo consumidor');
    const dia = new Date(2026, 10, 10, 12);
    const t = d => Workout.generateWorkout({ ...cfg, currentWeek: 1 }, d, dia).running.target;
    ok(t(1).min === 35 && t(1).zone === 'Z3' && t(1).fcCap === 162, 'W46 D1 = 35 min Z3 contínuo, FC ≤ 162 ' + JSON.stringify(t(1)));
    ok(t(2).min === 44 && t(2).fcCap === 162, 'W46 D2 = intervalado 44 min ' + JSON.stringify(t(2)));
    ok(t(4).min === 58 && t(4).zone === 'Z2' && t(4).fcCap === 150, 'W46 D4 = longão 58 min Z2 ' + JSON.stringify(t(4)));
    ok(![1, 2, 4].some(d => /pendente/i.test(runTargetLabel(t(d)))), 'nenhuma sessão da W46 fica com duração pendente');
    setApprovedRunningPlan(null);
  }
  // Distribuição aprovada W47, com slots ilustrativos (não são agenda aprovada).
  const legacyPlan = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'corrida-plan-w43.json'), 'utf8'));
  const twoIntervals = JSON.parse(JSON.stringify(legacyPlan));
  // Reuse the legacy schema fixture, but bind this test case to the current app block.
  twoIntervals.bloco_id = B.id;
  twoIntervals.semana_iso = '2026-W47';
  twoIntervals.semana_bloco = 2;
  twoIntervals.faixa_volume_aprovada_min = [145, 145];
  const continuous = min => ({ tipo: 'continuo', min, zona: 'Z2', fc_cap: 150 });
  const intervals = (repeticoes, min) => ({ tipo: 'intervalos', repeticoes,
    forte: { min, zona: 'intervalo', fc_cap: 162 },
    recuperacao: { min: 2, zona: 'Z2', fc_cap: 150 } });
  twoIntervals.sessoes = [
    { dia_app: 'D1', papel: 'agachamento', zona: 'intervalado', min: 35, fc_cap: 162, segmentos: [continuous(5), intervals(12, .5)] },
    { dia_app: 'D2', papel: 'terra', zona: 'intervalado', min: 44, fc_cap: 162, segmentos: [continuous(10), intervals(8, 1), continuous(10)] },
    { dia_app: 'D4', papel: 'long_run', zona: 'Z2', min: 66, fc_cap: 150 }
  ];
  twoIntervals.totais = { total_semanal_min: 145, total_z2_min: 131, total_z3_min: 0,
    total_intervalo_min: 14, agachamento_z2_min: 29, terra_z2_min: 36, long_run_z2_min: 66 };
  const twoResult = validateRunningPlanPayload(twoIntervals);
  ok(twoResult.ok, 'dois intervalados tipados são aceitos: ' + JSON.stringify(twoResult.errors));
  const badCap = structuredClone(twoIntervals);
  badCap.sessoes[0].segmentos[1].forte.fc_cap = 0;
  ok(!validateRunningPlanPayload(badCap).ok, 'FC inválida continua recusada');
  const badTotal = structuredClone(twoIntervals);
  badTotal.totais.agachamento_z2_min = 0;
  ok(!validateRunningPlanPayload(badTotal).ok, 'Z2 parcial incorreto continua recusado');
  const d1z2Longo = JSON.parse(JSON.stringify(legacyPlan));
  d1z2Longo.sessoes[0] = { ...d1z2Longo.sessoes[0], zona: 'Z2', fc_cap: 150, min: 45 };
  ok(!validateRunningPlanPayload(d1z2Longo).ok, 'D1 em Z2 fora de 30 min continua recusado');
}

{
  const { validateRunningPlanPayload, setApprovedRunningPlan } = sandbox.__x;
  const undatedPlan = {
    schema_version: 2, status: 'pronto', natureza: 'alvo_prescrito', semana_iso: '2026-W50',
    bloco_id: B.id, semana_bloco: 5, fase: 'base', plan_mode: 'undated',
    session_selection: 'user_choice_per_workout', dates: null, slots: null,
    approval: { state: 'approved', reference: 'FB-2026-12-07-6', approved_at: '2026-12-07T19:02:40-03:00' },
    source: { review_run_id: 'LR4-2026-12-07-1000', prep_sha256: 'a'.repeat(64) },
    opcoes: [
      { id: 'A', duracao_segundos: 2540, aquecimento_segundos: 300, repeticoes: 16, forte_segundos: 20, recuperacao_leve_segundos: 120, esforco: 'forte controlado; sem sprint', recuperacao_pode_caminhar: true },
      { id: 'B', duracao_segundos: 2680, aquecimento_segundos: 300, repeticoes: 17, forte_segundos: 20, recuperacao_leve_segundos: 120, esforco: 'forte controlado; sem sprint', recuperacao_pode_caminhar: true },
      { id: 'C', duracao_segundos: 2700, aquecimento_segundos: 300, repeticoes: 20, forte_segundos: 20, recuperacao_leve_segundos: 100, esforco: 'forte controlado; sem sprint', recuperacao_pode_caminhar: true }
    ], total_duracao_segundos: 7920
  };
  ok(validateRunningPlanPayload(undatedPlan).ok, 'W50 schema v2 aceita A/B/C com escolha neutra e sem datas/slots');
  ok(setApprovedRunningPlan(undatedPlan), 'W50 undated aprovado chega ao consumer');
  const w50Date = new Date(2026, 11, 8, 12);
  for (const [day, id, duration] of [[1, 'A', 2540], [2, 'B', 2680], [4, 'C', 2700]]) {
    const target = sandbox.__x.runTargetFor(DAY_DEFS[day - 1], WEEK_DATA[5], 5, w50Date, id);
    ok(target.selectedOption.id === id && sandbox.__x.getRunTimerTargetSeconds(target) === duration,
      `W50 qualquer dia permite escolha manual ${id} em segundos exatos`);
  }
  const phase = sandbox.__x.getRunPhaseAtElapsed;
  ok(phase(undatedPlan.opcoes[2], 299).phase === 'aquecimento'
    && phase(undatedPlan.opcoes[2], 300).phase === 'forte'
    && phase(undatedPlan.opcoes[2], 320).phase === 'recuperacao'
    && phase(undatedPlan.opcoes[2], 2600).phase === 'recuperacao'
    && phase(undatedPlan.opcoes[2], 2699).remainingSeconds === 1
    && phase(undatedPlan.opcoes[2], 2700).phase === 'concluido',
    'timer delimita aquecimento, tiros e recuperação final em segundos exatos');
  ok(sandbox.__x.getElapsedRunSeconds(1000, 6000, 7) === 12,
    'timer soma tempo acumulado após pausa ao tempo corrido desde retomada');
  const badUndated = structuredClone(undatedPlan);
  badUndated.opcoes[0].duracao_segundos--;
  ok(!validateRunningPlanPayload(badUndated).ok, 'W50 rejeita duração de opção que não fecha');
  ok(sandbox.__x.renderRunSegmentsDetail(sandbox.__x.runTargetFor(DAY_DEFS[0], WEEK_DATA[5], 5, w50Date)).includes('Escolher A, B ou C'),
    'UI oferece A/B/C sem vincular a dia ou slot');
  setApprovedRunningPlan(null);
}

// Config que veio do B2 (celular do Caio) reinicia na S1 do B3 sem perder 1RM.
Storage.saveConfig({ oneRM: { squat: 150, bench: 110, deadlift: 200 }, oneRMHistory: [], currentWeek: 6, cycleId: 'B2-2026-09-28:phone' });
const mig = Storage.getConfig();
ok(mig.currentWeek === 1 && String(mig.cycleId).startsWith('B3-2026-11-09:') && mig.oneRM.squat === 150
   && mig.blocoMigratedFrom === 'B2-2026-09-28',
   'config do B2 migra para S1 do B3 preservando o 1RM');
ok(Storage.getConfig().cycleId === mig.cycleId, 'migração é determinística (mesmo cycleId em leituras seguidas)');

console.log(`\n=== ${fail ? 'FALHOU' : 'OK'}: ${fail} FAIL ===`);
process.exit(fail ? 1 : 0);
