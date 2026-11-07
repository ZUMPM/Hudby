import {
  handleChatCompletion,
  handleMessages,
  handleModels,
} from '../../shared/apiChatHandler.ts';

const routes: Record<string, (req: Request) => Promise<Response>> = {
  'chat/completions': handleChatCompletion,
  messages: handleMessages,
  models: handleModels,
};

export default async function(req: Request): Promise<Response> {
  const parts = new URL(req.url).pathname.split('/').filter(Boolean);
  let index = 0;
  if (parts[0] === 'functions' && parts[1] === 'v1') index = 2;
  if (parts[index] === 'v1') index += 1;
  const subpath = parts.slice(index).join('/');
  const handler = routes[subpath];
  if (!handler) return Response.json({ error: `No endpoint at /v1/${subpath}` }, { status: 404 });
  return handler(req);
}
