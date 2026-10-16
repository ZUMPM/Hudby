import { createClient } from '@staticbot/base44-supabase-shim';

export const base44 = createClient({
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  schemaPrefix: 'public',
  entityMap: {"AffiliateClick":{"schema":"public","table":"affiliate_clicks"},"AffiliateConfig":{"schema":"public","table":"affiliate_configs"},"AffiliateLink":{"schema":"public","table":"affiliate_links"},"AffiliateSignup":{"schema":"public","table":"affiliate_signups"},"ApiKey":{"schema":"public","table":"api_keys"},"ApiRequest":{"schema":"public","table":"api_requests"},"AuditLog":{"schema":"public","table":"audit_logs"},"Bot":{"schema":"public","table":"bots"},"BotChat":{"schema":"public","table":"bot_chats"},"BotVote":{"schema":"public","table":"bot_votes"},"CodeProject":{"schema":"public","table":"code_projects"},"CodeTask":{"schema":"public","table":"code_tasks"},"ConnectorConnection":{"schema":"public","table":"connector_connections"},"ConnectorCredentials":{"schema":"public","table":"connector_credentialses"},"Conversation":{"schema":"public","table":"conversations"},"KnowledgeFile":{"schema":"public","table":"knowledge_files"},"LinkProject":{"schema":"public","table":"link_projects"},"Message":{"schema":"public","table":"messages"},"OAuthApp":{"schema":"public","table":"oauth_apps"},"OAuthSession":{"schema":"public","table":"oauth_sessions"},"Payment":{"schema":"public","table":"payments"},"PlatformSettings":{"schema":"public","table":"platform_settingses"},"Pricing":{"schema":"public","table":"pricings"},"ProviderAudit":{"schema":"public","table":"provider_audits"},"RateLimitState":{"schema":"public","table":"rate_limit_states"},"TopUpProduct":{"schema":"public","table":"top_up_products"},"Transaction":{"schema":"public","table":"transactions"},"UsageRecord":{"schema":"public","table":"usage_records"},"UserSettings":{"schema":"public","table":"user_settingses"},"Wallet":{"schema":"public","table":"wallets"}},
  integrations: {
    invokeLlmFunction: 'staticbot-llm-relay',
    extractDataFunction: 'staticbot-llm-relay',
    generateImageFunction: 'staticbot-image-relay',
    defaultBucket: 'public_base44_assets',
  },
});
