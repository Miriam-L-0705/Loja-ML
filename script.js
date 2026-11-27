"use strict";

/* ==========================================================
   Painel de Produtos ML
   - Classe Produto guarda o estado (estoque e quantidade no carrinho)
   - A interface é atualizada só onde algo mudou
   - Os cliques usam delegação de eventos (um único listener)
   ========================================================== */

class Produto {
    constructor(id, nome, preco, estoque) {
        this.id = id;
        this.nome = nome;
        this.preco = preco;
        this.estoque = estoque;
        this.noCarrinho = 0;
    }

    get disponivel() {
        return this.estoque > 0;
    }

    get subtotal() {
        return this.preco * this.noCarrinho;
    }

    comprar() {
        if (!this.disponivel) {
            return false;
        }
        this.estoque -= 1;
        this.noCarrinho += 1;
        return true;
    }

    devolver() {
        if (this.noCarrinho === 0) {
            return false;
        }
        this.estoque += 1;
        this.noCarrinho -= 1;
        return true;
    }

    // Devolve tudo de uma vez (sem precisar de laço)
    devolverTudo() {
        this.estoque += this.noCarrinho;
        this.noCarrinho = 0;
    }
}

const CHAVE_STORAGE = "loja-ml-carrinho";
const TEMPO_AVISO = 2200;

const formatadorMoeda = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
});

const $ = (id) => document.getElementById(id);

const elementos = {
    topo: $("topo"),
    principal: $("principal"),
    lista: $("listaProdutos"),
    contador: $("contadorCarrinho"),
    carrinho: $("carrinho"),
    fundo: $("fundo"),
    abrir: $("abrirCarrinho"),
    fechar: $("fecharCarrinho"),
    vazio: $("carrinhoVazio"),
    itens: $("itensCarrinho"),
    total: $("totalCarrinho"),
    finalizar: $("finalizarCompra"),
    esvaziar: $("esvaziarCarrinho"),
    toast: $("toast"),
};

const produtos = new Map();
const cards = new Map();
let temporizadorToast = null;

const formatar = (valor) => formatadorMoeda.format(valor);

/* ---------- Avisos ---------- */
function mostrarAviso(mensagem) {
    elementos.toast.textContent = mensagem;
    elementos.toast.classList.add("visivel");
    clearTimeout(temporizadorToast);
    temporizadorToast = setTimeout(() => {
        elementos.toast.classList.remove("visivel");
    }, TEMPO_AVISO);
}

/* ---------- Armazenamento local ---------- */
function salvarCarrinho() {
    const dados = {};
    produtos.forEach((produto) => {
        if (produto.noCarrinho > 0) {
            dados[produto.id] = produto.noCarrinho;
        }
    });
    try {
        localStorage.setItem(CHAVE_STORAGE, JSON.stringify(dados));
    } catch (erro) {
        // modo privado ou storage cheio: o site continua funcionando sem salvar
    }
}

function restaurarCarrinho() {
    let dados = {};
    try {
        dados = JSON.parse(localStorage.getItem(CHAVE_STORAGE)) || {};
    } catch (erro) {
        dados = {};
    }
    Object.entries(dados).forEach(([id, quantidade]) => {
        const produto = produtos.get(id);
        if (!produto) {
            return;
        }
        // Number.isInteger evita que um valor adulterado no storage quebre a página
        const qtd = Number.isInteger(quantidade) ? quantidade : 0;
        for (let i = 0; i < qtd && produto.comprar(); i++) {
            // comprar() já respeita o estoque disponível
        }
    });
}

/* ---------- Atualização da interface ---------- */
function atualizarCard(produto) {
    const card = cards.get(produto.id);
    const selo = card.querySelector(".selo-estoque");
    const botaoComprar = card.querySelector(".btn-comprar");
    const botaoDevolver = card.querySelector(".btn-devolver");

    selo.classList.remove("ultimas", "zerado");

    if (produto.estoque === 0) {
        selo.textContent = "Esgotado";
        selo.classList.add("zerado");
    } else if (produto.estoque <= 2) {
        selo.textContent = produto.estoque === 1 ? "Última unidade" : `Últimas ${produto.estoque} unidades`;
        selo.classList.add("ultimas");
    } else {
        selo.textContent = `${produto.estoque} em estoque`;
    }

    card.classList.toggle("esgotado", !produto.disponivel);
    botaoComprar.disabled = !produto.disponivel;
    botaoDevolver.disabled = produto.noCarrinho === 0;
    botaoComprar.textContent = produto.disponivel ? "Comprar" : "Esgotado";
}

function criarItemCarrinho(produto) {
    const item = document.createElement("li");
    item.className = "item-carrinho";

    const nome = document.createElement("span");
    nome.className = "item-nome";
    nome.textContent = produto.nome;

    const subtotal = document.createElement("span");
    subtotal.className = "item-subtotal";
    subtotal.textContent = formatar(produto.subtotal);

    const controles = document.createElement("div");
    controles.className = "item-controles";

    const menos = document.createElement("button");
    menos.type = "button";
    menos.textContent = "−";
    menos.dataset.acao = "menos";
    menos.dataset.id = produto.id;
    menos.setAttribute("aria-label", `Remover uma unidade de ${produto.nome}`);

    const quantidade = document.createElement("span");
    quantidade.className = "item-quantidade";
    quantidade.textContent = produto.noCarrinho;

    const mais = document.createElement("button");
    mais.type = "button";
    mais.textContent = "+";
    mais.dataset.acao = "mais";
    mais.dataset.id = produto.id;
    mais.disabled = !produto.disponivel;
    mais.setAttribute("aria-label", `Adicionar uma unidade de ${produto.nome}`);

    controles.append(menos, quantidade, mais);
    item.append(nome, subtotal, controles);
    return item;
}

