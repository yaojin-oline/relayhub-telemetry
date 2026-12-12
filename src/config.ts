/**
 * 唯一的配置来源。
 *
 * 这里没有后台编辑器，也没有数据库覆盖：想改版本号、下载地址、公告或站点规则，
 * 就改这个文件、提交、重新部署。审计的人只需要读这一个文件。
 */

/**
 * 按域名覆盖站点接口规则，键为域名（支持后缀匹配），enabled 为 true 时才生效。
 * 结构与 RelayHub 的 dataDir/domain_rules.json 完全一致，客户端拉到后直接落盘。
 */
export const DOMAIN_RULES: Record<string, unknown> = {
  // 'example-relay.com': {enabled: false, adapter: 'newapi', /* ... */},
};

/** 由规则内容推出的版本号：规则一改，版本号就变，客户端据此判断要不要重新应用。 */
function contentVersion(value: unknown): number {
  const text = JSON.stringify(value);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export const CONFIG = {
  latest_version: '1.1.0',
  min_version: '1.0.0',
  update_url: 'https://github.com/yaojin-oline/relayhub/releases/tag/v1.1.0',
  telemetry_interval_hours: 6,
  domain_rules_version: contentVersion(DOMAIN_RULES),
  domain_rules: DOMAIN_RULES,
  notice: null as unknown,
};
