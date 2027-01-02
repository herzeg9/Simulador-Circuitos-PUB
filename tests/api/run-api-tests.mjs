import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const wlPath = path.join(repoRoot, 'wolfram/simulador-circuitos-api-v2.wl');
const wlsPath = path.join(__dirname, 'run-wl.wls');
const casosPath = path.join(__dirname, 'casos-teoria.json');

function encontrarWolfram() {
    if (process.env.WOLFRAM_BIN && fs.existsSync(process.env.WOLFRAM_BIN)) {
        return { bin: process.env.WOLFRAM_BIN, args: ['-script', wlsPath] };
    }
    const candidatos = [
        '/opt/Wolfram/WolframEngine/15.0/Executables/wolfram',
        '/opt/Wolfram/WolframEngine/14.2/Executables/wolfram',
        '/opt/Wolfram/WolframEngine/14.1/Executables/wolfram',
        '/usr/local/bin/wolfram',
        '/usr/bin/wolfram'
    ];
    for (const c of candidatos) {
        if (fs.existsSync(c)) return { bin: c, args: ['-script', wlsPath] };
    }
    return { bin: 'wolframscript', args: ['-file', wlsPath] };
}

const outPath = path.join(os.tmpdir(), `api-teoria-out-${process.pid}.json`);
const { bin, args } = encontrarWolfram();
console.log(`Executando testes da API com: ${bin}`);
execFileSync(bin, [...args, wlPath, casosPath, outPath], { stdio: 'inherit' });

const res = JSON.parse(fs.readFileSync(outPath, 'utf8'));
fs.unlinkSync(outPath);

let ok = 0;
let falhas = 0;

function check(id, desc, cond, detalhe = '') {
    if (cond) {
        ok++;
        console.log(`  [PASS] ${id}: ${desc}`);
    } else {
        falhas++;
        console.error(`  [FAIL] ${id}: ${desc}${detalhe ? ' -> ' + detalhe : ''}`);
    }
}

function approx(actual, expected, tol = 1e-2) {
    const a = Number(actual);
    return Number.isFinite(a) && Math.abs(a - expected) <= tol;
}

function getRes(resp, local) {
    return (resp.Resultados || []).find(r => r.Local === local);
}

function getNumDc(resp, local) {
    const r = getRes(resp, local);
    if (!r) return NaN;
    if (r.ValorNumerico != null) return Number(r.ValorNumerico);
    return Number(r.Valor);
}

function getAc(resp, local) {
    const r = getRes(resp, local);
    if (!r) return { mod: NaN, fase: NaN };
    if (r.Modulo != null && r.Fase != null) return { mod: Number(r.Modulo), fase: Number(r.Fase) };
    const m = String(r.ValorNumerico || '').match(/^\s*([+-]?[\d.]+(?:e[+-]?\d+)?)\s*∠\s*([+-]?[\d.]+)\s*°?\s*$/i);
    if (!m) return { mod: NaN, fase: NaN };
    return { mod: Number(m[1]), fase: Number(m[2]) };
}

// CT1: DC VCVS
{
    const r = res.CT1;
    check('CT1', 'sem erro', !r.Erro, r.Erro);
    check('CT1', 'v1=12, v2=9, v3=27 V',
        approx(getNumDc(r, 'Nó 1'), 12) && approx(getNumDc(r, 'Nó 2'), 9) && approx(getNumDc(r, 'Nó 3'), 27),
        JSON.stringify((r.Resultados || []).map(x => [x.Local, x.Valor])));
    check('CT1', 'iR1=1.5mA, iR3=9mA, iE1=-9mA',
        approx(getNumDc(r, 'Corrente R1'), 0.0015, 1e-5) &&
        approx(getNumDc(r, 'Corrente R3'), 0.009, 1e-5) &&
        approx(getNumDc(r, 'Corrente E1'), -0.009, 1e-5));
}

