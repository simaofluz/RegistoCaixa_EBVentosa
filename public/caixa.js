const euros = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
const formatar = (centimos) => euros.format(centimos / 100);
const elemento = (id) => document.getElementById(id);
const modelo = elemento('modelo-produto');
const valorTotal = elemento('valor-total');
const finalizar = elemento('finalizar');
const limpar = elemento('limpar');
const resumo = elemento('resumo');
const estadoCatalogo = elemento('estado-catalogo');
const recarregar = elemento('recarregar');
const grelha = elemento('grelha-produtos');
const pedido = new Map();
const tituloCaixa = elemento('titulo-caixa');
const rotuloEventoAtivo = elemento('rotulo-evento-ativo');
const estadoEvento = elemento('evento-atual');
const disponivel = (produto) => produto.tasquinhas || produto.sopas;
let ativo = null;
let eventoPedido = null;
let produtos = [];
let catalogoCarregado = false;
let pedidoCatalogo;

function atualizarTotal() {
    const total = produtos.reduce((soma, produto) => soma + produto.preco * (pedido.get(produto.id) ?? 0), 0);
    valorTotal.value = formatar(total);
    finalizar.disabled = !ativo || pedido.size === 0;
    limpar.disabled = pedido.size === 0;
}

function enderecoImagem(valor) {
    if (!valor) return '';
    if (/^https:\/\//i.test(valor)) return valor;
    if (/^ANd9[A-Za-z0-9_-]+$/.test(valor)) {
        return `https://encrypted-tbn0.gstatic.com/images?q=tbn:${valor}&s=10`;
    }
    return '';
}

function mostrarProdutos() {
    const disponiveis = produtos.filter(disponivel);
    grelha.replaceChildren();
    if (disponiveis.length === 0) {
        const aviso = document.createElement('p');
        aviso.className = 'aviso aviso-vazio';
        aviso.textContent = 'Não há produtos disponíveis para venda.';
        grelha.append(aviso);
    }

    for (const produto of disponiveis) {
        const card = modelo.content.firstElementChild.cloneNode(true);
        const titulo = card.querySelector('.nome-prod');
        const imagem = card.querySelector('img');
        const menos = card.querySelector('.menos');
        const mais = card.querySelector('.mais');
        const quantidade = card.querySelector('.qtd-num');

        titulo.id = `produto-${produto.id}`;
        titulo.textContent = produto.nome;
        card.setAttribute('aria-labelledby', titulo.id);
        const endereco = enderecoImagem(produto.imagem);
        if (endereco) {
            imagem.addEventListener('error', () => { imagem.hidden = true; });
            imagem.src = endereco;
            imagem.hidden = false;
        }
        card.querySelector('.preco-prod').textContent = formatar(produto.preco);
        menos.setAttribute('aria-label', `Retirar uma unidade: ${produto.nome}`);
        mais.setAttribute('aria-label', `Adicionar uma unidade: ${produto.nome}`);

        function mostrarQuantidade() {
            const unidades = pedido.get(produto.id) ?? 0;
            quantidade.textContent = unidades;
            if (unidades === 0 && document.activeElement === menos) mais.focus();
            menos.disabled = unidades === 0;
            mais.disabled = !ativo || unidades >= 999 || (!pedido.has(produto.id) && pedido.size >= 200);
        }

        function mudarQuantidade(delta) {
            const unidades = (pedido.get(produto.id) ?? 0) + delta;
            if (!pedido.size && unidades > 0) eventoPedido = ativo.id;
            if (unidades > 0) pedido.set(produto.id, unidades);
            else pedido.delete(produto.id);
            if (!pedido.size) eventoPedido = null;
            if (pedido.size === 200 || (delta === -1 && unidades === 0 && pedido.size === 199)) {
                for (const botao of grelha.querySelectorAll('.mais')) {
                    const contagem = Number(botao.parentElement.querySelector('.qtd-num').textContent);
                    if (!contagem) botao.disabled = !ativo || pedido.size >= 200;
                }
            }
            mostrarQuantidade();
            atualizarTotal();
        }

        mostrarQuantidade();
        menos.addEventListener('click', () => mudarQuantidade(-1));
        mais.addEventListener('click', () => mudarQuantidade(1));
        grelha.append(card);
    }
}

function aplicarCatalogo(catalogo) {
    produtos = catalogo;
    catalogoCarregado = true;
    const ids = new Set(produtos.filter(disponivel).map(({ id }) => id));
    for (const id of pedido.keys()) {
        if (!ids.has(id)) pedido.delete(id);
    }
    if (!pedido.size) eventoPedido = null;
    mostrarProdutos();
    atualizarTotal();
}

async function api(method = 'GET', id = '', produto) {
    const erroGenerico = 'Não foi possível aceder ao catálogo. Tente novamente.';
    const resposta = await fetch(`/api/produtos${id ? `?id=${id}` : ''}`, {
        method,
        ...(produto && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(produto) }),
    }).catch(() => { throw new Error(erroGenerico); });
    const dados = await resposta.json().catch(() => null);
    if (!resposta.ok || !dados) throw new Error(dados?.erro ?? erroGenerico);
    return dados;
}

