# PoGoSearch

**Construtor visual de pesquisas para Pokémon GO** — funciona no PC e no celular como **PWA instalável e offline**, com suporte completo a **Português (PT-BR)**, **Inglês (EN)** e **Alemão (DE)** tanto na interface quanto nas strings de pesquisa geradas!

🌐 **App online (GitHub Pages):** https://malonefreak.github.io/PoGoSearch/  
📦 **Repositório:** https://github.com/MaloneFreak/PoGoSearch

---

## Principais Recursos / Features

- **Construtor visual completo (14 categorias + Lista de Amigos):**
  - Espécies & Dex (autocomplete com todas as 1.025 espécies em EN/PT/DE, `+família`, faixas numéricas)
  - Avaliação & IVs (`0*`–`4*`, IVs individuais 0–4, atalhos PvP / Nundo / Hundo)
  - PC & PS com limites rápidos de Copinha, Grande Liga, Ultra-liga e Liga Mestra
  - 18 Tipos com modo **Tipo**, **Fraco contra (`<`)** e **Forte contra (`>`)** em **OU (`,`)** ou **E (`&`)**
  - Status especiais (brilhante, sortudo, sombroso, purificado, lendário, mítico, ultracriatura, traje, fundos, doce GG, etc.)
  - Ataques por slot (`@`, `@1`, `@2`, `@3`), `@especial`, `@clima`, 2º ataque (`!@3move` / `@3move`) e Efeito de Aventura
  - Dinamax, Gigamax e níveis de Ataque Max / Guarda Max / Espírito Max
  - Evolução & Mega (níveis 0–4, fusão, evolução por troca, nova entrada na Dex)
  - Origem / Encontro (reides, chocado, pesquisa, LBG, Rocket, retrato, trocado + macro "Capturado na natureza")
  - Regiões (Kanto a Paldea), Companheiro & Doces (`docekm`, `total`, `totaldoce`), Idade / Ano / Distância, Tamanho & Gênero e Etiquetas (`#tag`)
  - **Tri-state nos chips:** 1 clique inclui (verde), 2 cliques exclui com `!` (coral), 3 cliques remove
- **Importação de Pokédex & Coleção via CSV (100% local / offline):**
  - Detecta automaticamente **PokeGenie**, **Calcy IV**, **Pokédex Simples** (`,` / `;` / `Tab`, UTF-8 BOM)
  - Mapeador manual de colunas para CSVs personalizados
  - Modelos prontos para baixar e botão **Carregar exemplo**
  - Geradores inteligentes: espécies conhecidas (Dex ou `+família`), faltantes na Pokédex por região, Shiny Dex faltante, limpeza segura de duplicados e seleção manual (inclusive `Dex + PC exato`)
- **Modelos Prontos & Tradutor/Inspetor de Strings:**
  - 12 presets úteis (limpeza segura, PvP, Nundo, 100 km+, 2016–2019, Max Battle, Frustração, Amigos, etc.)
  - Cole qualquer string para detectar o idioma, traduzir entre PT-BR / EN / DE e receber avisos de sintaxe
- **Pesquisas Salvas & Compartilhamento:**
  - Salva offline no `localStorage` com exportação/importação JSON
  - Botão **Compartilhar** gera link direto `#q=...` com a pesquisa embutida
- **Temas claro e escuro** + **PWA offline instalável**

---

## Como instalar como App (PWA)

- **PC (Chrome / Edge):** abra o site e clique no ícone de instalação na barra de endereços (ou no botão *Instalar app* no cabeçalho).
- **Android (Chrome):** menu `⋮` → *Instalar aplicativo* / *Adicionar à tela inicial*.
- **iPhone / iPad (Safari):** ícone *Compartilhar* → *Adicionar à Tela de Início*.

---

## Como personalizar os ícones e artes

Você pode substituir os arquivos abaixo mantendo os mesmos nomes e o GitHub Pages atualizará o app automaticamente após o `push`:

- `public/favicon.svg` — ícone vetorial da aba do navegador
- `public/icons/icon-192.png` — ícone PWA `192×192`
- `public/icons/icon-512.png` — ícone PWA `512×512`
- `public/icons/apple-touch-icon.png` — ícone iOS `180×180`

---

## Desenvolvimento local / Local development

```bash
npm install
npm run dev      # inicia servidor local Vite
npm test         # executa testes unitários (Vitest)
npm run build    # gera bundle de produção em dist/
npm run gen:pokedex  # (opcional) atualiza src/data/pokedex.json via PokeAPI CSV
```

> Aviso: PoGoSearch é um projeto independente feito para jogadores e não possui afiliação com Niantic, Scopely ou The Pokémon Company.
