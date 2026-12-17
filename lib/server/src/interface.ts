export type StrapiContentTypeDefinition = {
  collectionName: string;
  info: {
    name: string;
    description: string;
    singularName: string;
    pluralName: string;
    displayName: string;
  };
  attributes: Record<string, unknown>;
};

export type SelectedEntry = {
  displayName: string;
  searchableField: string;
  uid: string;
  item: {
    id: string;
    [key: string]: any;
  };
};

export type FormattedStrapiEntry = {
  uid: string;
  documentId: string;
  locale?: string;
};

export type Configuration = {
  disableRevertRelations: boolean;
  recursive: {
    enabled: boolean;
    maxDepth: number;
  };
  debug: boolean;
  useDeepSystem: boolean;
};

export type AnyEntity = {
  documentId: number | string;
  [key: string]: any;
};

export type LinkedEntry = {
  uid: string;
  source: { documentId: string; locale?: string; publishedAt?: string };
  response: AnyEntity;
};

export type StrapiResponse = {
  data: AnyEntity | AnyEntity[];
};

export type Context = {
  configuration: Configuration;
  auth: unknown;
  // version of the linked contents to hydrate, the same as the main content's
  status: 'draft' | 'published';
  skipDeep: boolean;
  populatePaths: string[];
};