function atualizarCarrinho() {
    let totalItens = 0;
    let totalValor = 0;
    const fragmento = document.createDocumentFragment(); // monta fora do DOM e insere uma vez só

    produtos.forEach((produto) => {
        if (produto.noCarrinho > 0) {
            totalItens += produto.noCarrinho;
            totalValor += produto.subtotal;
            fragmento.appendChild(criarItemCarrinho(produto));
        }
    });

    elementos.itens.replaceChildren(fragmento);

    const vazio = totalItens === 0;
    elementos.contador.textContent = totalItens;
    elementos.abrir.setAttribute(
        "aria-label",
        `Abrir carrinho, ${totalItens} ${totalItens === 1 ? "item" : "itens"}`
    );
    elementos.total.textContent = formatar(totalValor);
    elementos.vazio.classList.toggle("escondido", !vazio);
    elementos.finalizar.disabled = vazio;
    elementos.esvaziar.disabled = vazio;
}

// Atualiza só o card que mudou (ou todos, se nenhum for informado)
function atualizar(produto) {
    if (produto) {
        atualizarCard(produto);
    } else {
        produtos.forEach(atualizarCard);
    }
    atualizarCarrinho();
    salvarCarrinho();
}

/* ---------- Ações ---------- */
const carrinhoAberto = () => elementos.carrinho.classList.contains("aberto");

// Com o carrinho aberto, o próprio carrinho já mostra a mudança;
// o aviso ficaria por cima dos botões, então só aparece com o carrinho fechado.
function comprarProduto(produto) {
    const ok = produto.comprar();
    if (!carrinhoAberto()) {
        mostrarAviso(ok ? `${produto.nome} adicionada ao carrinho` : `${produto.nome} está esgotada`);
    }
    atualizar(produto);
}

function devolverProduto(produto) {
    if (produto.devolver() && !carrinhoAberto()) {
        mostrarAviso(`${produto.nome} devolvida ao estoque`);
    }
    atualizar(produto);
}

function abrirCarrinho() {
    elementos.carrinho.inert = false;
    // "inert" nas áreas de fundo prende o foco do teclado dentro do carrinho
    elementos.topo.inert = true;
    elementos.principal.inert = true;
    elementos.carrinho.classList.add("aberto");
    elementos.fundo.classList.add("ativo");
    elementos.abrir.setAttribute("aria-expanded", "true");
    elementos.fechar.focus();
}

function fecharCarrinho() {
    elementos.carrinho.classList.remove("aberto");
    elementos.fundo.classList.remove("ativo");
    elementos.carrinho.inert = true;
    elementos.topo.inert = false;
    elementos.principal.inert = false;
    elementos.abrir.setAttribute("aria-expanded", "false");
    elementos.abrir.focus();
}

function finalizarCompra() {
    let totalValor = 0;
    produtos.forEach((produto) => {
        totalValor += produto.subtotal;
        produto.noCarrinho = 0; // o estoque continua baixo: os itens foram vendidos
    });
    atualizar();
    fecharCarrinho();
    mostrarAviso(`Compra finalizada! Total: ${formatar(totalValor)}`);
}

function esvaziarCarrinho() {
    produtos.forEach((produto) => produto.devolverTudo());
    atualizar();
    mostrarAviso("Carrinho esvaziado");
}

/* ---------- Montagem dos cards ---------- */
function configurarCard(card) {
    const produto = new Produto(
        card.dataset.id,
        card.dataset.nome,
        Number(card.dataset.preco),
        Number(card.dataset.estoque)
    );
    produtos.set(produto.id, produto);
    cards.set(produto.id, card);
    card.querySelector(".preco").textContent = formatar(produto.preco);
}

// Delegação de eventos: um listener para todos os cards
elementos.lista.addEventListener("click", (evento) => {
    const botao = evento.target.closest("button");
    const card = evento.target.closest(".opcoes");
    if (!botao || !card) {
        return;
    }
    const produto = produtos.get(card.dataset.id);

    if (botao.classList.contains("btn-comprar")) {
        comprarProduto(produto);
    } else if (botao.classList.contains("btn-devolver")) {
        devolverProduto(produto);
    } else if (botao.classList.contains("btn-info")) {
        const detalhes = card.querySelector(".detalhes");
        const escondido = detalhes.classList.toggle("escondido");
        botao.setAttribute("aria-expanded", String(!escondido));
        botao.textContent = escondido ? "Ver informações" : "Ocultar informações";
    }
});

// Delegação também nos botões + e − do carrinho
elementos.itens.addEventListener("click", (evento) => {
    const botao = evento.target.closest("button[data-acao]");
    if (!botao) {
        return;
    }
    const produto = produtos.get(botao.dataset.id);
    if (botao.dataset.acao === "mais") {
        comprarProduto(produto);
    } else {
        devolverProduto(produto);
    }
});

elementos.abrir.addEventListener("click", abrirCarrinho);
elementos.fechar.addEventListener("click", fecharCarrinho);
elementos.fundo.addEventListener("click", fecharCarrinho);
elementos.finalizar.addEventListener("click", finalizarCompra);
elementos.esvaziar.addEventListener("click", esvaziarCarrinho);

document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && carrinhoAberto()) {
        fecharCarrinho();
    }
});

/* ---------- Início ---------- */
document.querySelectorAll(".opcoes").forEach(configurarCard);
restaurarCarrinho();
atualizar();
