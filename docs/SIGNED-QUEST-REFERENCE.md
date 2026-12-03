# Publish a signed Forever quest reference

BF's desktop reference service can check a separately signed quest pack for the character's Forever patch. A publication can include quests, objectives, rewards, and recorded NPC locations already supported by the compiled reference. It carries the original publisher attribution and observation dates.

The desktop verifies an Ed25519 manifest using the BF release public key. Reference signatures have their own domain and schema. The manifest names the compatible build, observation date, source commit, increasing sequence, byte length, and SHA-256 of the exact pack. The app downloads the pack by digest from a fixed host and rechecks the signature and bytes when it opens its cache.

## Prepare a publication

1. Review and validate a compiled `data/forever/pack.json` for the patch. Use the regular reference build checks and run `node --test tests/knowledge-cache.test.cjs tests/knowledge-signed.test.cjs`.
2. Inspect the latest publication for that patch. Choose a higher sequence and an observation date at least as recent as the last accepted pack and the bundled reference. Keep the previous quest and NPC coverage when compiling the next snapshot.
3. From the existing protected signing environment, stage the publication in a new directory. The script uses `BF_UPDATE_SIGNING_KEY` and checks that its signature matches the bundled public key. The output contains only public data.

```powershell
node scripts/sign-quest-reference.cjs data/forever/pack.json 1 C:\temp\bf-quest-reference-staging
```

Use sequence `1` for a patch's first publication. For later publications, replace it with the higher sequence chosen in step 2.

## Publish and verify

The repository also provides a manual **Publish Forever quest reference** workflow on `main`. Supply the next sequence after the pack has been reviewed. It runs the reference tests, signs with the protected repository key, checks the existing manifest, and pushes both public files in one commit.

Copy the generated `forever-quests-v1/<patch>/manifest.json` and its `<sha256>.json` payload into the matching paths on the `forever-reference-data` branch of `farena-ai/Backstage-Forever`. Commit the two files together and keep earlier digest files available. Use a separate clean checkout so publishing data is independent of application release branches.

After that branch is pushed, run **Refresh reference** in a desktop configured with signed reference checks and a character on the applicable patch. Confirm the expected build, observation date, and sequence in the reference status returned by `KnowledgeService.status()`. Verify that an offline reopen still loads the validated cache. Publishing the files takes a deliberate operator action and does not create a scheduled job.

An absent feed with no signed cache allows the existing upstream reference check. Once the app has a valid signed copy, unavailable feeds, failed verification, incompatible data and rollbacks keep the last good local reference. The prior bundled or legacy cache also remains available when the signed cache cannot be verified.