function carregarCatalogo() {
    if (pedidoCatalogo) return pedidoCatalogo;
    if (!catalogoCarregado) estadoCatalogo.textContent = 'A carregar o catálogo…';
    recarregar.hidden = true;
    pedidoCatalogo = api().then((dados) => {
        if (!Array.isArray(dados)) throw new Error('Catálogo inválido.');
        aplicarCatalogo(dados);
        estadoCatalogo.textContent = '';
        return true;
    }).catch(() => {
        estadoCatalogo.textContent = 'Não foi possível carregar o catálogo.';
        recarregar.hidden = false;
        return false;
    }).finally(() => { pedidoCatalogo = undefined; });
    return pedidoCatalogo;
}

function limparPedido() {
    pedido.clear();
    eventoPedido = null;
    if (catalogoCarregado) mostrarProdutos();
    atualizarTotal();
}

function focarProdutos() {
    (grelha.querySelector('.mais:enabled') ?? elemento('abrir-eventos')).focus();
}

limpar.addEventListener('click', () => {
    limparPedido();
    focarProdutos();
});

recarregar.addEventListener('click', carregarCatalogo);

const editor = elemento('editor');
const fecharEditor = elemento('fechar-editor');
const campos = elemento('campos-produto');
const escolha = elemento('escolher-produto');
const nomeProduto = elemento('nome-produto');
const precoProduto = elemento('preco-produto');
const imagemProduto = elemento('imagem-produto');
const disponivelVenda = elemento('disponivel-venda');
const guardar = elemento('guardar-produto');
const remover = elemento('remover-produto');
const estadoEditor = elemento('estado-editor');
const recarregarEditor = elemento('recarregar-editor');
let aGuardar = false;

function preencherEditor() {
    const produto = produtos.find(({ id }) => id === Number(escolha.value));
    nomeProduto.value = produto?.nome ?? '';
    precoProduto.value = produto ? (produto.preco / 100).toFixed(2).replace('.', ',') : '';
    imagemProduto.value = enderecoImagem(produto?.imagem);
    disponivelVenda.checked = produto ? disponivel(produto) : true;
    guardar.textContent = produto ? 'Guardar alterações' : 'Adicionar produto';
    remover.hidden = !produto;
}

function listarEditor(id = '') {
    escolha.replaceChildren(new Option('Novo produto', ''));
    for (const produto of produtos) {
        escolha.add(new Option(`${produto.nome} — ${formatar(produto.preco)}`, produto.id));
    }
    escolha.value = id;
    preencherEditor();
}

async function carregarEditor() {
    campos.disabled = true;
    recarregarEditor.hidden = true;
    estadoEditor.textContent = 'A carregar o catálogo…';
    if (await carregarCatalogo()) {
        listarEditor();
        estadoEditor.textContent = '';
        campos.disabled = false;
    } else {
        estadoEditor.textContent = 'Não foi possível carregar o catálogo.';
        recarregarEditor.hidden = false;
    }
}

