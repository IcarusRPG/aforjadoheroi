// Fase 4C: testes de unidade da sincronização dos saves com a nuvem, do armazém do convidado e da idade.
// Um PocketBase falso em memória (com conexão que cai) e um relógio controlado; sem navegador.
//
//   node --test scripts/nuvem.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BACKUP_MS, INTERVALO_AUTO_MS, SincroniaSaves } from '../src/nuvem/sincronia.ts';
import { IDADE_MINIMA_CONTA, calcularIdade, podeCriarConta } from '../src/nuvem/idade.ts';
import { armazemConvidado } from '../src/core/saves.ts';

/* ------------------------------ falsos ------------------------------ */

function armazenamento() {
  const m = new Map();
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    chaves: () => [...m.keys()],
  };
}

/** Nuvem falsa: um registro por (user, slot), conta envios e chamadas paralelas, pode ficar offline. */
function nuvemFalsa() {
  const n = {
    porUsuario: new Map(),
    uid: 'u1',
    offline: false,
    envios: 0,
    emCurso: 0,
    maxParalelo: 0,
    atraso: 0,
    registros() { return this.porUsuario.get(this.uid) ?? new Map(); },
    async listarSaves() {
      if (this.offline) throw Object.assign(new Error('offline'), { tipo: 'sem-conexao' });
      return [...this.registros().values()].map((s) => structuredClone(s));
    },
    async gravarSave(s) {
      this.emCurso++;
      this.maxParalelo = Math.max(this.maxParalelo, this.emCurso);
      try {
        if (this.atraso) await new Promise((r) => setTimeout(r, this.atraso));
        if (this.offline) throw Object.assign(new Error('offline'), { tipo: 'sem-conexao' });
        if (!this.porUsuario.has(this.uid)) this.porUsuario.set(this.uid, new Map());
        this.registros().set(s.slot, structuredClone(s));
        this.envios++;
      } finally {
        this.emCurso--;
      }
    },
    async apagarSave(slot) {
      if (this.offline) throw Object.assign(new Error('offline'), { tipo: 'sem-conexao' });
      this.registros().delete(slot);
    },
  };
  return n;
}

function relogio() {
  const r = {
    t: 1_000_000,
    timers: [],
    agora: () => r.t,
    temporizador: {
      definir(fn, ms) { const h = { fn, quando: r.t + ms }; r.timers.push(h); return h; },
      limpar(h) { r.timers = r.timers.filter((x) => x !== h); },
    },
    /** Avança o tempo e dispara os timers vencidos. */
    async avancar(ms) {
      r.t += ms;
      const vencidos = r.timers.filter((x) => x.quando <= r.t);
      r.timers = r.timers.filter((x) => x.quando > r.t);
      for (const v of vencidos) v.fn();
      await esperar();
    },
  };
  return r;
}

const esperar = () => new Promise((r) => setTimeout(r, 5));
const registro = (salvoEm, extra = {}) => JSON.stringify({ formato: 'forja-do-heroi-save', versaoSave: 7, meta: { salvoEm, ato: 1, parte: 1, nomeHeroi: 'Thaelion', ...extra }, jogo: {} });
const iso = (min) => new Date(Date.UTC(2026, 10, 30, 12, min)).toISOString();

function montar(o = {}) {
  const arm = o.arm ?? armazenamento();
  const nuvem = o.nuvem ?? nuvemFalsa();
  const rel = o.rel ?? relogio();
  const s = new SincroniaSaves({ uid: o.uid ?? 'u1', nuvem, arm, agora: rel.agora, temporizador: rel.temporizador });
  return { s, arm, nuvem, rel };
}

/* ------------------------------ envio ------------------------------ */

test('upsert por slot: gravar duas vezes o mesmo slot deixa um registro só, com o save mais novo', async () => {
  const { s, nuvem } = montar();
  s.gravar('manual1', registro(iso(1)));
  await s.enviar('manual1');
  s.gravar('manual1', registro(iso(2)));
  await s.enviar('manual1');
  assert.equal(nuvem.registros().size, 1);
  assert.equal(nuvem.registros().get('manual1').salvoEm, iso(2));
  assert.equal(s.estadoSlot('manual1'), 'sincronizado');
});

test('fila offline: sem conexão o slot fica pendente (guardado no armazenamento) e sobe ao voltar', async () => {
  const { s, nuvem, arm } = montar();
  nuvem.offline = true;
  s.gravar('manual2', registro(iso(3)));
  await s.enviar('manual2');
  assert.equal(s.estadoSlot('manual2'), 'pendente');
  assert.equal(s.semConexao, true);
  assert.deepEqual(JSON.parse(arm.getItem('fdg.nuvem.pendentes.u1')), { manual2: 'enviar' });
  // Outra "aba" (o jogo reaberto) lê a mesma fila e envia.
  nuvem.offline = false;
  const outra = new SincroniaSaves({ uid: 'u1', nuvem, arm, agora: () => 0, temporizador: relogio().temporizador });
  await outra.enviarPendentes();
  assert.equal(outra.estadoSlot('manual2'), 'sincronizado');
  assert.equal(nuvem.registros().get('manual2').salvoEm, iso(3));
});

