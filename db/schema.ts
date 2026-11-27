import { sql } from 'drizzle-orm';
import { boolean, check, integer, pgTable, serial, text } from 'drizzle-orm/pg-core';

export const produtos = pgTable('produtos', {
    id: serial().primaryKey(),
    nome: text().notNull(),
    preco: integer().notNull(),
    imagem: text(),
    tasquinhas: boolean().notNull(),
    sopas: boolean().notNull(),
}, (tabela) => [
    check('preco_em_centimos', sql`${tabela.preco} between 0 and 999999`),
    check('nome_valido', sql`char_length(${tabela.nome}) between 1 and 80`),
]);
