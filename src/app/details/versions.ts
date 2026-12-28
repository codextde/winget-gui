import { Details, JobKind } from '../core/api';

/** winget only takes a newer version as an update; an older one has to be installed over it. */
export function kindForVersion(
  details: Pick<Details, 'installed' | 'versions'>,
  version: string,
): JobKind {
  if (!details.installed) return 'install';
  const installed = details.versions.indexOf(details.installed);
  return installed >= 0 && details.versions.indexOf(version) < installed ? 'upgrade' : 'install';
}
