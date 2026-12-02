#!/usr/bin/env python3
"""Regression tests for fail-closed backup retention."""
import os
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

from backup_retention import prune_expired_releases


class RetentionTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026, 12, 2, 12, 0, tzinfo=timezone.utc)

    def test_default_preserves_every_release_without_listing_or_deleting(self):
        calls = []
        def api(method, path):
            calls.append((method, path))
            return []
        with patch.dict(os.environ, {}, clear=True):
            deleted = prune_expired_releases(api, 999, self.now)
        self.assertEqual(deleted, 0)
        self.assertEqual(calls, [])

    def test_explicit_opt_in_uses_365_day_cutoff_and_preserves_current(self):
        items = [
            {"id": 7, "tag_name": "nexora-backup-20251101T000000Z"},
            {"id": 8, "tag_name": "nexora-backup-20260101T000000Z"},
            {"id": 9, "tag_name": "nexora-backup-20251101T000000Z"},
            {"id": 10, "tag_name": "release-v1"},
        ]
        calls = []
        def api(method, path):
            calls.append((method, path))
            if method == "GET":
                return items if path.endswith("page=1") else []
            return {}
        with patch.dict(os.environ, {"BACKUP_ALLOW_RETENTION_DELETE": "true"}, clear=True):
            deleted = prune_expired_releases(api, 7, self.now)
        self.assertEqual(deleted, 1)
        self.assertIn(("DELETE", "releases/9"), calls)
        self.assertIn(("DELETE", "git/refs/tags/nexora-backup-20251101T000000Z"), calls)
        self.assertFalse(any(method == "DELETE" and "releases/8" in path for method, path in calls))

    def test_reads_all_pages_before_first_delete_when_opted_in(self):
        old = [{"id": i, "tag_name": "nexora-backup-20240101T000000Z"} for i in range(100)]
        fresh = [{"id": 500, "tag_name": "nexora-backup-20261115T030000Z"}]
        calls = []
        def api(method, path):
            calls.append((method, path))
            if method == "GET" and path.endswith("page=1"):
                return old
            if method == "GET" and path.endswith("page=2"):
                return fresh
            return {}
        with patch.dict(os.environ, {"BACKUP_ALLOW_RETENTION_DELETE": "true"}, clear=True):
            deleted = prune_expired_releases(api, 500, self.now)
        self.assertEqual(deleted, 100)
        first_delete = next(i for i, call in enumerate(calls) if call[0] == "DELETE")
        last_get = max(i for i, call in enumerate(calls) if call[0] == "GET")
        self.assertGreater(first_delete, last_get)

    def test_invalid_page_fails_closed(self):
        deletes = []
        def api(method, path):
            if method == "GET":
                return {"unexpected": "object"}
            deletes.append(path)
        with patch.dict(os.environ, {"BACKUP_ALLOW_RETENTION_DELETE": "true"}, clear=True):
            with self.assertRaises(RuntimeError):
                prune_expired_releases(api, 999, self.now)
        self.assertEqual(deletes, [])


if __name__ == "__main__":
    unittest.main()
