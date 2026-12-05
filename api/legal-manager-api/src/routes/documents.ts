import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { AppError } from '../lib/errors';
import type { AppBindings } from '../lib/env';
import { requestContext } from '../lib/request-context';
import { createServiceClient } from '../lib/supabase';
import { validate } from '../middlewares/validate';
import { DocumentsRepository, SupabaseFileStorage } from '../repositories/documents.repository';
import { DocumentsService } from '../services/documents.service';
import { idParamSchema } from '../validators/clients';
import { listDocumentsQuerySchema, MAX_FILE_BYTES, uploadFieldsSchema } from '../validators/documents-files';

export const documentsRoutes = new Hono<AppBindings>();

documentsRoutes.use('*', async (c, next) => {
  const { scope, audit, user } = requestContext(c);
  // O Storage usa o cliente de serviço; os caminhos só vêm de registros já filtrados por escritório.
  c.set('documents', new DocumentsService(new DocumentsRepository(scope), new SupabaseFileStorage(createServiceClient(c.env)), audit, user.id));
  await next();
});

documentsRoutes
  .get('/', validate('query', listDocumentsQuerySchema), async (c) => c.json(await c.get('documents').list(c.req.valid('query'))))
  .post(
    '/',
    // limite um pouco acima de 10 MB para os campos do multipart; o tamanho exato do arquivo é checado no service
    bodyLimit({
      maxSize: MAX_FILE_BYTES + 512 * 1024,
      onError: () => { throw new AppError(422, 'validation_error', 'Dados inválidos.', [{ path: 'file', message: 'O arquivo excede o limite de 10 MB.' }]); },
    }),
    async (c) => {
      const form = await c.req.parseBody().catch(() => null);
      const file = form?.['file'];
      if (!form || !(file instanceof File)) {
        throw new AppError(422, 'validation_error', 'Dados inválidos.', [{ path: 'file', message: 'Envie um arquivo no campo "file" (multipart/form-data).' }]);
      }
      const parsed = uploadFieldsSchema.safeParse({ client_id: form['client_id'], case_id: form['case_id'] });
      if (!parsed.success) {
        throw new AppError(422, 'validation_error', 'Dados inválidos.', parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
      }
      const created = await c.get('documents').upload(
        { name: file.name, type: file.type, size: file.size, data: await file.arrayBuffer() },
        parsed.data,
      );
      return c.json(created, 201);
    },
  )
  .get('/:id/download', validate('param', idParamSchema), async (c) =>
    c.json(await c.get('documents').downloadUrl(c.req.valid('param').id)))
  .delete('/:id', validate('param', idParamSchema), async (c) => {
    await c.get('documents').remove(c.req.valid('param').id);
    return c.body(null, 204);
  });