test('debounce do automático: no máximo um envio a cada 30 s; mudar de parte envia na hora', async () => {
  const { s, nuvem, rel } = montar();
  s.gravar('auto', registro(iso(0)));
  await esperar();
  assert.equal(nuvem.envios, 1, 'o primeiro vai na hora');
  await rel.avancar(10_000);
  s.gravar('auto', registro(iso(1)));
  await rel.avancar(10_000);
  s.gravar('auto', registro(iso(2)));
  await esperar();
  assert.equal(nuvem.envios, 1, 'dentro dos 30 s, espera');
  assert.equal(s.estadoSlot('auto'), 'pendente');
  await rel.avancar(INTERVALO_AUTO_MS - 20_000);
  assert.equal(nuvem.envios, 2, 'aos 30 s, envia o mais novo');
  assert.equal(nuvem.registros().get('auto').salvoEm, iso(2));
  // Terminar uma parte: envia na hora, mesmo dentro dos 30 s.
  await rel.avancar(1_000);
  s.gravar('auto', registro(iso(3), { parte: 2 }));
  await esperar();
  assert.equal(nuvem.envios, 3);
});

test('manual envia na hora; nunca dois envios ao mesmo tempo para o mesmo slot', async () => {
  const { s, nuvem } = montar();
  nuvem.atraso = 30;
  s.gravar('manual1', registro(iso(1)));
  s.gravar('manual1', registro(iso(2)));
  s.gravar('manual1', registro(iso(3)));
  await s.enviarPendentes();
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(nuvem.maxParalelo, 1);
  assert.equal(nuvem.registros().get('manual1').salvoEm, iso(3));
  assert.equal(s.estadoSlot('manual1'), 'sincronizado');
});

/* ------------------------------ reconciliar ------------------------------ */

test('ao entrar: baixa o que só a nuvem tem, envia o que só o aparelho tem, iguais ficam', async () => {
  const { s, nuvem, arm } = montar();
  nuvem.porUsuario.set('u1', new Map([
    ['auto', { slot: 'auto', salvoEm: iso(5), meta: {}, data: JSON.parse(registro(iso(5))) }],
    ['manual2', { slot: 'manual2', salvoEm: iso(7), meta: {}, data: JSON.parse(registro(iso(7))) }],
  ]));
  arm.setItem('fdg.save.u1.manual1', registro(iso(6)));
  arm.setItem('fdg.save.u1.manual2', registro(iso(7)));
  const r = await s.reconciliar();
  assert.deepEqual(r.baixados, ['auto']);
  assert.deepEqual(r.enviados, ['manual1']);
  assert.deepEqual(r.conflitos, []);
  assert.equal(JSON.parse(s.ler('auto')).meta.salvoEm, iso(5));
  assert.equal(nuvem.registros().get('manual1').salvoEm, iso(6));
});

test('conflito: os dois lados diferentes; "usar o mais recente em todos" e o backup de 7 dias com desfazer', async () => {
  const { s, nuvem, arm, rel } = montar();
  nuvem.porUsuario.set('u1', new Map([
    ['manual1', { slot: 'manual1', salvoEm: iso(10), meta: {}, data: JSON.parse(registro(iso(10))) }],
    ['manual2', { slot: 'manual2', salvoEm: iso(1), meta: {}, data: JSON.parse(registro(iso(1))) }],
  ]));
  arm.setItem('fdg.save.u1.manual1', registro(iso(2)));
  arm.setItem('fdg.save.u1.manual2', registro(iso(9)));
  const r = await s.reconciliar();
  assert.equal(r.conflitos.length, 2);
  assert.equal(r.conflitos.find((c) => c.slot === 'manual1').maisRecente, 'nuvem');
  assert.equal(r.conflitos.find((c) => c.slot === 'manual2').maisRecente, 'aparelho');
  s.resolverTodosPeloMaisRecente(r.conflitos);
  await s.enviarPendentes();
  assert.equal(JSON.parse(s.ler('manual1')).meta.salvoEm, iso(10));
  assert.equal(nuvem.registros().get('manual2').salvoEm, iso(9));
  // Os perdedores ficam 7 dias em backup.
  const b = s.backups();
  assert.deepEqual(b.map((x) => [x.slot, x.origem]).sort(), [['manual1', 'aparelho'], ['manual2', 'nuvem']]);
  assert.ok(arm.getItem('fdg.save.backup.u1.manual1'));
  // Desfazer: o backup volta (e sobe); o save que estava vira o backup.
  assert.equal(s.desfazer('manual1'), true);
  await s.enviarPendentes();
  assert.equal(JSON.parse(s.ler('manual1')).meta.salvoEm, iso(2));
  assert.equal(nuvem.registros().get('manual1').salvoEm, iso(2));
  // Depois de 7 dias, os backups somem.
  rel.t += BACKUP_MS + 1;
  assert.deepEqual(s.backups(), []);
  assert.equal(arm.getItem('fdg.save.backup.u1.manual2'), null);
});

