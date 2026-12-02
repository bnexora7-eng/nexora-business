"""Fail-closed retention for encrypted Alpinoss backup releases.

Automatic deletion is disabled by default. It can only be enabled explicitly
with BACKUP_ALLOW_RETENTION_DELETE=true; even then, releases are retained for
at least 365 days. Keep old backups until independent offline copies and
restore tests have been confirmed.
"""
import os
import re
from datetime import datetime, timedelta, timezone


def prune_expired_releases(api_json, current_release_id, now=None):
    """Preserve releases by default; only prune after an explicit opt-in."""
    allow_delete = os.environ.get("BACKUP_ALLOW_RETENTION_DELETE", "false").strip().lower() == "true"
    if not allow_delete:
        return 0

    now = now or datetime.now(timezone.utc)
    cutoff = now - timedelta(days=365)
    all_releases = []
    page = 1
    while True:
        releases = api_json("GET", f"releases?per_page=100&page={page}")
        if not isinstance(releases, list):
            raise RuntimeError("GitHub returned an invalid release page; retention aborted")
        all_releases.extend(releases)
        if len(releases) < 100:
            break
        page += 1

    expired = []
    for item in all_releases:
        tag = item.get("tag_name", "")
        match = re.fullmatch(r"nexora-backup-(\\d{8}T\\d{6}Z)", tag)
        if not match or item.get("id") == current_release_id:
            continue
        try:
            created = datetime.strptime(match.group(1), "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc)
        except ValueError:
            continue
        if created < cutoff:
            expired.append((item["id"], tag))

    # Deletion starts only after the full, stable candidate set is collected.
    for release_id, tag in expired:
        api_json("DELETE", "releases/" + str(release_id))
        api_json("DELETE", "git/refs/tags/" + tag)

    return len(expired)
