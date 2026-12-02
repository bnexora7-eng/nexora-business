# ALPINOSS — automatic work capture and backup policy

**Effective date: 2 December 2026**

## Purpose

No important Alpinoss work may exist only in a ChatGPT conversation, one person's device, or one provider account. This policy applies to both the Alpinoss platform and the separate private Alpinoss AI assistant.

## What must be preserved

Capture and version-control, as applicable:
- source code, database schemas and migrations;
- technical and business documentation, architecture decisions and requirements;
- project plans, task state, design assets and generated deliverables;
- configuration templates and deployment definitions;
- assistant conversations, approved memory items and task history;
- database backup manifests, checksums and restore-test reports.

Do not place passwords, API tokens, private keys, raw connection strings or other secrets in Git, ordinary documents, logs, or conversation exports. Store secrets separately in a secret manager and keep a protected offline recovery copy.

## Required capture process for every new item

1. Save the original file or structured record in its authoritative project location.
2. Commit source, documentation and configuration changes to the Alpinoss Git repository in a named branch with a meaningful commit message. Do not leave completed work only in chat.
3. Record important decisions and implementation status in the project documentation or decision log.
4. For database changes, create an encrypted backup before migration; verify its SHA-256 manifest and perform a restore test before considering the change protected.
5. For generated assets and non-Git files, place an encrypted copy in private backup storage and record its filename, checksum, date and recovery location.
6. Confirm the save/commit or backup result. If it fails, report that the item is not yet backed up; do not imply success.
7. At each completed milestone, create a dated encrypted recovery point. Daily automated database backups remain an additional safety net, not a replacement for immediate versioned saves.

## Recovery design

- Maintain at least three copies, on at least two different storage types, with one offline copy (3-2-1).
- Keep platform and assistant databases, credentials, encryption keys and backup ledgers separate.
- Keep recovery instructions and provider-independent copies outside ChatGPT.
- Verify backups by checksum and periodic restore into a disposable environment.
- Never overwrite the only known-good backup. Never run a restore against a live database without explicit owner approval.

## Ownership and access

The owner controls provider accounts, credentials, recovery keys and approvals. Do not grant third-party access by default. Use least privilege, multi-factor authentication where available, and separate credentials per service. Absolute exclusion of provider operators cannot be guaranteed; encryption and access controls reduce exposure but do not eliminate provider-side metadata or operational access.

## Automation status

This document defines the required policy; it does not itself switch on a new automation. Existing repository commits and the scheduled encrypted platform-database backup are separate mechanisms. Automatic backup of the private assistant database can only be enabled after that database is provisioned, configured and tested. Any new paid resource requires the owner's explicit approval of its exact plan and cost.

## Completion rule

An item is **protected** only when its authoritative save location is confirmed and the required backup or version-control record is verified. ChatGPT must clearly distinguish saved, committed, backed up, and restore-tested states.
