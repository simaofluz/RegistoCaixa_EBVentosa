import { getDatabase } from '@netlify/database';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const identificadorValido = (id: unknown): id is number =>
    typeof id === 'number' && Number.isInteger(id) && id > 0 && id <= 2147483647;

type ItemPedido = { id: number; quantidade: number; preco: number };
type ItemVenda = ItemPedido & { nome: string };
type Venda = { id: string; evento_id: number; itens: ItemVenda[]; total: string };
type Resumo = {
    evento: { id: number; nome: string; data: string; ativo: boolean };
    vendas: number;
    total: number;
    produtos: { id: number; nome: string; quantidade: number; valor: number }[];
};

function responder(dados: unknown, status = 200) {
    return Response.json(dados, { status, headers: { 'Cache-Control': 'no-store' } });
}

function erro(mensagem: string, status: number, codigo?: string) {
    return responder({ erro: mensagem, codigo }, status);
}

function dataValida(data: unknown): data is string {
    if (typeof data !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(data)) return false;
    const valor = new Date(`${data}T00:00:00Z`);
    return Number.isFinite(valor.valueOf()) && valor.toISOString().slice(0, 10) === data;
}

function itensValidos(itens: unknown): itens is ItemPedido[] {
    if (!Array.isArray(itens) || itens.length === 0 || itens.length > 200) return false;
    return itens.every((item) =>
        item && identificadorValido(item.id) &&
        Number.isInteger(item.quantidade) && item.quantidade >= 1 && item.quantidade <= 999 &&
        Number.isInteger(item.preco) && item.preco >= 0 && item.preco <= 999999
    ) && new Set(itens.map(({ id }) => id)).size === itens.length;
}

async function consultarEventos(id: string | null, incluirEliminados: boolean) {
    const baseDados = getDatabase();
    if (id === null) {
        return responder(await baseDados.sql`
            SELECT id, nome, to_char(data, 'YYYY-MM-DD') AS data,
                   fechado_em IS NULL AS ativo, eliminado_em IS NOT NULL AS eliminado
            FROM eventos WHERE eliminado_em IS NULL OR ${incluirEliminados}
            ORDER BY (fechado_em IS NULL) DESC, data DESC, id DESC
        `);
    }
    const eventoId = Number(id);
    if (!identificadorValido(eventoId)) return erro('Evento inválido.', 400);

    const [resumo] = await baseDados.sql<Resumo>`
        WITH registos AS MATERIALIZED (
            SELECT id, registada_em, itens, total FROM vendas WHERE evento_id = ${eventoId}
        ), por_produto AS (
            SELECT item.id, (array_agg(item.nome ORDER BY v.registada_em DESC, v.id DESC))[1] AS nome,
                   sum(item.quantidade) AS quantidade, sum(item.quantidade::bigint * item.preco) AS valor
            FROM registos v
            CROSS JOIN LATERAL jsonb_to_recordset(v.itens) AS item(id integer, nome text, quantidade integer, preco integer)
            GROUP BY item.id
        )
        SELECT jsonb_build_object('id', e.id, 'nome', e.nome, 'data', to_char(e.data, 'YYYY-MM-DD'),
                                  'ativo', e.fechado_em IS NULL) AS evento,
               (SELECT count(*)::double precision FROM registos) AS vendas,
               (SELECT coalesce(sum(total), 0)::double precision FROM registos) AS total,
               coalesce((SELECT jsonb_agg(p ORDER BY p.nome, p.id) FROM por_produto p), '[]'::jsonb) AS produtos
        FROM eventos e WHERE e.id = ${eventoId} AND e.eliminado_em IS NULL
    `;
    return resumo ? responder(resumo) : erro('Evento não encontrado.', 404);
}

async function alterarEvento(method: string, dados: Record<string, unknown>) {
    const baseDados = getDatabase();
    if (method === 'POST') {
        const nome = typeof dados.nome === 'string' ? dados.nome.trim() : '';
        if (!nome || nome.length > 80 || !dataValida(dados.data)) {
            return erro('Indica um nome e uma data válidos.', 400);
        }
        const [evento] = await baseDados.sql`
            INSERT INTO eventos (nome, data) VALUES (${nome}, ${dados.data}::date)
            ON CONFLICT DO NOTHING
            RETURNING id, nome, to_char(data, 'YYYY-MM-DD') AS data, true AS ativo
        `;
        return evento ? responder(evento, 201) : erro('Já existe um evento aberto.', 409);
    }

    if (!identificadorValido(dados.id)) return erro('Evento inválido.', 400);
    if (dados.acao === 'eliminar') {
        const [evento] = await baseDados.sql`
            UPDATE eventos SET eliminado_em = now()
            WHERE id = ${dados.id} AND fechado_em IS NOT NULL AND eliminado_em IS NULL RETURNING id
        `;
        return evento ? responder(evento) : erro('Só podes eliminar um evento fechado que ainda esteja no histórico.', 409);
    }
    if (dados.acao === 'restaurar') {
        const [evento] = await baseDados.sql`
            UPDATE eventos SET eliminado_em = NULL
            WHERE id = ${dados.id} AND eliminado_em IS NOT NULL RETURNING id
        `;
        return evento ? responder(evento) : erro('O evento já foi restaurado ou não existe.', 409);
    }
    if (dados.acao !== undefined && dados.acao !== 'fechar') return erro('Ação inválida.', 400);
    const [evento] = await baseDados.sql`
        UPDATE eventos SET fechado_em = now() WHERE id = ${dados.id} AND fechado_em IS NULL RETURNING id
    `;
    return evento ? responder(evento) : erro('O evento já não está aberto.', 409);
}