async function alterarProduto(method, id, dados) {
    aGuardar = true;
    campos.disabled = true;
    fecharEditor.disabled = true;
    recarregarEditor.hidden = true;
    estadoEditor.textContent = method === 'DELETE' ? 'A remover produto…' : 'A guardar produto…';
    let foco = method === 'DELETE' ? remover : guardar;
    try {
        const produto = await api(method, id, dados);
        aplicarCatalogo(method === 'DELETE' ? produtos.filter((item) => item.id !== produto.id) :
            id ? produtos.map((item) => item.id === produto.id ? produto : item) : [...produtos, produto]);
        listarEditor(method === 'DELETE' ? '' : produto.id);
        estadoEditor.textContent = method === 'DELETE' ? 'Produto removido.' : 'Produto guardado.';
        if (method === 'DELETE') foco = escolha;
    } catch (erro) {
        estadoEditor.textContent = erro.message;
        recarregarEditor.hidden = false;
    } finally {
        aGuardar = false;
        campos.disabled = false;
        fecharEditor.disabled = false;
        foco.focus();
    }
}

elemento('abrir-editor').addEventListener('click', () => {
    editor.showModal();
    carregarEditor();
});
fecharEditor.addEventListener('click', () => editor.close());
editor.addEventListener('cancel', (evento) => {
    if (aGuardar) evento.preventDefault();
});
recarregarEditor.addEventListener('click', carregarEditor);
escolha.addEventListener('change', () => {
    estadoEditor.textContent = '';
    preencherEditor();
});

elemento('form-produto').addEventListener('submit', (evento) => {
    evento.preventDefault();
    if (campos.disabled) return;
    const nome = nomeProduto.value.trim();
    const valor = /^(\d{1,4})(?:[,.](\d{1,2}))?$/.exec(precoProduto.value.trim());
    if (!nome || !valor) {
        estadoEditor.textContent = !nome ? 'Introduza o nome do produto.' : 'Introduza um preço válido, por exemplo 2,50.';
        (!nome ? nomeProduto : precoProduto).focus();
        return;
    }
    const preco = Number(valor[1]) * 100 + Number((valor[2] ?? '').padEnd(2, '0'));
    const id = escolha.value;
    const produto = produtos.find((item) => item.id === Number(id));
    const manter = produto && disponivel(produto) === disponivelVenda.checked;
    alterarProduto(id ? 'PUT' : 'POST', id, {
        nome, preco, imagem: imagemProduto.value.trim() || null,
        tasquinhas: manter ? produto.tasquinhas : disponivelVenda.checked,
        sopas: manter ? produto.sopas : disponivelVenda.checked,
    });
});

remover.addEventListener('click', () => {
    if (escolha.value && window.confirm(`Remover «${nomeProduto.value}» do catálogo?`)) {
        alterarProduto('DELETE', escolha.value);
    }
});

function pedidoApi(rota, method = 'GET', dados) {
    return fetch(rota, {
        method,
        ...(dados && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) }),
    }).then(async (resposta) => {
        const resultado = await resposta.json();
        if (!resposta.ok) throw Object.assign(new Error(resultado.erro), { status: resposta.status, codigo: resultado.codigo });
        return resultado;
    });
}

const dialogoEventos = elemento('eventos');
const estadoEventos = elemento('estado-eventos');
const formEvento = elemento('form-evento');
const nomeEvento = elemento('nome-evento');
const dataEvento = elemento('data-evento');
const fecharEvento = elemento('fechar-evento');
const confirmarFechoEvento = elemento('confirmar-fecho-evento');
const mensagemConfirmarFecho = elemento('mensagem-confirmar-fecho');
const escolhaEvento = elemento('escolher-evento');
const historico = elemento('historico-eventos');
const tabelaEvento = elemento('produtos-evento');
const totaisEvento = elemento('totais-evento');
const atualizarResumo = elemento('atualizar-resumo');
const eliminarEvento = elemento('eliminar-evento');
const restaurarEvento = elemento('restaurar-evento');
const eventosEliminados = elemento('eventos-eliminados');
const escolhaEliminado = elemento('escolher-eliminado');
const dataPortuguesa = new Intl.DateTimeFormat('pt-PT', { timeZone: 'UTC' });
const dataLisboa = new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit',
});
let listaEventos = [];
let consultaEventos;
let consultaResumo = 0;
let aAlterarEvento = false;
let eventoAFechar = null;

function mostrarEvento(evento) {
    const mudou = ativo?.id !== evento?.id;
    ativo = evento ?? null;
    const titulo = ativo?.nome ?? 'Caixa de vendas';
    if (tituloCaixa.textContent !== titulo) tituloCaixa.textContent = titulo;
    rotuloEventoAtivo.hidden = !ativo;
    estadoEvento.textContent = ativo ? '' : 'Abre um evento para começar a registar vendas.';
    if (mudou && eventoPedido !== null && eventoPedido !== ativo?.id) {
        limparPedido();
        estadoEvento.textContent = [estadoEvento.textContent, 'O pedido do evento anterior foi limpo.'].filter(Boolean).join(' ');
    } else if (mudou && catalogoCarregado) {
        mostrarProdutos();
    }
    atualizarTotal();
}

