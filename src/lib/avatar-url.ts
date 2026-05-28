const STORAGE_REF_PREFIX = "storage:";
const LEGACY_PUBLIC_PATH_SEGMENT = "/storage/v1/object/public/";
const AVATAR_OBJECT_PREFIX = "avatars/";

function isStoredAvatar(value: string) {
  if (value.startsWith(STORAGE_REF_PREFIX)) {
    const ref = value.slice(STORAGE_REF_PREFIX.length);
    const separatorIndex = ref.indexOf("/");
    return (
      separatorIndex !== -1 &&
      ref.slice(separatorIndex + 1).startsWith(AVATAR_OBJECT_PREFIX)
    );
  }

  if (value.startsWith("/api/profile/avatar")) {
    return true;
  }

  try {
    const url = new URL(value);
    const markerIndex = url.pathname.indexOf(LEGACY_PUBLIC_PATH_SEGMENT);
    if (markerIndex === -1) return false;

    const objectPath = url.pathname.slice(
      markerIndex + LEGACY_PUBLIC_PATH_SEGMENT.length,
    );
    const separatorIndex = objectPath.indexOf("/");
    if (separatorIndex === -1) return false;

    return decodeURIComponent(objectPath.slice(separatorIndex + 1)).startsWith(
      AVATAR_OBJECT_PREFIX,
    );
  } catch {
    return false;
  }
}

export function getAvatarUrl(
  userId: string,
  avatar: string | null | undefined,
) {
  if (!avatar) return null;
  if (avatar.startsWith("/api/profile/avatar")) return avatar;
  if (!isStoredAvatar(avatar)) return avatar;

  return `/api/profile/avatar?userId=${encodeURIComponent(userId)}`;
}

export function withAvatarUrl<T extends { id: string; avatar?: string | null }>(
  user: T,
): T {
  return {
    ...user,
    avatar: getAvatarUrl(user.id, user.avatar),
  };
}
