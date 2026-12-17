import { afterEach, describe, expect, it, vi } from 'vitest';
import { sanitize } from '@strapi/utils';

import middleware from '../server/src/middlewares/middleware';

const creator = { type: 'relation', relation: 'oneToOne', target: 'admin::user', private: true };

const contentType = (uid: string, attributes: Record<string, any>) => ({
  uid,
  modelType: 'contentType',
  kind: 'collectionType',
  options: { draftAndPublish: true },
  attributes: {
    ...attributes,
    publishedAt: { type: 'datetime' },
    locale: { type: 'string' },
    createdBy: creator,
    updatedBy: creator,
  },
});

const contentTypes: Record<string, any> = {
  'api::page.page': contentType('api::page.page', { links: { type: 'richtext' } }),
  'api::article.article': contentType('api::article.article', {
    title: { type: 'string' },
    internalNote: { type: 'string', private: true },
    links: { type: 'richtext' },
    related: { type: 'relation', relation: 'oneToOne', target: 'api::article.article' },
    owner: { type: 'relation', relation: 'oneToOne', target: 'plugin::users-permissions.user' },
  }),
  'plugin::users-permissions.user': contentType('plugin::users-permissions.user', { email: { type: 'email' } }),
  'admin::user': contentType('admin::user', {
    firstname: { type: 'string' },
    email: { type: 'email', private: true },
    password: { type: 'password', private: true },
  }),
};

const admin = { id: 1, firstname: 'Jane', email: 'jane@example.com', password: '$2a$10$hash' };

const link = (documentId: string) =>
  JSON.stringify([{ uid: 'api::article.article', documentId, locale: 'fr', MRCT: true }]);

const article = (documentId: string, fields: Record<string, any> = {}) => ({
  id: 1,
  documentId,
  locale: 'fr',
  publishedAt: '2026-01-01T00:00:00.000Z',
  title: documentId,
  createdBy: admin,
  updatedBy: admin,
  ...fields,
});

const setup = (articles: any[], { recursive = false, privateAttributes = [] as string[], scopes = ['api::article.article.find'] } = {}) => {
  const getModel = (uid: string) => contentTypes[uid];

  vi.stubGlobal('strapi', {
    contentTypes,
    getModel,
    config: {
      get: (key: string, fallback: unknown) =>
        ({
          'plugin::multi-content-type-relation': { recursive: { enabled: recursive, maxDepth: 2 }, debug: false, useDeepSystem: false },
          'api.responses.privateAttributes': privateAttributes,
        })[key] ?? fallback,
    },
    auth: {
      verify: async (_auth: unknown, { scope }: { scope: string }) => {
        if (!scopes.includes(scope)) throw new Error('Forbidden');
      },
    },
    requestContext: { run: (_store: unknown, callback: () => unknown) => callback() },
    contentAPI: { sanitize: sanitize.createAPISanitizers({ getModel } as any) },
    documents: () => ({
      findOne: async ({ documentId }: { documentId: string }) =>
        articles.find((entry) => entry.documentId === documentId) ?? null,
    }),
  });
};

const request = async (links: string, query: Record<string, string> = {}) => {
  const ctx: any = {
    body: { data: { id: 1, documentId: 'page', links } },
    request: { url: '/api/pages/page', method: 'GET', query },
    state: { auth: { strategy: {} }, route: { handler: 'api::page.page.findOne' } },
  };

  await middleware(ctx, async () => {});

  return ctx.body.data;
};

describe('hydrated contents sanitization', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('removes the admin users who created and updated the linked content', async () => {
    setup([article('linked')]);

    const { links } = await request(link('linked'));

    expect(links).toEqual([
      {
        uid: 'api::article.article',
        id: 1,
        documentId: 'linked',
        locale: 'fr',
        publishedAt: '2026-01-01T00:00:00.000Z',
        title: 'linked',
      },
    ]);
  });

  it('removes them when they are requested with mctrPopulate', async () => {
    setup([article('linked')]);

    const { links } = await request(link('linked'), { mctrSkipDeep: 'true', mctrPopulate: 'createdBy,updatedBy' });

    expect(links[0]).not.toHaveProperty('createdBy');
    expect(links[0]).not.toHaveProperty('updatedBy');
  });

  it('removes them from the relations of the linked content', async () => {
    setup([article('linked', { related: article('related') })]);

    const { links } = await request(link('linked'));

    expect(links[0].related.title).toBe('related');
    expect(JSON.stringify(links)).not.toContain('jane@example.com');
  });

  it('removes them from the contents hydrated recursively', async () => {
    setup([article('linked', { links: link('nested') }), article('nested')], { recursive: true });

    const { links } = await request(link('linked'));

    expect(links[0].links[0].title).toBe('nested');
    expect(JSON.stringify(links)).not.toContain('jane@example.com');
  });

  it('removes private attributes', async () => {
    setup([article('linked', { internalNote: 'secret' })]);

    const { links } = await request(link('linked'));

    expect(links[0]).not.toHaveProperty('internalNote');
  });

  it('removes the relations the requester has no access to', async () => {
    setup([article('linked', { owner: { id: 2, email: 'user@example.com' } })]);

    const { links } = await request(link('linked'));

    expect(links[0]).not.toHaveProperty('owner');
  });

  it('still hydrates published contents when publishedAt and locale are private', async () => {
    setup([article('linked'), article('unpublished', { publishedAt: null })], {
      privateAttributes: ['publishedAt', 'locale'],
    });

    const { links } = await request(link('linked'));
    const { links: unpublishedLinks } = await request(link('unpublished'));

    expect(links).toEqual([{ uid: 'api::article.article', id: 1, documentId: 'linked', title: 'linked' }]);
    expect(unpublishedLinks).toEqual([]);
  });
});
