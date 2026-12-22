import { createClient } from '@supabase/supabase-js';
import { serviceClient } from '../shared/compat';
import { deleteUserPhotos } from '../shared/storage';

// Deleting the auth user cascades to every table through its foreign key. Storage does
// not cascade, so the user's photos go first; if they can't be removed, the account stays.
export default async function handler(req: Request): Promise<Response> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const auth = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
  });
  const { data } = await auth.auth.getUser(token);
  if (!data.user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    await deleteUserPhotos(data.user.id);
  } catch (err) {
    console.error('deleteAccount: removing photos failed', err);
    return Response.json(
      { error: 'We couldn’t remove your photos, so your account was not deleted. Please try again.' },
      { status: 500 },
    );
  }

  const { error } = await serviceClient().auth.admin.deleteUser(data.user.id);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ status: 'deleted', user_id: data.user.id });
}
