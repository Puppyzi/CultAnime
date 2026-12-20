import { shouldShowReleasingBadge } from './media-status';

const FILTERS = {
  All: () => true,
  Series: (item) => item.format !== 'MOVIE',
  Movies: (item) => item.format === 'MOVIE',
  Airing: shouldShowReleasingBadge,
};

// The homepage already has the complete catalog for small libraries. Use the
// same filtering and ordering when larger catalogs need a page from the API.
export function paginateSeries(
  series,
  { filter, sort = 'created_at', order = 'DESC', page = 1, limit = 20 } = {}
) {
  const hasFilter = Object.hasOwn(FILTERS, filter);
  const matches = hasFilter ? series.filter(FILTERS[filter]) : [...series];
  const column = ['title', 'rating', 'year', 'created_at'].includes(sort) ? sort : 'created_at';
  const direction = order === 'ASC' ? 1 : -1;
  matches.sort((a, b) => {
    const comparison = ['rating', 'year'].includes(column)
      ? (Number(a[column]) || 0) - (Number(b[column]) || 0)
      : String(a[column] || '').localeCompare(String(b[column] || ''), undefined, { sensitivity: 'base' });
    return direction * (comparison || a.id - b.id);
  });
  const totalPages = Math.ceil(matches.length / limit);
  if (hasFilter) page = Math.min(page, Math.max(1, totalPages));
  return {
    anime: matches.slice((page - 1) * limit, page * limit),
    total: matches.length,
    page,
    totalPages,
    ...(hasFilter && { filters: Object.keys(FILTERS).filter((name) => series.some(FILTERS[name])) }),
  };
}
