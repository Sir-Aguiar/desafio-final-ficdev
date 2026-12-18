# Contrato de dados do CPF (Parte 11, fatia 1A), schema da T0

Escopo deste arquivo: só o contrato de dados do schema. Webhook, códigos de erro, limpeza do `chatbot_hml` e chaves Redis (F-117) entram aqui pela T1. Migration: `backend/prisma/migrations/20261229000000_titular_cpf`.

## Tabela `operacao."Titular"` (Prisma `Titular`)

| Campo | Tipo | Regra |
| --- | --- | --- |
| `id` | uuid, PK | `gen_random_uuid()` |
| `cpfCifrado` | bytea (`Bytes`) | AES-256-GCM: `iv` (12 bytes) + `tag` (16 bytes) + texto cifrado. Chave de ambiente. |
| `chaveVersao` | int, padrão 1 | Versão da chave de cifra, para troca de chave. |
| `cpfHash` | char(64), único | HMAC-SHA-256 do CPF normalizado (11 dígitos) com pepper de ambiente distinto da chave de cifra. Hexadecimal minúsculo. CHECK `^[0-9a-f]{64}$`. |
| `criadoEm`, `atualizadoEm` | timestamptz(3) | `now()`. Prisma não atualiza `atualizadoEm` sozinho: a T1 define na escrita. |

- Nenhuma coluna guarda CPF em claro, máscara ou últimos dígitos. A máscara `***.456.789-**` é calculada na leitura, decifrando.
- Índice: `Titular_cpfHash_key` (único). Única forma de achar um titular.
- Relação: `Titular.processos` (1:N com `Processo`).
- Grants: `ficdev_node` tem SELECT, INSERT, UPDATE. DELETE entra na migration da fatia 2 (apagamento).
- Variáveis de ambiente (`env.schema.ts`) são da T1: chave de cifra e pepper, obrigatórias e diferentes entre si.

## Colunas novas em `operacao."Processo"`

| Campo | Tipo | Regra |
| --- | --- | --- |
| `identificado` | boolean, padrão `false` | true em processo identificado (não anônimo, não denúncia). |
| `titularRef` | uuid, anulável, FK para `Titular.id` | `ON DELETE SET NULL`. Índice `Processo_titularRef_idx`. |
| `cpfStatus` | enum `CpfStatus`, padrão `NAO_SE_APLICA` | `INFORMADO`, `RECUSADO`, `NAO_SE_APLICA`. Nunca guarda o número. |

- CHECK `Processo_titularRef_status`: `titularRef IS NULL OR (cpfStatus = 'INFORMADO' AND identificado)`. Logo `titularRef` exige `INFORMADO` e `identificado = true`.
- Denúncia (inclusive identificada): `titularRef` nulo, `cpfStatus = NAO_SE_APLICA`. A regra de nunca gravar é da T1; o banco só impede titular sem `INFORMADO`.
- Processos antigos: continuam válidos (`identificado = false`, `titularRef` nulo, `NAO_SE_APLICA`).
- `ConteudoProcesso` e demais tabelas: sem coluna de CPF nem de titular.
- `Atendimento` não ganha vínculo: o titular chega por `Atendimento.processoId` -> `Processo.titularRef`.

## Fora desta fatia

`PedidoApagamento` e `LapideApagamento` (fatias 2 e 3, nova migration depois de `20261229000000`).
