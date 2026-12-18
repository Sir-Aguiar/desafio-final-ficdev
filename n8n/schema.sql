\set ON_ERROR_STOP on
BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ficdev_chatbot') THEN
    CREATE ROLE ficdev_chatbot LOGIN;
  END IF;
END
$$;

CREATE SCHEMA IF NOT EXISTS chatbot_hml;

CREATE TABLE IF NOT EXISTS chatbot_hml.chat_sessions (
  session_id uuid PRIMARY KEY,
  state jsonb NOT NULL,
  revision bigint NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS chatbot_hml.processed_messages (
  session_id uuid NOT NULL REFERENCES chatbot_hml.chat_sessions ON DELETE CASCADE,
  message_id uuid NOT NULL,
  response jsonb NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, message_id)
);

CREATE TABLE IF NOT EXISTS chatbot_hml.atendimentos (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  atendimento_id uuid NOT NULL,
  registrado_em timestamptz NOT NULL DEFAULT now(),
  envelope jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS chatbot_hml.minutas (
  id uuid PRIMARY KEY,
  criada_em timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'PENDENTE_REVISAO_HUMANA',
  dossie jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS chatbot_hml.manifestacoes (
  id uuid PRIMARY KEY,
  criada_em timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'PENDENTE_REVISAO_OUVIDORIA',
  dossie jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS chatbot_hml.orientacoes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  servico_codigo text NOT NULL CHECK (servico_codigo ~ '^SES(0[1-9]|10)$'),
  municipio text,
  termos text NOT NULL,
  texto_aprovado text NOT NULL,
  titulo_fonte text NOT NULL,
  url_fonte text NOT NULL CHECK (url_fonte ~ '^https://[^[:space:]]+$'),
  vigencia_inicio date NOT NULL,
  vigencia_fim date CHECK (vigencia_fim >= vigencia_inicio),
  homologado boolean NOT NULL DEFAULT false
);

CREATE OR REPLACE FUNCTION chatbot_hml.read_turn(p_session uuid, p_message uuid)
RETURNS TABLE (state jsonb, revision bigint, cached jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, chatbot_hml
AS $$
  SELECT s.state, coalesce(s.revision, 0), m.response
  FROM (SELECT p_session AS id) AS turn
  LEFT JOIN chatbot_hml.chat_sessions s ON s.session_id = turn.id
  LEFT JOIN chatbot_hml.processed_messages m ON m.session_id = turn.id AND m.message_id = p_message;
$$;

CREATE OR REPLACE FUNCTION chatbot_hml.find_guidance(
  p_service text, p_question text, p_municipio text
)
RETURNS TABLE (sources jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, chatbot_hml
AS $$
  WITH search AS (
    SELECT CASE WHEN p_question <> '' THEN plainto_tsquery('pg_catalog.portuguese', p_question) END AS query
  ), ranked AS (
    SELECT titulo_fonte, url_fonte, texto_aprovado, vigencia_inicio,
      coalesce(ts_rank(to_tsvector('pg_catalog.portuguese', termos), search.query), 0) AS rank
    FROM chatbot_hml.orientacoes CROSS JOIN search
    WHERE servico_codigo = p_service AND homologado
      AND vigencia_inicio <= timezone('America/Cuiaba', now())::date
      AND (vigencia_fim IS NULL OR vigencia_fim >= timezone('America/Cuiaba', now())::date)
      AND (municipio IS NULL OR lower(municipio) = lower(p_municipio))
      AND (search.query IS NULL OR to_tsvector('pg_catalog.portuguese', termos) @@ search.query)
    ORDER BY rank DESC, vigencia_inicio DESC, id
    LIMIT 2
  )
  SELECT coalesce(jsonb_agg(
    jsonb_build_object('titulo', titulo_fonte, 'url', url_fonte, 'texto', texto_aprovado)
    ORDER BY rank DESC, vigencia_inicio DESC
  ), '[]'::jsonb)
  FROM ranked;
$$;

CREATE TABLE IF NOT EXISTS chatbot_hml.api_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  path text NOT NULL CHECK (path IN ('atendimentos', 'solicitacoes/minutas', 'ouvidoria/manifestacoes')),
  payload jsonb NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  next_attempt timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz
);

CREATE INDEX IF NOT EXISTS api_outbox_pending
ON chatbot_hml.api_outbox (next_attempt, id) WHERE delivered_at IS NULL AND attempts < 10;

CREATE OR REPLACE FUNCTION chatbot_hml.claim_api()
RETURNS TABLE (id uuid, path text, payload jsonb, attempt integer)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, chatbot_hml
AS $$
  WITH pending AS (
    SELECT o.id FROM chatbot_hml.api_outbox o
    WHERE o.delivered_at IS NULL AND o.attempts < 10 AND o.next_attempt <= now()
    ORDER BY o.next_attempt, o.id
    LIMIT 1 FOR UPDATE SKIP LOCKED
  )
  UPDATE chatbot_hml.api_outbox o
  SET attempts = o.attempts + 1, next_attempt = now() + interval '90 seconds'
  FROM pending WHERE o.id = pending.id
  RETURNING o.id, o.path, o.payload, o.attempts;
$$;

CREATE OR REPLACE FUNCTION chatbot_hml.finish_api(p_id uuid, p_attempt integer)
RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, chatbot_hml
AS $$
  UPDATE chatbot_hml.api_outbox SET delivered_at = now(), payload = '{}'::jsonb
  WHERE id = p_id AND attempts = p_attempt AND delivered_at IS NULL;
$$;

CREATE OR REPLACE FUNCTION chatbot_hml.commit_turn(p jsonb)
RETURNS TABLE (result jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, chatbot_hml
AS $$
DECLARE
  session_key uuid := (p->>'session_id')::uuid;
  message_key uuid := (p->>'message_id')::uuid;
  atendimento uuid := (p->>'atendimento_id')::uuid;
  is_anonymous boolean := (p->>'anonymous')::boolean;
  purge_session boolean := coalesce((p->>'purge')::boolean, false);
  current_revision bigint;
  previous_response jsonb;
  previous_anonymous boolean;
  previous_outcome text;
  event_id uuid;
  event_envelope jsonb;
  response jsonb := p->'response';
  action text := p->>'action';
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(session_key::text, 0));
  SELECT s.revision, m.response, (s.state->>'anonymous')::boolean, s.state->>'last_outcome'
    INTO current_revision, previous_response, previous_anonymous, previous_outcome
  FROM chatbot_hml.chat_sessions s
  LEFT JOIN chatbot_hml.processed_messages m ON m.session_id = s.session_id AND m.message_id = message_key
  WHERE s.session_id = session_key;

  IF current_revision IS NOT NULL AND previous_anonymous IS DISTINCT FROM is_anonymous THEN
    RAISE EXCEPTION 'Modalidade incompatível com a sessão';
  END IF;
  IF previous_response IS NOT NULL THEN
    RETURN QUERY SELECT previous_response || '{"reentrega":true}'::jsonb;
    RETURN;
  END IF;
  IF coalesce(current_revision, 0) <> (p->>'revision')::bigint THEN
    RETURN QUERY SELECT '{"http_status":409,"desfecho":"TURNO_CONCORRENTE","mensagem":"Reenvie o mesmo evento de teste."}'::jsonb;
    RETURN;
  END IF;

  IF action = 'CREATE_MINUTA_SOLICITACAO' AND NOT is_anonymous
    AND p#>>'{classificacao,servico_codigo}' IN ('SES01','SES02','SES03') THEN
    INSERT INTO chatbot_hml.minutas (id, dossie) VALUES (atendimento, p->'dossie');
    response := response || jsonb_build_object('minuta_id', atendimento);
  ELSIF action = 'CREATE_MANIFESTACAO' AND p#>>'{classificacao,servico_codigo}' = 'SES09'
    AND is_anonymous = (p#>>'{dossie,modalidade}' = 'ANONIMA')
    AND (NOT is_anonymous OR (purge_session AND NOT (p->'dossie' ? 'identidade_cofre_ref'))) THEN
    INSERT INTO chatbot_hml.manifestacoes (id, dossie) VALUES (atendimento, p->'dossie');
    IF NOT is_anonymous THEN
      response := response || jsonb_build_object('registro_interno_id', atendimento);
    END IF;
  ELSIF action NOT IN ('LOG_ATENDIMENTO', 'GET_PROTOCOLO_STATUS')
    OR action IS NULL THEN
    RAISE EXCEPTION 'Operação de homologação inválida';
  END IF;

  IF action IN ('CREATE_MINUTA_SOLICITACAO', 'CREATE_MANIFESTACAO') AND p ? 'api_case' THEN
    INSERT INTO chatbot_hml.api_outbox (path, payload)
    VALUES (CASE WHEN action = 'CREATE_MINUTA_SOLICITACAO' THEN 'solicitacoes/minutas'
      ELSE 'ouvidoria/manifestacoes' END, p->'api_case');
  END IF;

  -- Uma sessão anônima não gera trilha persistente de seus turnos intermediários.
  IF NOT is_anonymous OR action = 'CREATE_MANIFESTACAO' THEN
    event_envelope := jsonb_build_object(
      'atendimento_id', atendimento,
      'sessao_hash', CASE WHEN is_anonymous THEN atendimento::text ELSE session_key::text END,
      'canal', CASE WHEN p->>'canal' IN ('WHATSAPP', 'WEB') THEN p->>'canal' ELSE 'HOMOLOGACAO' END,
      'timestamp_inicio', p->'started_at',
      'timestamp_fim', to_jsonb(clock_timestamp()),
      'classificacao', p->'classificacao',
      'cidadao', NULL,
      'resumo_atendimento', jsonb_build_object(
        'motivo_contato', p->>'motivo',
        'resumo_interacao', p->>'motivo',
        'desfecho', response->>'desfecho',
        'documentos_citados_rag', coalesce(response->'fontes', '[]'::jsonb),
        'requer_revisao_humana', action IN ('CREATE_MINUTA_SOLICITACAO', 'CREATE_MANIFESTACAO'),
        'protocolo_gerado', NULL
      )
    );
    INSERT INTO chatbot_hml.atendimentos (atendimento_id, envelope)
    VALUES (atendimento, event_envelope) RETURNING chatbot_hml.atendimentos.event_id INTO event_id;
    IF action IN ('CREATE_MINUTA_SOLICITACAO', 'CREATE_MANIFESTACAO')
       OR (p->'classificacao'->>'macrofluxo' = 'ORIENTACAO'
           AND starts_with(response->>'desfecho', 'ORIENTACAO_'))
       OR previous_outcome IS DISTINCT FROM response->>'desfecho' THEN
      INSERT INTO chatbot_hml.api_outbox (id, path, payload)
      VALUES (event_id, 'atendimentos', event_envelope);
    END IF;
  END IF;

  IF purge_session THEN
    DELETE FROM chatbot_hml.chat_sessions WHERE session_id = session_key;
  ELSE
    INSERT INTO chatbot_hml.chat_sessions (session_id, state, revision)
    VALUES (session_key, (p->'next_state') || jsonb_build_object('last_outcome', response->>'desfecho'), coalesce(current_revision, 0) + 1)
    ON CONFLICT (session_id) DO UPDATE
      SET state = excluded.state, revision = excluded.revision, updated_at = clock_timestamp();

    IF NOT is_anonymous THEN
      INSERT INTO chatbot_hml.processed_messages (session_id, message_id, response)
      VALUES (session_key, message_key, response);
    END IF;
  END IF;

  RETURN QUERY SELECT response;
END
$$;

-- CPF nunca em claro no chatbot_hml (Parte 11, F-123). Só `titular_ref` (uuid) ou a máscara cabem aqui.
-- Recusa a chave `cpf` em qualquer nível e a string inteira no formato com pontuação ddd.ddd.ddd-dd com
-- dígitos verificadores certos. Número de 11 dígitos sem pontuação NÃO é recusado: cerca de 1 telefone
-- (DDD + 9 dígitos) em 100 fecha os verificadores de CPF e não pode derrubar o turno (QA-CPF-03).
-- CPF solto em texto livre é mascarado antes, no backend (mascararCpf). Idempotente: CREATE OR REPLACE
-- troca o corpo e as CHECK `*_sem_cpf` já existentes passam a usar a função nova.
CREATE OR REPLACE FUNCTION chatbot_hml.contem_cpf(j jsonb)
RETURNS boolean
LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE SET search_path = pg_catalog
AS $$
DECLARE
  v text;
  d text;
  s1 integer;
  s2 integer;
  i integer;
BEGIN
  IF j IS NULL THEN RETURN false; END IF;
  IF jsonb_path_exists(j, 'strict $.**.cpf') THEN RETURN true; END IF;
  FOR v IN
    SELECT x #>> '{}' FROM jsonb_path_query(j, 'strict $.**') AS x
    WHERE jsonb_typeof(x) = 'string'
  LOOP
    IF v ~ '^\s*\d{3}\.\d{3}\.\d{3}-\d{2}\s*$' THEN
      d := regexp_replace(v, '\D', '', 'g');
      IF d !~ '^(\d)\1{10}$' THEN
        s1 := 0;
        s2 := 0;
        FOR i IN 1..9 LOOP s1 := s1 + substr(d, i, 1)::integer * (11 - i); END LOOP;
        FOR i IN 1..10 LOOP s2 := s2 + substr(d, i, 1)::integer * (12 - i); END LOOP;
        IF (s1 * 10 % 11) % 10 = substr(d, 10, 1)::integer
           AND (s2 * 10 % 11) % 10 = substr(d, 11, 1)::integer THEN
          RETURN true;
        END IF;
      END IF;
    END IF;
  END LOOP;
  RETURN false;
END
$$;

-- NOT VALID: linhas antigas não são relidas; toda linha nova ou alterada é conferida. Idempotente.
DO $$
DECLARE
  alvo record;
BEGIN
  FOR alvo IN
    SELECT * FROM (VALUES
      ('chat_sessions', 'state'), ('processed_messages', 'response'), ('atendimentos', 'envelope'),
      ('minutas', 'dossie'), ('manifestacoes', 'dossie'), ('api_outbox', 'payload')
    ) AS t(tabela, coluna)
  LOOP
    IF NOT EXISTS (
      SELECT FROM pg_constraint
      WHERE conname = alvo.tabela || '_sem_cpf'
        AND conrelid = format('chatbot_hml.%I', alvo.tabela)::regclass
    ) THEN
      EXECUTE format(
        'ALTER TABLE chatbot_hml.%I ADD CONSTRAINT %I CHECK (NOT chatbot_hml.contem_cpf(%I)) NOT VALID',
        alvo.tabela, alvo.tabela || '_sem_cpf', alvo.coluna);
    END IF;
  END LOOP;
END
$$;

GRANT CONNECT ON DATABASE ficdev_app TO ficdev_chatbot;
REVOKE ALL ON SCHEMA chatbot_hml FROM PUBLIC;
GRANT USAGE ON SCHEMA chatbot_hml TO ficdev_chatbot;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA chatbot_hml FROM PUBLIC;
GRANT EXECUTE ON FUNCTION chatbot_hml.read_turn(uuid, uuid) TO ficdev_chatbot;
GRANT EXECUTE ON FUNCTION chatbot_hml.find_guidance(text, text, text) TO ficdev_chatbot;
GRANT EXECUTE ON FUNCTION chatbot_hml.commit_turn(jsonb) TO ficdev_chatbot;
GRANT EXECUTE ON FUNCTION chatbot_hml.claim_api() TO ficdev_chatbot;
GRANT EXECUTE ON FUNCTION chatbot_hml.finish_api(uuid, integer) TO ficdev_chatbot;

COMMIT;
