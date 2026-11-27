# Caixa de vendas — Escola da Ventosa

Em «Eventos», cria e abre um evento com nome e data. Todos os telemóveis usam o mesmo link e o mesmo evento ativo. «Confirmar pedido» mostra os produtos e o valor. «Registar venda» guarda a venda na base de dados. O resumo do evento apresenta as quantidades e os valores por produto, o número de vendas e o total geral. Ao fechar o evento, o resumo fica disponível no histórico.

Em «Editar produtos», qualquer pessoa com o link pode adicionar, editar, remover ou ocultar produtos do catálogo partilhado. O campo opcional «Link da imagem» aceita um endereço público HTTPS. As vendas guardam o nome, a quantidade e o preço de cada produto no momento do registo. O histórico começa na primeira venda registada por esta versão.

## Execução local

Com Node.js 24, instala as dependências com `npm ci` e usa `netlify dev --port 8889` para servir a interface e a API. A API precisa de uma base de dados ligada com as migrações aplicadas pela Netlify.

Para manter o endereço e o catálogo, aplica estas alterações ao repositório ligado ao projeto Netlify existente. A Netlify publica a pasta `public`, executa `netlify/server/index.ts` e aplica a migração que acrescenta as tabelas `eventos` e `vendas`.
