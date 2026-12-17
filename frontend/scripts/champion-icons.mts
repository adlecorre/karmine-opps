// Télécharge les icônes des champions depuis Data Dragon (Riot) et les
// convertit en WebP 64 px dans src/assets/champions/ (~2 Ko au lieu de
// ~30 Ko en PNG 120 px). Lancé avant `ng build` et `ng serve`.
//
// Les fichiers sont nommés d'après l'identifiant Data Dragon en minuscules
// (le flux livestats écrit parfois « FiddleSticks » au lieu de
// « Fiddlesticks »). Rien n'est retéléchargé si la version n'a pas changé.
// En cas d'échec réseau, le script n'échoue pas : le front se rabat sur les
// images de Data Dragon.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const DDRAGON = 'https://ddragon.leagueoflegends.com';
const OUT = new URL('../src/assets/champions/', import.meta.url);
const SIZE = 64;
const CONCURRENCY = 8;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url}`);
  return (await res.json()) as T;
}

async function main() {
  const [version] = await getJson<string[]>(`${DDRAGON}/api/versions.json`);
  await mkdir(OUT, { recursive: true });

  const versionFile = new URL('VERSION', OUT);
  const current = await readFile(versionFile, 'utf8').catch(() => '');
  const existing = new Set(await readdir(OUT));
  const { data } = await getJson<{ data: Record<string, { id: string }> }>(
    `${DDRAGON}/cdn/${version}/data/en_US/champion.json`,
  );
  const ids = Object.values(data).map((c) => c.id);
  const todo =
    current.trim() === version
      ? ids.filter((id) => !existing.has(`${id.toLowerCase()}.webp`))
      : ids;
  if (todo.length === 0) {
    console.log(`Icônes des champions à jour (Data Dragon ${version})`);
    return;
  }

  let done = 0;
  const queue = [...todo];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let id = queue.shift(); id; id = queue.shift()) {
        const res = await fetch(
          `${DDRAGON}/cdn/${version}/img/champion/${id}.png`,
        );
        if (!res.ok) throw new Error(`HTTP ${res.status} sur l'icône ${id}`);
        const webp = await sharp(Buffer.from(await res.arrayBuffer()))
          .resize(SIZE, SIZE)
          .webp({ quality: 80 })
          .toBuffer();
        await writeFile(new URL(`${id.toLowerCase()}.webp`, OUT), webp);
        done++;
      }
    }),
  );
  await writeFile(versionFile, version);
  console.log(
    `${done} icône(s) de champion générée(s) (Data Dragon ${version})`,
  );
}

try {
  await main();
} catch (error) {
  console.warn(
    `⚠️ Icônes des champions non générées (${(error as Error).message}) : ` +
      'le site utilisera les images de Data Dragon.',
  );
}
