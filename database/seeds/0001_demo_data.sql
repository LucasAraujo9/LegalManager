-- =====================================================================
-- Seed DEMONSTRATIVO: 6 clientes e 6 processos FICTÍCIOS (nomes, CPFs e CNPJs inventados,
-- mas com dígitos verificadores válidos). Todos os registros têm "[DEMO]" nas observações,
-- para o script de limpeza (0001_demo_cleanup.sql) removê-los depois.
--
-- Como usar: Supabase > SQL Editor > New query > colar > Run.
-- Pré-requisito: migrations 0001 e 0002 aplicadas e seu usuário já criado.
-- Pode rodar mais de uma vez (não duplica: respeita CPF/CNPJ e CNJ únicos).
-- =====================================================================
do $$
declare
  v_email  text := 'lucas.arsza@gmail.com';   -- <<< e-mail do SEU usuário (altere se necessário)
  v_user   uuid;
  v_office uuid;
begin
  select id into v_user from auth.users where email = v_email;
  if v_user is null then
    raise exception 'Usuário % não encontrado em auth.users. Confira o e-mail.', v_email;
  end if;

  select office_id into v_office from public.profiles where id = v_user and deleted_at is null;
  if v_office is null then
    raise exception 'O usuário % não tem perfil/escritório (rode a migration 0001 e crie o perfil).', v_email;
  end if;

  -- ---------- Clientes ----------
  -- (SQL Editor roda como "postgres" e ignora o RLS, por isso office_id e created_by são explícitos.)
  insert into public.clients (office_id, created_by, person_type, name, document, email, phone, address, notes, status)
  values
    (v_office, v_user, 'fisica',   'Maria Souza Almeida',            '12345678909', 'maria.souza@exemplo.com',   '(11) 98888-1111',
      '{"street":"Rua das Flores","number":"120","district":"Centro","city":"São Paulo","state":"SP","zip":"01001-000"}'::jsonb,
      '[DEMO] Cliente fictícia.', 'active'),
    (v_office, v_user, 'fisica',   'João Pereira Lima',              '98765432100', 'joao.pereira@exemplo.com',  '(21) 97777-2222',
      '{"street":"Av. Atlântica","number":"500","district":"Copacabana","city":"Rio de Janeiro","state":"RJ","zip":"22010-000"}'::jsonb,
      '[DEMO] Cliente fictício.', 'active'),
    (v_office, v_user, 'fisica',   'Ana Carolina Ribeiro',           '11144477735', 'ana.ribeiro@exemplo.com',   '(31) 96666-3333',
      null, '[DEMO] Cliente fictícia.', 'active'),
    (v_office, v_user, 'fisica',   'Carlos Eduardo Mendes',          '24681357928', null,                        '(41) 95555-4444',
      null, '[DEMO] Cliente fictício, INATIVO (para testar o filtro).', 'inactive'),
    (v_office, v_user, 'juridica', 'Indústria Alfa Ltda.',           '11222333000181', 'contato@alfa.exemplo.com', '(11) 3333-5555',
      '{"street":"Av. Industrial","number":"1000","district":"Distrito Industrial","city":"Campinas","state":"SP","zip":"13000-000"}'::jsonb,
      '[DEMO] Empresa fictícia.', 'active'),
    (v_office, v_user, 'juridica', 'Comércio Beta S.A.',             '45678912000155', 'juridico@beta.exemplo.com', '(11) 3333-6666',
      null, '[DEMO] Empresa fictícia.', 'active')
  on conflict do nothing;

  -- ---------- Processos ----------
  insert into public.legal_cases
    (office_id, created_by, client_id, cnj_number, title, court, instance, court_division, district,
     legal_area, case_class, subject, opposing_party, responsible_id, distribution_date, status, notes)
  select v_office, v_user, c.id, x.cnj, x.title, x.court, x.instance, x.division, x.district,
         x.area, x.class, x.subject, x.opposing, v_user, x.dist::date, x.status, '[DEMO] Processo fictício.'
  from (values
    ('12345678909',    '0001234-71.2024.8.26.0100', 'Ação de indenização por danos morais', 'TJSP',  '1ª instância', '3ª Vara Cível',      'São Paulo',     'Cível',       'Procedimento Comum Cível', 'Indenização por Dano Moral', 'Banco Exemplo S.A.',    '2024-03-15', 'active'),
    ('98765432100',    '0004567-08.2022.8.26.0001', 'Ação de cobrança',                     'TJSP',  '1ª instância', '1ª Vara Cível',      'São Paulo',     'Cível',       'Procedimento Comum Cível', 'Contratos de Consumo',       'Construtora Modelo Ltda.', '2022-06-02', 'suspended'),
    ('11222333000181', '0009876-61.2023.5.02.0011', 'Reclamação trabalhista',               'TRT-2', '1ª instância', '11ª Vara do Trabalho', 'São Paulo',   'Trabalhista', 'Ação Trabalhista - Rito Ordinário', 'Verbas Rescisórias', 'Ex-empregado (fictício)',   '2023-09-20', 'active'),
    ('45678912000155', '0002345-10.2024.4.03.6100', 'Mandado de segurança tributário',      'TRF-3', '1ª instância', '5ª Vara Federal',    'São Paulo',     'Tributário',  'Mandado de Segurança',     'ICMS / Tributos',            'Fazenda Nacional',        '2024-01-10', 'active'),
    ('11144477735',    '0007788-28.2021.8.19.0001', 'Divórcio consensual',                  'TJRJ',  '1ª instância', '2ª Vara de Família', 'Rio de Janeiro','Família',     'Divórcio Consensual',      'Dissolução de Casamento',    'Cônjuge (fictício)',      '2021-11-05', 'archived'),
    ('24681357928',    null,                        'Consulta preliminar (sem número CNJ)', null,    null,           null,                 null,            'Cível',       null,                       null,                         null,                      null,         'active')
  ) as x(doc, cnj, title, court, instance, division, district, area, class, subject, opposing, dist, status)
  join public.clients c on c.office_id = v_office and c.document = x.doc and c.deleted_at is null
  on conflict do nothing;

  -- ---------- Movimentações (manuais) ----------
  insert into public.case_movements (office_id, created_by, case_id, movement_date, description, source)
  select v_office, v_user, p.id, x.dt::timestamptz, '[DEMO] ' || x.descr, 'manual'
  from (values
    ('0001234-71.2024.8.26.0100', '2024-03-15T12:00:00-03:00', 'Distribuição da petição inicial'),
    ('0001234-71.2024.8.26.0100', '2024-04-02T12:00:00-03:00', 'Citação da parte ré'),
    ('0001234-71.2024.8.26.0100', '2024-05-20T12:00:00-03:00', 'Juntada de contestação'),
    ('0001234-71.2024.8.26.0100', '2024-06-11T12:00:00-03:00', 'Despacho: manifestação do autor em 15 dias'),
    ('0009876-61.2023.5.02.0011', '2023-09-20T12:00:00-03:00', 'Distribuição da reclamação'),
    ('0009876-61.2023.5.02.0011', '2023-11-08T12:00:00-03:00', 'Audiência inicial designada'),
    ('0004567-08.2022.8.26.0001', '2022-06-02T12:00:00-03:00', 'Distribuição da ação'),
    ('0004567-08.2022.8.26.0001', '2023-02-14T12:00:00-03:00', 'Processo suspenso por acordo entre as partes')
  ) as x(cnj, dt, descr)
  join public.legal_cases p on p.office_id = v_office and p.cnj_number = x.cnj and p.deleted_at is null
  on conflict do nothing;

  -- ---------- Tarefas ----------
  -- (sem restrição de unicidade: para não duplicar ao rodar de novo, só insere se ainda não houver tarefas demo)
  if not exists (select 1 from public.tasks where office_id = v_office and description like '[DEMO]%') then
    insert into public.tasks
      (office_id, created_by, title, description, priority, status, assignee_id, client_id, case_id, start_date, due_date, completed_at)
    select v_office, v_user, x.title, '[DEMO] ' || x.descr, x.prio, x.status, v_user, c.id, p.id,
           x.start_d::date, x.due_d::date, case when x.status = 'completed' then now() else null end
    from (values
      ('Protocolar réplica à contestação',       'Prazo interno para revisão antes do protocolo.', 'urgent',  'pending',     '12345678909', '0001234-71.2024.8.26.0100', (current_date - 5)::text, (current_date - 2)::text),
      ('Reunião com a cliente Maria Souza',      'Alinhar estratégia após a contestação.',          'high',    'pending',     '12345678909', null,                         current_date::text,        (current_date + 1)::text),
      ('Preparar documentos para a audiência',   'Reunir procuração, holerites e provas.',          'high',    'in_progress', '11222333000181', '0009876-61.2023.5.02.0011', (current_date - 3)::text, (current_date + 6)::text),
      ('Enviar cópia do processo ao cliente',    'Enviar por e-mail após assinatura do termo.',     'medium',  'pending',     '98765432100', null,                         null,                      (current_date + 10)::text),
      ('Revisar minuta do acordo',               'Conferir cláusulas de pagamento.',                'low',     'completed',   '98765432100', '0004567-08.2022.8.26.0001', (current_date - 20)::text, (current_date - 15)::text),
      ('Pesquisar jurisprudência (cancelada)',   'Deixou de ser necessária.',                       'low',     'cancelled',   '45678912000155', null,                      null,                      null)
    ) as x(title, descr, prio, status, doc, cnj, start_d, due_d)
    join public.clients c on c.office_id = v_office and c.document = x.doc and c.deleted_at is null
    left join public.legal_cases p on p.office_id = v_office and p.cnj_number = x.cnj and p.deleted_at is null;
  end if;

  -- ---------- Prazos ----------
  -- (datas fictícias relativas a hoje; em produção a data é sempre informada pelo advogado)
  if not exists (select 1 from public.deadlines where office_id = v_office and notes like '[DEMO]%') then
    insert into public.deadlines
      (office_id, created_by, kind, description, due_date, case_id, assignee_id, status, completed_at, notes)
    select v_office, v_user, x.kind, x.descr, (current_date + x.off), p.id, v_user, x.status,
           case when x.status = 'done' then now() else null end, '[DEMO] ' || x.note
    from (values
      ('procedural', 'Manifestação sobre a contestação', '0001234-71.2024.8.26.0100', 3,   'pending', 'Prazo de 15 dias do despacho.'),
      ('procedural', 'Rol de testemunhas',               '0009876-61.2023.5.02.0011', -2,  'pending', 'Prazo vencido para demonstração.'),
      ('procedural', 'Recurso ordinário',                '0009876-61.2023.5.02.0011', 12,  'pending', 'Exemplo de prazo futuro.'),
      ('procedural', 'Juntada de comprovante de acordo', '0004567-08.2022.8.26.0001', -10, 'done',    'Prazo cumprido.'),
      ('internal',   'Revisar minutas da semana',        null,                        1,   'pending', 'Prazo interno sem processo.'),
      ('internal',   'Renovar certificado digital',      null,                        30,  'pending', 'Prazo interno sem processo.')
    ) as x(kind, descr, cnj, off, status, note)
    left join public.legal_cases p on p.office_id = v_office and p.cnj_number = x.cnj and p.deleted_at is null;
  end if;

  raise notice 'Seed concluído para o escritório % (usuário %).', v_office, v_email;
end $$;

-- Conferência:
select 'prazos' as tabela, count(*) from public.deadlines where notes like '[DEMO]%'
union all
select 'tarefas', count(*) from public.tasks where description like '[DEMO]%'
union all
select 'clientes', count(*) from public.clients where notes like '[DEMO]%'
union all
select 'processos', count(*) from public.legal_cases where notes like '[DEMO]%'
union all
select 'movimentações', count(*) from public.case_movements where description like '[DEMO]%';
