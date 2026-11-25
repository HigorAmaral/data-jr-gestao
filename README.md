# DATA Jr. — Sistema de Gestão Financeira e Administrativa

Sistema oficial de gestão financeira, administrativa, projetos e governança da **DATA Jr. — Desenvolvimento de Automação e Tecnologia Agrícola** (Empresa Júnior vinculada ao **IFC – Campus Araquari**), estruturado em conformidade com a **Resolução IFC nº 63/2021**.

## Funcionalidades
- **Dashboard & Indicadores**: KPIs anuais, gráficos de fluxo mensal e por categoria, progresso da formalização e agenda de mentorias NuVaBo.
- **Lançamentos Financeiros**: Entradas e saídas, filtros por ano/mês/tipo/status, exportação CSV e trava de conformidade legal (bloqueio de remuneração/pró-labore a membros, mantendo foco em reinvestimento e permissão para prestadores externos).
- **Resumo Mensal & DRE Anual**: Consolidado Jan–Dez e DRE adaptada para associação sem fins lucrativos, com suporte a impressão/PDF.
- **Equipe & Estágio Curricular**: Gestão de diretoria/membros, horas de estágio curricular obrigatório não remunerado, contatos do NIT/PROEPPI IFC e mentoria NuVaBo.
- **Projetos & Clientes**: Controle de projetos agro/tech, orientador técnico IFC, valores e status.
- **Formalização & Documentos**: Checklist interativo da Resolução IFC nº 63/2021 e registro de atas/links (Planilha 2027, Canva Pitch, Drive).

## Acesso Padrão (Seed Inicial)
- **E-mail**: `ej.datajunior@gmail.com`
- **Senha**: `datajr2027`

## Execução Local
```bash
npm install
npm run build
npm start
```
Acesse `http://localhost:3000`. Sem `DATABASE_URL`, o sistema cria e persiste automaticamente os dados em `data/datajr.db` (SQLite nativo do Node.js).

Para desenvolvimento com hot-reload do frontend:
```bash
# Terminal 1
npm run dev:server
# Terminal 2
npm run dev:client
```

## Deploy no Fabroku (IFC Campus Araquari)
1. Garanta que o repositório Git tenha `Procfile`, `package.json` (com `heroku-postbuild`) e `client/package.json`.
2. Crie o app e vincule um banco PostgreSQL no Fabroku/Dokku.
3. Configure as variáveis de ambiente (ex.: `JWT_SECRET` seguro e `NODE_ENV=production`). A variável `DATABASE_URL` é detectada automaticamente e o schema + dados iniciais são criados no boot.
4. Valide com `fabroku verify` e faça o deploy pelo fluxo GitHub/Fabroku.
