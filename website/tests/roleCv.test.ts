import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

test('the website runs the extension\'s own role file, unchanged', () => {
  const mine = readFileSync(join(import.meta.dir, '../supabase/functions/_shared/roleCvSource.js'), 'utf8');
  expect(mine).toContain('root.RoleCv = api');
  const file = join(process.env.JOBGENIE_EXTENSION_ROOT || join(import.meta.dir, '..', '..'), 'role-cv.js');
  if (existsSync(file)) expect(mine).toBe(readFileSync(file, 'utf8'));
});
