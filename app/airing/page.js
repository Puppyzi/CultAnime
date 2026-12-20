import AiringClient from './AiringClient';
import { getAiringAnime } from '../../lib/anilist';

export const dynamic = 'force-dynamic';

export default async function AiringPage() {
  let data = { groups: [], season: '', year: '' };
  let initialError = '';
  try {
    data = await getAiringAnime();
  } catch (error) {
    initialError = error.message || 'Could not load airing anime.';
  }

  return (
    <AiringClient
      initialGroups={data.groups}
      initialSeason={data.season}
      initialYear={data.year}
      initialError={initialError}
    />
  );
}
