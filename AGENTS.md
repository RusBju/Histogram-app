# Histogram release workflow

Follow the `github-versioning-workflow` skill and the Roadmap app's release process for this project. Use the Histogram repository's own upstream, `RusBju/Histogram-app`.

1. Run `git status --short --branch` before editing. Preserve unrelated work.
2. Edit the source files. For dashboard changes, run `.\build.ps1` to regenerate `Histogram.html`. Run the browser checks in `tests/index.html` and verify the affected behavior in the standalone file.
3. Explain what changed and what to test. Wait for the user to confirm the local result or explicitly request a commit or push.
4. Review the diff. Add a dated entry at the top of `ReleaseNotes.md` with Tallinn local time to the minute, a short heading and user-facing bullets. Commit it with the approved changes, including the rebuilt standalone file when applicable.
5. Get the code commit's short hash with `git rev-parse --short HEAD`. Insert it in the same release heading using `YYYY-MM-DD HH:mm - <hash> - <title>`. Commit only that edit to `ReleaseNotes.md` without creating another entry.
6. Push both commits to the configured upstream. Verify the remote branch matches local HEAD and report the code commit, release notes commit and final Git status.
