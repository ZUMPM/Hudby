-- Keep DeepSeek as the default; enable OpenRouter only through the admin setting.
alter table public.platform_settingses
  add column if not exists ai_provider text not null default 'deepseek',
  add column if not exists openrouter_default_model text not null default 'openrouter/auto';

alter table public.platform_settingses
  drop constraint if exists platform_settingses_ai_provider_check;

alter table public.platform_settingses
  add constraint platform_settingses_ai_provider_check
  check (ai_provider in ('deepseek', 'openrouter'));
