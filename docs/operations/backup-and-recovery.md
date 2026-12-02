# Local backup and recovery

Use the synthetic Compose database. The verification script exports a logical backup, creates a disposable PostgreSQL database, restores the backup into it, compares key table counts, and removes the disposable database. The source database stays available during the exercise.

```powershell
powershell.exe -NoProfile -File .\scripts\Backup-Verify.ps1
```

Backups contain application state including password hashes and should stay in the workspace's ignored backup directory. Evidence reports contain aggregate counts only.

