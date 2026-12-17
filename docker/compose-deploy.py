#!/usr/bin/env python3
"""Gera o compose.deploy.yaml a partir de `docker compose config --format json` (entrada padrão).

Uso: compose-deploy.py <sha> [prefixo] < config.json > compose.deploy.yaml
Cada serviço construído recebe a imagem `ficdev-develop/<serviço>:<sha>`. A CI constrói essas
imagens no runner e as envia à VPS, que só usa `up --no-build`. Usado pelo runner e pela VPS.
"""
import json
import sys

prefixo = sys.argv[2] if len(sys.argv) > 2 else "ficdev-develop"
services = json.load(sys.stdin)["services"]
print("services:")
for name, service in services.items():
    if service.get("build"):
        print(f"  {name}:")
        # O seed usa a imagem do backend e só roda pelo `compose run` do workflow,
        # depois das migrations e com o gestor definido nos secrets.
        imagem = "backend-node" if name == "backend-seed" else name
        print(f"    image: {prefixo}/{imagem}:{sys.argv[1]}")
        if name == "backend-seed":
            print("    profiles: [manual]")
    elif name == "redis-1":
        print(f"  {name}:")
    if name in ("postgres", "redis-1"):
        print("    ports: !reset []")
