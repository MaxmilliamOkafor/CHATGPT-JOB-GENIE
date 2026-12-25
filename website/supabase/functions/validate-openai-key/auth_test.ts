import { requestUser, scheduledOrUser } from '../_shared/requestAuth.ts';
Deno.test('signed-out requests are rejected before provider work', async () => {
  const req = new Request('https://example.org', { method: 'POST', body: '{}' });
  if (await requestUser(req) !== null) throw new Error('Signed-out request accepted');
  if (await scheduledOrUser(req)) throw new Error('Unsigned scheduled request accepted');
});