// CT2: DC CCVS
{
    const r = res.CT2;
    check('CT2', 'sem erro', !r.Erro, r.Erro);
    check('CT2', 'iR1=10/7 A, v2=20/7 V',
        approx(getNumDc(r, 'Corrente R1'), 10 / 7, 1e-3) && approx(getNumDc(r, 'Nó 2'), 20 / 7, 1e-3),
        JSON.stringify((r.Resultados || []).map(x => [x.Local, x.Valor])));
}

// CT3: DC CCCS + CurrentSource [0,1]
{
    const r = res.CT3;
    check('CT3', 'sem erro', !r.Erro, r.Erro);
    check('CT3', 'v1=6.4V, v2=-2.4V, iR1=1.6A, iF1=4.8A',
        approx(getNumDc(r, 'Nó 1'), 6.4, 1e-3) &&
        approx(getNumDc(r, 'Nó 2'), -2.4, 1e-3) &&
        approx(getNumDc(r, 'Corrente R1'), 1.6, 1e-3) &&
        approx(getNumDc(r, 'Corrente F1'), 4.8, 1e-3),
        JSON.stringify((r.Resultados || []).map(x => [x.Local, x.Valor])));
}

// CT4: AC RLC série 60 Hz
{
    const r = res.CT4;
    check('CT4', 'sem erro', !r.Erro, r.Erro);
    const iR = getAc(r, 'Corrente R1');
    const v3 = getAc(r, 'Nó 3');
    check('CT4', 'I ≈ 3.124∠-20.43° A',
        approx(iR.mod, 3.124, 0.02) && approx(iR.fase, -20.43, 0.2),
        JSON.stringify(iR));
    check('CT4', 'VC ≈ 82.86∠-110.43° V',
        approx(v3.mod, 82.86, 0.2) && approx(v3.fase, -110.43, 0.2),
        JSON.stringify(v3));
}

// CT5: AC Transformer 2:1
{
    const r = res.CT5;
    check('CT5', 'sem erro', !r.Erro, r.Erro);
    const ip = getAc(r, 'Corrente T1_p');
    const is_ = getAc(r, 'Corrente T1_s');
    const v2 = getAc(r, 'Nó 2');
    const v3 = getAc(r, 'Nó 3');
    check('CT5', 'Vp≈109.09V, Vs≈54.55V, |Ip|≈2.727A, |Is|≈5.455A (fase ±180°)',
        approx(v2.mod, 1200 / 11, 0.1) &&
        approx(v3.mod, 600 / 11, 0.1) &&
        approx(ip.mod, 30 / 11, 0.02) &&
        approx(is_.mod, 60 / 11, 0.02) &&
        approx(Math.abs(is_.fase), 180, 0.5),
        JSON.stringify({ v2, v3, ip, is_ }));
}

// CT6: Autotransformador (Bug C1)
{
    const r = res.CT6;
    check('CT6', 'sem erro', !r.Erro, r.Erro);
    const v2 = getNumDc(r, 'Nó 2');
    const ip = getNumDc(r, 'Corrente T1_p');
    const is_ = getNumDc(r, 'Corrente T1_s');
    const iV1 = getNumDc(r, 'Corrente V1');
    check('CT6', 'v2=20/3 V, ip=4/9 A, is=-2/9 A, iV1=-4/9 A (conservação de potência)',
        approx(v2, 20 / 3, 1e-3) &&
        approx(ip, 4 / 9, 1e-3) &&
        approx(is_, -2 / 9, 1e-3) &&
        approx(iV1, -4 / 9, 1e-3),
        JSON.stringify({ v2, ip, is_, iV1 }));
}

