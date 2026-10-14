import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { buildConnectorContext, runConnectorTool } from '../../shared/deepseekTools.ts';
import { chatCompletion } from '../../shared/deepseekRequest.ts';
import { checkRpm } from '../../shared/rateLimiter.ts';
import { getWallet, chargeUsage } from '../../shared/usageBilling.ts';
import { extractUsage, addUsage } from '../../shared/billing.ts';

export default async function(req) {
  let stage = 'authenticate';
  const calls = [];
  try {
    const client = createClientFromRequest(req);
    const admin = await client.auth.me();
    if (admin?.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });
    const { connection_id } = await req.json();
    const connection = await client.asServiceRole.entities.ConnectorConnection.get(connection_id);
    const readTool = { Cloudflare: 'whoami', GitHub: 'get_me', Calendly: 'users-get_current_user' }[connection.provider_name];
    if (!readTool) return Response.json({ error: 'Unsupported read-only diagnostic' }, { status: 400 });
    const base44 = { asServiceRole: { entities: new Proxy(client.asServiceRole.entities, {
      get(target, name) {
        return new Proxy(target[name], { get(entity, operation) {
          return async (...args) => {
            calls.push(`${name}.${operation}`);
            try { return await entity[operation](...args); }
            catch (error) {
              console.error('[mcp-diagnostic]', stage, `${name}.${operation}`, error.status, error.message);
              throw error;
            }
          };
        } });
      },
    }) } };
    stage = 'wallet';
    const wallet = await getWallet(base44, connection.user_id);
    stage = 'connector_context';
    const built = await buildConnectorContext(base44, connection.user_id, [connection.id]);
    const tool = built.dsTools.find(t => built.toolMap[t.function.name]?.tool_name === readTool);
    if (!tool) return Response.json({ stage, error: 'Read tool omitted from model tools', tools_loaded: built.dsTools.length, calls });
    stage = 'request_rate';
    await checkRpm(base44, connection.user_id);
    const messages = [
      { role: 'system', content: 'You are Hudby. Use the supplied read-only tool once to inspect the connected account, then give one short confirmation. Do not modify anything.' },
      { role: 'user', content: `Use ${connection.provider_name} ${readTool} now.` },
    ];
    let usage = { cache_miss_tokens: 0, cache_hit_tokens: 0, completion_tokens: 0 };
    let executed = false;
    for (let round = 0; round < 3; round++) {
      stage = `model_round_${round}`;
      const result = await chatCompletion(messages, { model: 'deepseek-flash', tools: round === 0 ? [tool] : [], thinking: { type: 'disabled' }, maxTokens: 512, budgetMs: 60000, base44, userId: connection.user_id });
      if (!result.ok) return Response.json({ stage, error: result.error, status: result.status, calls });
      usage = addUsage(usage, extractUsage(result.data.usage));
      const message = result.data.choices?.[0]?.message;
      if (!message?.tool_calls?.length) break;
      messages.push(message);
      for (const call of message.tool_calls) {
        const info = built.toolMap[call.function.name];
        if (info?.tool_name !== readTool) throw new Error('Diagnostic only allows read-only account lookup');
        stage = 'mcp_account_read';
        const content = await runConnectorTool(base44, info, call.function.arguments);
        if (/^Error from /.test(content)) return Response.json({ stage, error: content, calls });
        executed = true;
        messages.push({ role: 'tool', tool_call_id: call.id, content });
      }
    }
    stage = 'usage_charge';
    await chargeUsage(base44, connection.user_id, wallet, 'deepseek-flash', usage, 'chat', { description: 'MCP read-only diagnostic' });
    return Response.json({ success: true, executed_read_tool: executed, tools_loaded: built.dsTools.length, calls });
  } catch (error) {
    console.error('[mcp-diagnostic]', stage, error.status, error.message);
    return Response.json({ stage, error: error.message, status: error.status, calls }, { status: 500 });
  }
}