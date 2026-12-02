import { isObject } from "./api.ts";

export type ArticleLink = {
  domain: string;
  uid: string;
  path: string;
  published: boolean;
  syncedMtime?: number;
  syncedRevision?: string;
  pending?: boolean;
  deleted?: boolean;
};

export function loadArticleLinks(value: unknown): ArticleLink[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (
      !isObject(item) ||
      typeof item.domain !== "string" ||
      typeof item.uid !== "string" ||
      typeof item.path !== "string" ||
      typeof item.published !== "boolean"
    )
      return [];
    return [
      {
        domain: item.domain,
        uid: item.uid,
        path: item.path,
        published: item.published,
        syncedMtime:
          typeof item.syncedMtime === "number" ? item.syncedMtime : undefined,
        syncedRevision: typeof item.syncedRevision === "string" ? item.syncedRevision : undefined,
        pending: item.pending === true,
        deleted: item.deleted === true,
      },
    ];
  });
}

export function articleForNote(
  links: ArticleLink[],
  path: string,
  props: Record<string, unknown>,
  domain: string,
) {
  const pending = links.find(
    (l) => l.pending && !l.deleted && l.domain === domain && l.path === path,
  );
  if (pending) return pending;
  if (
    props.bear_blog !== domain ||
    typeof props.bear_uid !== "string" ||
    !props.bear_uid
  )
    return;
  const link = links.find(
    (l) => l.domain === domain && l.uid === props.bear_uid,
  );
  if (link) return !link.deleted && link.path === path ? link : undefined;
  return {
    domain,
    uid: props.bear_uid,
    path,
    published:
      props.bear_status === "published" ||
      props.bear_status === "scheduled" ||
      props.publish === true,
  };
}
