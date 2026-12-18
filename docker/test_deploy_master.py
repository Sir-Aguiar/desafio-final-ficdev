"""Valida o workflow deploy-master.yml e o parâmetro de projeto do deploy-vps.sh.

Uso: python3 -m unittest docker/test_deploy_master.py
"""
import pathlib
import re
import subprocess
import unittest

import yaml

RAIZ = pathlib.Path(__file__).resolve().parent.parent
WORKFLOW = RAIZ / "docker/desativados/deploy-master.yml"
DEVELOP = RAIZ / ".github/workflows/deploy-develop.yml"
SCRIPT = RAIZ / "docker/deploy-vps.sh"


def carregar(caminho):
    dados = yaml.safe_load(caminho.read_text())
    # PyYAML lê a chave `on` como True.
    dados["on"] = dados.pop(True, dados.get("on"))
    return dados


class DeployMaster(unittest.TestCase):
    def setUp(self):
        self.wf = carregar(WORKFLOW)
        self.texto = WORKFLOW.read_text()

    def test_gatilho_so_manual_sem_push(self):
        self.assertNotIn("push", self.wf["on"])
        self.assertIn("workflow_dispatch", self.wf["on"])
        self.assertEqual(self.wf["on"]["pull_request"]["branches"], ["master"])
        self.assertNotIn("docker compose --env-file \"$RUNNER_TEMP/compose-ci.env\" build", self.texto)
        self.assertNotIn("branches: [develop]", self.texto)

    def test_jobs_e_limites_de_tempo(self):
        jobs = self.wf["jobs"]
        self.assertEqual(set(jobs), {"validar", "construir", "implantar"})
        self.assertEqual(jobs["implantar"]["needs"], ["validar", "construir"])
        for job in jobs.values():
            self.assertLessEqual(job["timeout-minutes"], 15)
        # validar e construir rodam em paralelo; o caminho crítico fica <= 10 min.
        caminho = jobs["validar"]["timeout-minutes"] + jobs["implantar"]["timeout-minutes"]
        self.assertLessEqual(caminho, 20)

    def test_deploy_so_na_master_e_sem_pull_request(self):
        for nome in ("construir", "implantar"):
            condicao = self.wf["jobs"][nome]["if"]
            self.assertIn("refs/heads/master", condicao)
            self.assertIn("!= 'pull_request'", condicao)

    def test_usa_ghcr_e_projeto_configuravel(self):
        self.assertIn("ghcr.io", self.texto)
        self.assertIn("vars.MASTER_COMPOSE_PROJECT || 'ficdev-develop'", self.texto)

    def test_exige_gestor_e_ativa_modo_estrito_do_seed(self):
        self.assertIn('${GESTOR_SENHA:?', self.texto)
        self.assertIn("SEED_EXIGIR_GESTOR_SENHA=1", self.texto)
        self.assertIn("secrets.MASTER_GESTOR_SENHA", self.texto)

    def test_nao_usa_segredos_da_develop(self):
        self.assertNotRegex(self.texto, r"(secrets|vars)\.DEV_")

    def test_passa_o_projeto_ao_script_de_deploy(self):
        self.assertRegex(self.texto, r"'\$prefix' '\$COMPOSE_PROJECT'")

    def test_develop_continua_igual(self):
        develop = DEVELOP.read_text()
        self.assertIn("ficdev-develop", develop)
        self.assertIn("branches: [develop]", develop)
        self.assertEqual(carregar(DEVELOP)["on"]["push"]["branches"], ["develop"])

    def test_nao_existe_workflow_de_master_ativo(self):
        ativos = RAIZ / ".github/workflows"
        self.assertFalse((ativos / "deploy-master.yml").exists())
        self.assertEqual(sorted(p.name for p in ativos.glob("*master*")), [])
        self.assertTrue(WORKFLOW.exists())

    def test_nenhum_outro_workflow_dispara_push_na_master(self):
        for caminho in DEVELOP.parent.glob("*.yml"):
            push = carregar(caminho)["on"].get("push") or {}
            self.assertNotIn("master", push.get("branches", []), caminho.name)


