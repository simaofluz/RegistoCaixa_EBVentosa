CREATE TABLE eventos (
    id serial PRIMARY KEY,
    nome text NOT NULL CHECK (char_length(nome) BETWEEN 1 AND 80),
    data date NOT NULL,
    aberto_em timestamptz NOT NULL DEFAULT now(),
    fechado_em timestamptz
);

CREATE UNIQUE INDEX eventos_um_ativo ON eventos ((true)) WHERE fechado_em IS NULL;

CREATE TABLE vendas (
    id uuid PRIMARY KEY,
    evento_id integer NOT NULL REFERENCES eventos (id),
    registada_em timestamptz NOT NULL DEFAULT now(),
    itens jsonb NOT NULL CHECK (jsonb_typeof(itens) = 'array' AND jsonb_array_length(itens) > 0),
    total bigint NOT NULL CHECK (total >= 0)
);

CREATE INDEX vendas_evento ON vendas (evento_id);
