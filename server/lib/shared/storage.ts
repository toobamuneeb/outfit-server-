import { serviceClient } from './compat';

// Photos live in storage under <user id>/<file>, which deleting the auth user does not clear.
// Throws if anything is left, so callers can stop before deleting the account.
export async function deleteUserPhotos(userId: string) {
  const storage = serviceClient().storage;
  for (const bucket of ['wardrobe', 'avatars']) {
    for (;;) {
      const { data, error } = await storage.from(bucket).list(userId, { limit: 100 });
      if (error) throw new Error(error.message);
      const files = (data ?? []).filter(file => file.id).map(file => `${userId}/${file.name}`);
      if (!files.length) break;
      const { data: removed, error: removeError } = await storage.from(bucket).remove(files);
      if (removeError) throw new Error(removeError.message);
      if (!removed?.length) throw new Error('Photos could not be removed');
    }
  }
}
