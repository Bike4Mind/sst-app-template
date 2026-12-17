/// <reference path="./.sst/platform/config.d.ts" />

/**
 * Paved-road SST v4 config. Nexus's render-config stage substitutes the
 * __TOKENS__ at scaffold time (see scripts/check-tokens.sh for the contract).
 *
 * Stage tiers come from the shim's SST_STAGE_TIER export (b4m-infra#185):
 * production | staging | preview. No per-repo stage-name string checks.
 *
 * This template requires ZERO secrets to deploy green. that's deliberate:
 * the first deploy proves infra, not app config.
 */
export default $config({
  app(input) {
    return {
      name: '__APP_NAME__',
      removal: input?.stage === 'production' ? 'retain' : 'remove',
      home: 'aws',
    };
  },
  async run() {
    // SST_STAGE_TIER when the shim exports it (b4m-infra#185, pending); stage-name derivation until then
    const TIER = process.env.SST_STAGE_TIER ?? ($app.stage === 'production' ? 'production' : $app.stage === 'staging' ? 'staging' : 'preview');
    // previews live inside the staging child zone (Pattern A: the dev account
    // only owns staging.<sub>.<domain>), so preview hosts hang off __STAGING_DOMAIN__
    const domain =
      TIER === 'production' ? '__DOMAIN__' : TIER === 'staging' ? '__STAGING_DOMAIN__' : `${$app.stage}.__STAGING_DOMAIN__`;
    // A function that sets no log retention gets one here. SST's own default is a month.
    $transform(sst.aws.Function, args => {
      args.logging = $output(args.logging).apply(logging =>
        logging === false || logging?.logGroup || logging?.retention
          ? logging
          : { ...logging, retention: TIER === 'production' ? '1 month' : '1 week' },
      );
    });
    new sst.aws.Nextjs('Web', { domain });
    // Crons, queue consumers, alarms and dashboards go on permanent stages only:
    //   if (TIER !== 'preview') new sst.aws.Cron('Nightly', { ... });
    // A preview that creates one, or anything that bills while idle, is refused
    // by preview_guard in .github/workflows/deploy.yml.
  },
});