function carregarEventos() {
    if (consultaEventos) return consultaEventos;
    consultaEventos = pedidoApi('/api/eventos?incluirEliminados=1').then((lista) => {
        listaEventos = lista;
        mostrarEvento(lista.find((evento) => evento.ativo));
        return true;
    }).catch(() => {
        if (!ativo) estadoEvento.textContent = 'Não foi possível consultar o evento ativo. Abre «Eventos» para tentar novamente.';
        return false;
    }).finally(() => { consultaEventos = undefined; });
    return consultaEventos;
}

function preencherListaEventos(seletor, lista, preferido = Number(seletor.value)) {
    seletor.replaceChildren(...lista.map((evento) => {
        const data = dataPortuguesa.format(new Date(`${evento.data}T00:00:00Z`));
        return new Option(`${evento.nome} · ${data}${evento.ativo ? ' (ativo)' : ''}`, evento.id);
    }));
    if (lista.some(({ id }) => id === preferido)) seletor.value = preferido;
}

function mostrarListaEventos(preferido) {
    const visiveis = listaEventos.filter((evento) => !evento.eliminado);
    const eliminados = listaEventos.filter((evento) => evento.eliminado);
    preencherListaEventos(escolhaEvento, visiveis, preferido);
    preencherListaEventos(escolhaEliminado, eliminados);
    formEvento.hidden = Boolean(ativo);
    fecharEvento.hidden = !ativo;
    historico.hidden = visiveis.length === 0;
    eventosEliminados.hidden = eliminados.length === 0;
    fecharEvento.disabled = aAlterarEvento;
    atualizarBotaoEliminar();
    restaurarEvento.disabled = aAlterarEvento;
    formEvento.querySelector('button').disabled = aAlterarEvento;
}

function atualizarBotaoEliminar() {
    const selecionado = listaEventos.find(({ id }) => id === Number(escolhaEvento.value));
    eliminarEvento.hidden = !selecionado || selecionado.ativo || selecionado.eliminado;
    eliminarEvento.disabled = aAlterarEvento || eliminarEvento.hidden;
}

async function carregarResumo(silencioso = false) {
    const id = escolhaEvento.value;
    if (!id) return;
    const consulta = ++consultaResumo;
    if (silencioso !== true) {
        tabelaEvento.hidden = true;
        totaisEvento.textContent = 'A carregar o resumo…';
    }
    try {
        const dados = await pedidoApi(`/api/eventos?id=${encodeURIComponent(id)}`);
        if (consulta !== consultaResumo) return;
        const linhas = dados.produtos.map((produto) => {
            const linha = document.createElement('tr');
            for (const valor of [produto.nome, produto.quantidade, formatar(produto.valor)]) {
                linha.insertCell().textContent = valor;
            }
            return linha;
        });
        const total = document.createElement('strong');
        total.textContent = `Total geral: ${formatar(dados.total)}`;
        const vendas = document.createElement('p');
        vendas.textContent = `${dados.vendas} ${dados.vendas === 1 ? 'venda registada' : 'vendas registadas'}`;
        totaisEvento.replaceChildren(vendas, total);
        tabelaEvento.tBodies[0].replaceChildren(...linhas);
        tabelaEvento.hidden = linhas.length === 0;
    } catch {
        if (consulta === consultaResumo && silencioso !== true) {
            totaisEvento.textContent = 'Não foi possível carregar o resumo. Escolhe «Atualizar» para tentar novamente.';
        }
    }
}

elemento('abrir-eventos').addEventListener('click', async () => {
    dialogoEventos.showModal();
    estadoEventos.textContent = 'A carregar eventos…';
    formEvento.hidden = fecharEvento.hidden = historico.hidden = eventosEliminados.hidden = true;
    const partes = Object.fromEntries(dataLisboa.formatToParts().map(({ type, value }) => [type, value]));
    if (!dataEvento.value) dataEvento.value = `${partes.year}-${partes.month}-${partes.day}`;
    if (!await carregarEventos()) {
        estadoEventos.textContent = 'Não foi possível consultar os eventos. Fecha esta janela e tenta novamente.';
        return;
    }
    mostrarListaEventos(ativo?.id);
    estadoEventos.textContent = '';
    carregarResumo();
});

