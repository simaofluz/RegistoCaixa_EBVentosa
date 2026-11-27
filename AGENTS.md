# Convenções do projeto

- A aplicação é estática. `public/index.html` define a interface, `public/caixa.css` define a apresentação e `public/caixa.js` contém o catálogo e a lógica das vendas.
- Mantenha os preços em cêntimos inteiros. Converta para euros apenas ao apresentar valores em português de Portugal.
- O pedido em curso pertence ao separador do navegador. A confirmação grava a venda no evento ativo, com preços em cêntimos, e não processa pagamentos externos.
- Publique `public` diretamente, sem introduzir um passo de compilação. Os controlos devem funcionar por toque e teclado.
