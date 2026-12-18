"""Relatório gerencial construído exclusivamente com a versão salva."""
from collections import Counter
from datetime import datetime
import os
import secrets

from fastapi import APIRouter, HTTPException, Request, Response
from fpdf.fonts import FontFace
from pydantic import BaseModel, Field

from minuta import Documento, CUIABA, latin1

router = APIRouter()

BRANCO = (255, 255, 255)
TEXTO = (20, 33, 44)
MARINHO = (10, 46, 73)
AZUL = (16, 67, 94)


class Relatorio(BaseModel):
    pacote: dict
    texto: str = Field(max_length=30000)
    versao: int
    previa: bool


def rotulo(valor):
    return valor.replace("_", " ").capitalize()


def gerar_pdf(dados: Relatorio):
    p = dados.pacote
    linhas = p.get("linhas", [])
    pdf = Documento()
    pdf.set_auto_page_break(True, margin=28)
    pdf.add_page()

    def escrever(texto, tamanho=10, forte=False):
        pdf.set_text_color(*(MARINHO if forte else TEXTO))
        pdf.set_font("Helvetica", "B" if forte else "", tamanho)
        pdf.multi_cell(0, 6, latin1(texto), new_x="LMARGIN", new_y="NEXT")

    def titulo(nome):
        if pdf.will_page_break(32):
            pdf.add_page()
        pdf.ln(4)
        escrever(nome, 12, True)

    def data(valor):
        if not valor:
            return "sem registros"
        return datetime.fromisoformat(valor).astimezone(CUIABA).strftime("%d/%m/%Y %H:%M")

    def tabela(colunas, valores, larguras, escura=False):
        # O FPDF usa a cor de preenchimento atual como fundo das células.
        with pdf.local_context():
            pdf.set_font("Helvetica", size=11)
            pdf.set_fill_color(*(AZUL if escura else BRANCO))
            pdf.set_text_color(*(BRANCO if escura else TEXTO))
            pdf.set_draw_color(*(BRANCO if escura else MARINHO))
            cabecalho = FontFace(emphasis="B", color=BRANCO, fill_color=MARINHO)
            with pdf.table(line_height=8, text_align="LEFT", padding=(0, 2),
                           headings_style=cabecalho, col_widths=larguras) as tab:
                for itens in [colunas, *valores]:
                    linha = tab.row()
                    for valor in itens:
                        linha.cell(latin1(str(valor)))

    escrever("Minuta gerencial | Visão geral", 16, True)
    estado = "PRÉVIA - SEM VALOR DE PUBLICAÇÃO" if dados.previa else "APROVADA"
    escrever(f"{estado} | Versão {dados.versao}", 10, True)
    periodo = p["periodo"]
    escrever(f"Período: {periodo['inicio']} a {periodo['fim']} | America/Cuiaba")
    filtros = p["filtros"]
    for campo in ("categorias", "situacoes"):
        lista = filtros.get(campo) or []
        if campo == "categorias" and filtros.get("categoria"):
            lista = [filtros["categoria"]]
        escrever(("Categorias" if campo == "categorias" else "Situações") +
                 ": " + (", ".join(map(rotulo, lista)) or "Todas"))
    v = p["versaoDados"]
    escrever(f"Extração: {data(v['extraidoEm'])} | Último evento: {data(v['ultimoEventoEm'])}")
    escrever("Indicadores: " + p.get("versaoIndicadores", "versão anterior"))
    titulo("Resumo gerencial")
    escrever(dados.texto)
    titulo("Indicadores e amostras")
    tabela(["Indicador", "Valor", "Amostra"], [
        [i["nome"], "Sem dados" if i["valor"] is None else
         str(i["valor"]).replace(".", ",")+" "+i["unidade"], i["n"] if i["n"] is not None else "-"]
        for i in p["indicadores"]], [5, 3, 2])
    if not linhas:
        escrever("Sem séries disponíveis nesta versão.")
        return bytes(pdf.output())

    def grafico(nome, contagens):
        titulo(nome)
        if not contagens:
            escrever("Sem dados.")
            return
        maior = max(contagens.values()) or 1
        for chave, valor in sorted(contagens.items()):
            if pdf.will_page_break(9):
                pdf.add_page()
                titulo(nome + " (continuação)")
            pdf.set_font("Helvetica", size=11)
            pdf.set_text_color(*TEXTO)
            pdf.cell(105, 7, latin1(chave))
            with pdf.local_context():
                pdf.set_fill_color(*AZUL)
                pdf.rect(pdf.get_x(), pdf.get_y()+1, 60*valor/maior, 5, "F")
            pdf.cell(0, 7, str(valor), align="R", new_x="LMARGIN", new_y="NEXT")

    fluxo, situacoes, atendimentos = Counter(), Counter(), Counter()
    servicos, fila = Counter(), Counter()
    for item in linhas:
        grupo, eixo, serie, valor = (item[k] for k in ("grupo", "eixo", "serie", "valor"))
        if grupo == "fluxo":
            servicos[eixo, serie] += valor
            if serie != "REABERTURA":
                fluxo[item["semana"]+" / "+rotulo(serie)] += valor
        elif grupo == "fila":
            situacoes[rotulo(serie)] += valor
            if serie not in ("ENCERRADO", "RESPONDIDO"):
                fila[rotulo(eixo), rotulo(serie)] += valor
        elif grupo == "atendimento":
            atendimentos[rotulo(item["categoria"])+" / "+rotulo(serie)] += valor
    pdf.add_page()
    grafico("Evolução semanal de aberturas e conclusões", fluxo)
    grafico("Processos por situação atual", situacoes)
    grafico("Atendimentos por categoria e desfecho", atendimentos)
    titulo("Eventos por serviço")
    eventos = ["ABERTURA", "RESPONDIDO", "ENCERRADO", "REABERTURA"]
    tabela(["Serviço", "Abertos", "Respondidos", "Encerrados", "Reabertos"],
           [[s]+[servicos[s, e] for e in eventos] for s in sorted({k[0] for k in servicos})],
           [3, 3, 4, 4, 4])
    titulo("Fila atual por situação e setor")
    tabela(["Setor", "Situação", "Processos"], [[a,b,n] for (a,b),n in sorted(fila.items())],
           [4, 5, 2], escura=True)
    return bytes(pdf.output())


@router.post("/minuta-gerencial")
def renderizar(dados: Relatorio, request: Request):
    token = os.environ.get("CHATBOT_API_TOKEN", "")
    if not token or not secrets.compare_digest(
        request.headers.get("authorization", "").encode(), f"Bearer {token}".encode()
    ):
        raise HTTPException(status_code=401)
    return Response(gerar_pdf(dados), media_type="application/pdf")
