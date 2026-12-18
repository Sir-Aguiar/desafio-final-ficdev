"""CPF no chat web: nunca em claro no histórico, no localStorage nem em chamadas st.*."""

import json
import re
import unittest
from pathlib import Path
from unittest import mock

import cliente
import logica
from test_app import SID, Entrada, abrir, digitar, textos, tela

CASOS = json.loads(
    (Path(__file__).resolve().parents[2] / "backend/src/modules/titular/cpf-casos.json").read_text(encoding="utf-8")
)
CPF = "529.982.247-25"
MASCARA = "***.***.***-25"


def sem_cpf(valor) -> bool:
    return not re.search(r"(?<!\d)\d{3}[.\s-]?\d{3}[.\s-]?\d{3}[.\s-]?\d{2}(?!\d)", str(valor))


class Tabela(unittest.TestCase):
    def test_validos_da_tabela(self):
        for caso in CASOS["validos"]:
            with self.subTest(caso["entrada"]):
                self.assertTrue(logica.cpf_valido(caso["entrada"]))
                self.assertEqual(logica.mascarar_cpf(caso["entrada"].strip()), f"***.***.***-{caso['digitos'][9:]}")

    def test_invalidos_da_tabela(self):
        for caso in CASOS["invalidos"]:
            with self.subTest(caso["entrada"]):
                self.assertFalse(logica.cpf_valido(caso["entrada"]))
                if re.fullmatch(r"\d{3}[.\s-]?\d{3}[.\s-]?\d{3}[.\s-]?\d{2}", caso["entrada"].strip()):
                    self.assertEqual(logica.mascarar_cpf(caso["entrada"].strip()), "[CPF]")

    def test_texto_sem_cpf_nao_muda(self):
        texto = "Protocolo MT-4F2A, telefone 99999-8888, 192"
        self.assertEqual(logica.mascarar_cpf(texto), texto)

    def test_variacoes_de_separador_da_tabela_comum(self):
        for caso in CASOS["mascaramento"]["casos"]:
            with self.subTest(caso):
                saida = logica.mascarar_cpf(f"veja {caso} ok")
                self.assertIn(MASCARA, saida)
                self.assertFalse(re.search(r"\d{3}", saida.replace(MASCARA, "")), saida)

    def test_telefone_protocolo_e_data_nao_mudam(self):
        # O Streamlit é mais conservador que o backend: 3+3+3+2 dígitos que não fecham viram [CPF] na tela.
        for caso in [c for c in CASOS["preservar"]["casos"] if c != "529.982.247-26"]:
            with self.subTest(caso):
                self.assertEqual(logica.mascarar_cpf(caso), caso)

    def test_cpf_no_meio_da_frase(self):
        self.assertEqual(logica.mascarar_cpf(f"meu cpf é {CPF}, ok"), f"meu cpf é {MASCARA}, ok")


class Historico(unittest.TestCase):
    def test_restauracao_sanea_cpf_antigo(self):
        dado = {"sid": SID, "mensagens": [{"a": "c", "t": f"cpf {CPF}", "m": False}, {"a": "c", "t": "12345678900", "m": False}]}
        _, msgs = logica.historico_valido(dado)
        self.assertEqual([m["t"] for m in msgs], [f"cpf {MASCARA}", "[CPF]"])

    def test_tela_restaurada_nao_mostra_cpf_nem_regrava(self):
        lido = {"bloqueado": False, "dado": {"sid": SID, "ocioso_ms": 1, "mensagens": [{"a": "c", "t": CPF, "m": False}]}}
        with tela(lido) as gravar:
            at = abrir()
        self.assertIn(MASCARA, textos(at))
        self.assertTrue(all(sem_cpf(t) for t in textos(at)))
        self.assertTrue(sem_cpf(json.dumps(gravar.call_args.args[0])))


class Envio(unittest.TestCase):
    def test_cpf_vai_ao_backend_mas_nao_ao_historico_nem_ao_localstorage_nem_a_st(self):
        chamadas = []
        with tela() as gravar, digitar(None, Entrada(CPF)), mock.patch(
            "cliente.enviar", return_value=cliente.Resposta(f"CPF terminado em 25. Eco: {CPF}")
        ) as enviar:
            at = abrir()
            at.run()
        self.assertEqual(enviar.call_args.args[2], CPF)  # o backend interpreta a etapa cpf
        self.assertEqual([m["t"] for m in at.session_state.mensagens], [MASCARA, f"CPF terminado em 25. Eco: {MASCARA}"])
        self.assertTrue(sem_cpf(json.dumps(gravar.call_args.args[0])))
        todos = textos(at) + [e.value for e in at.error] + [c.value for c in at.caption] + [w.value for w in at.warning]
        self.assertTrue(all(sem_cpf(t) for t in todos))
        self.assertIn(MASCARA, textos(at))
        self.assertEqual(chamadas, [])

    def test_erro_do_backend_nao_ecoa_cpf(self):
        with tela(), digitar(None, Entrada(CPF)), mock.patch(
            "cliente.enviar", side_effect=cliente.Falha(cliente.FALHA_PADRAO)
        ):
            at = abrir()
            at.run()
        self.assertTrue(all(sem_cpf(e.value) for e in at.error))
        self.assertTrue(all(sem_cpf(t) for t in textos(at)))
        self.assertTrue(sem_cpf(json.dumps(at.session_state.mensagens)))

    def test_aviso_de_privacidade_cita_cpf(self):
        with tela():
            at = abrir()
        aviso = " ".join(c.value for c in at.caption)
        self.assertIn("CPF", aviso)
        self.assertIn("denúncia", aviso)
        self.assertIn("IA", aviso)
        self.assertIn("cifrado", aviso)


if __name__ == "__main__":
    unittest.main()
