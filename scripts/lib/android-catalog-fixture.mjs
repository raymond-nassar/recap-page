// #1835: the default Android browser mode serves a catalog cut down to one list. A sectional guide
// names its part lists, and parseCatalog refuses the whole catalog when one is missing, so the
// guides cannot travel with a cut that leaves their parts out.
export function singleListCatalog(catalog, entry) {
  const rest = { ...catalog };
  delete rest.sectionalGuides;
  return { ...rest, lists: [entry] };
}
