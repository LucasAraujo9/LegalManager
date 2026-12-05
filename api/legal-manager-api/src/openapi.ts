import { z } from 'zod';
import { changePasswordSchema, loginSchema, refreshSchema } from './validators/auth';
import { createCaseSchema, updateCaseSchema } from './validators/cases';
import { createClientSchema, updateClientSchema } from './validators/clients';
import { createDeadlineSchema, updateDeadlineSchema } from './validators/deadlines';
import { createMovementSchema, updateMovementSchema } from './validators/movements';
import { createMemberSchema, resetPasswordSchema, updateMemberSchema } from './validators/members';
import { updateProfileSchema } from './validators/settings';
import { createTaskSchema, updateTaskSchema } from './validators/tasks';

/** Converte um schema zod em JSON Schema (entrada), reaproveitando as regras reais de validação. */
function body(schema: z.ZodType) {
  const { $schema: _omit, ...json } = z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>;
  return { required: true, content: { 'application/json': { schema: json } } };
}

const secured = [{ bearerAuth: [] }];
const err = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
});
const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
const caseIdParam = { name: 'caseId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
const commonErrors = { 401: err('Token ausente, inválido ou expirado'), 422: err('Dados inválidos') };
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: unknown) => ({ 'application/json': { schema } });

export function buildOpenApi() {
  return {
    openapi: '3.1.0',
    info: {
      title: 'LegalManager API',
      version: '0.1.0',
      description:
        'API REST do LegalManager. Para testar rotas protegidas: execute **POST /api/v1/auth/login** abaixo, copie o access_token (vale 15 min), clique em **Authorize** e cole apenas o token. Todas as rotas de negócio usam o token PRÓPRIO e só enxergam dados do escritório do usuário.',
    },
    tags: [{ name: 'Sistema' }, { name: 'Autenticação' }, { name: 'Clientes' }, { name: 'Processos' }, { name: 'Movimentações' }, { name: 'Tarefas' }, { name: 'Prazos' }, { name: 'Documentos' }, { name: 'Dashboard' }, { name: 'Configurações' }, { name: 'Membros' }],
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      schemas: {
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'object',
              properties: { code: { type: 'string' }, message: { type: 'string' }, details: {} },
              required: ['code', 'message'],
            },
          },
        },
        Client: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            office_id: { type: 'string', format: 'uuid' },
            person_type: { type: 'string', enum: ['fisica', 'juridica'] },
            name: { type: 'string' },
            document: { type: ['string', 'null'], description: 'CPF/CNPJ sem máscara' },
            email: { type: ['string', 'null'] },
            phone: { type: ['string', 'null'] },
            address: { type: ['object', 'null'] },
            notes: { type: ['string', 'null'] },
            status: { type: 'string', enum: ['active', 'inactive'] },
            created_at: { type: 'string', format: 'date-time' },
            updated_at: { type: 'string', format: 'date-time' },
          },
        },
        ClientPage: {
          type: 'object',
          properties: {
            items: { type: 'array', items: ref('Client') },
            total: { type: 'integer' },
            page: { type: 'integer' },
            pageSize: { type: 'integer' },
          },
        },
      },
    },
    paths: {
      '/health': {
        get: { tags: ['Sistema'], summary: 'Verifica se a API está no ar', responses: { 200: { description: 'OK' } } },
      },
      '/api/v1/me': {
        get: {
          tags: ['Sistema'], summary: 'Usuário autenticado', security: secured,
          responses: { 200: { description: 'Usuário do token' }, 401: commonErrors[401] },
        },
      },
      '/api/v1/profiles': {
        get: {
          tags: ['Sistema'], summary: 'Membros do escritório (para escolher responsáveis)', security: secured,
          responses: { 200: { description: 'Lista de perfis' }, 401: commonErrors[401] },
        },
      },
      '/api/v1/cases': {
        get: {
          tags: ['Processos'], summary: 'Lista processos (busca por título, número CNJ ou parte contrária)', security: secured,
          parameters: [
            { name: 'search', in: 'query', schema: { type: 'string' } },
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'suspended', 'closed', 'archived'] } },
            { name: 'client_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'pageSize', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
          ],
          responses: { 200: { description: 'Página de processos' }, ...commonErrors },
        },
        post: {
          tags: ['Processos'], summary: 'Cria processo (número CNJ opcional, validado com dígito verificador)',
          security: secured, requestBody: body(createCaseSchema),
          responses: { 201: { description: 'Criado' }, 409: err('Número CNJ já cadastrado'), ...commonErrors },
        },
      },
      '/api/v1/cases/{id}': {
        get: {
          tags: ['Processos'], summary: 'Consulta processo', security: secured, parameters: [idParam],
          responses: { 200: { description: 'Processo' }, 404: err('Não encontrado'), 401: commonErrors[401] },
        },
        patch: {
          tags: ['Processos'], summary: 'Edita processo (inclusive situação)', security: secured,
          parameters: [idParam], requestBody: body(updateCaseSchema),
          responses: { 200: { description: 'Atualizado' }, 404: err('Não encontrado'), 409: err('Número CNJ já cadastrado'), ...commonErrors },
        },
        delete: {
          tags: ['Processos'], summary: 'Exclui (soft delete)', security: secured, parameters: [idParam],
          responses: { 204: { description: 'Excluído' }, 404: err('Não encontrado'), 401: commonErrors[401] },
        },
      },
      '/api/v1/cases/{caseId}/movements': {
        get: {
          tags: ['Movimentações'], summary: 'Histórico cronológico do processo (mais recentes primeiro)', security: secured,
          parameters: [caseIdParam, { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } }, { name: 'pageSize', in: 'query', schema: { type: 'integer', default: 50, maximum: 100 } }],
          responses: { 200: { description: 'Página de movimentações (origem: manual ou integration)' }, 404: err('Processo não encontrado'), ...commonErrors },
        },
        post: {
          tags: ['Movimentações'], summary: 'Cadastra movimentação manual', security: secured,
          parameters: [caseIdParam], requestBody: body(createMovementSchema),
          responses: { 201: { description: 'Criada' }, 404: err('Processo não encontrado'), 409: err('Movimentação duplicada'), ...commonErrors },
        },
      },
      '/api/v1/cases/{caseId}/movements/{id}': {
        patch: {
          tags: ['Movimentações'], summary: 'Edita movimentação MANUAL', security: secured,
          parameters: [caseIdParam, idParam], requestBody: body(updateMovementSchema),
          responses: { 200: { description: 'Atualizada' }, 403: err('Movimentação importada de integração'), 404: err('Não encontrada'), 409: err('Duplicada'), ...commonErrors },
        },
        delete: {
          tags: ['Movimentações'], summary: 'Exclui movimentação MANUAL (soft delete)', security: secured,
          parameters: [caseIdParam, idParam],
          responses: { 204: { description: 'Excluída' }, 403: err('Movimentação importada de integração'), 404: err('Não encontrada'), 401: commonErrors[401] },
        },
      },
      '/api/v1/tasks': {
        get: {
          tags: ['Tarefas'], summary: 'Lista tarefas (status "open" = pendentes + em andamento)', security: secured,
          parameters: [
            { name: 'search', in: 'query', schema: { type: 'string' } },
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['open', 'pending', 'in_progress', 'completed', 'cancelled'] } },
            { name: 'priority', in: 'query', schema: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] } },
            { name: 'assignee_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
            { name: 'client_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
            { name: 'case_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'pageSize', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
          ],
          responses: { 200: { description: 'Página de tarefas' }, ...commonErrors },
        },
        post: {
          tags: ['Tarefas'], summary: 'Cria tarefa', security: secured, requestBody: body(createTaskSchema),
          responses: { 201: { description: 'Criada' }, ...commonErrors },
        },
      },
      '/api/v1/tasks/{id}': {
        get: {
          tags: ['Tarefas'], summary: 'Consulta tarefa', security: secured, parameters: [idParam],
          responses: { 200: { description: 'Tarefa' }, 404: err('Não encontrada'), 401: commonErrors[401] },
        },
        patch: {
          tags: ['Tarefas'], summary: 'Edita tarefa. Concluir/cancelar = alterar "status" (a data de conclusão é automática)',
          security: secured, parameters: [idParam], requestBody: body(updateTaskSchema),
          responses: { 200: { description: 'Atualizada' }, 404: err('Não encontrada'), ...commonErrors },
        },
        delete: {
          tags: ['Tarefas'], summary: 'Exclui (soft delete)', security: secured, parameters: [idParam],
          responses: { 204: { description: 'Excluída' }, 404: err('Não encontrada'), 401: commonErrors[401] },
        },
      },
      '/api/v1/deadlines': {
        get: {
          tags: ['Prazos'], summary: 'Lista prazos. view: upcoming (próximos N dias), overdue (vencidos), pending, done', security: secured,
          parameters: [
            { name: 'view', in: 'query', schema: { type: 'string', enum: ['upcoming', 'overdue', 'pending', 'done'] } },
            { name: 'days', in: 'query', schema: { type: 'integer', default: 7, maximum: 90 }, description: 'Janela da visão "upcoming"' },
            { name: 'kind', in: 'query', schema: { type: 'string', enum: ['internal', 'procedural'] } },
            { name: 'case_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
            { name: 'assignee_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
            { name: 'search', in: 'query', schema: { type: 'string' } },
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'pageSize', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
          ],
          responses: { 200: { description: 'Página de prazos' }, ...commonErrors },
        },
        post: {
          tags: ['Prazos'], summary: 'Cria prazo. A data de vencimento é informada pelo advogado (o sistema não calcula prazos processuais). Prazo processual exige processo.',
          security: secured, requestBody: body(createDeadlineSchema),
          responses: { 201: { description: 'Criado' }, ...commonErrors },
        },
      },
      '/api/v1/deadlines/{id}': {
        get: {
          tags: ['Prazos'], summary: 'Consulta prazo', security: secured, parameters: [idParam],
          responses: { 200: { description: 'Prazo' }, 404: err('Não encontrado'), 401: commonErrors[401] },
        },
        patch: {
          tags: ['Prazos'], summary: 'Edita prazo. Marcar como cumprido = status "done" (data de cumprimento automática)',
          security: secured, parameters: [idParam], requestBody: body(updateDeadlineSchema),
          responses: { 200: { description: 'Atualizado' }, 404: err('Não encontrado'), ...commonErrors },
        },
        delete: {
          tags: ['Prazos'], summary: 'Exclui (soft delete)', security: secured, parameters: [idParam],
          responses: { 204: { description: 'Excluído' }, 404: err('Não encontrado'), 401: commonErrors[401] },
        },
      },
      '/api/v1/auth/login': {
        post: {
          tags: ['Autenticação'], summary: 'Login com e-mail e senha (autenticação própria). Devolve access_token (15 min) e refresh_token (30 dias, uso único)',
          requestBody: body(loginSchema),
          responses: {
            200: { description: '{ access_token, refresh_token, token_type, expires_in, user }' },
            401: err('E-mail ou senha inválidos'), 403: err('Usuário desativado'),
            422: err('Dados inválidos'), 429: err('Conta bloqueada por tentativas incorretas (15 min)'), 503: err('Autenticação própria não configurada'),
          },
        },
      },
      '/api/v1/auth/refresh': {
        post: {
          tags: ['Autenticação'], summary: 'Renova a sessão. O refresh_token enviado é invalidado e um novo é devolvido',
          requestBody: body(refreshSchema),
          responses: { 200: { description: 'Nova sessão' }, 401: err('Sessão inválida ou expirada'), 422: err('Dados inválidos') },
        },
      },
      '/api/v1/auth/logout': {
        post: {
          tags: ['Autenticação'], summary: 'Encerra a sessão (revoga o refresh_token). Idempotente',
          requestBody: body(refreshSchema),
          responses: { 204: { description: 'Sessão encerrada' }, 422: err('Dados inválidos') },
        },
      },
      '/api/v1/auth/me': {
        get: {
          tags: ['Autenticação'], summary: 'Usuário logado (exige o access_token PRÓPRIO, não o do Supabase)', security: secured,
          responses: { 200: { description: '{ user }' }, 401: commonErrors[401] },
        },
      },
      '/api/v1/auth/change-password': {
        post: {
          tags: ['Autenticação'], summary: 'Troca a própria senha (exige a senha atual). Encerra as outras sessões e devolve uma nova', security: secured,
          requestBody: body(changePasswordSchema),
          responses: { 200: { description: 'Nova sessão' }, ...commonErrors, 429: err('Conta bloqueada por tentativas incorretas') },
        },
      },
      '/api/v1/members': {
        get: {
          tags: ['Membros'], summary: 'Lista os membros do escritório (inclui desativados). Somente admin', security: secured,
          responses: { 200: { description: '{ items }' }, 403: err('Não é administrador'), 401: commonErrors[401] },
        },
        post: {
          tags: ['Membros'], summary: 'Cria um membro com senha temporária (ele terá de trocá-la no 1º acesso). Somente admin',
          security: secured, requestBody: body(createMemberSchema),
          responses: { 201: { description: 'Criado' }, 403: err('Não é administrador'), 409: err('E-mail já em uso'), ...commonErrors },
        },
      },
      '/api/v1/members/{id}': {
        patch: {
          tags: ['Membros'], summary: 'Altera nome, OAB e cargo. Não é possível mudar o próprio cargo nem rebaixar o último admin',
          security: secured, parameters: [idParam], requestBody: body(updateMemberSchema),
          responses: { 200: { description: 'Atualizado' }, 403: err('Não é administrador'), 404: err('Não encontrado'), ...commonErrors },
        },
      },
      '/api/v1/members/{id}/deactivate': {
        post: {
          tags: ['Membros'], summary: 'Desativa o membro e encerra as sessões dele. Não vale para si mesmo nem para o último admin',
          security: secured, parameters: [idParam],
          responses: { 200: { description: 'Desativado' }, 403: err('Não é administrador'), 404: err('Não encontrado'), 422: err('Regra violada'), 401: commonErrors[401] },
        },
      },
      '/api/v1/members/{id}/reactivate': {
        post: {
          tags: ['Membros'], summary: 'Reativa o membro', security: secured, parameters: [idParam],
          responses: { 200: { description: 'Reativado' }, 403: err('Não é administrador'), 404: err('Não encontrado'), 401: commonErrors[401] },
        },
      },
      '/api/v1/members/{id}/reset-password': {
        post: {
          tags: ['Membros'], summary: 'Define senha temporária (esqueci a senha). Encerra as sessões, destrava a conta e exige troca no próximo acesso. Não vale para si mesmo',
          security: secured, parameters: [idParam], requestBody: body(resetPasswordSchema),
          responses: { 204: { description: 'Senha definida' }, 403: err('Não é administrador'), 404: err('Não encontrado'), ...commonErrors },
        },
      },
      '/api/v1/settings': {
        get: {
          tags: ['Configurações'], summary: 'Perfil do usuário, escritório e membros', security: secured,
          responses: { 200: { description: '{ user, profile, office, members }' }, 404: err('Perfil não encontrado'), 401: commonErrors[401] },
        },
      },
      '/api/v1/settings/profile': {
        patch: {
          tags: ['Configurações'], summary: 'Atualiza o próprio perfil (nome e número da OAB)', security: secured,
          requestBody: body(updateProfileSchema),
          responses: { 200: { description: 'Perfil atualizado' }, 404: err('Perfil não encontrado'), ...commonErrors },
        },
      },
      '/api/v1/dashboard': {
        get: {
          tags: ['Dashboard'],
          summary: 'Indicadores do escritório (contagens, movimentações por mês, processos por área, prazos e tarefas). Somente dados do banco.',
          security: secured,
          responses: { 200: { description: 'Indicadores' }, 401: commonErrors[401] },
        },
      },
      '/api/v1/documents': {
        get: {
          tags: ['Documentos'], summary: 'Lista documentos (filtros: client_id, case_id, busca por nome do arquivo)', security: secured,
          parameters: [
            { name: 'client_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
            { name: 'case_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
            { name: 'search', in: 'query', schema: { type: 'string' } },
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'pageSize', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
          ],
          responses: { 200: { description: 'Página de documentos' }, ...commonErrors },
        },
        post: {
          tags: ['Documentos'],
          summary: 'Envia um documento (multipart/form-data, máx. 10 MB). Informe client_id e/ou case_id. Extensões: pdf, doc, docx, odt, xls, xlsx, ods, csv, txt, rtf, jpg, jpeg, png, webp.',
          security: secured,
          requestBody: {
            required: true,
            content: {
              'multipart/form-data': {
                schema: {
                  type: 'object', required: ['file'],
                  properties: {
                    file: { type: 'string', format: 'binary' },
                    client_id: { type: 'string', format: 'uuid' },
                    case_id: { type: 'string', format: 'uuid' },
                  },
                },
              },
            },
          },
          responses: { 201: { description: 'Enviado' }, 503: err('Falha no armazenamento'), ...commonErrors },
        },
      },
      '/api/v1/documents/{id}/download': {
        get: {
          tags: ['Documentos'], summary: 'Gera um link temporário (60 s) para baixar o arquivo', security: secured, parameters: [idParam],
          responses: { 200: { description: '{ url, expires_in, file_name }' }, 404: err('Não encontrado'), 401: commonErrors[401] },
        },
      },
      '/api/v1/documents/{id}': {
        delete: {
          tags: ['Documentos'], summary: 'Exclui (soft delete; o arquivo permanece no Storage)', security: secured, parameters: [idParam],
          responses: { 204: { description: 'Excluído' }, 404: err('Não encontrado'), 401: commonErrors[401] },
        },
      },
      '/api/v1/clients': {
        get: {
          tags: ['Clientes'], summary: 'Lista clientes (busca por nome, CPF ou CNPJ)', security: secured,
          parameters: [
            { name: 'search', in: 'query', schema: { type: 'string' } },
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'inactive'] } },
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'pageSize', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
          ],
          responses: { 200: { description: 'Página de clientes', content: json(ref('ClientPage')) }, ...commonErrors },
        },
        post: {
          tags: ['Clientes'], summary: 'Cria cliente', security: secured, requestBody: body(createClientSchema),
          responses: { 201: { description: 'Criado', content: json(ref('Client')) }, 409: err('CPF/CNPJ já cadastrado'), ...commonErrors },
        },
      },
      '/api/v1/clients/{id}': {
        get: {
          tags: ['Clientes'], summary: 'Consulta cliente', security: secured, parameters: [idParam],
          responses: { 200: { description: 'Cliente', content: json(ref('Client')) }, 404: err('Não encontrado'), 401: commonErrors[401] },
        },
        patch: {
          tags: ['Clientes'], summary: 'Edita cliente (inclusive inativar)', security: secured,
          parameters: [idParam], requestBody: body(updateClientSchema),
          responses: { 200: { description: 'Atualizado', content: json(ref('Client')) }, 404: err('Não encontrado'), 409: err('CPF/CNPJ já cadastrado'), ...commonErrors },
        },
        delete: {
          tags: ['Clientes'], summary: 'Exclui (soft delete). 409 se houver processos vinculados', security: secured,
          parameters: [idParam],
          responses: { 204: { description: 'Excluído' }, 404: err('Não encontrado'), 409: err('Cliente com processos vinculados'), 401: commonErrors[401] },
        },
      },
    },
  };
}
