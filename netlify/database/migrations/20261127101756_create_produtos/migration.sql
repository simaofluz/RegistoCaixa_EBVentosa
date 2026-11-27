CREATE TABLE "produtos" (
	"id" serial PRIMARY KEY,
	"nome" text NOT NULL,
	"preco" integer NOT NULL,
	"imagem" text,
	"tasquinhas" boolean NOT NULL,
	"sopas" boolean NOT NULL,
	CONSTRAINT "preco_em_centimos" CHECK ("preco" between 0 and 999999),
	CONSTRAINT "nome_valido" CHECK (char_length("nome") between 1 and 80)
);
