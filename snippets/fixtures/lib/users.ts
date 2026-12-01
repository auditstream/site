export async function resolveActorNames(
  ids: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  return new Map(ids.map((id) => [id, `Name of ${id}`]));
}
