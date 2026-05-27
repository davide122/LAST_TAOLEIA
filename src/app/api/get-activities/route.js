import { sql } from '@vercel/postgres';

function extractLatLng(url) {
  const s = String(url || '');
  if (!s) return null;

  const atMatch = s.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (atMatch) return [parseFloat(atMatch[1]), parseFloat(atMatch[2])];

  const qMatch = s.match(/[?&](?:q|query)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (qMatch) return [parseFloat(qMatch[1]), parseFloat(qMatch[2])];

  const anyMatch = s.match(/(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (anyMatch) return [parseFloat(anyMatch[1]), parseFloat(anyMatch[2])];

  return null;
}

export async function GET() {
  try {
    const { rows } = await sql`
      SELECT 
        id,
        name,
        description,
        category,
        address,
        audio_guide_text,
        google_maps_url
      FROM activities
      WHERE google_maps_url IS NOT NULL AND google_maps_url <> ''
    `;

    return Response.json({
      activities: rows
        .map(activity => {
          const position = extractLatLng(activity.google_maps_url);
          if (!position) return null;
          return {
            id: activity.id,
            name: activity.name,
            description: activity.description,
            position,
            category: activity.category,
            address: activity.address,
            audio_guide_text: activity.audio_guide_text
          };
        })
        .filter(Boolean)
    });
  } catch (error) {
    console.error('Database Error:', error);
    return Response.json({ error: 'Failed to fetch activities' }, { status: 500 });
  }
}