const acoesEvento = {
    abrir: { method: 'POST', progresso: 'A abrir o evento…', concluida: 'Evento aberto.' },
    fechar: { method: 'PATCH', progresso: 'A fechar o evento…', concluida: 'Evento fechado.' },
    eliminar: { method: 'PATCH', progresso: 'A eliminar o evento…', concluida: 'Evento eliminado. Podes restaurá-lo em «Eventos eliminados».' },
    restaurar: { method: 'PATCH', progresso: 'A restaurar o evento…', concluida: 'Evento restaurado no histórico.' },
};

async function alterarEvento(acao, dados) {
    if (aAlterarEvento) return;
    const { method, progresso, concluida } = acoesEvento[acao];
    aAlterarEvento = true;
    mostrarListaEventos();
    estadoEventos.textContent = progresso;
    let preferido;
    try {
        await consultaEventos;
        const evento = await pedidoApi('/api/eventos', method, { ...dados, acao });
        preferido = evento.id;
        if (acao === 'abrir') nomeEvento.value = '';
        estadoEventos.textContent = concluida;
    } catch (erro) {
        estadoEventos.textContent = erro.status ? erro.message : 'Não foi possível confirmar a operação. Verifica o estado do evento.';
    } finally {
        await carregarEventos();
        aAlterarEvento = false;
        mostrarListaEventos(preferido);
        carregarResumo();
        if (acao === 'abrir' && ativo) carregarCatalogo();
    }
}

formEvento.addEventListener('submit', (evento) => {
    evento.preventDefault();
    alterarEvento('abrir', { nome: nomeEvento.value.trim(), data: dataEvento.value });
});
fecharEvento.addEventListener('click', () => {
    if (!ativo || aAlterarEvento) return;
    eventoAFechar = ativo.id;
    mensagemConfirmarFecho.textContent = `Queres fechar «${ativo.nome}»? O evento deixará de aceitar novas vendas. As vendas registadas ficam no histórico.`;
    confirmarFechoEvento.returnValue = '';
    confirmarFechoEvento.showModal();
});
confirmarFechoEvento.addEventListener('close', () => {
    const id = eventoAFechar;
    eventoAFechar = null;
    if (id !== null && confirmarFechoEvento.returnValue === 'confirmar') alterarEvento('fechar', { id });
});
eliminarEvento.addEventListener('click', () => {
    const selecionado = listaEventos.find(({ id }) => id === Number(escolhaEvento.value));
    if (eliminarEvento.disabled || !selecionado || selecionado.ativo || selecionado.eliminado) return;
    if (window.confirm(`Eliminar «${selecionado.nome}»? Podes restaurar o evento e consultar as vendas mais tarde.`)) {
        alterarEvento('eliminar', { id: selecionado.id });
    }
});
restaurarEvento.addEventListener('click', () => {
    if (escolhaEliminado.value) alterarEvento('restaurar', { id: Number(escolhaEliminado.value) });
});
escolhaEvento.addEventListener('change', () => {
    atualizarBotaoEliminar();
    carregarResumo();
});
atualizarResumo.addEventListener('click', carregarResumo);

const registar = elemento('registar-venda');
const voltar = elemento('voltar-pedido');
const estadoVenda = elemento('estado-venda');
const avisoVendaRegistada = document.createElement('p');
avisoVendaRegistada.className = 'aviso';
avisoVendaRegistada.setAttribute('role', 'status');
document.querySelector('.barra-conteudo').prepend(avisoVendaRegistada);
const chaveVenda = 'tasquinhas.vendaPendente';
let vendaPreparada;
let pendente;
let aRegistar = false;
let temporizadorAvisoVenda;

function mostrarVenda(venda, titulo) {
    elemento('titulo-resumo').textContent = titulo;
    elemento('evento-resumo').textContent = venda.eventoNome;
    elemento('total-resumo').textContent = formatar(venda.total);
    const linhas = venda.itens.map((produto) => {
        const linha = document.createElement('li');
        linha.textContent = `${produto.quantidade} × ${produto.nome}`;
        return linha;
    });
    elemento('itens-resumo').replaceChildren(...linhas);
}

