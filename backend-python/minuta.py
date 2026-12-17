"""Minuta (PDF) da triagem enviada pelo cidadão. Nada é gravado em disco nem registrado em log."""

import os
import secrets
from datetime import UTC, date, datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import Response
from fpdf import FPDF
from pydantic import BaseModel, ConfigDict, Field

ORGAO = "Secretaria de Estado de Saúde de Mato Grosso"
AVISO = (
    "Esta minuta não é uma decisão nem um protocolo oficial da SES. É uma triagem "
    "de viabilidade: não é o pedido formal e não garante atendimento. "
    "O gestor analisa o caso e decide se é apto ou inapto."
)
LOGO = Path(__file__).parent / "assets" / "logo_govmt.png"
CUIABA = timezone(timedelta(hours=-4))

router = APIRouter()


class Solicitacao(BaseModel):
    model_config = ConfigDict(extra="forbid")

    protocolo: str = Field(min_length=1, max_length=40, pattern=r"^[A-Za-z0-9-]+$")
    cenario: str = Field(min_length=1, max_length=80)
    rotulo_indicacao: str = Field(min_length=1, max_length=80)
    indicacao: str = Field(min_length=1, max_length=60)
    municipio: str = Field(min_length=1, max_length=80)
    rotulo_detalhe: str = Field(min_length=1, max_length=80)
    detalhe: str = Field(min_length=1, max_length=120)
    motivo: str = Field(min_length=1, max_length=1000)
    nome: str = Field(min_length=1, max_length=80)
    telefone: str = Field(min_length=8, max_length=20)


def prazo_em_dias_uteis() -> int:
    valor = os.environ.get("PRAZO_ANALISE_DIAS_UTEIS", "")
    return int(valor) if valor.isdigit() and 0 < int(valor) <= 365 else 15


def somar_dias_uteis(inicio: date, dias: int) -> date:
    """Pula sábado e domingo. Feriados não são considerados."""
    dia = inicio
    while dias > 0:
        dia += timedelta(days=1)
        if dia.weekday() < 5:
            dias -= 1
    return dia


def latin1(texto: str) -> str:
    # A fonte padrão do PDF não tem emojis nem outros alfabetos.
    return texto.encode("latin-1", "replace").decode("latin-1")


class Documento(FPDF):
    def header(self) -> None:
        self.image(LOGO, x=self.l_margin, y=10, w=55)
        self.set_font("Helvetica", "B", 10)
        self.set_y(32)
        self.cell(0, 6, latin1(ORGAO), new_x="LMARGIN", new_y="NEXT")
        self.line(self.l_margin, 39, self.w - self.r_margin, 39)
        self.set_y(44)

    def footer(self) -> None:
        self.set_y(-22)
        self.line(self.l_margin, self.get_y(), self.w - self.r_margin, self.get_y())
        self.image(LOGO, x=self.l_margin, y=self.get_y() + 3, w=30)
        self.set_font("Helvetica", size=8)
        self.set_xy(self.l_margin + 35, self.get_y() + 5)
        self.cell(0, 5, latin1(f"{ORGAO} - página {self.page_no()}"), align="R")


def gerar_pdf(dados: Solicitacao, agora: datetime) -> bytes:
    hoje = agora.astimezone(CUIABA)
    dias = prazo_em_dias_uteis()
    pdf = Documento()
    pdf.set_auto_page_break(True, margin=28)
    pdf.add_page()

    def paragrafo(texto: str, estilo: str = "", tamanho: int = 11) -> None:
        pdf.set_font("Helvetica", estilo, tamanho)
        pdf.multi_cell(0, 6, latin1(texto), new_x="LMARGIN", new_y="NEXT")

    paragrafo("Minuta de triagem", "B", 15)
    paragrafo("Situação: em análise.", "B")
    pdf.ln(3)
    for rotulo, valor in (
        ("Protocolo", dados.protocolo),
        ("Data do registro", hoje.strftime("%d/%m/%Y %H:%M")),
        ("Cenário", dados.cenario),
        (dados.rotulo_indicacao, dados.indicacao),
        ("Município", dados.municipio),
        (dados.rotulo_detalhe, dados.detalhe),
        ("Motivo", dados.motivo),
        ("Nome", dados.nome),
        ("Telefone", dados.telefone),
    ):
        paragrafo(rotulo, "B", 10)
        paragrafo(valor)
    pdf.ln(3)
    limite = somar_dias_uteis(hoje.date(), dias).strftime("%d/%m/%Y")
    paragrafo(f"Prazo previsto para a análise: {dias} dias úteis, até {limite}.", "B")
    pdf.ln(3)
    paragrafo(AVISO, "I", 9)
    return bytes(pdf.output())


@router.post("/minuta")
def gerar_minuta(dados: Solicitacao, request: Request) -> Response:
    token = os.environ.get("CHATBOT_API_TOKEN", "")
    recebido = request.headers.get("authorization", "")
    if not token or not secrets.compare_digest(
        recebido.encode(), f"Bearer {token}".encode()
    ):
        raise HTTPException(status_code=401)
    return Response(
        gerar_pdf(dados, datetime.now(UTC)), media_type="application/pdf"
    )
