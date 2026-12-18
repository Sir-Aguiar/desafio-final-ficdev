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


if __name__ == "__main__":
    unittest.main()