function guardarPendente(venda) {
    pendente = venda;
    try {
        if (venda) sessionStorage.setItem(chaveVenda, JSON.stringify(venda));
        else sessionStorage.removeItem(chaveVenda);
    } catch {
        // O pedido continua disponível para repetir enquanto esta página estiver aberta.
    }
}

finalizar.addEventListener('click', () => {
    if (!ativo || pedido.size === 0 || eventoPedido !== ativo.id) return;
    avisoVendaRegistada.textContent = '';
    const itens = produtos.filter(({ id }) => pedido.has(id)).map(({ id, nome, preco }) => ({
        id, nome, preco, quantidade: pedido.get(id),
    }));
    vendaPreparada = {
        id: crypto.randomUUID(), eventoId: ativo.id, eventoNome: ativo.nome, itens,
        total: itens.reduce((total, item) => total + item.preco * item.quantidade, 0),
    };
    mostrarVenda(vendaPreparada, 'Confirmar venda');
    voltar.hidden = voltar.disabled = registar.disabled = false;
    registar.textContent = 'Registar venda';
    estadoVenda.textContent = '';
    resumo.showModal();
});

voltar.addEventListener('click', () => resumo.close());
resumo.addEventListener('close', focarProdutos);
resumo.addEventListener('cancel', (evento) => {
    if (pendente) evento.preventDefault();
});

registar.addEventListener('click', async () => {
    if (aRegistar) return;
    if (!vendaPreparada) {
        resumo.close();
        return;
    }
    aRegistar = registar.disabled = voltar.disabled = true;
    estadoVenda.textContent = 'A registar a venda…';
    const preparada = pendente ?? vendaPreparada;
    guardarPendente(preparada);
    try {
        const { id, eventoId, itens } = preparada;
        await pedidoApi('/api/vendas', 'POST', { id, eventoId, itens });
        guardarPendente(undefined);
        vendaPreparada = undefined;
        limparPedido();
        resumo.close();
        avisoVendaRegistada.textContent = 'Venda registada';
        clearTimeout(temporizadorAvisoVenda);
        temporizadorAvisoVenda = setTimeout(() => { avisoVendaRegistada.textContent = ''; }, 4500);
    } catch (erro) {
        if (erro.status >= 400 && erro.status < 500) {
            guardarPendente(undefined);
            vendaPreparada = undefined;
            registar.textContent = 'Fechar';
            voltar.hidden = true;
            estadoVenda.textContent = erro.message;
            if (erro.codigo === 'evento_fechado') {
                limparPedido();
                carregarEventos();
            }
            if (erro.codigo === 'catalogo_alterado') carregarCatalogo();
        } else {
            estadoVenda.textContent = 'Ainda não foi possível confirmar o registo. Tenta novamente para verificar esta venda.';
            registar.textContent = 'Tentar novamente';
        }
    } finally {
        aRegistar = registar.disabled = false;
        voltar.disabled = Boolean(pendente);
        if (resumo.open) registar.focus();
    }
});

try {
    const guardada = JSON.parse(sessionStorage.getItem(chaveVenda));
    if (guardada?.id && Array.isArray(guardada.itens)) {
        pendente = vendaPreparada = guardada;
        mostrarVenda(guardada, 'Confirmar registo da venda');
        voltar.disabled = true;
        registar.textContent = 'Tentar novamente';
        estadoVenda.textContent = 'Há uma venda pendente. Confirma o registo antes de continuar.';
        resumo.showModal();
    }
} catch {
    // O armazenamento do separador pode estar indisponível.
}

async function atualizarEventoVisivel() {
    const anterior = ativo?.id;
    if (document.visibilityState !== 'visible' || aAlterarEvento || !await carregarEventos()) return;
    if (ativo && ativo.id !== anterior) carregarCatalogo();
    if (dialogoEventos.open) {
        const selecaoAnterior = escolhaEvento.value;
        mostrarListaEventos();
        const selecionado = Number(escolhaEvento.value);
        if (selecaoAnterior !== escolhaEvento.value) carregarResumo();
        else if (ativo?.id === selecionado || anterior === selecionado) carregarResumo(true);
    }
}

carregarCatalogo();
carregarEventos();
document.addEventListener('visibilitychange', atualizarEventoVisivel);
setInterval(atualizarEventoVisivel, 30000);