// CT7: Domínio s — RC com vC(0-) = 4 V
{
    const r = res.CT7;
    check('CT7', 'sem erro', !r.Erro, r.Erro);
    const v2 = getRes(r, 'Nó 2');
    check('CT7', 'ordem=1, estável, polo=-2, tau=0.5',
        r.Caracteristica?.Ordem === 1 &&
        r.Caracteristica?.Estabilidade === 'estável' &&
        r.Caracteristica?.Estavel === true &&
        approx(r.Caracteristica?.Polos?.[0]?.Re, -2, 1e-3) &&
        approx(r.Caracteristica?.ConstantesDeTempo?.[0]?.ValorNumerico, 0.5, 1e-3));
    const am = v2?.Tempo?.Amostras || [];
    check('CT7', 'v2(0)=4 V e v2(t) converge para 10 V',
        am.length > 0 && approx(am[0][1], 4, 0.05) && approx(am[am.length - 1][1], 10, 0.1),
        JSON.stringify([am[0], am[am.length - 1]]));
    // Verifica também Bug A3 (texto do Passo 8)
    const p8 = (r.Passos || []).find(p => String(p.Titulo || '').startsWith('8.'));
    check('A3', 'Passo 8 usa "parte imprópria" e não "parte própria"',
        p8 && String(p8.Texto).includes('parte imprópria') && !String(p8.Texto).includes('parte própria'),
        p8?.Texto?.slice(0, 260));
}

// CT8: Domínio s — RL com iL(0-) = 5 A
{
    const r = res.CT8;
    check('CT8', 'sem erro', !r.Erro, r.Erro);
    const iL = getRes(r, 'Corrente L1');
    const v2 = getRes(r, 'Nó 2');
    const amI = iL?.Tempo?.Amostras || [];
    const amV = v2?.Tempo?.Amostras || [];
    check('CT8', 'iL(0)=5 A -> 3 A e v2(0)=-8 V -> 0 V',
        amI.length > 0 && approx(amI[0][1], 5, 0.05) && approx(amI[amI.length - 1][1], 3, 0.1) &&
        amV.length > 0 && approx(amV[0][1], -8, 0.05) && approx(amV[amV.length - 1][1], 0, 0.1),
        JSON.stringify({ i0: amI[0], iEnd: amI[amI.length - 1], v0: amV[0], vEnd: amV[amV.length - 1] }));
}

// CT9: Domínio s — RLC 2ª ordem subamortecido + CIs
{
    const r = res.CT9;
    check('CT9', 'sem erro', !r.Erro, r.Erro);
    const car = r.Caracteristica || {};
    check('CT9', 'ordem=2, estável, subamortecido, polos -1±2j',
        car.Ordem === 2 &&
        car.Estabilidade === 'estável' &&
        car.Regime === 'subamortecido' &&
        approx(car.Polos?.[0]?.Re, -1, 1e-3) &&
        approx(Math.abs(car.Polos?.[0]?.Im), 2, 1e-3),
        JSON.stringify(car.Polos));
    const am = getRes(r, 'Nó 3')?.Tempo?.Amostras || [];
    check('CT9', 'vC(0)=2 V e converge para 10 V',
        am.length > 0 && approx(am[0][1], 2, 0.05) && approx(am[am.length - 1][1], 10, 0.2));
}

// CT10: Domínio s — RLC criticamente amortecido (polo duplo s=-2)
{
    const r = res.CT10;
    check('CT10', 'sem erro', !r.Erro, r.Erro);
    const car = r.Caracteristica || {};
    check('CT10', 'ordem=2, estável, criticamente amortecido, polo -2 mult=2',
        car.Ordem === 2 &&
        car.Estabilidade === 'estável' &&
        car.Regime === 'criticamente amortecido' &&
        car.Polos?.length === 1 &&
        approx(car.Polos[0].Re, -2, 1e-3) &&
        car.Polos[0].Multiplicidade === 2,
        JSON.stringify(car.Polos));
    const iL = getRes(r, 'Corrente L1');
    const iLExpr = String(iL?.Tempo?.Expressao || '').replace(/\s+/g, '');
    check('CT10', 'iL(t) = 10*t*e^{-2t}',
        iLExpr.includes('10*t') && (iLExpr.includes('E^(-2*t)') || iLExpr.includes('/E^(2*t)')),
        iL?.Tempo?.Expressao);
}

