// The characters the API may hand out: player characters only (person records with a `pc` block).
// Exports of the DM's on-hand characters are in the same folder and are never listed or served.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function playerCharacters(content, exports) {
  return (content?.byType.person ?? []).filter((e) => e.record.pc?.dndBeyond).flatMap(({ record }) => {
    const ex = exports.byId.get(String(record.pc.dndBeyond));
    return ex ? [{ record, ex }] : [];
  });
}

export function characterList(content, exports) {
  return playerCharacters(content, exports).map(({ record, ex }) => ({
    id: ex.characterId, name: record.player?.name ?? ex.exportName, player: record.pc.player ?? null,
    className: ex.className, level: ex.level, exportedAt: ex.exportedAt,
  }));
}

// The newest export file for a D&D Beyond character ID, byte for byte, or null.
export function characterExport(content, exports, dir, id) {
  const found = playerCharacters(content, exports).find(({ ex }) => ex.characterId === String(id));
  if (!found) return null;
  const body = readFileSync(join(dir, found.ex.file));
  return { body, etag: `"${createHash('sha256').update(body).digest('hex').slice(0, 32)}"` };
}
