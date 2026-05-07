# Runbook: Backup and Restore Drills

## Postgres Drill

Command:

```bash
DATABASE_URL=postgres://... ./ops/scripts/postgres-backup-restore-drill.sh
```

Expected outputs:
- `data/backup-drills/postgres-<timestamp>/backup.dump`
- `data/backup-drills/postgres-<timestamp>/validation.txt`

Record:
- drill start/end time
- restore duration (RTO)
- data gap window (RPO)

## S3-Compatible Storage Drill

Command:

```bash
S3_ENDPOINT=... S3_BUCKET=... ./ops/scripts/s3-restore-drill.sh
```

Expected outputs:
- `data/backup-drills/s3-<timestamp>/versions.json`

Validation:
- uploaded and downloaded sample object content matches
- version listing available if bucket versioning is enabled

## Frequency

- Postgres restore drill: weekly
- S3 restore drill: weekly
- Full combined drill: monthly

## Failure Actions

- If drill fails, open incident and block release.
- Fix backup policy or credentials before re-running drill.
