# Open Source Checklist

## Before Development

- [ ] Private runtime data is outside the OSS repository
- [ ] Local config is gitignored
- [ ] Demo topic is synthetic
- [ ] No absolute user paths appear in tracked files

## Before Adding Files

- [ ] Review every staged file
- [ ] Confirm no real Capture IDs
- [ ] Confirm no real Digest IDs
- [ ] Confirm no real attachments
- [ ] Confirm no private HTML
- [ ] Confirm no credentials
- [ ] Confirm no internal project references

## Before Commit

- [ ] Run `git diff --cached --stat`
- [ ] Run `git diff --cached`
- [ ] Search staged files for `/Users/`
- [ ] Search staged files for home-directory paths
- [ ] Search staged files for private project names
- [ ] Search staged files for secret-like patterns
- [ ] Stop if any unsafe match is found

## Before Publishing

- [ ] Clone into a clean directory
- [ ] Install using only public docs
- [ ] Run synthetic demo topic only
- [ ] Confirm no private runtime directory is required
- [ ] Confirm local config remains outside version control
