ALTER TABLE eventos ADD COLUMN eliminado_em timestamptz;
ALTER TABLE eventos ADD CONSTRAINT evento_eliminado_fechado
    CHECK (eliminado_em IS NULL OR fechado_em IS NOT NULL);
