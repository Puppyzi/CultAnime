import { isSignsOnlySubtitle } from './track-selection';

const names = new Intl.DisplayNames('en', { type: 'language', fallback: 'none' });

export function languageName(code) {
  return names.of(code) || code.toUpperCase();
}

export function dubLanguages(languages) {
  return (languages?.audio || []).filter((code) => !/^ja(?:-|$)/i.test(code));
}

function languageCode(language) {
  const value = language?.trim().replaceAll('_', '-');
  if (!value || !/^[a-z]{2,3}(-[a-z]{2,4})*$/i.test(value)) return null;
  try {
    const [code] = Intl.getCanonicalLocales(value);
    return !['und', 'mul', 'zxx'].includes(code) && names.of(code) ? code : null;
  } catch {
    return null;
  }
}

export function streamLanguages(streams) {
  const languages = { audio: [], subtitles: [] };
  for (const stream of streams || []) {
    if (!['Audio', 'Subtitle'].includes(stream.Type)) continue;
    // Some releases tag the second English translation with honorifics as "enm".
    const code =
      stream.Language === 'enm' && /honorifics/i.test(stream.Title) ? 'en' : languageCode(stream.Language);
    if (!code) continue;
    if (stream.Type === 'Subtitle' && isSignsOnlySubtitle({ title: stream.Title, isForced: stream.IsForced }))
      continue;
    if (stream.Type === 'Audio' && (stream.IsCommentary || /commentary/i.test(stream.Title))) continue;
    const list = stream.Type === 'Audio' ? languages.audio : languages.subtitles;
    if (!list.includes(code)) list.push(code);
  }
  return languages;
}

export function mergeLanguages(groups) {
  function collect(key) {
    const codes = new Set(groups.flatMap((group) => group?.[key] || []));
    return [...codes].sort(
      (a, b) => Number(b === 'en') - Number(a === 'en') || languageName(a).localeCompare(languageName(b))
    );
  }
  return { audio: collect('audio'), subtitles: collect('subtitles') };
}

export function catalogLanguages(json) {
  return mergeLanguages(
    JSON.parse(json || '[]')
      .filter(Boolean)
      .map((value) => JSON.parse(value))
  );
}