// CT11: Domínio s — LC sem perdas (Bug A2)
{
    const r = res.CT11;
    check('CT11', 'sem erro', !r.Erro, r.Erro);
    const car = r.Caracteristica || {};
    check('CT11', 'ordem=2, não amortecido, Estabilidade="marginalmente estável", polos ±2j',
        car.Ordem === 2 &&
        car.Regime === 'não amortecido' &&
        car.Estabilidade === 'marginalmente estável' &&
        car.Estavel === false &&
        car.Polos?.length === 2 &&
        approx(car.Polos[0].Re, 0, 1e-6) &&
        approx(Math.abs(car.Polos[0].Im), 2, 1e-3),
        JSON.stringify({ Estabilidade: car.Estabilidade, Estavel: car.Estavel, Regime: car.Regime, Polos: car.Polos }));
    const v2 = getRes(r, 'Nó 2');
    check('CT11', 'vC(t) = 5*Cos[2*t]',
        String(v2?.Tempo?.Expressao || '').replace(/\s+/g, '') === '5*Cos[2*t]',
        v2?.Tempo?.Expressao);
}

// CT12: Domínio s — Impulso simbólico (Bug C2)
{
    const r = res.CT12;
    check('CT12', 'sem erro', !r.Erro, r.Erro);
    const iV1 = getRes(r, 'Corrente V1');
    const imp = String(iV1?.Tempo?.Impulso || '').replace(/\s+/g, '');
    const expr = String(iV1?.Tempo?.Expressao || '').replace(/\s+/g, '');
    check('CT12', 'Impulso de iV1(t) tem peso -4*A (e NÃO -8*A)',
        imp.includes('4') && !imp.includes('8') && imp.includes('DiracDelta[t]'),
        `Impulso=${imp} | Expr=${expr}`);
}

// A1: Integrador simples (s=0, mult 1 -> ordem 1, marginalmente estável)
{
    const r = res.A1_integrador;
    const car = r.Caracteristica || {};
    check('A1_integrador', 'ordem=1, polo em s=0 (mult 1), marginalmente estável',
        !r.Erro &&
        car.Ordem === 1 &&
        car.Estabilidade === 'marginalmente estável' &&
        car.Estavel === false &&
        car.Polos?.length === 1 &&
        approx(car.Polos[0].Re, 0, 1e-9) &&
        approx(car.Polos[0].Im, 0, 1e-9) &&
        car.Polos[0].Multiplicidade === 1,
        JSON.stringify(car));
}

// A1+A2: Integrador duplo (s=0, mult 2 -> ordem 2, instável)
{
    const r = res.A1_integrador_duplo;
    const car = r.Caracteristica || {};
    check('A1_integrador_duplo', 'ordem=2, polo duplo em s=0 (mult 2), instável',
        !r.Erro &&
        car.Ordem === 2 &&
        car.Estabilidade === 'instável' &&
        car.Estavel === false &&
        car.Polos?.length === 1 &&
        approx(car.Polos[0].Re, 0, 1e-9) &&
        car.Polos[0].Multiplicidade === 2,
        JSON.stringify(car));
}

// A4: Ciclo CCCS F1 -> F2 -> F1
{
    const r = res.A4_ciclo_cccs;
    check('A4_ciclo_cccs', 'resolve sem estouro de recursão e produz Passos',
        !r.Erro && Array.isArray(r.Passos) && r.Passos.length >= 8,
        r.Erro || `Passos=${r.Passos?.length}`);
}

// A5: Validações de zero
for (const [id, palavra] of [
    ['A5_R_zero_S', 'resistor'],
    ['A5_C_zero_AC', 'capacitor'],
    ['A5_freq_zero_AC', 'frequência'],
    ['A5_razao_zero_DC', 'transformador']
]) {
    const r = res[id];
    check(id, `retorna Erro em português mencionando "${palavra}"`,
        typeof r.Erro === 'string' && r.Erro.toLowerCase().includes(palavra),
        JSON.stringify(r).slice(0, 200));
}

console.log(`\nResumo API: ${ok} passaram, ${falhas} falharam.`);
process.exit(falhas > 0 ? 1 : 0);
