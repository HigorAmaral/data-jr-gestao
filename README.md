# DATA Jr. — Sistema de Gestão Financeira, Comercial e Operacional

Sistema oficial de gestão da **DATA Jr. — Desenvolvimento de Automação e Tecnologia Agrícola** (Empresa Júnior vinculada ao **IFC – Campus Araquari**), estruturado em conformidade com a **Resolução IFC nº 63/2021**.

---

## Principais Módulos e Funcionalidades

### Visão Geral
- **Dashboard & Indicadores**: KPIs financeiros anuais, meta de faturamento, fluxo mensal (entradas vs. saídas), distribuição por categoria, fundo de reinvestimento 100% na EJ, **Contas Pendentes com baixa rápida**, agenda e **Pauta Automática Pré-Mentoria NuVaBo** com cópia rápida.

### Financeiro
- **Lançamentos Financeiros**: Entradas e saídas com parcelamento (`1x`–`12x`), data de vencimento, anexo de comprovantes/NFs (PDF/imagem), filtros por ano/mês/tipo/status, exportação CSV e trava legal contra remuneração/pró-labore a membros.
- **Orçamentos & Propostas**: Calculadora comercial a partir do custo de peças (BOM), serviços extras, frete, tributação e margem; geração em PDF e **conversão em 1 clique para Projeto + Contrato**.
- **Notas Fiscais & Contratos**:
  - **NFS-e / DANFSe**: Cálculo automático de alíquota (`0%`, `2%`, `5%` ou manual), QR Code SVG de verificação, código verificador, exportação **XML** padrão ABRASF, envio por e-mail, lançamento direto no caixa e impressão A4.
  - **Contratos**: Minuta padrão DATA Jr. e **Contrato Colaborativo com a ConsuPEJ** (14 cláusulas completas, repasse via Cora SCD, foro Araquari/SC e testemunhas) pronto para PDF.
- **Resumo Mensal & DRE**: Consolidado mensal Jan–Dez, DRE anual adaptada para associação sem fins lucrativos e **Dossiê de Prestação de Contas (NIT/PROEPPI & NuVaBo)** imprimível.
- **Google Sheets (Sync)**: Importação e exportação bidirecional com planilhas Google Sheets.
- **Prestadores Externos**: Cadastro de prestadores e empresas parceiras (inclui **ConsuPEJ - Consultoria Agropecuária** pré-cadastrada).

### Operação, Hardware & Equipe
- **Produtos & Peças (BOM)**: Cadastro de produtos (ex.: *Micro Estação de Monitoramento*) com lista de peças necessárias ("receita"), links de compra e baixa automática de estoque ao produzir unidades.
- **Estoque de Hardware & Central de Compras**: Controle de quantidades, status de pedidos, ajuste rápido `+/-`, exportação CSV e **Central de Compras agrupada por loja/fornecedor** para itens zerados ou pendentes.
- **CRM & Estações em Campo**:
  - **Kanban estilo GitHub Projects**: Funil em 5 etapas (`Lead → Visita Técnica → Proposta → Contrato → Instalado`), arrastar e soltar (*drag & drop*), atribuição direta de responsável nos cards, filtro por responsável e **drawer lateral de detalhes** editável.
  - **Estações em Campo**: Controle de unidades instaladas (código serial, cliente, operadora/SIM, firmware, garantia e log de manutenção).
- **Equipe & Horas**: Gestão da diretoria/membros, contatos institucionais (NIT/PROEPPI & NuVaBo) e **apontamento de horas dedicadas à EJ**.
- **Projetos & Clientes**: Controle de projetos, valores contratados, recebidos, custos e margem.

### Experiência & Segurança
- **Acessos, RBAC & Backup**: Perfis `admin`, `diretoria`, `membro` e `orientador` (somente leitura), log de auditoria, exportação completa e **restauração via JSON** (16 tabelas).
- **Interface**: Barra lateral recolhível, breadcrumb e menu `+ Novo`, busca global `Ctrl+K`, sininho de alertas com dispensamento persistente, **Modo Escuro**, modais customizados e suporte **PWA** (`manifest.json` + Service Worker).

---

## Acesso Padrão (Seed Inicial)
- **E-mail**: `ej.datajunior@gmail.com`
- **Senha**: `datajr2027`

---

## Execução Local

```bash
npm install
npm --prefix client install
npm --prefix client run build
PORT=3000 node server/index.js
```

Acesse `http://localhost:3000`. Sem `DATABASE_URL`, o sistema cria e persiste automaticamente os dados em `data/datajr.db` (SQLite nativo do Node.js).

Para desenvolvimento com hot-reload:
```bash
# Terminal 1 (API)
npm run dev:server
# Terminal 2 (Frontend Vite)
npm run dev:client
```

---

## Deploy no Fabroku / PostgreSQL
1. Garanta no repositório `Procfile`, `package.json` (`heroku-postbuild`) e `client/package.json`.
2. Crie o app e vincule um banco **PostgreSQL** (`DATABASE_URL`).
3. Configure `JWT_SECRET` seguro e `NODE_ENV=production` nas variáveis de ambiente. O schema e o seed inicial são aplicados automaticamente no boot.
4. Valide com `fabroku verify` e faça o deploy a partir da branch `main`.
