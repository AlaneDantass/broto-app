// Roda o comando que a página "Conectar minha IA" mostra, em um terminal de verdade, contra um Broto simulado.
// Uso: node testes/instalar.mjs <bash|zsh|powershell|pwsh|cmd> <origem do pacote>
import { spawn } from "node:child_process";
import http from "node:http";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [terminal, origem] = process.argv.slice(2);
const pasta = mkdtempSync(join(tmpdir(), "broto pacote ")); // com espaço, como em pastas de usuário reais
const ambiente = { ...process.env, CLAUDE_CONFIG_DIR: join(pasta, "claude") };
const vistos = new Set();

const servidor = http.createServer(async (req, res) => {
  let corpo = "";
  for await (const parte of req) corpo += parte;
  const codigo = req.headers.authorization?.replace("Bearer ", "");
  if (!codigo?.startsWith("brt_")) return res.writeHead(401).end();
  vistos.add(codigo);
  if (req.method !== "POST") return res.writeHead(405).end();
  const { id, method, params } = JSON.parse(corpo);
  if (id === undefined) return res.writeHead(202).end();
  const result =
    method === "initialize"
      ? { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "broto-simulado", version: "1" } }
      : method === "tools/list" ? { tools: [] } : {};
  res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id, result }));
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const endereco = `http://127.0.0.1:${servidor.address().port}/functions/v1/broto-mcp`;

const TERMINAIS = {
  bash: ["sh", (f) => ["bash", [f]]],
  zsh: ["sh", (f) => ["zsh", [f]]],
  powershell: ["ps1", (f) => ["powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", f]]],
  pwsh: ["ps1", (f) => ["pwsh", ["-NoProfile", "-File", f]]],
  cmd: ["cmd", (f) => ["cmd", ["/d", "/c", f]]],
};
const [extensao, comoRodar] = TERMINAIS[terminal];

/** Escreve a linha em um arquivo e roda no terminal escolhido, para as aspas serem lidas por ele. */
const rodar = (linha) =>
  new Promise((ok) => {
    const arquivo = join(pasta, `comando.${extensao}`);
    writeFileSync(arquivo, extensao === "cmd" ? `@echo off\r\n${linha}\r\n` : `${linha}\n`);
    const [programa, args] = comoRodar(arquivo);
    const p = spawn(programa, args, { env: ambiente, stdio: ["ignore", "pipe", "pipe"], timeout: 120_000 });
    let saida = "";
    p.stdout.on("data", (d) => (saida += d));
    p.stderr.on("data", (d) => (saida += d));
    p.on("error", (e) => ok({ codigo: -1, saida: e.message }));
    p.on("close", (codigo) => ok({ codigo, saida }));
  });

let falhas = 0;
const conferir = (nome, certo, detalhe) => {
  console.log(`${certo ? "ok   " : "FALHA"} [${terminal}] ${nome}`);
  if (!certo) { falhas++; console.log(detalhe); }
};
// Igual ao comando da página, em src/components/ConexaoIA.tsx do Broto.
const comando = (codigo) =>
  `claude plugin install broto --marketplace "${origem}" --config "endereco=${endereco}" --config "codigo=${codigo}"`;

for (const [vez, codigo] of [["instala", "brt_primeiro"], ["troca o código", "brt_segundo"]]) {
  const r = await rodar(comando(codigo));
  conferir(`${vez}: comando termina bem`, r.codigo === 0, r.saida);
  const m = await rodar("claude mcp list");
  conferir(`${vez}: conecta ao Broto`, /broto.*Connected/i.test(m.saida), m.saida);
  conferir(`${vez}: usa o código certo`, vistos.has(codigo), [...vistos].join(", "));
  vistos.clear();
}
const d = await rodar("claude plugin details broto@broto-pacote");
conferir("traz as 5 skills", /Skills \(5\)/.test(d.saida), d.saida);
servidor.close();
servidor.closeAllConnections();
process.exit(falhas ? 1 : 0);
