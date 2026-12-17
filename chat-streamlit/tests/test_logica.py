import unittest

import logica

UUID = "3f2c8e0a-9b1d-4c6e-8a7f-1d2e3f4a5b6c"


class Logica(unittest.TestCase):
    def test_categoria_do_anexo(self):
        self.assertEqual(logica.categoria_do_anexo("image/png"), "IMAGEM")
        self.assertEqual(logica.categoria_do_anexo("audio/ogg"), "AUDIO")
        self.assertEqual(logica.categoria_do_anexo("video/mp4"), "VIDEO")
        self.assertIsNone(logica.categoria_do_anexo("application/pdf"))
        self.assertIsNone(logica.categoria_do_anexo(None))

    def test_ip_valido_do_proxy(self):
        self.assertEqual(logica.ip_do_cidadao({"X-Real-IP": "203.0.113.7"}), "203.0.113.7")
        self.assertEqual(logica.ip_do_cidadao({"X-Forwarded-For": "203.0.113.8, 10.0.0.1"}), "203.0.113.8")
        self.assertIsNone(logica.ip_do_cidadao({"X-Real-IP": "nao-e-ip\r\nX-Outro: 1"}))
        self.assertIsNone(logica.ip_do_cidadao({}))

    def test_historico_so_texto_e_no_maximo_30(self):
        mensagens = [{"a": "c", "t": f"m{i}", "m": False} for i in range(40)]
        sid, itens = logica.historico_valido({"sid": UUID, "mensagens": mensagens})
        self.assertEqual(sid, UUID)
        self.assertEqual(len(itens), 30)
        self.assertEqual(itens[-1]["t"], "m39")

    def test_historico_invalido(self):
        self.assertIsNone(logica.historico_valido(None))
        self.assertIsNone(logica.historico_valido({"sid": "abc", "mensagens": [{"a": "c", "t": "x"}]}))
        self.assertIsNone(logica.historico_valido({"sid": UUID, "mensagens": [{"a": "x", "t": "x"}]}))
        self.assertIsNone(logica.historico_valido({"sid": UUID, "mensagens": []}))

    def test_exibivel_preserva_quebras(self):
        self.assertEqual(logica.exibivel("a\nb"), "a  \nb")

    def test_protocolo(self):
        self.assertTrue(logica.tem_protocolo("Registrado. Protocolo: MT-AB12"))
        self.assertFalse(logica.tem_protocolo("sem protocolo"))


if __name__ == "__main__":
    unittest.main()
