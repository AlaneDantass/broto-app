import { test } from "node:test";
import assert from "node:assert/strict";
import { quadroResumo } from "../src/utils/quadroResumo.ts";
import { PREPARO, etapasDoProjeto, type Relato } from "../supabase/functions/_shared/guiaProjeto.ts";
import type { Projeto } from "../src/types/database.ts";

const pronto = { situacao: "concluida" as const };
const preparo = Object.fromEntries(PREPARO.map((id) => [id, pronto]));
const trilha = {
  itens: [{ id: "alinhamento" }, { id: "construcao", tarefas: [{ id: "a", titulo: "Desenhar" }, { id: "b", titulo: "Tocar" }] }, { id: "revisao" }, { id: "fechamento" }],
  fora: [],
};
const projeto = (extra: Partial<Projeto>) => ({ id: "p", titulo: "Kalimba", estado: "execucao", respostas: {}, descoberta: { trilha }, ...extra }) as Projeto;
const relato = (extra: Partial<Relato>): Relato => ({ id: "r1", etapa_id: "construcao", situacao: "feito", resumo: "x", link: null, agente: "IA", criado_em: "2026-12-29T10:00:00Z", ...extra });
const nomes = (c: { id: string }[]) => c.map((x) => x.id);

test("projeto novo mostra só o preparo, com a primeira etapa em Agora", () => {
  const q = quadroResumo(projeto({ estado: "planejamento", descoberta: {} }), []);
  assert.equal(q.preparando, true);
  assert.deepEqual(nomes(q.agora), [PREPARO[0]]);
  assert.equal(q.agora.length + q.fazer.length + q.feito.length, PREPARO.length);
});

test("na execução, o preparo sai e a etapa atual vem com a tarefa da vez", () => {
  const q = quadroResumo(projeto({ respostas: { ...preparo, alinhamento: pronto } }), [relato({ tarefa_id: "a" })]);
  assert.deepEqual(nomes(q.feito), ["alinhamento"]);
  assert.deepEqual(nomes(q.agora), ["construcao"]);
  assert.equal(q.agora[0].detalhe, "1 de 2 tarefas. Próxima: Tocar");
  const fazendo = quadroResumo(projeto({ respostas: { ...preparo, alinhamento: pronto } }), [relato({ tarefa_id: "b", situacao: "fazendo" })]);
  assert.equal(fazendo.agora[0].detalhe, "0 de 2 tarefas. Fazendo: Tocar");
  assert.deepEqual([q.prontas, q.total], [1, 4]);
});

test("etapa esperando aval fica em Agora, junto com a próxima", () => {
  const q = quadroResumo(projeto({ respostas: { ...preparo, alinhamento: pronto, construcao: pronto, fechamento: { andamento: "aval" } } }), []);
  assert.deepEqual(q.agora.map((c) => [c.id, c.detalhe]), [["revisao", ""], ["fechamento", "Esperando seu aval"]]);
});

test("etapa concluída pela IA conta como pronta", () => {
  const q = quadroResumo(projeto({ respostas: { ...preparo, alinhamento: pronto } }), [relato({})]);
  assert.deepEqual(nomes(q.feito), ["construcao", "alinhamento"]);
  assert.deepEqual(nomes(q.agora), ["revisao"]);
});

test("pulada conta como resolvida, e tudo resolvido deixa Agora vazio", () => {
  const p = projeto({});
  const respostas = Object.fromEntries(etapasDoProjeto(p.descoberta).map((e) => [e.id, pronto]));
  const q = quadroResumo({ ...p, respostas: { ...respostas, revisao: { situacao: "pulada" } } }, []);
  assert.deepEqual([q.agora.length, q.fazer.length, q.prontas], [0, 0, 4]);
  assert.equal(q.feito.find((c) => c.id === "revisao")?.detalhe, "Pulada");
});
