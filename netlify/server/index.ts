import type { Config } from '@netlify/server';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { produtos } from '../../db/schema.js';
import { tratarEventos } from '../../db/eventos.js';

export const config: Config = { path: '/api/*' };

function resposta(dados: unknown, status = 200) {
    return Response.json(dados, { status, headers: { 'Cache-Control': 'no-store' } });
}

function validarProduto(dados: unknown) {
    if (!dados || typeof dados !== 'object') return null;
    const { nome, preco, tasquinhas, sopas, imagem } = dados as Record<string, unknown>;
    if (typeof nome !== 'string' || !nome.trim() || nome.trim().length > 80 ||
        typeof preco !== 'number' || !Number.isInteger(preco) || preco < 0 || preco > 999999 ||
        typeof tasquinhas !== 'boolean' || typeof sopas !== 'boolean') return null;
    return { nome: nome.trim(), preco, tasquinhas, sopas, imagem };
}

function validarImagem(valor: unknown) {
    if (valor === null || valor === '') return null;
    if (typeof valor !== 'string' || valor.length > 2048 || !/^https:\/\//i.test(valor)) return undefined;
    const url = URL.parse(valor);
    if (!url || url.protocol !== 'https:' || url.username || url.password || url.href.length > 2048) return undefined;
    return url.href;
}

export default async (pedido: Request) => {
    const { method } = pedido;
    const url = new URL(pedido.url);
    if (url.pathname === '/api/eventos' || url.pathname === '/api/vendas') {
        return tratarEventos(pedido, url);
    }
    if (url.pathname !== '/api/produtos') return resposta({ erro: 'Página não encontrada.' }, 404);
    if (!['GET', 'POST', 'PUT', 'DELETE'].includes(method)) {
        return new Response(null, { status: 405, headers: { Allow: 'GET, POST, PUT, DELETE' } });
    }

    const identificador = url.searchParams.get('id') ?? '';
    const id = Number(identificador);
    if ((method === 'PUT' || method === 'DELETE') && (!/^[1-9]\d*$/.test(identificador) || id > 2147483647)) {
        return resposta({ erro: 'Produto inválido.' }, 400);
    }

    try {
        if (method === 'GET') return resposta(await db.select().from(produtos).orderBy(produtos.id));
        if (method === 'DELETE') {
            const [produto] = await db.delete(produtos).where(eq(produtos.id, id)).returning({ id: produtos.id });
            return produto ? resposta(produto) : resposta({ erro: 'O produto já não existe.' }, 404);
        }

        if (pedido.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
            return resposta({ erro: 'Formato não suportado.' }, 415);
        }
        const dados = validarProduto(await pedido.json().catch(() => null));
        if (!dados) return resposta({ erro: 'Verifique o nome, o preço e a disponibilidade do produto.' }, 400);
        const { imagem, ...campos } = dados;
        const imagemValidada = validarImagem(imagem);
        if (imagem !== undefined && imagemValidada === undefined) {
            return resposta({ erro: 'Introduza um link de imagem HTTPS válido ou deixe o campo em branco.' }, 400);
        }
        const produto = imagemValidada === undefined ? campos : { ...campos, imagem: imagemValidada };

        if (method === 'POST') {
            const [adicionado] = await db.insert(produtos).values(produto).returning();
            return resposta(adicionado, 201);
        }
        const [editado] = await db.update(produtos).set(produto).where(eq(produtos.id, id)).returning();
        return editado ? resposta(editado) : resposta({ erro: 'O produto já não existe.' }, 404);
    } catch {
        console.error('Falha ao aceder ao catálogo.', { method });
        return resposta({ erro: 'Não foi possível aceder ao catálogo. Tente novamente.' }, 503);
    }
};
