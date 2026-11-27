const bcrypt = require('bcryptjs');
const db = require('./db');

async function ensureSchemaAndSeed() {
  const idCol = db.isPostgres
    ? 'SERIAL PRIMARY KEY'
    : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  const boolCol = db.isPostgres ? 'BOOLEAN DEFAULT FALSE' : 'INTEGER DEFAULT 0';
  const boolTrueCol = db.isPostgres ? 'BOOLEAN DEFAULT TRUE' : 'INTEGER DEFAULT 1';
  const tsCol = db.isPostgres
    ? 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP'
    : "TEXT DEFAULT (datetime('now'))";
  const moneyCol = db.isPostgres ? 'DOUBLE PRECISION' : 'REAL';

  await db.execDDL([
    `CREATE TABLE IF NOT EXISTS users (
      id ${idCol},
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS members (
      id ${idCol},
      name TEXT NOT NULL,
      role_title TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT 'Diretoria',
      course TEXT DEFAULT 'Sistemas de Informação / IFC Araquari',
      email TEXT,
      status TEXT NOT NULL DEFAULT 'Ativo',
      internship_hours INTEGER NOT NULL DEFAULT 0,
      internship_target INTEGER NOT NULL DEFAULT 160,
      is_founder ${boolCol},
      notes TEXT,
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS projects (
      id ${idCol},
      name TEXT NOT NULL,
      client_name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Automação Agrícola',
      status TEXT NOT NULL DEFAULT 'Em prospecção',
      contract_value ${moneyCol} NOT NULL DEFAULT 0,
      received_value ${moneyCol} NOT NULL DEFAULT 0,
      pending_value ${moneyCol} NOT NULL DEFAULT 0,
      total_cost ${moneyCol} NOT NULL DEFAULT 0,
      net_result ${moneyCol} NOT NULL DEFAULT 0,
      margin_pct TEXT DEFAULT '',
      responsible_member TEXT,
      ifc_advisor TEXT DEFAULT 'A definir (Servidor habilitado IFC)',
      start_date TEXT,
      end_date TEXT,
      description TEXT,
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS transactions (
      id ${idCol},
      tx_date TEXT NOT NULL,
      description TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('entrada', 'saida')),
      category TEXT NOT NULL,
      amount ${moneyCol} NOT NULL CHECK (amount >= 0),
      status TEXT NOT NULL DEFAULT 'pago' CHECK (status IN ('pago', 'pendente', 'cancelado')),
      payment_method TEXT DEFAULT 'PIX / Conta EJ',
      project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
      external_provider TEXT,
      invoice_number TEXT,
      due_date TEXT DEFAULT '',
      installment_label TEXT DEFAULT '',
      attachment_name TEXT DEFAULT '',
      attachment_data TEXT DEFAULT '',
      notes TEXT,
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS formalization_tasks (
      id ${idCol},
      title TEXT NOT NULL,
      responsible TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Formalização IFC',
      due_date TEXT,
      completed ${boolCol},
      priority TEXT NOT NULL DEFAULT 'Alta',
      notes TEXT,
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS meetings_docs (
      id ${idCol},
      title TEXT NOT NULL,
      doc_type TEXT NOT NULL DEFAULT 'Mentoria',
      event_date TEXT NOT NULL,
      organizer TEXT,
      summary TEXT,
      external_url TEXT,
      is_pinned ${boolTrueCol},
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS sheet_connections (
      id ${idCol},
      name TEXT NOT NULL,
      spreadsheet_id TEXT NOT NULL,
      spreadsheet_url TEXT,
      sheet_name TEXT NOT NULL DEFAULT 'Lançamentos',
      sync_mode TEXT NOT NULL DEFAULT 'import',
      last_synced_at TEXT,
      notes TEXT,
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS providers (
      id ${idCol},
      name TEXT NOT NULL,
      document TEXT,
      service_type TEXT NOT NULL DEFAULT 'Serviço Técnico',
      email TEXT,
      phone TEXT,
      status TEXT NOT NULL DEFAULT 'Ativo',
      notes TEXT,
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS invoices (
      id ${idCol},
      invoice_number TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'Serviço / Projeto',
      client_name TEXT NOT NULL,
      client_document TEXT,
      client_email TEXT,
      project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
      description TEXT NOT NULL,
      gross_amount ${moneyCol} NOT NULL DEFAULT 0,
      tax_amount ${moneyCol} NOT NULL DEFAULT 0,
      net_amount ${moneyCol} NOT NULL DEFAULT 0,
      issue_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Rascunho',
      transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
      notes TEXT,
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS contracts (
      id ${idCol},
      contract_number TEXT NOT NULL,
      title TEXT NOT NULL,
      client_name TEXT NOT NULL,
      client_document TEXT,
      client_address TEXT,
      project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
      scope TEXT NOT NULL,
      total_value ${moneyCol} NOT NULL DEFAULT 0,
      payment_terms TEXT DEFAULT '50% na assinatura e 50% na entrega',
      start_date TEXT,
      end_date TEXT,
      ifc_advisor TEXT DEFAULT 'Servidor habilitado IFC Campus Araquari',
      status TEXT NOT NULL DEFAULT 'Rascunho',
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS audit_logs (
      id ${idCol},
      user_email TEXT NOT NULL,
      action TEXT NOT NULL,
      entity TEXT NOT NULL,
      details TEXT,
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS products (
      id ${idCol},
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Estação / IoT Agro',
      description TEXT,
      sale_price ${moneyCol} NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Em desenvolvimento',
      assembly_steps TEXT,
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS product_parts (
      id ${idCol},
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      part_name TEXT NOT NULL,
      qty_required INTEGER NOT NULL DEFAULT 1,
      qty_in_stock INTEGER NOT NULL DEFAULT 0,
      unit_cost ${moneyCol} NOT NULL DEFAULT 0,
      unit TEXT DEFAULT 'un',
      location TEXT DEFAULT '',
      order_status TEXT DEFAULT '',
      order_number TEXT DEFAULT '',
      purchase_date TEXT DEFAULT '',
      supplier TEXT,
      buy_url TEXT,
      notes TEXT,
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS proposals (
      id ${idCol},
      proposal_number TEXT NOT NULL,
      client_name TEXT NOT NULL,
      client_contact TEXT DEFAULT '',
      client_property TEXT DEFAULT '',
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      bom_unit_cost ${moneyCol} NOT NULL DEFAULT 0,
      extra_services_cost ${moneyCol} NOT NULL DEFAULT 0,
      shipping_cost ${moneyCol} NOT NULL DEFAULT 0,
      tax_pct ${moneyCol} NOT NULL DEFAULT 0,
      margin_pct ${moneyCol} NOT NULL DEFAULT 30,
      total_value ${moneyCol} NOT NULL DEFAULT 0,
      valid_until TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Rascunho',
      notes TEXT DEFAULT '',
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS crm_leads (
      id ${idCol},
      name TEXT NOT NULL,
      phone TEXT DEFAULT '',
      property_name TEXT DEFAULT '',
      crop_type TEXT DEFAULT '',
      city TEXT DEFAULT '',
      stage TEXT NOT NULL DEFAULT 'Lead',
      estimated_value ${moneyCol} NOT NULL DEFAULT 0,
      next_action TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      assignee_member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
      assignee_name TEXT DEFAULT '',
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS field_units (
      id ${idCol},
      serial_code TEXT NOT NULL,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      client_name TEXT NOT NULL,
      location_desc TEXT DEFAULT '',
      sim_carrier TEXT DEFAULT '',
      sim_number TEXT DEFAULT '',
      firmware_version TEXT DEFAULT 'v1.0.0',
      installed_at TEXT DEFAULT '',
      warranty_until TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Ativa',
      maintenance_log TEXT DEFAULT '',
      created_at ${tsCol}
    )`,
    `CREATE TABLE IF NOT EXISTS member_hours (
      id ${idCol},
      member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      member_name TEXT NOT NULL,
      work_date TEXT NOT NULL,
      hours ${moneyCol} NOT NULL DEFAULT 0,
      activity TEXT NOT NULL,
      project_name TEXT DEFAULT '',
      created_at ${tsCol}
    )`,
    `CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(tx_date)`,
    `CREATE INDEX IF NOT EXISTS idx_transactions_type_status ON transactions(type, status)`,
    `CREATE INDEX IF NOT EXISTS idx_transactions_project ON transactions(project_id)`,
    `CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(issue_date)`,
    `CREATE INDEX IF NOT EXISTS idx_contracts_status ON contracts(status)`,
    `CREATE INDEX IF NOT EXISTS idx_product_parts_product ON product_parts(product_id)`,
    `CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(id DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_crm_leads_stage ON crm_leads(stage)`,
    `CREATE INDEX IF NOT EXISTS idx_field_units_status ON field_units(status)`,
    `CREATE INDEX IF NOT EXISTS idx_member_hours_member ON member_hours(member_id)`,
    `CREATE INDEX IF NOT EXISTS idx_proposals_status ON proposals(status)`,
  ]);

  // Migrações seguras para bancos já existentes
  const safeMigrations = [
    'ALTER TABLE products ADD COLUMN assembly_steps TEXT',
    "ALTER TABLE product_parts ADD COLUMN unit TEXT DEFAULT 'un'",
    "ALTER TABLE product_parts ADD COLUMN location TEXT DEFAULT ''",
    "ALTER TABLE product_parts ADD COLUMN order_status TEXT DEFAULT ''",
    "ALTER TABLE product_parts ADD COLUMN order_number TEXT DEFAULT ''",
    "ALTER TABLE product_parts ADD COLUMN purchase_date TEXT DEFAULT ''",
    'ALTER TABLE projects ADD COLUMN received_value REAL NOT NULL DEFAULT 0',
    'ALTER TABLE projects ADD COLUMN pending_value REAL NOT NULL DEFAULT 0',
    'ALTER TABLE projects ADD COLUMN total_cost REAL NOT NULL DEFAULT 0',
    'ALTER TABLE projects ADD COLUMN net_result REAL NOT NULL DEFAULT 0',
    "ALTER TABLE projects ADD COLUMN margin_pct TEXT DEFAULT ''",
    "ALTER TABLE transactions ADD COLUMN due_date TEXT DEFAULT ''",
    "ALTER TABLE transactions ADD COLUMN installment_label TEXT DEFAULT ''",
    "ALTER TABLE transactions ADD COLUMN attachment_name TEXT DEFAULT ''",
    "ALTER TABLE transactions ADD COLUMN attachment_data TEXT DEFAULT ''",
    'ALTER TABLE crm_leads ADD COLUMN assignee_member_id INTEGER',
    "ALTER TABLE crm_leads ADD COLUMN assignee_name TEXT DEFAULT ''",
  ];
  for (const sql of safeMigrations) {
    try {
      await db.execDDL([sql]);
    } catch {}
  }

  // Seed usuário institucional padrão
  const existingUsers = await db.queryOne('SELECT COUNT(*) AS cnt FROM users');
  if (Number(existingUsers.cnt) === 0) {
    const hash = await bcrypt.hash('datajr2027', 10);
    await db.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)',
      ['Diretoria Financeira DATA Jr.', 'ej.datajunior@gmail.com', hash, 'admin']
    );
  }

  // Seed equipe inicial da DATA Jr.
  const existingMembers = await db.queryOne('SELECT COUNT(*) AS cnt FROM members');
  if (Number(existingMembers.cnt) === 0) {
    const initialMembers = [
      ['Daniel Santos Hinsching', 'Presidente', 'Presidência & Institucional', 'IFC Campus Araquari', '', 'Ativo', 0, 160, true, 'Presidência e articulação institucional com NIT/PROEPPI e parceiros.'],
      ['Jonatas Silva Peraza', 'Gerente Financeiro', 'Diretoria Financeira', 'IFC Campus Araquari', 'ej.datajunior@gmail.com', 'Ativo', 0, 160, true, 'Gestão financeira, fluxo de caixa, contratos e notas fiscais da DATA Jr.'],
      ['Higor do Amaral Fritz', 'Gerente de Comunicação', 'Comunicação & Marketing', 'IFC Campus Araquari', '', 'Ativo', 0, 160, true, 'Comunicação institucional, sistemas, marca e relacionamento.'],
      ['Matheus Vidal Zenere', 'Diretoria de Projetos', 'Projetos & Design', 'IFC Campus Araquari', '', 'Ativo', 0, 160, true, 'Coordenação de projetos, entregas técnicas e identidade visual.'],
      ['Mikael A. Amaral', 'Diretor de Mercado', 'Mercado & Comercial', 'IFC Campus Araquari', '', 'Ativo', 0, 160, true, 'Prospecção comercial, CRM, propostas e parcerias no agro.'],
      ['Sara Kozoski', 'Diretoria de Recursos Humanos', 'Recursos Humanos', 'IFC Campus Araquari', '', 'Ativo', 0, 160, true, 'Gestão de pessoas, horas dedicadas e processos internos da EJ.'],
    ];

    for (const m of initialMembers) {
      await db.query(
        `INSERT INTO members (name, role_title, department, course, email, status, internship_hours, internship_target, is_founder, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        m
      );
    }
  }

  // Seed projeto piloto e lançamento financeiro espelhando a planilha 2027
  const existingProjects = await db.queryOne('SELECT COUNT(*) AS cnt FROM projects');
  let pilotProjectId = null;
  if (Number(existingProjects.cnt) === 0) {
    const proj = await db.queryOne(
      `INSERT INTO projects (name, client_name, category, status, contract_value, responsible_member, ifc_advisor, start_date, end_date, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [
        'Projeto Piloto — Automação Agrícola',
        'Cliente Piloto (Exemplo Planilha 2027)',
        'Automação Agrícola',
        'Concluído',
        5000.0,
        'Equipe DATA Jr.',
        'Supervisão técnica IFC (em formalização)',
        '2027-01-15',
        '2027-02-01',
        'Lançamento inicial importado da planilha Gestão Financeira - DATA (aba Lançamentos / 2027).',
      ]
    );
    pilotProjectId = proj ? proj.id : null;
  }

  const existingTx = await db.queryOne('SELECT COUNT(*) AS cnt FROM transactions');
  if (Number(existingTx.cnt) === 0) {
    await db.query(
      `INSERT INTO transactions (tx_date, description, type, category, amount, status, payment_method, project_id, invoice_number, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        '2027-02-01',
        'Receita de Projeto — Exemplo Planilha Gestão Financeira 2027',
        'entrada',
        'Projetos',
        5000.0,
        'pago',
        'Transferência / Conta EJ',
        pilotProjectId,
        'NF-SIM-2027-01',
        'Espelho do lançamento inicial da planilha Gestão Financeira - DATA (lucro líquido anual simulado R$ 5.000,00 / média mensal R$ 416,67).',
      ]
    );
  }

  // Seed checklist de formalização (Resolução IFC nº 63/2021 + NIT/PROEPPI 15/10/2026)
  const existingTasks = await db.queryOne('SELECT COUNT(*) AS cnt FROM formalization_tasks');
  if (Number(existingTasks.cnt) === 0) {
    const tasks = [
      ['Compartilhar a Resolução IFC nº 63/2021', 'NIT / PROEPPI', 'NIT/PROEPPI', '2026-11-30', false, 'Alta', 'Encaminhamento da reunião de 15/10/2026 (nit.proeppi@ifc.edu.br).'],
      ['Atualizar página institucional com fluxo de criação de EJs', 'NIT / PROEPPI', 'NIT/PROEPPI', '2026-12-10', false, 'Média', 'Publicação oficial do fluxo de tramitação de Empresas Juniores no IFC.'],
      ['Pesquisar participação de ensino médio, cooperação IFC–EJ, vinculação ao CNPJ do IFC e precificação', 'NIT / PROEPPI', 'Jurídico / Normativo', '2026-12-15', false, 'Alta', 'Esclarecer critérios de concorrência desleal, PI e cooperação.'],
      ['Compartilhar a norma e a síntese do processo institucional com a equipe', 'Cássio Murilo da Rosa', 'IFC Araquari', '2026-11-30', false, 'Alta', 'Alinhamento interno com a equipe fundadora da DATA Jr.'],
      ['Validar e confirmar encaminhamentos enviados pelo NIT com a equipe', 'Daniel Santos Hinsching & Ivo Marcos Riegel', 'Diretoria & IFC', '2026-12-05', false, 'Alta', 'Conferência dos retornos recebidos do NIT/PROEPPI.'],
      ['Indicação formal de servidor técnico responsável (registro ativo)', 'Diretoria DATA Jr. & Coordenação de Curso', 'Etapa Formalização', '2026-12-20', false, 'Alta', 'Exigência da Resolução IFC nº 63/2021 para supervisão técnica.'],
      ['Elaboração de Ata de Fundação, Estatuto Social e Definição de Cargos', 'Equipe Fundadora DATA Jr.', 'Etapa Formalização', '2027-01-15', false, 'Alta', 'Estatuto deve vedar remuneração/pró-labore a membros e prever reinvestimento integral.'],
      ['Abertura de conta própria e emissão de Nota Fiscal', 'Diretoria Financeira', 'Financeiro / CNPJ', '2027-01-30', false, 'Média', 'Recebimento direto de clientes para reinvestimento na EJ.'],
    ];

    for (const t of tasks) {
      await db.query(
        `INSERT INTO formalization_tasks (title, responsible, category, due_date, completed, priority, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        t
      );
    }
  }

  // Seed mentorias NuVaBo & documentos de referência
  const existingDocs = await db.queryOne('SELECT COUNT(*) AS cnt FROM meetings_docs');
  if (Number(existingDocs.cnt) === 0) {
    const docs = [
      [
        'Mentoria Recorrente: NuVaBo <> Data Jr.',
        'Mentoria',
        '2026-11-25',
        'Aslan Adolfo dos Santos (aslan@inoveq.com.br)',
        'Encontros semanais às quartas-feiras, das 15h às 16h (período 21/10/2026 a 17/12/2026; edição de 18/11/2026 estendida até 16h30).',
        '',
        true,
      ],
      [
        'Reunião de Formalização NIT / PROEPPI IFC',
        'Ata de Reunião',
        '2026-10-15',
        'NIT/PROEPPI, Ivo Marcos Riegel, Cássio Murilo da Rosa, Rafael Paes de Barros',
        'Definição do enquadramento pela Resolução IFC nº 63/2021: associação sem fins lucrativos, finalidade formativa, proibição de remuneração a membros, permissão de prestadores externos e estágio curricular não remunerado.',
        '',
        true,
      ],
      [
        'Planilha Gestão Financeira - DATA (Período 2027)',
        'Documento Drive',
        '2026-09-28',
        'ej.datajunior@gmail.com',
        'Estrutura original com abas Lançamentos, Resumo Mensal, Dashboard & Indicadores e DRE & Resultado Anual.',
        '',
        true,
      ],
      [
        'Canva — Convite para Pitch DATA Jr.',
        'Branding & Pitch',
        '2026-11-18',
        'Daniel Santos Hinsching & Matheus Vidal Zenere',
        'Design compartilhado no Canva para convite de pitch externo com assinatura "Desenvolvimento de Automação e Tecnologia Agrícola".',
        '',
        false,
      ],
    ];

    for (const d of docs) {
      await db.query(
        `INSERT INTO meetings_docs (title, doc_type, event_date, organizer, summary, external_url, is_pinned)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        d
      );
    }
  }

  // Seed produto inicial (Micro Estação de Monitoramento)
  const existingProducts = await db.queryOne('SELECT COUNT(*) AS cnt FROM products');
  if (Number(existingProducts.cnt) === 0) {
    const prod = await db.queryOne(
      `INSERT INTO products (name, category, description, sale_price, status)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [
        'Micro Estação de Monitoramento',
        'Estação / IoT Agro',
        'Estação de telemetria agrícola para monitoramento ambiental e envio de dados via GSM/GPRS.',
        850.0,
        'Em produção',
      ]
    );
    if (prod) {
      await db.query(
        `INSERT INTO product_parts (product_id, part_name, qty_required, qty_in_stock, unit_cost, supplier, buy_url, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          prod.id,
          'Módulo GSM GPRS SIM800L com antena',
          1,
          0,
          53.89,
          'Loja de Eletrônica / Mercado Livre',
          'https://lista.mercadolivre.com.br/modulo-gsm-gprs-sim800l-com-antena',
          'NF 253.897 • Compra inicial de protótipo',
        ]
      );
    }
  }

  // Garante ConsuPEJ cadastrada como empresa parceira em Prestadores Externos
  const existingConsupej = await db.queryOne(
    "SELECT id FROM providers WHERE LOWER(name) LIKE '%consupej%'"
  );
  if (!existingConsupej) {
    await db.query(
      `INSERT INTO providers (name, document, service_type, email, phone, status, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        'ConsuPEJ - Consultoria Agropecuária',
        '34.935.339/0001-00',
        'Parceira / Intermediação & Consultoria Agropecuária',
        'consupej@gmail.com',
        '',
        'Ativo',
        'Empresa Júnior parceira (IFC Campus Araquari • Sala C-211, Bloco C). Banco 403 Cora SCD • Ag. 0001 • Conta 1300173-2.',
      ]
    );
  }
}

module.exports = { ensureSchemaAndSeed };