test('conflito só no automático: resolve sozinho pelo mais recente (com backup)', async () => {
  const { s, nuvem, arm } = montar();
  nuvem.porUsuario.set('u1', new Map([['auto', { slot: 'auto', salvoEm: iso(20), meta: {}, data: JSON.parse(registro(iso(20))) }]]));
  arm.setItem('fdg.save.u1.auto', registro(iso(4)));
  const r = await s.reconciliar();
  assert.deepEqual(r.conflitos, []);
  assert.equal(r.autoResolvido, 'nuvem');
  assert.equal(JSON.parse(s.ler('auto')).meta.salvoEm, iso(20));
  assert.equal(s.backups()[0].slot, 'auto');
});

test('depois de sincronizar, salvar de novo neste aparelho não vira conflito (só envia)', async () => {
  const { s, nuvem } = montar();
  s.gravar('manual1', registro(iso(1)));
  await s.enviarPendentes();
  nuvem.offline = true;
  s.gravar('manual1', registro(iso(2)));
  await s.enviarPendentes();
  nuvem.offline = false;
  const r = await s.reconciliar();
  assert.deepEqual(r.conflitos, []);
  assert.deepEqual(r.enviados, ['manual1']);
  assert.equal(nuvem.registros().get('manual1').salvoEm, iso(2));
});

test('outro aparelho: ao voltar à aba, baixa o manual mais novo da nuvem sem mexer no que está pendente', async () => {
  const { s, nuvem } = montar();
  s.gravar('manual1', registro(iso(1)));
  await s.enviarPendentes();
  nuvem.registros().set('manual1', { slot: 'manual1', salvoEm: iso(30), meta: {}, data: JSON.parse(registro(iso(30))) });
  const novos = await s.conferirNuvem();
  assert.deepEqual(novos, ['manual1']);
  assert.equal(JSON.parse(s.ler('manual1')).meta.salvoEm, iso(30));
});

/* ------------------------------ contas separadas ------------------------------ */

test('cópia local separada por conta: duas contas no mesmo navegador não veem os saves uma da outra', async () => {
  const arm = armazenamento();
  const a = montar({ arm, uid: 'ana' }).s;
  const b = montar({ arm, uid: 'bia' }).s;
  a.gravar('manual1', registro(iso(1)));
  assert.equal(b.ler('manual1'), null);
  assert.ok(arm.getItem('fdg.save.ana.manual1'));
  // Excluir a conta da Ana apaga só a cópia dela.
  b.gravar('manual2', registro(iso(2)));
  a.apagarTudoLocal();
  assert.equal(arm.getItem('fdg.save.ana.manual1'), null);
  assert.ok(arm.getItem('fdg.save.bia.manual2'));
});

test('convidado: o armazém do convidado não grava nada', () => {
  assert.equal(armazemConvidado.tipo, 'convidado');
  assert.equal(armazemConvidado.gravar('auto', registro(iso(1))), false);
  assert.equal(armazemConvidado.ler('auto'), null);
});

/* ------------------------------ idade ------------------------------ */

test('idade: calculada pela data de nascimento, com o aniversário contando no próprio dia', () => {
  const hoje = new Date(2026, 10, 30); // 30/11/2026
  assert.equal(calcularIdade('2014-11-30', hoje), 12);
  assert.equal(calcularIdade('2014-12-01', hoje), 11);
  assert.equal(calcularIdade('2000-02-29', hoje), 26);
  assert.equal(calcularIdade('2030-01-01', hoje), null, 'no futuro');
  assert.equal(calcularIdade('2014-02-30', hoje), null, 'data que não existe');
  assert.equal(calcularIdade('', hoje), null);
});

test(`idade mínima: ${IDADE_MINIMA_CONTA} anos (menor não cria conta)`, () => {
  assert.equal(IDADE_MINIMA_CONTA, 12);
  assert.equal(podeCriarConta(11), false);
  assert.equal(podeCriarConta(12), true);
  assert.equal(podeCriarConta(null), false);
});