async function registarVenda(dados: Record<string, unknown>) {
    const { id, eventoId, itens } = dados;
    if (typeof id !== 'string' || !uuid.test(id) || !identificadorValido(eventoId) || !itensValidos(itens)) {
        return erro('Pedido inválido. Verifica as quantidades e tenta novamente.', 400);
    }
    const baseDados = getDatabase();
    const consultarVenda = async () => {
        const [venda] = await baseDados.sql<Venda>`SELECT id, evento_id, itens, total FROM vendas WHERE id = ${id}::uuid`;
        return venda;
    };
    const devolverVenda = (venda: Venda, status = 200) => {
        const corresponde = venda.evento_id === eventoId && venda.itens.length === itens.length &&
            venda.itens.every((gravado) => itens.some((item) =>
                item.id === gravado.id && item.preco === gravado.preco && item.quantidade === gravado.quantidade
            ));
        return corresponde
            ? responder({ ...venda, total: Number(venda.total) }, status)
            : erro('Este identificador já pertence a outra venda.', 409, 'venda_duplicada');
    };

    const anterior = await consultarVenda();
    if (anterior) return devolverVenda(anterior);

    // O bloqueio partilhado permite vendas em simultâneo e coordena-as com o fecho do evento.
    const [resultado] = await baseDados.sql<{ ativo: boolean; venda: Venda | null }>`
        WITH evento AS MATERIALIZED (
            SELECT id FROM eventos WHERE id = ${eventoId} AND fechado_em IS NULL FOR SHARE
        ), pedido AS (
            SELECT item.id, item.quantidade, p.nome, p.preco
            FROM jsonb_to_recordset(${JSON.stringify(itens)}::jsonb) AS item(id integer, quantidade integer, preco integer)
            JOIN produtos p ON p.id = item.id AND p.preco = item.preco AND (p.tasquinhas OR p.sopas)
        ), gravada AS (
            INSERT INTO vendas (id, evento_id, itens, total)
            SELECT ${id}::uuid, e.id, jsonb_agg(p ORDER BY p.id), sum(p.quantidade::bigint * p.preco)
            FROM evento e CROSS JOIN pedido p
            GROUP BY e.id HAVING count(*) = ${itens.length}
            ON CONFLICT (id) DO NOTHING
            RETURNING id, evento_id, itens, total
        )
        SELECT EXISTS (SELECT 1 FROM evento) AS ativo,
               (SELECT to_jsonb(g) FROM gravada g) AS venda
    `;
    if (resultado.venda) return devolverVenda(resultado.venda, 201);

    const repetida = await consultarVenda();
    if (repetida) return devolverVenda(repetida);
    return resultado.ativo
        ? erro('O catálogo mudou. Confirma os produtos e os preços antes de registar.', 409, 'catalogo_alterado')
        : erro('O evento deste pedido já não está aberto.', 409, 'evento_fechado');
}

export async function tratarEventos(pedido: Request, url: URL) {
    const vendas = url.pathname === '/api/vendas';
    const permitidos = vendas ? ['POST'] : ['GET', 'POST', 'PATCH'];
    if (!permitidos.includes(pedido.method)) {
        return new Response(null, { status: 405, headers: { Allow: permitidos.join(', ') } });
    }
    try {
        if (pedido.method === 'GET') {
            return await consultarEventos(url.searchParams.get('id'), url.searchParams.get('incluirEliminados') === '1');
        }
        if (pedido.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
            return erro('Formato não suportado.', 415);
        }
        const dados = await pedido.json().catch(() => null);
        if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
            return erro('Pedido inválido.', 400);
        }
        return vendas ? await registarVenda(dados) : await alterarEvento(pedido.method, dados);
    } catch {
        console.error('Falha na API de eventos e vendas.', { rota: url.pathname, method: pedido.method });
        return erro('Não foi possível concluir a operação. Tenta novamente.', 503);
    }
}
