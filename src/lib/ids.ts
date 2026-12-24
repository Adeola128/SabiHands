/** Links use either a gig's ID or its readable name. The database rejects a name compared with an ID, so pick the right column. */
export const idOrSlug = (value: string): 'id' | 'slug' =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? 'id' : 'slug';
