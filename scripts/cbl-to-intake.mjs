// Usage: node scripts/cbl-to-intake.mjs <list.cbl> <out.md>
// Writes owner intake Markdown for `npm run owner:intake`. The output file must not exist yet.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CblIntakeError, cblToIntakeMarkdown } from './lib/cbl-intake.mjs';

const [input, output, ...extra] = process.argv.slice(2);
if (!input || !output || extra.length) {
  console.error('Usage: node scripts/cbl-to-intake.mjs <list.cbl> <out.md>');
  process.exit(2);
}
try {
  const result = cblToIntakeMarkdown(await readFile(input), path.basename(input));
  await writeFile(output, result.markdown, { flag: 'wx' });
  console.log(JSON.stringify({
    output, sha256: result.sha256, books: result.books, written: result.written, commented: result.commented,
  }, null, 2));
} catch (error) {
  if (!(error instanceof CblIntakeError) && error?.code !== 'EEXIST' && error?.code !== 'ENOENT') throw error;
  console.error(error.code === 'EEXIST' ? `${output} already exists; choose a new output file.` : error.message);
  process.exit(1);
}
