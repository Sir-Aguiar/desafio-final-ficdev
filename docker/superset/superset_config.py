import os

from sqlalchemy.engine import URL

SECRET_KEY = os.environ["SUPERSET_SECRET_KEY"]
if len(SECRET_KEY) < 32:
    raise RuntimeError("Preencha SUPERSET_SECRET_KEY com pelo menos 32 caracteres.")

SQLALCHEMY_DATABASE_URI = URL.create(
    "postgresql+psycopg2",
    username="ficdev_superset",
    password=os.environ["SUPERSET_DB_PASSWORD"],
    host="postgres",
    port=5432,
    database="ficdev_superset",
).render_as_string(hide_password=False)

# Interface e formatos em português do Brasil.
BABEL_DEFAULT_LOCALE = "pt_BR"
LANGUAGES = {
    "pt_BR": {"flag": "br", "name": "Português (Brasil)"},
    "en": {"flag": "us", "name": "English"},
}
# Números: 1.234,5 e 72,7%.
D3_FORMAT = {
    "decimal": ",",
    "thousands": ".",
    "grouping": [3],
    "currency": ["R$ ", ""],
}
# Datas: dias e meses em português, data como dd/mm/aaaa.
D3_TIME_FORMAT = {
    "dateTime": "%A, %e de %B de %Y. %X",
    "date": "%d/%m/%Y",
    "time": "%H:%M:%S",
    "periods": ["AM", "PM"],
    "days": ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"],
    "shortDays": ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"],
    "months": ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho",
               "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"],
    "shortMonths": ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set",
                    "Out", "Nov", "Dez"],
}

# ---------------------------------------------------------------------------
# Incorporação dos painéis no sistema (iframe com token de convidado).
# ---------------------------------------------------------------------------
FEATURE_FLAGS = {"EMBEDDED_SUPERSET": True}

# Perfil de quem vê o painel dentro do sistema (criado por provisionar_painel.py).
GUEST_ROLE_NAME = "Painel incorporado"
GUEST_TOKEN_JWT_SECRET = os.environ.get("SUPERSET_GUEST_TOKEN_SECRET", "")
if len(GUEST_TOKEN_JWT_SECRET) < 32:
    raise RuntimeError("Preencha SUPERSET_GUEST_TOKEN_SECRET com pelo menos 32 caracteres.")
GUEST_TOKEN_JWT_EXP_SECONDS = 300

# Endereços do sistema autorizados a mostrar os painéis em iframe.
_ORIGENS_PAINEL = [
    origem.strip()
    for origem in os.environ.get("SUPERSET_EMBED_ORIGINS", "http://localhost:3000").split(",")
    if origem.strip()
]
_FONTES = ["fonts.googleapis.com", "fonts.gstatic.com", "use.typekit.net", "use.typekit.com"]
TALISMAN_CONFIG = {
    "content_security_policy": {
        "base-uri": ["'self'"],
        "default-src": ["'self'"],
        "img-src": ["'self'", "blob:", "data:"],
        "worker-src": ["'self'", "blob:"],
        "connect-src": ["'self'"],
        "object-src": "'none'",
        "style-src": ["'self'", "'unsafe-inline'", *[f"https://{d}" for d in _FONTES]],
        "font-src": ["'self'", *[f"https://{d}" for d in _FONTES]],
        "script-src": ["'self'", "'strict-dynamic'"],
        # Quem pode mostrar o Superset em iframe: ele mesmo e o sistema.
        "frame-ancestors": ["'self'", *_ORIGENS_PAINEL],
    },
    "content_security_policy_nonce_in": ["script-src"],
    # O controle de iframe fica com o frame-ancestors acima.
    "frame_options": None,
    "force_https": False,
    "session_cookie_secure": False,
}

# Paleta dos painéis, na identidade do sistema: azul da MTI com amarelo e laranja
# de contraste. Validada em todos os pares (daltonismo e visão normal); ordem fixa.
# As cores por rótulo (desfecho, situação, setor) ficam no json_metadata de cada
# painel, iguais nos quatro.
EXTRA_CATEGORICAL_COLOR_SCHEMES = [
    {
        "id": "simt",
        "label": "SIMT",
        "description": "Paleta do Saúde Integrada MT",
        "isDefault": True,
        "colors": ["#0048B6", "#F2A600", "#6AA6F0", "#E8590C", "#8A63D2"],
    }
]
