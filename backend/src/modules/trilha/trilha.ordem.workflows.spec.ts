import { readFileSync, readdirSync } from 'node:fs';

const RAIZ = new URL('../../../../n8n/workflows/', import.meta.url);

type No = { name: string; position: [number, number] };
type Workflow = {
  nodes: No[];
  connections: Record<string, { main: { node: string }[][] }>;
};

// No n8n (executionOrder v1) o sub-workflow devolve a saída do ÚLTIMO nó executado e
// os ramos rodam de cima para baixo. Um nó "Trilha" abaixo do ramo principal passa a
// ser o último e devolve ao chamador a resposta dele (erro/timeout), derrubando o
// WF-01 com 503. Por isso o nó de trilha em paralelo fica acima dos irmãos.
describe('ordem de execução dos nós de trilha nos workflows n8n', () => {
  for (const arquivo of readdirSync(RAIZ).filter((f) => f.endsWith('.json'))) {
    it(`${arquivo}: nó de trilha em paralelo fica acima dos irmãos`, () => {
      const w = JSON.parse(readFileSync(new URL(arquivo, RAIZ), 'utf8')) as Workflow;
      const y = new Map(w.nodes.map((n) => [n.name, n.position[1]]));
      for (const saida of Object.values(w.connections).flatMap((c) => c.main)) {
        const trilhas = saida.filter((d) => d.node.startsWith('Trilha '));
        const irmaos = saida.filter((d) => !d.node.startsWith('Trilha '));
        if (!irmaos.length) continue;
        for (const t of trilhas)
          for (const i of irmaos)
            expect(y.get(t.node)!, `${t.node} deve ficar acima de ${i.node}`).toBeLessThan(
              y.get(i.node)!,
            );
      }
    });
  }
});
