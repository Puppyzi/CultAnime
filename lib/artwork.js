export function artworkSrc(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function posterSrc(value) {
  return artworkSrc(value) || '/placeholder.svg';
}

export function backdropSrc(anime) {
  return artworkSrc(anime.banner_image) || artworkSrc(anime.cover_image);
}