class PreservaWhatsapp(unittest.TestCase):
    script = RAIZ / "docker/whatsapp-env.py"

    def completo(self, ambiente):
        import os
        env = {"PATH": os.environ["PATH"], **ambiente}
        return subprocess.run(["python3", str(self.script), "--completo"], env=env).returncode

    def test_vazio_ou_parcial_nao_reescreve(self):
        self.assertEqual(self.completo({}), 1)
        self.assertEqual(self.completo({"OPENAI_API_KEY": "x", "WA_PHONE_NUMBER_ID": "12345"}), 1)

    def test_completo_reescreve(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location("wa", self.script)
        wa = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(wa)
        ambiente = {n: "x" for n in wa.OBRIGATORIAS}
        self.assertNotIn("WA_META_REGISTRATION_PIN", wa.OBRIGATORIAS)
        self.assertEqual(self.completo(ambiente), 0)

    def test_workflow_so_envia_arquivo_quando_completo(self):
        texto = WORKFLOW.read_text()
        self.assertIn("whatsapp-env.py --completo", texto)
        self.assertIn("mantendo .env.whatsapp existente", texto)
        self.assertIn('if [[ "$enviar_whatsapp" == sim ]]', texto)


class ScriptDeploy(unittest.TestCase):
    def test_sintaxe(self):
        subprocess.run(["bash", "-n", str(SCRIPT)], check=True)

    def test_projeto_padrao_continua_develop(self):
        self.assertIn("projeto=${4:-ficdev-develop}", SCRIPT.read_text())
        self.assertNotRegex(SCRIPT.read_text(), r"--project-name ficdev-develop")

    def test_rejeita_projeto_invalido(self):
        sha = "a" * 40
        r = subprocess.run(
            ["bash", str(SCRIPT), sha, "1-1.tar.gz", "ghcr.io/x/y", "Ruim;rm"],
            capture_output=True, text=True,
        )
        self.assertEqual(r.returncode, 1)
        self.assertIn("projeto Compose inválido", r.stderr)


class SegredosCpf(unittest.TestCase):
    """Geração idempotente de CPF_CHAVE e CPF_HMAC_CHAVE no .env da VPS (só valores de teste)."""

    DOCKER_FALSO = """#!/usr/bin/env bash
# Imita `docker compose --env-file X -f - config --format json`: lê VALOR=${NOME:-} do YAML e o NOME do .env.
while [[ $# -gt 0 ]]; do [[ "$1" == --env-file ]] && envf=$2; shift; done
nome=$(grep -o '\\${[A-Z0-9_]*' | head -1 | tr -d '${')
valor=$(grep -E "^$nome=" "$envf" | tail -1 | cut -d= -f2-)
printf '{"services":{"leitura":{"environment":{"VALOR":"%s"}}}}' "$valor"
"""

    def trecho(self):
        texto = SCRIPT.read_text()
        ini = texto.index("# Gera no .env os segredos internos")
        fim = texto.index('whatsapp_atual="$root/.env.whatsapp"')
        return texto[ini:fim]

    def rodar(self, raiz, env_inicial):
        (raiz / "bin").mkdir(exist_ok=True)
        falso = raiz / "bin" / "docker"
        falso.write_text(self.DOCKER_FALSO)
        falso.chmod(0o755)
        (raiz / ".env").write_text(env_inicial)
        import os
        r = subprocess.run(
            ["bash", "-c", f'set -euo pipefail; root="{raiz}"; projeto=teste; {self.trecho()}'],
            env={"PATH": f"{raiz / 'bin'}:{os.environ['PATH']}"}, capture_output=True, text=True,
        )
        self.assertEqual(r.returncode, 0, r.stderr)
        valores = {}
        for linha in (raiz / ".env").read_text().splitlines():
            if "=" in linha:
                nome, valor = linha.split("=", 1)
                valores[nome] = valor
        return valores, r.stdout + r.stderr

    def test_gera_duas_chaves_diferentes_de_64_hex(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            valores, saida = self.rodar(pathlib.Path(d), "JWT_SECRET=x\n")
        for nome in ("CPF_CHAVE", "CPF_HMAC_CHAVE"):
            self.assertRegex(valores[nome], r"^[0-9a-f]{64}$")
            self.assertNotIn(valores[nome], saida)
        self.assertNotEqual(valores["CPF_CHAVE"], valores["CPF_HMAC_CHAVE"])

    def test_nao_sobrescreve_chaves_existentes_e_e_idempotente(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            raiz = pathlib.Path(d)
            antes = "CPF_CHAVE=" + "a" * 64 + "\nCPF_HMAC_CHAVE=" + "b" * 64 + "\n"
            valores, _ = self.rodar(raiz, antes)
            self.assertEqual(valores["CPF_CHAVE"], "a" * 64)
            self.assertEqual(valores["CPF_HMAC_CHAVE"], "b" * 64)
            primeiro = (raiz / ".env").read_text()
            valores2, _ = self.rodar(raiz, primeiro)
            self.assertEqual((raiz / ".env").read_text(), primeiro)
            self.assertEqual(valores2["CPF_CHAVE"], "a" * 64)

    def test_preenche_so_a_que_falta(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            valores, _ = self.rodar(pathlib.Path(d), "CPF_CHAVE=" + "c" * 64 + "\n")
        self.assertEqual(valores["CPF_CHAVE"], "c" * 64)
        self.assertRegex(valores["CPF_HMAC_CHAVE"], r"^[0-9a-f]{64}$")

    def test_script_lista_as_duas_chaves_e_o_compose_as_repassa(self):
        self.assertRegex(SCRIPT.read_text(), r"for segredo in [^\n]*CPF_CHAVE CPF_HMAC_CHAVE;")
        compose = (RAIZ / "compose.yaml").read_text()
        for nome in ("CPF_CHAVE", "CPF_HMAC_CHAVE", "CPF_CHAVE_VERSAO"):
            self.assertIn(f"{nome}: ${{{nome}:-", compose)


if __name__ == "__main__":
    unittest.main()
