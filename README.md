# __APP_NAME__

Scaffolded by [Nexus](https://github.com/Bike4Mind/nexus) onto the SST paved road (SST v4 + Next.js 16).

- prod: https://__DOMAIN__
- staging: https://__STAGING_DOMAIN__
- previews: https://__PREVIEW_DOMAIN__ (per PR, torn down on close)

## Day one

```bash
pnpm install
pnpm dev
```

CI/CD is already wired: push to `main` deploys staging + production, PRs against `main` get preview environments (if enabled at scaffold time).

## Before feature work

1. Declare secrets in `secrets.example.ts` + `sst.config.ts`.
2. `sst secret set <Name> <value> --stage production` and `--fallback` for previews (without the fallback, preview stages deploy with broken config).
3. Replace `app/page.tsx`.

## What a stage may create

A stage builds only what costs nothing while it sits idle. Anything that bills by the hour is built once per AWS account and the stage borrows it. Every pull request gets its own stage, so whatever one stage creates is multiplied by the number of previews alive.

This repo starts you there:

- **Previews are checked.** `preview_guard: 'mandatory'` in `.github/workflows/deploy.yml` makes the shared workflow refuse a preview deploy that would create a VPC, NAT gateway, load balancer, database, Secrets Manager secret, KMS key, web ACL, cron, alarm or dashboard. The refused resource is never created.
- **Background work is gated on the stage.** `TIER` in `sst.config.ts` is the one place that says which stage is a preview. Put crons, queue consumers, alarms and dashboards behind `TIER !== 'preview'`.
- **Logs expire.** Functions keep logs one week outside production and one month in production, unless a function sets its own retention.
- **Previews are removed.** `preview-cleanup.yml` removes a preview when its PR closes. `preview-sweep.yml` runs nightly and removes what that missed, plus previews idle for 72 hours.

When the app needs something that bills while idle:

1. Build it once per account, outside this repo, and pass its id to the app in a variable.
2. Read the variable in `sst.config.ts` and look the resource up. Build your own only on `production` and `staging`.
3. Land the shared resource and its variable before the app change that needs them.

If one resource type has to exist per preview, name it in `preview_guard_allow` in `deploy.yml`. Secrets stay free when they are `sst.Secret` values, which are stored as parameters.

## Template maintainers

This repo is the **public** template `Bike4Mind/sst-app-template` (public so any org can instantiate it. cross-org constraint). Placeholder tokens (`__LIKE_THIS__`) are substituted by Nexus's render-config stage; `pnpm check-tokens` verifies none remain in a scaffolded copy. The token list is a contract with `cli/gateway.ts renderTemplateTokens()` in the Nexus repo. change both together.

Setup checklist a consumer repo needs (Nexus automates all of this):
- GitHub Environments `production`, `staging`, `preview_cleanup`, each with `AWS_ROLE_ARN`
- The `preview_cleanup` role can read the `/sst/bootstrap` parameter and list, read and delete `app/<name>/pr*.json` in the SST state bucket (the nightly sweep needs both)
- Repo added to org-secret visibility lists (`B4M_CI_BOT_PRIVATE_KEY`, `SLACK_WEBHOOK_URL`)
- OIDC deploy roles + DNS records (b4m-infra tofu)
